import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import {
  closeDb,
  configureIdb,
  listProjectSnapshots,
  listProjects,
  putPack,
} from '../../src/storage/idb';
import {
  formatBytes,
  isStorageLow,
  shouldRemindBackup,
} from '../../src/storage/safety';
import {
  ProjectTabLock,
  TAB_LOCK_TTL_MS,
  lockKey,
  type LockChannel,
  type LockStorage,
} from '../../src/app/tab-lock';
import {
  createBackup,
  parseBackupImport,
} from '../../src/export/backup';
import {
  duplicateCustomNews,
  getLocalPack,
  importLocalPack,
  loadNewsCatalog,
  updateCustomNews,
  updateLocalPackMeta,
} from '../../src/app/data';
import {
  COLLECTION_FORMAT,
  mergeCollection,
  parseCollectionImport,
  serializeCollection,
} from '../../src/export/collection';
import {
  buildLessonPack,
  parseLessonPackImport,
  serializeLessonPack,
  LESSON_PACK_FORMAT,
} from '../../src/export/lesson-pack';
import { parseCutCardImport } from '../../src/export/cut-card';
import { parseNewsPackImport } from '../../src/export/news-pack';
import { parseProjectImport } from '../../src/export/project-json';
import {
  projectCutCardFilename,
  projectFileStem,
  projectPrivacyWarning,
  projectSvgFilename,
  projectTranscriptFilename,
  sanitizeFileNamePart,
} from '../../src/export/file-names';
import { portfolioPageCount, portfolioPerPage } from '../../src/export/portfolio';
import { GROUP_ROLES } from '../../src/export/role-cards';
import { LESSON_PLANS, getLessonPlan } from '../../src/domain/lesson-plans';
import { createProject, validateComicProject } from '../../src/domain/project';
import { getBuiltinPack } from '../../src/domain/news';
import { createElement, moveElementOrder } from '../../src/domain/elements';
import { slotsForTemplate } from '../../src/domain/templates';
import { ValidationError } from '../../src/domain/news';
import type { ComicProject, NewsItem, NewsPack, Settings } from '../../src/domain/types';

function makeProject(id = 'proj-v3', title = '우리 반 텃밭 새싹'): ComicProject {
  const project = createProject(getBuiltinPack().items[0], 'four-grid', false, {
    id,
    now: 1_700_000_000_000,
    dateLabel: '2026-12-29',
    authorAlias: '만화반',
  });
  project.title = title;
  return project;
}

function makeLocalItem(id = 'local-v3-1', title = '우리 반 텃밭 새싹'): NewsItem {
  return {
    ...getBuiltinPack().items[0],
    id,
    title,
    isExample: false,
    sourceLabel: '학급 게시판',
  };
}

// ── 파일 이름·개인정보 확인 ──────────────────────────────────
describe('파일 이름과 개인정보 확인', () => {
  it('제목·별명·날짜로 파일 줄기를 만들고 위험 문자를 없앤다', () => {
    const project = makeProject('p-files', '급식실: "새 메뉴"/이야기');
    expect(sanitizeFileNamePart('a/b:c*?"<>|', 24)).toBe('a-b-c');
    const stem = projectFileStem(project);
    expect(stem).toMatch(/^만화신문_급식실-새-메뉴-이야기_만화반_20261229$/);
    expect(projectFileStem(project, { descriptive: false })).toBe('comic-news_20261229');
    expect(projectSvgFilename(project)).toBe(`${stem}.svg`);
    expect(projectTranscriptFilename(project)).toBe(`${stem}_설명.txt`);
    expect(projectCutCardFilename(project, 2)).toBe(`${stem}_3컷.json`);
    expect(projectCutCardFilename(project, 0, { descriptive: false })).toBe(
      'comic-newsroom-cut_20261229_1컷.json',
    );
  });

  it('작품 글에 개인정보 패턴이 있으면 경고한다', () => {
    const project = makeProject();
    expect(projectPrivacyWarning(project)).toBeNull();
    project.altText = '문의는 test@example.com';
    expect(projectPrivacyWarning(project)).toMatch(/개인정보/);
  });
});

