import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { closeDb, configureIdb, listPacks, listProjects, putPack, putProject } from '../../src/storage/idb';
import { deleteProjectSnapshots, getProjectSnapshots, recordProjectSnapshot } from '../../src/storage/snapshots';
import {
  BACKUP_FORMAT,
  createBackup,
  parseBackupImport,
  restoreBackup,
  serializeBackup,
} from '../../src/export/backup';
import {
  CUT_CARD_FORMAT,
  mergeCutIntoProject,
  parseCutCardImport,
  serializeCutCard,
} from '../../src/export/cut-card';
import { WALL_LAYOUTS, getWallLayout, renderWallBannerSvg, renderWallGuideSvg } from '../../src/export/wall-guide';
import { renderFeedbackCardsSvg } from '../../src/export/feedback-cards';
import { createProject } from '../../src/domain/project';
import { createElement } from '../../src/domain/elements';
import { getBuiltinPack } from '../../src/domain/news';
import { slotsForTemplate } from '../../src/domain/templates';
import { getLocalPack, renameLocalPack, saveCustomNews } from '../../src/app/data';
import { ValidationError } from '../../src/domain/news';
import type { ComicProject, NewsItem, NewsPack, Panel } from '../../src/domain/types';

function makeProject(id = 'proj-a', title = '급식실 이야기'): ComicProject {
  const project = createProject(getBuiltinPack().items[0], 'four-grid', false, {
    id,
    now: 1_700_000_000_000,
    dateLabel: '2026-12-28',
  });
  project.title = title;
  return project;
}

function customItem(id: string, title = '우리 반 텃밭 새싹'): NewsItem {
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
    isExample: true,
    check: {
      statement: '텃밭을 가꾸는 일은 정말 보람찬 활동이에요.',
      answer: 'opinion',
      explanation:
        '의견이에요. 보람찬 활동이라는 말은 사람마다 다르게 느끼는 가치 판단이에요. 새싹이 났다는 사실과 잎 크기를 쟀다는 기록은 누구나 확인할 수 있어요.',
    },
  };
}

describe('복원 지점 저장소', () => {
  beforeEach(async () => {
    await closeDb();
    configureIdb(new IDBFactory());
  });
  afterEach(async () => {
    await closeDb();
    configureIdb(null);
  });

  it('최근 3개를 유지하고 15초 안의 저장은 최신 지점을 갱신한다', async () => {
    const project = makeProject();
    await recordProjectSnapshot(project, { now: 1000, minIntervalMs: 15_000, max: 3 });
    let snapshots = await getProjectSnapshots(project.id);
    expect(snapshots).toHaveLength(1);
    const firstId = snapshots[0].id;
    expect(snapshots[0].createdAt).toBe(1000);

    const edited = { ...project, title: '고친 제목' };
    await recordProjectSnapshot(edited, { now: 5000, minIntervalMs: 15_000, max: 3 });
    snapshots = await getProjectSnapshots(project.id);
    expect(snapshots).toHaveLength(1);
    expect(snapshots[0].id).toBe(firstId);
    expect(snapshots[0].createdAt).toBe(1000);
    expect(snapshots[0].updatedAt).toBe(5000);
    expect(snapshots[0].project.title).toBe('고친 제목');

    await recordProjectSnapshot({ ...edited, title: '두 번째 지점' }, { now: 20_000 });
    await recordProjectSnapshot({ ...edited, title: '세 번째 지점' }, { now: 40_000 });
    await recordProjectSnapshot({ ...edited, title: '네 번째 지점' }, { now: 60_000 });
    snapshots = await getProjectSnapshots(project.id);
    expect(snapshots).toHaveLength(3);
    expect(snapshots.map((s) => s.project.title)).toEqual(['네 번째 지점', '세 번째 지점', '두 번째 지점']);
  });

  it('force 저장은 간격과 상관없이 새 지점을 만들고 프로젝트별로 분리한다', async () => {
    const a = makeProject('proj-a', '작품 A');
    const b = makeProject('proj-b', '작품 B');
    await recordProjectSnapshot(a, { now: 1000 });
    await recordProjectSnapshot({ ...a, title: '작품 A 수동' }, { now: 2000, force: true });
    await recordProjectSnapshot(b, { now: 1500 });
    expect(await getProjectSnapshots('proj-a')).toHaveLength(2);
    expect(await getProjectSnapshots('proj-b')).toHaveLength(1);

    await deleteProjectSnapshots('proj-a');
    expect(await getProjectSnapshots('proj-a')).toHaveLength(0);
    expect(await getProjectSnapshots('proj-b')).toHaveLength(1);
  });
});

