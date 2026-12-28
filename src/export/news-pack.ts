import type { NewsItem, NewsPack } from '../domain/types';
import {
  NEWS_LIMITS,
  ValidationError,
  assertNoPersonalInfoFields,
  cleanText,
  containsPersonalPattern,
  newsItemTexts,
  validateNewsPack,
} from '../domain/news';
import { newId } from '../domain/elements';

export const MAX_NEWS_PACK_JSON_BYTES = 1_000_000;

export type NewsPackImportResult =
  | { ok: true; pack: NewsPack }
  | { ok: false; error: string };

function byteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

export function serializeNewsPack(pack: NewsPack): string {
  const validated = validateNewsPack(pack);
  return JSON.stringify(validated, null, 2);
}

/**
 * 교사가 만든 뉴스 팩 JSON을 검증한다.
 * 최대 30개, 스키마, 모든 카드의 예시 여부 또는 출처, 개인정보 패턴을 확인한다.
 */
export function parseNewsPackImport(text: string): NewsPackImportResult {
  const bytes = byteLength(text);
  if (bytes > MAX_NEWS_PACK_JSON_BYTES) {
    return {
      ok: false,
      error: `뉴스 팩 JSON은 1MB(1,000,000바이트) 이하여야 해요. 이 파일은 ${Math.round(bytes / 1024)}KB예요.`,
    };
  }
  if (!text.trim()) return { ok: false, error: '파일이 비어 있어요.' };

  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'JSON 형식이 올바르지 않아요. 파일이 손상되지 않았는지 확인해 주세요.' };
  }

  try {
    const pack = validateNewsPack(raw, { maxItems: NEWS_LIMITS.packItemsMax });
    if (containsPersonalPattern(pack.title)) {
      return {
        ok: false,
        error: '뉴스 팩 제목에 연락처나 이메일처럼 개인정보로 보이는 내용이 있어요.',
      };
    }
    for (const item of pack.items) {
      if (!item.isExample && !item.sourceLabel.trim()) {
        return { ok: false, error: `소식 "${item.title}"에 출처가 없어요.` };
      }
      assertNoPersonalInfoFields(newsItemTexts(item));
    }
    return { ok: true, pack };
  } catch (error) {
    const message =
      error instanceof ValidationError
        ? error.message
        : error instanceof Error
          ? error.message
          : '뉴스 팩을 확인하지 못했어요.';
    return { ok: false, error: message };
  }
}

function compactToken(): string {
  return newId().replace(/[^A-Za-z0-9]/g, '').slice(0, 10) || Math.random().toString(36).slice(2, 10);
}

/** 가져온 팩의 팩 ID·소식 ID를 겹치지 않게 새로 발급한다. */
export function prepareImportedPack(pack: NewsPack, token = compactToken()): NewsPack {
  const items: NewsItem[] = pack.items.map((item, index) => ({
    ...item,
    id: `imp-${token}-${index + 1}`,
  }));
  return {
    version: 1,
    packId: `imported-${token}`,
    title: cleanText(pack.title, NEWS_LIMITS.packTitle.max),
    isExample: pack.isExample,
    items,
    ...(pack.description ? { description: pack.description } : {}),
    ...(pack.author ? { author: pack.author } : {}),
    ...(pack.createdAt ? { createdAt: pack.createdAt } : {}),
  };
}

export function newLocalNewsId(): string {
  return `local-${newId()}`;
}
