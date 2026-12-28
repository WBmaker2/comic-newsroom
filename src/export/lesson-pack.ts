import type { NewsPack, TemplateId } from '../domain/types';
import {
  ValidationError,
  assertNoPersonalInfoFields,
  cleanText,
  codePointLength,
  containsPersonalPattern,
  newsItemTexts,
  validateNewsPack,
} from '../domain/news';
import { MAX_CUSTOM_NEWS } from '../app/data';
import { isTemplateId } from '../domain/templates';

export const LESSON_PACK_FORMAT = 'comic-newsroom-lesson';
export const LESSON_PACK_VERSION = 1;
export const MAX_LESSON_PACK_BYTES = 1_000_000;

export interface LessonPackFile {
  format: typeof LESSON_PACK_FORMAT;
  version: typeof LESSON_PACK_VERSION;
  exportedAt: string;
  title: string;
  newsPack: NewsPack | null;
  defaultTemplate: TemplateId;
  bannerTitle: string;
  rubric: string[];
}

export type LessonPackImportResult =
  | { ok: true; lesson: LessonPackFile }
  | { ok: false; error: string };

export interface LessonPackInput {
  title: string;
  newsPack: NewsPack | null;
  defaultTemplate: TemplateId;
  bannerTitle: string;
  rubric: string[];
}

function cleanBannerTitle(raw: string): string {
  const cleaned = cleanText(raw, 21);
  if (codePointLength(cleaned) < 1 || codePointLength(cleaned) > 20) {
    throw new ValidationError('현수막 제목은 1~20자로 적어 주세요.');
  }
  if (containsPersonalPattern(cleaned)) {
    throw new ValidationError('현수막 제목에 연락처나 이름처럼 개인정보로 보이는 내용은 넣을 수 없어요.');
  }
  return cleaned;
}

function cleanRubric(raw: string[]): string[] {
  const lines = raw.map((line) => cleanText(line, 81)).filter((line) => line.length > 0);
  if (lines.length < 1 || lines.length > 6) {
    throw new ValidationError('평가 기준은 1~6줄로 적어 주세요.');
  }
  for (const line of lines) {
    if (codePointLength(line) < 2 || codePointLength(line) > 80) {
      throw new ValidationError('평가 기준은 한 줄에 2~80자로 적어 주세요.');
    }
    if (containsPersonalPattern(line)) {
      throw new ValidationError('평가 기준에 개인정보로 보이는 내용은 넣을 수 없어요.');
    }
  }
  return lines;
}

function cleanLessonTitle(raw: string): string {
  const cleaned = cleanText(raw, 61);
  if (codePointLength(cleaned) < 1 || codePointLength(cleaned) > 60) {
    throw new ValidationError('수업 팩 제목은 1~60자로 적어 주세요.');
  }
  if (containsPersonalPattern(cleaned)) {
    throw new ValidationError('수업 팩 제목에 개인정보로 보이는 내용은 넣을 수 없어요.');
  }
  return cleaned;
}

export function buildLessonPack(input: LessonPackInput, now = new Date()): LessonPackFile {
  const title = cleanLessonTitle(input.title);
  if (!isTemplateId(input.defaultTemplate)) {
    throw new ValidationError('기본 템플릿이 올바르지 않아요.');
  }
  const bannerTitle = cleanBannerTitle(input.bannerTitle);
  const rubric = cleanRubric(input.rubric);
  let newsPack: NewsPack | null = null;
  if (input.newsPack && input.newsPack.items.length > 0) {
    newsPack = validateNewsPack(input.newsPack, { maxItems: MAX_CUSTOM_NEWS });
    for (const item of newsPack.items) assertNoPersonalInfoFields(newsItemTexts(item));
  }
  return {
    format: LESSON_PACK_FORMAT,
    version: LESSON_PACK_VERSION,
    exportedAt: now.toISOString(),
    title,
    newsPack,
    defaultTemplate: input.defaultTemplate,
    bannerTitle,
    rubric,
  };
}

export function serializeLessonPack(lesson: LessonPackFile): string {
  return JSON.stringify(lesson, null, 2);
}

export function parseLessonPackImport(text: string): LessonPackImportResult {
  const bytes = new TextEncoder().encode(text).length;
  if (bytes > MAX_LESSON_PACK_BYTES) {
    return {
      ok: false,
      error: `수업 팩 파일은 1MB(1,000,000바이트) 이하여야 해요. 이 파일은 ${Math.round(bytes / 1024)}KB예요.`,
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
    return { ok: false, error: '수업 팩 파일의 최상위 형식이 올바르지 않아요.' };
  }
  const root = raw as Record<string, unknown>;
  if (root.format !== LESSON_PACK_FORMAT) {
    return { ok: false, error: '만화 신문 편집국의 수업 팩 파일이 아니에요.' };
  }
  if (root.version !== LESSON_PACK_VERSION) {
    return { ok: false, error: `지원하지 않는 수업 팩 버전이에요. version은 ${LESSON_PACK_VERSION}이어야 해요.` };
  }
  try {
    const title = cleanLessonTitle(typeof root.title === 'string' ? root.title : '');
    if (!isTemplateId(root.defaultTemplate)) {
      throw new ValidationError('수업 팩의 기본 템플릿이 올바르지 않아요.');
    }
    const bannerTitle = cleanBannerTitle(typeof root.bannerTitle === 'string' ? root.bannerTitle : '');
    if (!Array.isArray(root.rubric) || root.rubric.some((line) => typeof line !== 'string')) {
      throw new ValidationError('수업 팩의 평가 기준이 올바르지 않아요.');
    }
    const rubric = cleanRubric(root.rubric as string[]);
    let newsPack: NewsPack | null = null;
    if (root.newsPack !== null && root.newsPack !== undefined) {
      newsPack = validateNewsPack(root.newsPack, { maxItems: MAX_CUSTOM_NEWS });
      for (const item of newsPack.items) assertNoPersonalInfoFields(newsItemTexts(item));
    }
    return {
      ok: true,
      lesson: {
        format: LESSON_PACK_FORMAT,
        version: LESSON_PACK_VERSION,
        exportedAt: typeof root.exportedAt === 'string' ? root.exportedAt : new Date().toISOString(),
        title,
        newsPack,
        defaultTemplate: root.defaultTemplate,
        bannerTitle,
        rubric,
      },
    };
  } catch (error) {
    const message =
      error instanceof ValidationError
        ? error.message
        : error instanceof Error
          ? error.message
          : '수업 팩을 확인하지 못했어요.';
    return { ok: false, error: message };
  }
}