describe('전체 백업', () => {
  beforeEach(async () => {
    await closeDb();
    configureIdb(new IDBFactory());
  });
  afterEach(async () => {
    await closeDb();
    configureIdb(null);
  });

  it('작품·뉴스 팩·설정을 백업하고 복원한다', async () => {
    const project = makeProject('proj-backup', '백업 작품');
    await putProject(project);
    const pack: NewsPack = {
      version: 1,
      packId: 'local-pack',
      title: '5학년 소식 팩',
      isExample: false,
      items: [customItem('local-1')],
    };
    await putPack(pack);

    const backup = await createBackup();
    expect(backup.format).toBe(BACKUP_FORMAT);
    expect(backup.projects).toHaveLength(1);
    expect(backup.newsPacks).toHaveLength(1);
    expect(JSON.stringify(backup.settings)).not.toContain('lastProjectId');

    const parsed = parseBackupImport(serializeBackup(backup));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    // 복원 전 다른 데이터가 있어도 백업 내용으로 교체된다
    await putProject(makeProject('other', '다른 작품'));
    await recordProjectSnapshot(project, { now: 1000 });
    await restoreBackup(parsed.backup);
    const projects = await listProjects();
    expect(projects.map((p) => p.id)).toEqual(['proj-backup']);
    expect((await listPacks()).map((p) => p.title)).toEqual(['5학년 소식 팩']);
    expect(await getProjectSnapshots('proj-backup')).toHaveLength(0);
  });

  it('형식·버전·용량·작품 수·중복 ID·잘못된 팩을 거부한다', async () => {
    const project = makeProject();
    const backup = await createBackup();
    expect(parseBackupImport('not json').ok).toBe(false);
    expect(parseBackupImport(JSON.stringify({ ...backup, format: 'other' })).ok).toBe(false);
    expect(parseBackupImport(JSON.stringify({ ...backup, version: 2 })).ok).toBe(false);
    expect(parseBackupImport(' '.repeat(5_000_001)).ok).toBe(false);

    const eleven = {
      ...backup,
      projects: Array.from({ length: 11 }, (_, i) => ({ ...project, id: `p-${i}` })),
    };
    const tooMany = parseBackupImport(JSON.stringify(eleven));
    expect(tooMany.ok).toBe(false);
    if (!tooMany.ok) expect(tooMany.error).toMatch(/최대 10개/);

    const duplicate = { ...backup, projects: [project, { ...project, title: '복제' }] };
    expect(parseBackupImport(JSON.stringify(duplicate)).ok).toBe(false);

    const badPack = {
      ...backup,
      newsPacks: [{ version: 1, packId: 'bad', title: '깨진 팩', isExample: false, items: [] }],
    };
    expect(parseBackupImport(JSON.stringify(badPack)).ok).toBe(false);
  });
});