// ── 저장 공간·백업 알림 ─────────────────────────────────────
describe('저장 공간과 백업 알림', () => {
  it('용량을 읽기 쉬운 단위로 바꾸고 부족 경고를 판단한다', () => {
    expect(formatBytes(0)).toBe('0B');
    expect(formatBytes(512)).toBe('512B');
    expect(formatBytes(2048)).toBe('2.0KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0MB');
    expect(isStorageLow(85, 100)).toBe(true);
    expect(isStorageLow(50, 100)).toBe(false);
    expect(isStorageLow(0, 0)).toBe(false);
  });

  it('작품이 오래됐거나 백업한 지 14일이 지나면 알린다', () => {
    const day = 24 * 60 * 60 * 1000;
    const now = 100 * day;
    expect(shouldRemindBackup({ projectCount: 0, oldestProjectCreatedAt: null, lastBackupAt: null, usageRatio: 0, now })).toBe(false);
    expect(shouldRemindBackup({ projectCount: 1, oldestProjectCreatedAt: now - 2 * day, lastBackupAt: null, usageRatio: 0.1, now })).toBe(false);
    expect(shouldRemindBackup({ projectCount: 1, oldestProjectCreatedAt: now - 4 * day, lastBackupAt: null, usageRatio: 0.1, now })).toBe(true);
    expect(shouldRemindBackup({ projectCount: 1, oldestProjectCreatedAt: now - 100 * day, lastBackupAt: now - 3 * day, usageRatio: 0.1, now })).toBe(false);
    expect(shouldRemindBackup({ projectCount: 1, oldestProjectCreatedAt: now - 100 * day, lastBackupAt: now - 15 * day, usageRatio: 0.1, now })).toBe(true);
    expect(shouldRemindBackup({ projectCount: 0, oldestProjectCreatedAt: null, lastBackupAt: null, usageRatio: 0.9, now })).toBe(true);
  });
});

