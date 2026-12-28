import type { ComicProject } from '../domain/types';
import { ValidationError } from '../domain/news';
import { cloneProject, newId, validateComicProject } from '../domain/project';

export const PROJECT_JSON_FORMAT = 'comic-newsroom';
export const PROJECT_JSON_VERSION = 1;
export const MAX_PROJECT_JSON_BYTES = 1_000_000;

export interface ProjectExportEnvelope {
  format: typeof PROJECT_JSON_FORMAT;
  version: typeof PROJECT_JSON_VERSION;
  exportedAt: string;
  project: ComicProject;
}

export type ProjectImportResult =
  | { ok: true; project: ComicProject }
  | { ok: false; error: string };

function byteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

export function serializeProject(project: ComicProject): string {
  const envelope: ProjectExportEnvelope = {
    format: PROJECT_JSON_FORMAT,
    version: PROJECT_JSON_VERSION,
    exportedAt: new Date().toISOString(),
    project: cloneProject(project),
  };
  return JSON.stringify(envelope, null, 2);
}

/**
 * 프로젝트 JSON 문자열 전체를 검증한다.
 * 형식·버전·1MB 제한·스키마 중 하나라도 어긋나면 전체를 거부한다.
 */
export function parseProjectImport(text: string): ProjectImportResult {
  const bytes = byteLength(text);
  if (bytes > MAX_PROJECT_JSON_BYTES) {
    return {
      ok: false,
      error: `프로젝트 JSON은 1MB(1,000,000바이트) 이하여야 해요. 이 파일은 ${Math.round(bytes / 1024)}KB예요.`,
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
    return { ok: false, error: '프로젝트 JSON의 최상위 형식이 올바르지 않아요.' };
  }
  const root = raw as Record<string, unknown>;
  if (root.format !== PROJECT_JSON_FORMAT) {
    return {
      ok: false,
      error: `만화 신문 편집국 프로젝트 파일이 아니에요. format은 "${PROJECT_JSON_FORMAT}"여야 해요.`,
    };
  }
  if (root.version !== PROJECT_JSON_VERSION) {
    return {
      ok: false,
      error: `지원하지 않는 프로젝트 버전이에요. version은 ${PROJECT_JSON_VERSION}이어야 해요.`,
    };
  }
  if (!('project' in root)) {
    return { ok: false, error: '프로젝트 내용(project)이 없어요.' };
  }

  try {
    const project = validateComicProject(root.project);
    return { ok: true, project };
  } catch (error) {
    const message = error instanceof ValidationError ? error.message : '프로젝트 내용을 확인하지 못했어요.';
    return { ok: false, error: message };
  }
}

/** 가져온 프로젝트에 새 ID와 현재 시각을 부여한다. */
export function prepareImportedProject(
  project: ComicProject,
  now = Date.now(),
  id?: string,
): ComicProject {
  const clone = cloneProject(project);
  return {
    ...clone,
    id: id ?? newId(),
    createdAt: now,
    updatedAt: now,
  };
}

export function projectExportFilename(project: ComicProject): string {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(project.masthead.dateLabel)
    ? project.masthead.dateLabel.replace(/-/g, '')
    : new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `comic-newsroom-project_${date}.json`;
}
