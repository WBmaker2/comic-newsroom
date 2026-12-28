import type { NewsItem, NewsPack } from '../domain/types';
import {
  ValidationError,
  assertNoPersonalInfoFields,
  cleanText,
  codePointLength,
  containsPersonalPattern,
  getBuiltinPack,
  newsItemTexts,
  validateNewsItem,
  validateNewsPack,
} from '../domain/news';
import { newLocalNewsId, prepareImportedPack } from '../export/news-pack';
import { deletePack, getPack, listPacks, putPack } from '../storage/idb';

export const LOCAL_PACK_ID = 'local-pack';
export const LOCAL_PACK_TITLE = '내가 넣은 소식';
export const MAX_CUSTOM_NEWS = 20;

export interface ImportedPackInfo {
  packId: string;
  title: string;
  isExample: boolean;
  items: NewsItem[];
}

export interface NewsCatalog {
  builtin: NewsItem[];
  local: NewsItem[];
  imported: ImportedPackInfo[];
  localPack: NewsPack;
}

export type NewsOrigin = 'builtin' | 'local' | 'imported';

export interface FoundNewsItem {
  item: NewsItem;
  origin: NewsOrigin;
  packTitle: string;
}

export function emptyLocalPack(): NewsPack {
  return {
    version: 1,
    packId: LOCAL_PACK_ID,
    title: LOCAL_PACK_TITLE,
    isExample: false,
    items: [],
  };
}

function isLocalPackId(packId: string): boolean {
  return packId === LOCAL_PACK_ID;
}

/** 저장된 사용자 팩을 읽어 검증한다. 손상된 팩은 건너뛴다. */
export async function loadStoredPacks(): Promise<{
  localPack: NewsPack;
  imported: ImportedPackInfo[];
}> {
  let localPack = emptyLocalPack();
  const imported: ImportedPackInfo[] = [];
  let stored: NewsPack[] = [];
  try {
    stored = await listPacks();
  } catch {
    stored = [];
  }
  for (const rawPack of stored) {
    try {
      const pack = validateNewsPack(rawPack);
      if (isLocalPackId(pack.packId)) {
        localPack = {
          ...pack,
          packId: LOCAL_PACK_ID,
          title: pack.title || LOCAL_PACK_TITLE,
          isExample: false,
        };
      } else {
        imported.push({
          packId: pack.packId,
          title: pack.title,
          isExample: pack.isExample,
          items: pack.items,
        });
      }
    } catch {
      // 손상된 팩은 무시한다. (앱이 멈추지 않도록)
    }
  }
  imported.sort((a, b) => a.title.localeCompare(b.title, 'ko'));
  return { localPack, imported };
}

export async function loadNewsCatalog(): Promise<NewsCatalog> {
  const builtin = getBuiltinPack().items;
  const { localPack, imported } = await loadStoredPacks();
  return { builtin, local: localPack.items, imported, localPack };
}

export async function getLocalPack(): Promise<NewsPack> {
  const pack = await getPack(LOCAL_PACK_ID);
  if (!pack) return emptyLocalPack();
  try {
    const validated = validateNewsPack(pack);
    return {
      ...validated,
      packId: LOCAL_PACK_ID,
      title: validated.title || LOCAL_PACK_TITLE,
      isExample: false,
    };
  } catch {
    return emptyLocalPack();
  }
}

export interface LocalPackMetaPatch {
  title?: string;
  description?: string;
  author?: string;
  createdAt?: string;
}