// ── 탭 잠금 ─────────────────────────────────────────────────
class MemoryLockStorage implements LockStorage {
  map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

class FakeChannel implements LockChannel {
  listeners = new Set<(event: { data: unknown }) => void>();
  peer: FakeChannel | null = null;
  posted: unknown[] = [];
  postMessage(message: unknown): void {
    this.posted.push(message);
    this.peer?.listeners.forEach((listener) => listener({ data: message }));
  }
  addEventListener(_type: 'message', listener: (event: { data: unknown }) => void): void {
    this.listeners.add(listener);
  }
  removeEventListener(_type: 'message', listener: (event: { data: unknown }) => void): void {
    this.listeners.delete(listener);
  }
  close(): void {
    this.listeners.clear();
  }
}

describe('같은 작품 다중 탭 잠금', () => {
  it('다른 탭이 잠금을 가지면 blocked이고, 잠금을 빼앗으면 원래 탭이 stolen을 받는다', () => {
    const storage = new MemoryLockStorage();
    const chanA = new FakeChannel();
    const chanB = new FakeChannel();
    chanA.peer = chanB;
    chanB.peer = chanA;
    let now = 1000;
    let aStolen = 0;
    const a = new ProjectTabLock('p1', {
      tabId: 'tab-a',
      storage,
      channel: chanA,
      now: () => now,
      autoHeartbeat: false,
      onStolen: () => {
        aStolen += 1;
      },
    });
    const b = new ProjectTabLock('p1', {
      tabId: 'tab-b',
      storage,
      channel: chanB,
      now: () => now,
      autoHeartbeat: false,
    });
    expect(a.acquire()).toBe('owned');
    expect(b.acquire()).toBe('blocked');
    expect(a.isOwned()).toBe(true);
    b.steal();
    expect(aStolen).toBe(1);
    expect(a.isOwned()).toBe(false);
    expect(b.isOwned()).toBe(true);
    b.release();
    expect(storage.getItem(lockKey('p1'))).toBeNull();
    // 다른 작품은 서로 막지 않는다
    expect(new ProjectTabLock('p2', { tabId: 'tab-c', storage, autoHeartbeat: false }).acquire()).toBe('owned');
  });

  it('오래된 잠금은 만료되어 새 탭이 얻을 수 있다', () => {
    const storage = new MemoryLockStorage();
    storage.setItem(lockKey('p1'), JSON.stringify({ tabId: 'old', projectId: 'p1', ts: 1000 }));
    const fresh = new ProjectTabLock('p1', {
      tabId: 'new',
      storage,
      now: () => 1000 + TAB_LOCK_TTL_MS - 1,
      autoHeartbeat: false,
    });
    expect(fresh.acquire()).toBe('blocked');
    const expired = new ProjectTabLock('p1', {
      tabId: 'new',
      storage,
      now: () => 1000 + TAB_LOCK_TTL_MS + 1,
      autoHeartbeat: false,
    });
    expect(expired.acquire()).toBe('owned');
    expired.release();
  });
});

// ── 도메인 새 필드·순서 변경 ────────────────────────────────
describe('3차 도메인 확장', () => {
  it('요소 순서를 끌어서 바꾸면 z가 다시 매겨진다', () => {
    const slot = slotsForTemplate('four-grid')[0];
    const a = { ...createElement('figure', {}, slot), id: 'a', z: 0 };
    const b = { ...createElement('prop', {}, slot), id: 'b', z: 1 };
    const c = { ...createElement('effect', {}, slot), id: 'c', z: 2 };
    const moved = moveElementOrder([a, b, c], 'a', 'c');
    expect(moved.map((el) => el.id)).toEqual(['b', 'c', 'a']);
    expect(moved.map((el) => el.z)).toEqual([0, 1, 2]);
    expect(moveElementOrder([a, b, c], 'a', 'a')).toEqual([a, b, c]);
  });

  it('사실/의견/상상, 근거 메모, 잠금·숨김, 설명글이 프로젝트 검증을 통과한다', () => {
    const project = makeProject();
    const slot = slotsForTemplate('four-grid')[0];
    const fig = {
      ...createElement('figure', {}, slot),
      id: 'fig-1',
      truthTag: 'opinion' as const,
      evidence: '기사 2번째 줄',
      locked: true,
      hidden: true,
    };
    project.panels[0].elements = [fig];
    project.panels[0].truthTag = 'opinion';
    project.panels[0].evidence = '인터뷰 내용';
    project.altText = '급식실에 새 메뉴가 생겼다는 소식을 친구들이 이야기하는 만화.';
    const valid = validateComicProject(JSON.parse(JSON.stringify(project)));
    expect(valid.panels[0].elements[0].truthTag).toBe('opinion');
    expect(valid.panels[0].elements[0].evidence).toBe('기사 2번째 줄');
    expect(valid.panels[0].elements[0].locked).toBe(true);
    expect(valid.panels[0].elements[0].hidden).toBe(true);
    expect(valid.panels[0].evidence).toBe('인터뷰 내용');
    expect(valid.altText).toContain('급식실');
  });

  it('근거 메모·설명글의 길이와 개인정보, 잘못된 태그를 거부한다', () => {
    const base = makeProject();
    const slot = slotsForTemplate('four-grid')[0];
    const withEvidence = (evidence: string) => {
      const p = JSON.parse(JSON.stringify(base)) as ComicProject;
      p.panels[0].elements = [{ ...createElement('figure', {}, slot), id: 'f1', evidence }];
      return p;
    };
    expect(() => validateComicProject(withEvidence('가'.repeat(61)))).toThrow(/근거 메모/);
    expect(() => validateComicProject(withEvidence('문의 test@example.com'))).toThrow(/개인정보/);
    const badTag = JSON.parse(JSON.stringify(base)) as ComicProject;
    badTag.panels[0].truthTag = 'rumor' as never;
    expect(() => validateComicProject(badTag)).toThrow(/사실·의견·상상/);
    const badAlt = JSON.parse(JSON.stringify(base)) as ComicProject;
    badAlt.altText = '전화 010-1234-5678';
    expect(() => validateComicProject(badAlt)).toThrow(/개인정보/);
  });

  it('수업안 4종과 모둠 역할 카드 4종이 준비되어 있다', () => {
    expect(LESSON_PLANS.map((p) => p.id)).toEqual(['standard', 'double', 'group', 'lower']);
    expect(getLessonPlan('unknown' as never).id).toBe('standard');
    for (const plan of LESSON_PLANS) {
      expect(plan.steps.length).toBeGreaterThanOrEqual(5);
      expect(plan.questions.length).toBeGreaterThanOrEqual(3);
      expect(plan.standards.length).toBeGreaterThanOrEqual(2);
    }
    expect(GROUP_ROLES.map((r) => r.role)).toEqual(['기자', '화가', '편집자', '발표자']);
  });

  it('작품집 페이지 수는 표지·차례·작품·뒤표지를 센다', () => {
    expect(portfolioPerPage('one')).toBe(1);
    expect(portfolioPerPage('two')).toBe(2);
    expect(portfolioPerPage('four')).toBe(4);
    expect(portfolioPageCount(1, 'one')).toBe(4);
    expect(portfolioPageCount(4, 'one')).toBe(7);
    expect(portfolioPageCount(4, 'two')).toBe(5);
    expect(portfolioPageCount(5, 'four')).toBe(5);
  });
});

// ── 수업 팩·작품 묶음 ───────────────────────────────────────
describe('수업 팩과 작품 묶음', () => {
  it('수업 팩을 만들고 다시 가져오며 손상된 값을 거부한다', () => {
    const pack: NewsPack = {
      version: 1,
      packId: 'local-pack',
      title: '5학년 2반 소식 팩',
      isExample: false,
      description: '2학기 학교 소식',
      author: '담임 선생님',
      createdAt: '2026-12-29',
      items: [makeLocalItem('lesson-1')],
    };
    const lesson = buildLessonPack(
      {
        title: '5학년 2반 수업 팩',
        newsPack: pack,
        defaultTemplate: 'six-grid',
        bannerTitle: '5학년 2반 만화 신문',
        rubric: ['사실과 의견을 구분했나요?', '출처를 밝혔나요?'],
      },
      new Date('2026-12-29T00:00:00Z'),
    );
    expect(lesson.format).toBe(LESSON_PACK_FORMAT);
    const parsed = parseLessonPackImport(serializeLessonPack(lesson));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.lesson.defaultTemplate).toBe('six-grid');
    expect(parsed.lesson.bannerTitle).toBe('5학년 2반 만화 신문');
    expect(parsed.lesson.rubric).toHaveLength(2);
    expect(parsed.lesson.newsPack?.items).toHaveLength(1);
    expect(parseLessonPackImport('nope').ok).toBe(false);
    expect(parseLessonPackImport(JSON.stringify({ ...lesson, format: 'other' })).ok).toBe(false);
    expect(parseLessonPackImport(JSON.stringify({ ...lesson, defaultTemplate: 'unknown' })).ok).toBe(false);
    expect(parseLessonPackImport(JSON.stringify({ ...lesson, bannerTitle: '010-1234-5678' })).ok).toBe(false);
    expect(parseLessonPackImport(JSON.stringify({ ...lesson, rubric: [] })).ok).toBe(false);
    expect(parseLessonPackImport(JSON.stringify({ ...lesson, rubric: ['가'.repeat(81)] })).ok).toBe(false);
    expect(parseLessonPackImport(' '.repeat(1_000_001)).ok).toBe(false);
  });

  it('작품 묶음을 내보내고 ID 충돌을 새 ID로 바꿔 합친다', () => {
    const a = makeProject('same-id', '작품 A');
    const b = makeProject('other-id', '작품 B');
    const text = serializeCollection([a, b]);
    expect(JSON.parse(text).format).toBe(COLLECTION_FORMAT);
    const parsed = parseCollectionImport(text);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.projects).toHaveLength(2);
    const existing = [makeProject('same-id', '기존 작품')];
    const merged = mergeCollection(existing, parsed.projects, 12345);
    expect(merged).toHaveLength(3);
    expect(merged[0].title).toBe('기존 작품');
    expect(merged[1].id).not.toBe('same-id');
    expect(merged[2].id).toBe('other-id');
    expect(merged[2].updatedAt).toBe(12345);
    expect(() => mergeCollection(existing, Array.from({ length: 10 }, (_, i) => makeProject(`p${i}`)))).toThrow(
      ValidationError,
    );
    expect(parseCollectionImport('[]').ok).toBe(false);
    expect(parseCollectionImport(JSON.stringify({ format: 'x', version: 1, projects: [] })).ok).toBe(false);
    expect(
      parseCollectionImport(JSON.stringify({ format: COLLECTION_FORMAT, version: 1, projects: [a, a] })).ok,
    ).toBe(false);
  });
});

