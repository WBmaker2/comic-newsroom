import type { ComicProject } from '../domain/types';
import { ValidationError } from '../domain/news';
import { PROJECT_LIMITS, cloneProject, validateComicProject } from '../domain/project';
import { newId } from '../domain/elements';

export const COLLECTION_FORMAT = 'comic-newsroom-collection';
export const COLLECTION_VERSION = 1;
export const MAX_COLLECTION_BYTES = 5_000_000;

export interface CollectionFile {
  format: typeof COLLECTION_FORMAT;
  version: typeof COLLECTION_VERSION;
  exportedAt: string;
  projects: ComicProject[];
}

export type CollectionImportResult =
  | { ok: true; projects: ComicProject[] }
  | { ok: false; error: string };

export function serializeCollection(projects: ComicProject[], now = new Date()): string {
  const file: CollectionFile = {
    format: COLLECTION_FORMAT,
    version: COLLECTION_VERSION,
    exportedAt: now.toISOString(),
    projects: projects.map((project) => cloneProject(project)),
  };
  return JSON.stringify(file, null, 2);
}

export function parseCollectionImport(text: string): CollectionImportResult {
  const bytes = new TextEncoder().encode(text).length;
  if (bytes > MAX_COLLECTION_BYTES) {
    return {
      ok: false,
      error: `작품 묶음 파일은 5MB(5,000,000바이트) 이하여야 해요. 이 파일은 ${Math.round(bytes / 1024)}KB예요.`,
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
    return { ok: false, error: '작품 묶음 파일의 최상위 형식이 올바르지 않아요.' };
  }
  const root = raw as Record<string, unknown>;
  if (root.format !== COLLECTION_FORMAT) {
    return { ok: false, error: '만화 신문 편집국의 작품 묶음 파일이 아니에요.' };
  }
  if (root.version !== COLLECTION_VERSION) {
    return { ok: false, error: `지원하지 않는 작품 묶음 버전이에요. version은 ${COLLECTION_VERSION}이어야 해요.` };
  }
  if (!Array.isArray(root.projects) || root.projects.length === 0) {
    return { ok: false, error: '작품 묶음 파일에는 작품이 하나 이상 있어야 해요.' };
  }
  if (root.projects.length > PROJECT_LIMITS.projectsMax) {
    return { ok: false, error: `작품 묶음에는 작품을 최대 ${PROJECT_LIMITS.projectsMax}개까지 넣을 수 있어요.` };
  }
  try {
    const seen = new Set<string>();
    const projects = root.projects.map((item) => {
      const project = validateComicProject(item);
      if (seen.has(project.id)) {
        throw new ValidationError(`작품 묶음 파일이 올바르지 않아요: 작품 ID가 중복되었어요 (${project.id})`);
      }
      seen.add(project.id);
      return project;
    });
    return { ok: true, projects };
  } catch (error) {
    const message =
      error instanceof ValidationError
        ? error.message
        : error instanceof Error
          ? error.message
          : '작품 묶음을 확인하지 못했어요.';
    return { ok: false, error: message };
  }
}

/** 기존 작품을 유지한 채 묶음을 합친다. ID가 겹치면 새 ID를 발급하고 10개 상한을 지킨다. */
export function mergeCollection(
  existing: ComicProject[],
  incoming: ComicProject[],
  now = Date.now(),
): ComicProject[] {
  if (existing.length + incoming.length > PROJECT_LIMITS.projectsMax) {
    throw new ValidationError(
      `작품을 합치면 모두 ${existing.length + incoming.length}개가 되어 최대 ${PROJECT_LIMITS.projectsMax}개를 넘어요. 사용하지 않는 작품을 정리한 뒤 다시 시도해 주세요.`,
    );
  }
  const used = new Set(existing.map((project) => project.id));
  const added: ComicProject[] = [];
  for (const source of incoming) {
    const clone = cloneProject(source);
    let id = clone.id;
    while (used.has(id)) id = newId();
    used.add(id);
    added.push({ ...clone, id, updatedAt: now });
  }
  return [...existing, ...added];
}
