import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import {
  clearAllData,
  closeDb,
  configureIdb,
  deletePack,
  deleteProject,
  getPack,
  getProject,
  listPacks,
  listProjects,
  putPack,
  putProject,
} from '../../src/storage/idb';
import {
  DEFAULT_SETTINGS,
  SETTINGS_KEY,
  loadSettings,
  sanitizeSettings,
  saveSettings,
} from '../../src/storage/local';
import { createProject, oldestProjectToEvict, sortProjectsByUpdatedAt } from '../../src/domain/project';
import { getBuiltinPack, validateNewsPack } from '../../src/domain/news';
import type { NewsPack } from '../../src/domain/types';

function makeProject(index: number, updatedAt = 1000 + index) {
  const project = createProject(getBuiltinPack().items[index % 12], 'four-grid', false, {
    id: `project-${index}`,
    now: updatedAt,
    dateLabel: '2026-12-28',
  });
  project.updatedAt = updatedAt;
  return project;
}

describe('IndexedDB 저장소', () => {
  beforeEach(async () => {
    await closeDb();
    configureIdb(new IDBFactory());
  });

  afterEach(async () => {
    await closeDb();
    configureIdb(null);
  });

  it('프로젝트를 저장하고 ID로 읽고 삭제한다', async () => {
    const project = makeProject(1);
    project.title = '급식실 4컷 만화';
    await putProject(project);
    const loaded = await getProject(project.id);
    expect(loaded?.title).toBe('급식실 4컷 만화');
    expect(loaded?.panels).toHaveLength(4);

    await putProject({ ...project, updatedAt: 5000, title: '고친 제목' });
    expect((await getProject(project.id))?.title).toBe('고친 제목');

    await deleteProject(project.id);
    expect(await getProject(project.id)).toBeUndefined();
    expect(await listProjects()).toEqual([]);
  });

  it('최근 수정 순으로 정렬하고 10개 상한에서 가장 오래된 작품을 고른다', async () => {
    for (let i = 0; i < 9; i += 1) await putProject(makeProject(i, 1000 + i * 10));
    const nine = await listProjects();
    expect(oldestProjectToEvict(nine)).toBeNull();

    await putProject(makeProject(9, 2000));
    const ten = await listProjects();
    const oldest = oldestProjectToEvict(ten);
    expect(oldest?.id).toBe('project-0');
    expect(sortProjectsByUpdatedAt(ten)[0].id).toBe('project-9');

    // 상한을 넘겨 저장된 경우에도 가장 오래된 항목만 고른다
    await putProject(makeProject(10, 1500));
    const eleven = await listProjects();
    expect(oldestProjectToEvict(eleven)?.id).toBe('project-0');
  });

  it('뉴스 팩을 저장·검증·삭제한다', async () => {
    const pack: NewsPack = {
      version: 1,
      packId: 'local-pack',
      title: '내가 넣은 소식',
      isExample: false,
      items: [
        {
          ...getBuiltinPack().items[0],
          id: 'local-1',
          isExample: true,
          sourceLabel: '교내 예시 자료',
        },
      ],
    };
    await putPack(pack);
    const loaded = await getPack('local-pack');
    expect(loaded?.items).toHaveLength(1);
    expect(() => validateNewsPack(loaded)).not.toThrow();
    await putPack({ ...pack, title: '바뀐 팩' });
    expect((await listPacks())).toHaveLength(1);
    expect((await getPack('local-pack'))?.title).toBe('바뀐 팩');
    await deletePack('local-pack');
    expect(await listPacks()).toEqual([]);
  });

  it('전체 삭제는 프로젝트와 뉴스 팩을 모두 비운다', async () => {
    await putProject(makeProject(0));
    await putPack({
      version: 1,
      packId: 'p1',
      title: '팩',
      isExample: true,
      items: [getBuiltinPack().items[0]],
    });
    await clearAllData();
    expect(await listProjects()).toEqual([]);
    expect(await listPacks()).toEqual([]);
  });
});

class MemoryStorage {
  private map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  clear(): void {
    this.map.clear();
  }
  getItem(key: string): string | null {
    return this.map.has(key) ? (this.map.get(key) as string) : null;
  }
  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
}

describe('설정 저장소(localStorage)', () => {
  it('기본값을 돌려주고 저장한 값을 읽는다', () => {
    const storage = new MemoryStorage() as unknown as Storage;
    expect(loadSettings(storage)).toEqual(DEFAULT_SETTINGS);
    saveSettings(
      { ...DEFAULT_SETTINGS, fontSize: 'large', reducedMotion: true, lastProjectId: 'p1', highContrast: true },
      storage,
    );
    expect(storage.getItem(SETTINGS_KEY)).toContain('"fontSize":"large"');
    expect(loadSettings(storage)).toEqual({
      ...DEFAULT_SETTINGS,
      fontSize: 'large',
      reducedMotion: true,
      lastProjectId: 'p1',
      highContrast: true,
    });
  });

  it('손상된 값과 알 수 없는 글자 크기를 안전한 기본값으로 바꾼다', () => {
    const storage = new MemoryStorage() as unknown as Storage;
    storage.setItem(SETTINGS_KEY, '{broken');
    expect(loadSettings(storage)).toEqual(DEFAULT_SETTINGS);

    expect(sanitizeSettings({ fontSize: 'giant', reducedMotion: 'yes', lastProjectId: 5 })).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(
      sanitizeSettings({ fontSize: 'xlarge', reducedMotion: true, lastProjectId: 'ok', highContrast: true }),
    ).toEqual({ ...DEFAULT_SETTINGS, fontSize: 'xlarge', reducedMotion: true, lastProjectId: 'ok', highContrast: true });
    const custom = sanitizeSettings({
      simpleMode: true,
      descriptiveFileNames: false,
      classTitle: '5학년 2반 만화 신문',
      defaultTemplate: 'six-grid',
      lessonRubric: ['첫째 기준', '둘째 기준'],
    });
    expect(custom.simpleMode).toBe(true);
    expect(custom.descriptiveFileNames).toBe(false);
    expect(custom.classTitle).toBe('5학년 2반 만화 신문');
    expect(custom.defaultTemplate).toBe('six-grid');
    expect(custom.lessonRubric).toEqual(['첫째 기준', '둘째 기준']);
    expect(sanitizeSettings({ defaultTemplate: 'unknown' }).defaultTemplate).toBe('four-grid');
    expect(sanitizeSettings({ classTitle: '' }).classTitle).toBe(DEFAULT_SETTINGS.classTitle);
  });

  it('저장소가 없어도 기본값으로 동작한다', () => {
    expect(loadSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(() => saveSettings(DEFAULT_SETTINGS, null)).not.toThrow();
  });
});