// ── 내 소식 수정·복제·합치기·메타 ───────────────────────────
describe('내 소식 관리 확장', () => {
  beforeEach(async () => {
    await closeDb();
    configureIdb(new IDBFactory());
  });
  afterEach(async () => {
    await closeDb();
    configureIdb(null);
  });

  it('내 소식을 수정·복제하고 팩 메타데이터를 저장한다', async () => {
    await putPack({ version: 1, packId: 'local-pack', title: '내 소식', isExample: false, items: [makeLocalItem('local-a', '처음 제목')] });
    const updated = await updateCustomNews({ ...makeLocalItem('local-a', '고친 제목'), extraChecks: [{ statement: '추가 문장은 사실이에요.', answer: 'fact', explanation: '사실이에요. 확인할 수 있는 내용이에요. 예를 들어 날짜와 장소가 분명해요.' }] });
    expect(updated.title).toBe('고친 제목');
    expect((await getLocalPack()).items[0].extraChecks).toHaveLength(1);
    const copy = await duplicateCustomNews('local-a');
    expect(copy.id).not.toBe('local-a');
    expect(copy.title).toBe('고친 제목 복사');
    expect((await getLocalPack()).items).toHaveLength(2);
    const meta = await updateLocalPackMeta({
      title: '5학년 2반 소식 팩',
      description: '학교 소식 모음',
      author: '담임',
      createdAt: '2026-12-29',
    });
    expect(meta.description).toBe('학교 소식 모음');
    expect(meta.author).toBe('담임');
    expect(meta.createdAt).toBe('2026-12-29');
    await expect(updateLocalPackMeta({ author: '010-1234-5678' })).rejects.toBeInstanceOf(ValidationError);
    await expect(updateLocalPackMeta({ createdAt: '2026/12/29' })).rejects.toBeInstanceOf(ValidationError);
  });

  it('내 소식 팩을 합치기와 바꾸기로 가져온다', async () => {
    await putPack({ version: 1, packId: 'local-pack', title: '기존 팩', isExample: false, items: [makeLocalItem('keep-1', '기존 소식')] });
    const incoming: NewsPack = {
      version: 1,
      packId: 'other',
      title: '새 팩',
      isExample: false,
      items: [makeLocalItem('keep-1', '기존 소식'), makeLocalItem('new-1', '새 소식')],
    };
    const merged = await importLocalPack(incoming, 'merge');
    expect(merged.added).toBe(1);
    expect(merged.skipped).toBe(1);
    expect((await getLocalPack()).items.map((i) => i.title)).toEqual(['기존 소식', '새 소식']);
    const replaced = await importLocalPack(incoming, 'replace');
    expect(replaced.added).toBe(2);
    const pack = await getLocalPack();
    expect(pack.title).toBe('새 팩');
    expect(pack.items).toHaveLength(2);
    // 20개 상한: 20개인데 1개 합치면 거부
    const fullItems = Array.from({ length: 20 }, (_, i) => makeLocalItem(`full-${i}`, `가득한 소식 ${i}`));
    await putPack({ version: 1, packId: 'local-pack', title: '가득 찬 팩', isExample: false, items: fullItems });
    await expect(importLocalPack({ ...incoming, items: [makeLocalItem('extra-1', '하나 더')] }, 'merge')).rejects.toThrow(/최대 20개/);
  });
});

