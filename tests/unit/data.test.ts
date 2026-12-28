import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import {
  MAX_CUSTOM_NEWS,
  deleteCustomNews,
  deleteImportedPack,
  findNewsItem,
  getLocalPack,
  loadNewsCatalog,
  saveCustomNews,
  saveImportedPack,
} from '../../src/app/data';
import { closeDb, configureIdb, deletePack, putPack } from '../../src/storage/idb';
import { getBuiltinPack } from '../../src/domain/news';
import { prepareImportedPack } from '../../src/export/news-pack';
import type { NewsItem, NewsPack } from '../../src/domain/types';

function customItem(id: string, title = '우리 반 텃밭에 새싹이 났어요'): NewsItem {
  const base = getBuiltinPack().items[0];
  return {
    ...base,
    id,
    title,
    summary: [
      '지난주에 심은 상추 씨앗에서 작은 새싹이 돋아났어요.',
      '매일 아침 물을 주고 잎의 크기를 자로 쟀어요.',
      '텃밭을 가꾸는 일은 정말 보람찬 활동이에요.',
    ],
    sourceLabel: '교내 예시 자료',
    isExample: true,
    check: {
      statement: '텃밭을 가꾸는 일은 정말 보람찬 활동이에요.',
      answer: 'opinion',
      explanation:
        '의견이에요. 보람찬 활동이라는 말은 사람마다 다르게 느끼는 가치 판단이에요. 새싹이 났다는 사실과 잎 크기를 쟀다는 기록은 누구나 확인할 수 있어요.',
    },
  };
}

describe('뉴스 데이터 서비스', () => {
  beforeEach(async () => {
    await closeDb();
    configureIdb(new IDBFactory());
  });

  afterEach(async () => {
    await closeDb();
    configureIdb(null);
  });

  it('내 소식을 저장하면 내 소식 팩에 들어가고 ID로 찾을 수 있다', async () => {
    const saved = await saveCustomNews(customItem('local-test-1'));
    expect(saved.title).toContain('텃밭');
    const catalog = await loadNewsCatalog();
    expect(catalog.builtin).toHaveLength(14);
    expect(catalog.local).toHaveLength(1);
    expect(catalog.local[0].id).toBe('local-test-1');

    const found = await findNewsItem('local-test-1');
    expect(found?.origin).toBe('local');
    expect(found?.packTitle).toBe('내가 넣은 소식');

    const builtin = await findNewsItem('example-01');
    expect(builtin?.origin).toBe('builtin');
    expect(await findNewsItem('missing')).toBeNull();

    await deleteCustomNews('local-test-1');
    expect((await loadNewsCatalog()).local).toHaveLength(0);
    expect(await getLocalPack().then((p) => p.items.length)).toBe(0);
    expect(await getLocalPack()).toMatchObject({ packId: 'local-pack', items: [] });
  });

  it('개인정보 패턴이 들어간 내 소식은 저장하지 않는다', async () => {
    const item = customItem('local-test-2', '문의는 student@example.com으로');
    await expect(saveCustomNews(item)).rejects.toThrow(/연락처|개인정보/);
    expect((await loadNewsCatalog()).local).toHaveLength(0);

    const phone = customItem('local-test-3');
    phone.summary[0] = '문의 전화는 010-1234-5678이에요.';
    await expect(saveCustomNews(phone)).rejects.toThrow(/연락처|개인정보/);
  });

  it(`내 소식은 최대 ${MAX_CUSTOM_NEWS}개까지 저장한다`, async () => {
    for (let i = 0; i < MAX_CUSTOM_NEWS; i += 1) {
      await saveCustomNews(customItem(`local-limit-${i}`, `텃밭 소식 ${i + 1}번이에요`));
    }
    await expect(saveCustomNews(customItem('local-over', '스물한 번째 텃밭 소식이에요'))).rejects.toThrow(
      /최대 20개/,
    );
    expect((await loadNewsCatalog()).local).toHaveLength(MAX_CUSTOM_NEWS);
  });

  it('가져온 팩은 새 ID로 저장되고 삭제할 수 있다', async () => {
    const pack: NewsPack = {
      version: 1,
      packId: 'teacher-pack',
      title: '우리 반 소식 팩',
      isExample: true,
      items: [customItem('class-01', '교실 화분에 물을 줬어요')],
    };
    const saved = await saveImportedPack(pack);
    expect(saved.packId).toMatch(/^imported-/);
    expect(saved.items[0].id).toMatch(/^imp-/);
    expect(saved.items[0].id).not.toBe('class-01');

    const catalog = await loadNewsCatalog();
    expect(catalog.imported).toHaveLength(1);
    expect(catalog.imported[0].title).toBe('우리 반 소식 팩');
    const found = await findNewsItem(saved.items[0].id);
    expect(found?.origin).toBe('imported');

    await deleteImportedPack(saved.packId);
    expect((await loadNewsCatalog()).imported).toHaveLength(0);
  });

  it('손상된 팩이 저장되어 있으면 목록에서 건너뛴다', async () => {
    await putPack({
      version: 1,
      packId: 'broken-pack',
      title: '깨진 팩',
      isExample: false,
      items: [],
    } as unknown as NewsPack);
    const catalog = await loadNewsCatalog();
    expect(catalog.builtin).toHaveLength(14);
    expect(catalog.imported).toHaveLength(0);
    expect(catalog.local).toHaveLength(0);
    await deletePack('broken-pack');
  });

  it('내보내기용으로 준비한 팩은 원본과 다른 ID를 쓴다', () => {
    const pack: NewsPack = {
      version: 1,
      packId: 'local-pack',
      title: '내가 넣은 소식',
      isExample: false,
      items: [customItem('local-a'), customItem('local-b', '두 번째 텃밭 소식이에요')],
    };
    const prepared = prepareImportedPack(pack, 'token1');
    expect(prepared.packId).toBe('imported-token1');
    expect(prepared.items.map((item) => item.id)).toEqual(['imp-token1-1', 'imp-token1-2']);
    expect(prepared.isExample).toBe(false);
  });
});