/** 내 소식 팩의 이름·설명·만든 사람·날짜를 바꾼다. */
export async function updateLocalPackMeta(patch: LocalPackMetaPatch): Promise<NewsPack> {
  const pack = await getLocalPack();
  const next: NewsPack = { ...pack };
  if (patch.title !== undefined) {
    const cleaned = cleanText(patch.title, 61);
    const len = codePointLength(cleaned);
    if (len < 1 || len > 60) {
      throw new ValidationError('소식 팩 이름은 1~60자로 적어 주세요.');
    }
    if (containsPersonalPattern(cleaned)) {
      throw new ValidationError('연락처나 이름은 빼고 적어 주세요. 소식 팩 이름에 개인정보로 보이는 내용은 넣을 수 없어요.');
    }
    next.title = cleaned;
  }
  if (patch.description !== undefined) {
    const cleaned = cleanText(patch.description, 121);
    if (codePointLength(cleaned) > 120) {
      throw new ValidationError('소식 팩 설명은 120자 이하로 적어 주세요.');
    }
    if (containsPersonalPattern(cleaned)) {
      throw new ValidationError('연락처나 이름은 빼고 적어 주세요. 소식 팩 설명에 개인정보로 보이는 내용은 넣을 수 없어요.');
    }
    if (cleaned) next.description = cleaned;
    else delete next.description;
  }
  if (patch.author !== undefined) {
    const cleaned = cleanText(patch.author, 31);
    if (codePointLength(cleaned) > 30) {
      throw new ValidationError('만든 사람은 30자 이하로 적어 주세요.');
    }
    if (containsPersonalPattern(cleaned)) {
      throw new ValidationError('연락처나 이름은 빼고 적어 주세요. 만든 사람에 개인정보로 보이는 내용은 넣을 수 없어요.');
    }
    if (cleaned) next.author = cleaned;
    else delete next.author;
  }
  if (patch.createdAt !== undefined) {
    const value = patch.createdAt.trim();
    if (value && !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      throw new ValidationError('만든 날짜는 YYYY-MM-DD 형식으로 적어 주세요.');
    }
    if (value && Number.isNaN(new Date(`${value}T00:00:00`).getTime())) {
      throw new ValidationError('만든 날짜가 올바르지 않아요.');
    }
    if (value) next.createdAt = value;
    else delete next.createdAt;
  }
  await putPack(next);
  return next;
}

/** 교사가 만든 내 소식 팩의 이름을 바꾼다. */
export async function renameLocalPack(rawTitle: string): Promise<NewsPack> {
  return updateLocalPackMeta({ title: rawTitle });
}

export async function findNewsItem(id: string): Promise<FoundNewsItem | null> {
  const builtin = getBuiltinPack().items.find((item) => item.id === id);
  if (builtin) {
    return { item: builtin, origin: 'builtin', packTitle: getBuiltinPack().title };
  }
  const { localPack, imported } = await loadStoredPacks();
  const local = localPack.items.find((item) => item.id === id);
  if (local) return { item: local, origin: 'local', packTitle: localPack.title };
  for (const pack of imported) {
    const found = pack.items.find((item) => item.id === id);
    if (found) return { item: found, origin: 'imported', packTitle: pack.title };
  }
  return null;
}

/** 내 소식 저장. 길이·예시 여부·개인정보 패턴·20개 상한을 모두 확인한다. */
export async function saveCustomNews(raw: NewsItem): Promise<NewsItem> {
  const item = validateNewsItem(raw);
  assertNoPersonalInfoFields(newsItemTexts(item));
  const localPack = await getLocalPack();
  if (localPack.items.length >= MAX_CUSTOM_NEWS) {
    throw new ValidationError(
      `내 소식은 최대 ${MAX_CUSTOM_NEWS}개까지 저장할 수 있어요. 사용하지 않는 소식을 먼저 지워 주세요.`,
    );
  }
  const builtin = getBuiltinPack().items;
  if (builtin.some((b) => b.id === item.id) || localPack.items.some((b) => b.id === item.id)) {
    throw new ValidationError('같은 ID의 소식이 이미 있어요. 다시 시도해 주세요.');
  }
  const next: NewsPack = { ...localPack, items: [...localPack.items, item] };
  await putPack(next);
  return item;
}

/** 기존 내 소식을 같은 ID로 수정한다. */
export async function updateCustomNews(raw: NewsItem): Promise<NewsItem> {
  const item = validateNewsItem(raw);
  assertNoPersonalInfoFields(newsItemTexts(item));
  const localPack = await getLocalPack();
  if (!localPack.items.some((existing) => existing.id === item.id)) {
    throw new ValidationError('수정할 내 소식을 찾지 못했어요.');
  }
  const items = localPack.items.map((existing) => (existing.id === item.id ? item : existing));
  await putPack({ ...localPack, items });
  return item;
}

/** 내 소식을 복제해 새 ID로 저장한다. 저장 한도를 넘으면 ValidationError. */
export async function duplicateCustomNews(id: string): Promise<NewsItem> {
  const localPack = await getLocalPack();
  const source = localPack.items.find((item) => item.id === id);
  if (!source) throw new ValidationError('복제할 내 소식을 찾지 못했어요.');
  if (localPack.items.length >= MAX_CUSTOM_NEWS) {
    throw new ValidationError(`내 소식은 최대 ${MAX_CUSTOM_NEWS}개까지 저장할 수 있어요.`);
  }
  const title = cleanText(`${source.title} 복사`, 41);
  const raw: NewsItem = {
    ...JSON.parse(JSON.stringify(source)),
    id: newLocalNewsId(),
    title: cleanText(title, 40),
  };
  return saveCustomNews(raw);
}