describe('모둠 컷 카드', () => {
  it('칸을 컷 카드로 내보내고 다른 작품의 칸에 합친다', () => {
    const source = makeProject('source', '친구 작품');
    const slot = slotsForTemplate('four-grid')[0];
    source.panels[0].background = { pattern: 'spring', base: 'white' };
    source.panels[0].truthTag = 'imagination';
    source.panels[0].storyboard = { who: '나', where: '교실', what: '그림을 그림', why: '재미있어서' };
    const figure = { ...createElement('figure', { pose: 'laugh', face: 'happy' }, slot), id: 'fig-1', truthTag: 'fact' as const };
    source.panels[0].elements = [figure];

    const text = serializeCutCard(source, 0);
    expect(JSON.parse(text).format).toBe(CUT_CARD_FORMAT);
    const parsed = parseCutCardImport(text);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const target = makeProject('target', '내 작품');
    const targetPanelId = target.panels[2].id;
    const merged = mergeCutIntoProject(target, targetPanelId, parsed.cut.panel);
    const mergedPanel = merged.panels[2];
    expect(mergedPanel.id).toBe(targetPanelId);
    expect(mergedPanel.background).toEqual({ pattern: 'spring', base: 'white' });
    expect(mergedPanel.elements).toHaveLength(1);
    expect(mergedPanel.elements[0].id).not.toBe('fig-1');
    expect(mergedPanel.elements[0].truthTag).toBe('fact');
    expect(mergedPanel.truthTag).toBe('imagination');
    expect(mergedPanel.storyboard?.where).toBe('교실');
    // 다른 칸은 그대로
    expect(merged.panels[0].elements).toEqual([]);
  });

  it('손상된 컷 카드와 40개 초과 요소를 거부한다', () => {
    const source = makeProject();
    const slot = slotsForTemplate('four-grid')[0];
    expect(parseCutCardImport('nope').ok).toBe(false);
    expect(parseCutCardImport(JSON.stringify({ format: 'other', version: 1 })).ok).toBe(false);

    const panel: Panel = {
      id: 'p',
      background: 'white',
      elements: Array.from({ length: 41 }, (_, i) => ({
        ...createElement('effect', { kind: 'star' }, slot),
        id: `s-${i}`,
        z: i,
      })),
    };
    const cut = JSON.parse(serializeCutCard(source, 0));
    cut.panel = panel;
    const result = parseCutCardImport(JSON.stringify(cut));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/40개/);
  });
});

describe('벽보 배치·현수막·피드백 카드·팩 이름', () => {
  it('벽보 배치는 4×2·3×2·2×1 세 가지다', () => {
    expect(WALL_LAYOUTS).toHaveLength(3);
    expect(WALL_LAYOUTS.map((l) => [l.id, l.sheets, l.columns, l.rows])).toEqual([
      ['4x2', 8, 4, 2],
      ['3x2', 6, 3, 2],
      ['2x1', 2, 2, 1],
    ]);
    expect(getWallLayout('3x2').widthCm).toBe(63);
    expect(getWallLayout('unknown' as '4x2').id).toBe('4x2');
    // DOM 환경이 아닌 단위 테스트에서는 함수 존재만 확인한다(브라우저 E2E에서 렌더 확인).
    expect(typeof renderWallGuideSvg).toBe('function');
    expect(typeof renderWallBannerSvg).toBe('function');
    expect(typeof renderFeedbackCardsSvg).toBe('function');
  });

  it('내 소식 팩 이름을 바꾸고 개인정보·빈 이름을 막는다', async () => {
    await closeDb();
    configureIdb(new IDBFactory());
    try {
      await saveCustomNews(customItem('local-rename-1'));
      const renamed = await renameLocalPack('5학년 2반 소식 팩');
      expect(renamed.title).toBe('5학년 2반 소식 팩');
      expect((await getLocalPack()).title).toBe('5학년 2반 소식 팩');

      await expect(renameLocalPack('   ')).rejects.toBeInstanceOf(ValidationError);
      await expect(renameLocalPack('문의 010-1234-5678')).rejects.toThrow(/연락처|개인정보/);
      await expect(renameLocalPack('가'.repeat(61))).rejects.toThrow(/1~60자/);
    } finally {
      await closeDb();
      configureIdb(null);
    }
  });
});
