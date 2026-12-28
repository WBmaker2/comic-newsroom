import type { CheckAnswer, NewsCategory, NewsItem, NewsPack } from './types';
import { CATEGORY_ORDER } from './labels';
import exampleNewsRaw from '../data/example-news.json';

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

export const NEWS_LIMITS = {
  title: { min: 4, max: 40 },
  summary: { min: 10, max: 60, lines: 3 },
  sourceLabel: { min: 1, max: 30 },
  statement: { min: 4, max: 70 },
  explanation: { min: 10, max: 180, sentencesMin: 2, sentencesMax: 3 },
  packTitle: { min: 1, max: 60 },
  packItemsMax: 30,
  builtinItems: 12,
} as const;

const PERSONAL_PATTERN = /@|01[0-9]-?\d{3,4}-?\d{4}|\d{6}-?[1-4]\d{6}/;
const ID_PATTERN = /^[A-Za-z0-9._:-]+$/;

export function cleanText(input: string, maxLen = 10000): string {
  const normalized = input
    .normalize('NFC')
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ')
    .replace(/[ \u00a0\t]{2,}/g, ' ')
    .trim();
  return Array.from(normalized).slice(0, maxLen).join('');
}

export function sanitizeMultiline(input: string, maxLen = 1000): string {
  const normalized = input
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g, ' ')
    .replace(/[ \u00a0\t]{2,}/g, ' ')
    .replace(/[ \u00a0\t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return Array.from(normalized).slice(0, maxLen).join('');
}

export function codePointLength(text: string): number {
  return Array.from(text).length;
}

export function countSentences(text: string): number {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return 0;
  const matches = normalized.match(/[^.!?。！？]+[.!?。！？]+|[^.!?。！？]+$/g);
  const count = (matches ?? []).map((s) => s.trim()).filter(Boolean).length;
  return count;
}

/** 이메일·휴대전화·주민등록번호 형태를 감지한다. 일반 날짜/숫자는 통과. */
export function containsPersonalPattern(text: string): boolean {
  return PERSONAL_PATTERN.test(text);
}

export function newsItemTexts(item: NewsItem): string[] {
  return [
    item.title,
    ...item.summary,
    item.sourceLabel,
    item.check.statement,
    item.check.explanation,
  ];
}

export function assertNoPersonalInfoFields(texts: string[]): void {
  if (texts.some((text) => containsPersonalPattern(text))) {
    throw new ValidationError(
      '연락처나 이름은 빼고 적어 주세요. 이메일·전화번호처럼 개인정보로 보이는 내용은 저장할 수 없어요.',
    );
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function fail(message: string): never {
  throw new ValidationError(message);
}

function readText(
  raw: unknown,
  label: string,
  min: number,
  max: number,
): string {
  if (typeof raw !== 'string') fail(`${label}이(가) 비어 있어요.`);
  const cleaned = cleanText(raw, max + 1);
  const len = codePointLength(cleaned);
  if (len === 0) fail(`${label}을(를) 적어 주세요.`);
  if (len < min || len > max) {
    fail(`${label}은(는) ${min}~${max}자로 적어 주세요. (지금 ${len}자)`);
  }
  return cleaned;
}

function readId(raw: unknown, label: string): string {
  if (typeof raw !== 'string') fail(`${label}가 없어요.`);
  const id = raw.trim();
  if (!id || id.length > 60 || !ID_PATTERN.test(id)) {
    fail(`${label}는 1~60자의 영문·숫자·.-_: 조합이어야 해요.`);
  }
  return id;
}

export function isNewsCategory(value: unknown): value is NewsCategory {
  return typeof value === 'string' && (CATEGORY_ORDER as string[]).includes(value);
}

export interface ValidateNewsItemOptions {
  isBuiltin?: boolean;
}

export function validateNewsItem(
  raw: unknown,
  opts: ValidateNewsItemOptions = {},
  index = 0,
): NewsItem {
  if (!isRecord(raw)) fail(`${index + 1}번째 소식이 올바른 형식이 아니에요.`);

  const id = readId(raw.id, '소식 ID');
  if (!isNewsCategory(raw.category)) {
    fail(`소식 "${id}"의 분야가 올바르지 않아요.`);
  }

  const title = readText(
    raw.title,
    `소식 "${id}"의 제목`,
    NEWS_LIMITS.title.min,
    NEWS_LIMITS.title.max,
  );

  if (!Array.isArray(raw.summary) || raw.summary.length !== 3) {
    fail(`소식 "${id}"의 요약은 정확히 3줄이어야 해요.`);
  }
  const summary = raw.summary.map((line, lineIndex) =>
    readText(
      line,
      `소식 "${id}"의 요약 ${lineIndex + 1}줄`,
      NEWS_LIMITS.summary.min,
      NEWS_LIMITS.summary.max,
    ),
  ) as [string, string, string];

  const sourceLabel = readText(
    raw.sourceLabel,
    `소식 "${id}"의 출처`,
    NEWS_LIMITS.sourceLabel.min,
    NEWS_LIMITS.sourceLabel.max,
  );

  if (typeof raw.isExample !== 'boolean') {
    fail(`소식 "${id}"의 예시 여부가 올바르지 않아요.`);
  }
  if (opts.isBuiltin && raw.isExample !== true) {
    fail(`내장 예시 팩의 소식 "${id}"은(는) 예시 소식이어야 해요.`);
  }

  if (!isRecord(raw.check)) fail(`소식 "${id}"의 확인 퀴즈가 없어요.`);
  const statement = readText(
    raw.check.statement,
    `소식 "${id}"의 확인 문장`,
    NEWS_LIMITS.statement.min,
    NEWS_LIMITS.statement.max,
  );
  const answer = raw.check.answer;
  if (answer !== 'fact' && answer !== 'opinion') {
    fail(`소식 "${id}"의 확인 퀴즈 정답은 fact 또는 opinion이어야 해요.`);
  }
  const explanation = readText(
    raw.check.explanation,
    `소식 "${id}"의 퀴즈 해설`,
    NEWS_LIMITS.explanation.min,
    NEWS_LIMITS.explanation.max,
  );
  const sentences = countSentences(explanation);
  if (
    sentences < NEWS_LIMITS.explanation.sentencesMin ||
    sentences > NEWS_LIMITS.explanation.sentencesMax
  ) {
    fail(`소식 "${id}"의 퀴즈 해설은 2~3문장으로 적어 주세요.`);
  }

  return {
    id,
    category: raw.category,
    title,
    summary,
    sourceLabel,
    isExample: raw.isExample,
    check: {
      statement,
      answer: answer as CheckAnswer,
      explanation,
    },
  };
}

export interface ValidateNewsPackOptions {
  isBuiltin?: boolean;
  maxItems?: number;
}

export function validateNewsPack(
  raw: unknown,
  opts: ValidateNewsPackOptions = {},
): NewsPack {
  if (!isRecord(raw)) fail('뉴스 팩이 올바른 형식이 아니에요.');
  if (raw.version !== 1) fail('뉴스 팩 버전은 1이어야 해요.');
  const packId = readId(raw.packId, '팩 ID');
  const title = readText(
    raw.title,
    '뉴스 팩 제목',
    NEWS_LIMITS.packTitle.min,
    NEWS_LIMITS.packTitle.max,
  );
  if (typeof raw.isExample !== 'boolean') {
    fail('뉴스 팩의 예시 여부가 올바르지 않아요.');
  }
  if (opts.isBuiltin && raw.isExample !== true) {
    fail('내장 예시 팩은 예시 팩이어야 해요.');
  }
  const maxItems = opts.maxItems ?? NEWS_LIMITS.packItemsMax;
  if (!Array.isArray(raw.items) || raw.items.length === 0) {
    fail('뉴스 팩에는 소식이 하나 이상 있어야 해요.');
  }
  if (raw.items.length > maxItems) {
    fail(`뉴스 팩에는 소식을 ${maxItems}개까지 넣을 수 있어요.`);
  }

  const seen = new Set<string>();
  const items = raw.items.map((item, index) => {
    const validated = validateNewsItem(item, opts, index);
    if (seen.has(validated.id)) {
      fail(`소식 ID가 중복되었어요: ${validated.id}`);
    }
    seen.add(validated.id);
    if (raw.isExample && !validated.isExample) {
      fail(`예시 팩에는 예시 소식만 넣을 수 있어요: ${validated.id}`);
    }
    return validated;
  });

  return {
    version: 1,
    packId,
    title,
    isExample: raw.isExample,
    items,
  };
}

let builtinPackCache: NewsPack | null = null;

export function getBuiltinPack(): NewsPack {
  if (!builtinPackCache) {
    builtinPackCache = validateNewsPack(exampleNewsRaw, { isBuiltin: true });
  }
  return builtinPackCache;
}

/** 날짜 문자열(YYYY-MM-DD)을 안정적인 32비트 해시로 바꾼다. */
export function hashDate(date: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < date.length; i += 1) {
    hash ^= date.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function pickDailyNews<T>(items: T[], date: string): T {
  if (!items.length) throw new Error('오늘의 소식을 고를 소식이 없어요.');
  return items[hashDate(date) % items.length];
}

export function formatLocalDateLabel(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatMastheadDate(dateLabel: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(dateLabel)
    ? dateLabel.replace(/-/g, '.')
    : dateLabel;
}

export function formatKoreanDate(dateLabel: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateLabel);
  if (!match) return dateLabel;
  return `${Number(match[2])}월 ${Number(match[3])}일`;
}