// ── 최신 API·손상 입력·IndexedDB 마이그레이션 ───────────────
describe('손상 입력과 IndexedDB 마이그레이션', () => {
  beforeEach(async () => {
    await closeDb();
    configureIdb(new IDBFactory());
  });
  afterEach(async () => {
    await closeDb();
    configureIdb(null);
  });

  it('여러 가져오기 파서는 무작위로 망가진 입력에도 예외를 던지지 않는다', () => {
    let seed = 123456789;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };
    const chars = '{}[]",:0123456789abc가나다\\\n\t ';
    const parsers = [
      parseProjectImport,
      parseCutCardImport,
      parseNewsPackImport,
      parseBackupImport,
      parseLessonPackImport,
      parseCollectionImport,
    ];
    for (let i = 0; i < 120; i += 1) {
      let text = '';
      const len = Math.floor(rand() * 80);
      for (let j = 0; j < len; j += 1) text += chars[Math.floor(rand() * chars.length)];
      for (const parse of parsers) {
        const result = parse(text);
        expect(result.ok).toBe(false);
      }
    }
    for (const parse of parsers) {
      expect(() => parse(JSON.stringify({ format: 'wrong', version: 999, projects: 'x', items: [null] }))).not.toThrow();
      expect(() => parse('null')).not.toThrow();
      expect(() => parse('{"format":1}')).not.toThrow();
    }
  });

  it('IndexedDB v2에서 v3로 올릴 때 기존 작품을 유지하고 복원 지점 저장소를 만든다', async () => {
    const factory = new IDBFactory();
    configureIdb(factory);
    const project = makeProject('legacy-project', '이전 버전 작품');
    // v2 스키마를 직접 만든다(projectSnapshots 없음).
    await new Promise<void>((resolve, reject) => {
      const req = factory.open('comic-newsroom', 2);
      req.onupgradeneeded = () => {
        const db = req.result;
        const store = db.createObjectStore('projects', { keyPath: 'id' });
        store.createIndex('updatedAt', 'updatedAt', { unique: false });
        db.createObjectStore('newsPacks', { keyPath: 'packId' });
      };
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction('projects', 'readwrite');
        tx.objectStore('projects').put(project);
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => reject(tx.error);
      };
      req.onerror = () => reject(req.error);
    });
    await closeDb();
    configureIdb(factory);
    const projects = await listProjects();
    expect(projects).toHaveLength(1);
    expect(projects[0].id).toBe('legacy-project');
    expect(projects[0].title).toBe('이전 버전 작품');
    expect(await listProjectSnapshots('legacy-project')).toEqual([]);
    // 백업에도 새 설정 필드가 포함된다
    const backup = await createBackup();
    expect(backup.settings).toHaveProperty('simpleMode', false);
    expect(backup.settings).toHaveProperty('defaultTemplate', 'four-grid');
    expect(backup.settings).toHaveProperty('descriptiveFileNames', true);
    expect(Array.isArray(backup.settings.lessonRubric)).toBe(true);
  });

  it('예시 소식과 내 소식이 함께 있는 카탈로그는 14개 내장 소식을 유지한다', async () => {
    const catalog = await loadNewsCatalog();
    expect(catalog.builtin).toHaveLength(14);
    expect(catalog.builtin.filter((item) => item.pairId).length).toBe(4);
    expect(catalog.builtin.every((item) => (item.extraChecks?.length ?? 0) >= 1)).toBe(true);
  });
});

// 타입 참고용(런타임 사용 없음)
void ((_: Settings | undefined) => _);
