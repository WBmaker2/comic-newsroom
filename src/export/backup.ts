import type { ComicProject, NewsPack, Settings } from '../domain/types';
import {
  ValidationError,
  assertNoPersonalInfoFields,
  newsItemTexts,
  validateNewsPack,
} from '../domain/news';
import { PROJECT_LIMITS, sortProjectsByUpdatedAt, validateComicProject } from '../domain/project';
import { clearAllData, listPacks, listProjects, putPack, putProject } from '../storage/idb';
import { loadSettings, sanitizeSettings } from '../storage/local';

export const BACKUP_FORMAT = 'comic-newsroom-backup';
export const BACKUP_VERSION = 1;
export const MAX_BACKUP_BYTES = 5_000_000;

export interface BackupSettings {
  fontSize: Settings['fontSize'];
  reducedMotion: boolean;
  highContrast: boolean;
  simpleMode: boolean;
  descriptiveFileNames: boolean;
  classTitle: string;
  defaultTemplate: Settings['defaultTemplate'];
  lessonRubric: string[];
}

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  exportedAt: string;
  projects: ComicProject[];
  newsPacks: NewsPack[];
  settings: BackupSettings;
}

export type BackupImportResult =
  | { ok: true; backup: BackupFile }
  | { ok: false; error: string };

export function serializeBackup(backup: BackupFile): string {
  return JSON.stringify(backup, null, 2);
}

/** 이 기기의 작품·뉴스 팩·설정을 하나의 백업 파일 내용으로 모은다. */
export async function createBackup(): Promise<BackupFile> {
  const [projects, packs] = await Promise.all([listProjects(), listPacks()]);
  const settings = loadSettings();
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    projects: sortProjectsByUpdatedAt(projects),
    newsPacks: packs,
    settings: {
      fontSize: settings.fontSize,
      reducedMotion: settings.reducedMotion,
      highContrast: settings.highContrast,
      simpleMode: settings.simpleMode,
      descriptiveFileNames: settings.descriptiveFileNames,
      classTitle: settings.classTitle,
      defaultTemplate: settings.defaultTemplate,
      lessonRubric: settings.lessonRubric,
    },
  };
}

/** 백업 전체를 검증한다. 하나라도 잘못되면 아무것도 바꾸지 않고 이유를 돌려준다. */
export function parseBackupImport(text: string): BackupImportResult {
  const bytes = new TextEncoder().encode(text).length;
  if (bytes > MAX_BACKUP_BYTES) {
    return {
      ok: false,
      error: `백업 파일은 5MB(5,000,000바이트) 이하여야 해요. 이 파일은 ${Math.round(bytes / 1024)}KB예요.`,
    };
  }
  if (!text.trim()) return { ok: false, error: '파일이 비어 있어요.' };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'JSON 형식이 올바르지 않아요. 파일이 손상되지 않았는지 확인해 주세요.' };
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ok: false, error: '백업 파일의 최상위 형식이 올바르지 않아요.' };
  }
  const root = raw as Record<string, unknown>;
  if (root.format !== BACKUP_FORMAT) {
    return { ok: false, error: '만화 신문 편집국의 전체 백업 파일이 아니에요.' };
  }
  if (root.version !== BACKUP_VERSION) {
    return { ok: false, error: `지원하지 않는 백업 버전이에요. version은 ${BACKUP_VERSION}이어야 해요.` };
  }
  if (!Array.isArray(root.projects) || !Array.isArray(root.newsPacks)) {
    return { ok: false, error: '백업 파일에 작품 목록이나 뉴스 팩 목록이 없어요.' };
  }
  if (root.projects.length > PROJECT_LIMITS.projectsMax) {
    return {
      ok: false,
      error: `백업에는 작품을 최대 ${PROJECT_LIMITS.projectsMax}개까지 넣을 수 있어요.`,
    };
  }

  try {
    const projectIds = new Set<string>();
    const projects = root.projects.map((item) => {
      const project = validateComicProject(item);
      if (projectIds.has(project.id)) {
        throw new ValidationError(`프로젝트 파일이 올바르지 않아요: 작품 ID가 중복되었어요 (${project.id})`);
      }
      projectIds.add(project.id);
      return project;
    });

    const packIds = new Set<string>();
    const newsPacks: NewsPack[] = [];
    for (const rawPack of root.newsPacks) {
      const pack = validateNewsPack(rawPack, { maxItems: 30 });
      if (packIds.has(pack.packId)) {
        throw new ValidationError(`백업 파일이 올바르지 않아요: 뉴스 팩 ID가 중복되었어요 (${pack.packId})`);
      }
      packIds.add(pack.packId);
      assertNoPersonalInfoFields([pack.title]);
      for (const item of pack.items) {
        assertNoPersonalInfoFields(newsItemTexts(item));
      }
      newsPacks.push(pack);
    }

    const rawSettings =
      typeof root.settings === 'object' && root.settings !== null
        ? (root.settings as Record<string, unknown>)
        : {};
    const sanitized = sanitizeSettings(rawSettings);
    const settings: BackupSettings = {
      fontSize: sanitized.fontSize,
      reducedMotion: sanitized.reducedMotion,
      highContrast: sanitized.highContrast,
      simpleMode: sanitized.simpleMode,
      descriptiveFileNames: sanitized.descriptiveFileNames,
      classTitle: sanitized.classTitle,
      defaultTemplate: sanitized.defaultTemplate,
      lessonRubric: sanitized.lessonRubric,
    };

    return {
      ok: true,
      backup: {
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        exportedAt: typeof root.exportedAt === 'string' ? root.exportedAt : new Date().toISOString(),
        projects,
        newsPacks,
        settings,
      },
    };
  } catch (error) {
    const message =
      error instanceof ValidationError
        ? error.message
        : error instanceof Error
          ? error.message
          : '백업 파일을 확인하지 못했어요.';
    return { ok: false, error: message };
  }
}

/** 검증된 백업으로 이 기기의 작품·팩·복원 지점을 교체한다. */
export async function restoreBackup(backup: BackupFile): Promise<void> {
  await clearAllData();
  for (const project of backup.projects) {
    await putProject(project);
  }
  for (const pack of backup.newsPacks) {
    await putPack(pack);
  }
}