/**
 * 내 소식 팩 JSON을 내 소식에 반영한다.
 * merge: 기존 소식을 유지하고 겹치는 ID는 새 ID로 바꿔 합친다(중복 제목은 건너뜀).
 * replace: 기존 내 소식을 팩 내용으로 바꾼다.
 */
export async function importLocalPack(
  rawPack: NewsPack,
  mode: 'merge' | 'replace',
): Promise<{ pack: NewsPack; added: number; skipped: number }> {
  const incoming = validateNewsPack(rawPack, { maxItems: MAX_CUSTOM_NEWS });
  for (const item of incoming.items) {
    assertNoPersonalInfoFields(newsItemTexts(item));
  }
  const current = await getLocalPack();
  const builtinIds = new Set(getBuiltinPack().items.map((item) => item.id));
  const existingIds = new Set(mode === 'merge' ? current.items.map((item) => item.id) : []);
  const existingTitles = new Set(mode === 'merge' ? current.items.map((item) => item.title) : []);
  const prepared: NewsItem[] = [];
  let skipped = 0;
  for (const item of incoming.items) {
    if (existingTitles.has(item.title)) {
      skipped += 1;
      continue;
    }
    let id = item.id;
    if (builtinIds.has(id) || existingIds.has(id) || prepared.some((p) => p.id === id)) {
      id = newLocalNewsId();
    }
    existingIds.add(id);
    existingTitles.add(item.title);
    prepared.push({ ...item, id });
  }
  if (mode === 'merge') {
    const merged = [...current.items, ...prepared];
    if (merged.length > MAX_CUSTOM_NEWS) {
      throw new ValidationError(
        `합치면 내 소식이 ${merged.length}개가 되어 최대 ${MAX_CUSTOM_NEWS}개를 넘어요. 기존 소식을 정리하거나 ‘바꾸기’를 골라 주세요.`,
      );
    }
    const next: NewsPack = {
      ...current,
      items: merged,
      ...(current.description || incoming.description
        ? { description: current.description ?? incoming.description }
        : {}),
      ...(current.author || incoming.author ? { author: current.author ?? incoming.author } : {}),
    };
    await putPack(next);
    return { pack: next, added: prepared.length, skipped };
  }
  const next: NewsPack = {
    version: 1,
    packId: LOCAL_PACK_ID,
    title: incoming.title || LOCAL_PACK_TITLE,
    isExample: false,
    items: prepared,
    ...(incoming.description ? { description: incoming.description } : {}),
    ...(incoming.author ? { author: incoming.author } : {}),
    ...(incoming.createdAt ? { createdAt: incoming.createdAt } : {}),
  };
  await putPack(next);
  return { pack: next, added: prepared.length, skipped };
}

export async function deleteCustomNews(id: string): Promise<void> {
  const localPack = await getLocalPack();
  const items = localPack.items.filter((item) => item.id !== id);
  if (!items.length) {
    await deletePack(LOCAL_PACK_ID);
    return;
  }
  await putPack({ ...localPack, items });
}

/** 가져온 뉴스 팩을 새 ID로 저장한다. */
export async function saveImportedPack(rawPack: NewsPack): Promise<NewsPack> {
  const validated = validateNewsPack(rawPack, { maxItems: 30 });
  for (const item of validated.items) {
    assertNoPersonalInfoFields(newsItemTexts(item));
  }
  const pack = prepareImportedPack(validated);
  await putPack(pack);
  return pack;
}

export async function deleteImportedPack(packId: string): Promise<void> {
  if (isLocalPackId(packId)) return;
  await deletePack(packId);
}

export async function hasAnyNews(id: string): Promise<boolean> {
  return (await findNewsItem(id)) !== null;
}

/** 저장된 모든 소식을 홈 목록 순서(내장 → 내 소식 → 가져온 팩)로 펼친다. */
export function flattenCatalog(catalog: NewsCatalog): Array<{
  item: NewsItem;
  origin: NewsOrigin;
  packTitle?: string;
}> {
  const rows: Array<{ item: NewsItem; origin: NewsOrigin; packTitle?: string }> = [];
  for (const item of catalog.builtin) rows.push({ item, origin: 'builtin' });
  for (const item of catalog.local) rows.push({ item, origin: 'local', packTitle: catalog.localPack.title });
  for (const pack of catalog.imported) {
    for (const item of pack.items) rows.push({ item, origin: 'imported', packTitle: pack.title });
  }
  return rows;
}
