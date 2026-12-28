import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EditorStore, type StoreEvent } from '../../src/app/store';
import { createProject } from '../../src/domain/project';
import { createElement } from '../../src/domain/elements';
import { getBuiltinPack } from '../../src/domain/news';
import { slotsForTemplate } from '../../src/domain/templates';
import type { ComicProject } from '../../src/domain/types';

function makeProject(): ComicProject {
  return createProject(getBuiltinPack().items[0], 'four-grid', false, {
    id: 'store-project',
    now: 1000,
    dateLabel: '2026-12-28',
  });
}

function makeStore(save = vi.fn(async () => undefined)) {
  const project = makeProject();
  const events: StoreEvent[] = [];
  const store = new EditorStore(project, {
    save,
    saveDelayMs: 1000,
    historyDelayMs: 500,
    historyLimit: 20,
    now: () => 5000,
  });
  store.onEvent = (event) => events.push(event);
  return { project, store, events, save };
}

describe('EditorStore', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('처음에는 저장됨 상태이고 첫 칸이 활성화된다', () => {
    const { store, project } = makeStore();
    expect(store.saveStatus).toBe('saved');
    expect(store.canUndo).toBe(false);
    expect(store.canRedo).toBe(false);
    expect(store.selectedId).toBeNull();
    expect(store.activePanelId).toBe(project.panels[0].id);
    store.destroy();
  });

  it('apply는 히스토리 한 단계를 쌓고 undo/redo로 되돌린다', () => {
    const { store, project, events } = makeStore();
    store.apply((p) => ({ ...p, title: '바뀐 제목' }));
    expect(store.project.title).toBe('바뀐 제목');
    expect(store.canUndo).toBe(true);
    expect(store.canRedo).toBe(false);
    expect(events.some((e) => e.type === 'change')).toBe(true);

    expect(store.undo()).toBe(true);
    expect(store.project.title).toBe(project.title);
    expect(store.canRedo).toBe(true);
    expect(store.redo()).toBe(true);
    expect(store.project.title).toBe('바뀐 제목');
    expect(store.redo()).toBe(false);
    store.destroy();
  });

  it('연속 입력(updateCoalesced)은 500ms 뒤 히스토리 한 단계로 합쳐진다', async () => {
    const { store, save } = makeStore();
    store.updateCoalesced((p) => ({ ...p, title: '가' }));
    store.updateCoalesced((p) => ({ ...p, title: '가나' }));
    store.updateCoalesced((p) => ({ ...p, title: '가나다' }));
    expect(store.history.undoCount).toBe(0);
    expect(store.project.title).toBe('가나다');
    expect(store.canUndo).toBe(true);

    await vi.advanceTimersByTimeAsync(499);
    expect(store.history.undoCount).toBe(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(store.history.undoCount).toBe(1);
    expect(save).not.toHaveBeenCalled();

    expect(store.undo()).toBe(true);
    // 원래 제목은 첫 번째 소식 제목이다.
    expect(store.project.title).toBe(getBuiltinPack().items[0].title);
    expect(store.canRedo).toBe(true);
    store.destroy();
  });

  it('자동 저장은 1초 디바운스로 마지막 상태를 한 번 저장한다', async () => {
    const { store, save } = makeStore();
    store.updateCoalesced((p) => ({ ...p, title: '첫 입력' }));
    await vi.advanceTimersByTimeAsync(700);
    store.updateCoalesced((p) => ({ ...p, title: '두 번째 입력' }));
    await vi.advanceTimersByTimeAsync(900);
    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(100);
    expect(save).toHaveBeenCalledTimes(1);
    const saved = (save.mock.calls[0] as unknown as [ComicProject])[0];
    expect(saved.title).toBe('두 번째 입력');
    expect(store.saveStatus).toBe('saved');
    expect(store.isDirty).toBe(false);
    store.destroy();
  });

  it('드래그 트랜잭션은 여러 updateLive를 한 단계로 커밋하고 cancel하면 되돌린다', () => {
    const { store, project } = makeStore();
    const original = store.project.title;
    store.beginTransaction();
    store.updateLive((p) => ({ ...p, title: '드래그1' }));
    store.updateLive((p) => ({ ...p, title: '드래그2' }));
    expect(store.history.undoCount).toBe(0);
    store.commitTransaction();
    expect(store.history.undoCount).toBe(1);
    expect(store.undo()).toBe(true);
    expect(store.project.title).toBe(original);

    store.beginTransaction();
    store.updateLive((p) => ({ ...p, title: '취소될 편집' }));
    store.cancelTransaction();
    expect(store.project.title).toBe(original);
    expect(store.history.undoCount).toBe(0);
    expect(project.id).toBe(store.project.id);
    store.destroy();
  });

  it('새 편집을 하면 redo 스택이 비워진다', () => {
    const { store } = makeStore();
    store.apply((p) => ({ ...p, title: '하나' }));
    store.apply((p) => ({ ...p, title: '둘' }));
    store.undo();
    expect(store.canRedo).toBe(true);
    store.apply((p) => ({ ...p, title: '셋' }));
    expect(store.canRedo).toBe(false);
    expect(store.redo()).toBe(false);
    store.destroy();
  });

  it('히스토리는 20단계까지만 유지한다', () => {
    const { store } = makeStore();
    for (let i = 0; i < 25; i += 1) {
      store.apply((p) => ({ ...p, title: `제목 ${i}` }));
    }
    expect(store.history.undoCount).toBe(20);
    let count = 0;
    while (store.undo()) count += 1;
    expect(count).toBe(20);
    store.destroy();
  });

  it('저장 실패 시 error 상태가 되고, 다음 저장이 성공하면 saved로 돌아온다', async () => {
    const save = vi.fn(async () => undefined);
    save.mockRejectedValueOnce(new Error('QuotaExceededError'));
    const { store, events } = makeStore(save);
    store.apply((p) => ({ ...p, title: '실패할 저장' }));
    await vi.advanceTimersByTimeAsync(1000);
    expect(store.saveStatus).toBe('error');
    expect(events.filter((e) => e.type === 'saveStatus').map((e) => (e.type === 'saveStatus' ? e.status : ''))).toContain('error');

    store.apply((p) => ({ ...p, title: '다시 저장' }));
    await vi.advanceTimersByTimeAsync(1000);
    expect(store.saveStatus).toBe('saved');
    expect(store.isDirty).toBe(false);
    store.destroy();
  });

  it('flushSave는 대기 중인 저장을 즉시 실행한다', async () => {
    const save = vi.fn(async () => undefined);
    const { store } = makeStore(save);
    store.apply((p) => ({ ...p, title: '즉시 저장' }));
    expect(save).not.toHaveBeenCalled();
    await store.flushSave();
    expect(save).toHaveBeenCalledTimes(1);
    expect(store.saveStatus).toBe('saved');
    store.destroy();
  });

  it('요소 선택·칸 선택과 존재하지 않는 ID를 처리한다', () => {
    const { store, project, events } = makeStore();
    expect(store.addElement(createElement('figure', {}, slotsForTemplate('four-grid')[0])).ok).toBe(true);
    const selectedId = store.selectedId as string;
    expect(selectedId).toBeTruthy();
    expect(store.getSelected()?.id).toBe(selectedId);

    store.selectElement('missing-id');
    expect(store.selectedId).toBe(selectedId);

    store.selectPanel(project.panels[1].id);
    expect(store.selectedId).toBeNull();
    expect(store.activePanelId).toBe(project.panels[1].id);

    store.selectElement(selectedId);
    expect(store.activePanelId).toBe(project.panels[0].id);
    expect(events.filter((e) => e.type === 'select').length).toBe(2);
    store.destroy();
  });

  it('addElement는 칸 40개·전체 100개 상한을 지킨다', () => {
    const { store } = makeStore();
    const slots = slotsForTemplate('four-grid');
    for (let p = 0; p < 4; p += 1) {
      store.project.panels[p].elements = Array.from({ length: 25 }, (_, i) => ({
        ...createElement('effect', { kind: 'star' }, slots[p]),
        id: `star-${p}-${i}`,
        z: i,
      }));
    }
    // 전체 100개 상태
    store.activePanelId = store.project.panels[0].id;
    expect(store.addElement(createElement('figure', {}, slots[0]))).toEqual({
      ok: false,
      reason: 'total-full',
    });

    // 칸 하나만 40개로 채운 상태(전체는 100 미만)
    store.project.panels[0].elements = Array.from({ length: 40 }, (_, i) => ({
      ...createElement('effect', { kind: 'heart' }, slots[0]),
      id: `heart-${i}`,
      z: i,
    }));
    store.project.panels[1].elements = [];
    store.project.panels[2].elements = [];
    store.project.panels[3].elements = [];
    store.selectedId = null;
    expect(store.addElement(createElement('figure', {}, slots[0]))).toEqual({
      ok: false,
      reason: 'panel-full',
    });
    store.destroy();
  });

  it('undo로 사라진 선택 요소는 선택 해제된다', () => {
    const { store } = makeStore();
    const slot = slotsForTemplate('four-grid')[0];
    store.addElement(createElement('figure', {}, slot));
    const addedId = store.selectedId as string;
    // 추가를 되돌리면 요소가 사라지므로 선택도 풀린다.
    store.undo();
    expect(store.selectedId).toBeNull();
    expect(store.getSelected()).toBeNull();
    expect(store.project.panels[0].elements).toHaveLength(0);
    store.redo();
    expect(store.project.panels[0].elements[0].id).toBe(addedId);
    store.destroy();
  });
});

describe('EditorStore 2차 확장', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('같은 칸에서 여러 요소를 토글 선택하고 다른 칸을 누르면 새 선택으로 바뀐다', () => {
    const { store, project } = makeStore();
    const slots = slotsForTemplate('four-grid');
    store.addElement(createElement('figure', {}, slots[0]));
    const first = store.selectedId as string;
    store.addElement(createElement('prop', {}, slots[0]));
    const second = store.selectedId as string;
    store.selectMany([first, second], project.panels[0].id);
    expect(store.selectedIds).toEqual([first, second]);
    expect(store.selectedId).toBe(second);
    expect(store.getSelectedElements()).toHaveLength(2);

    store.toggleElementSelection(first);
    expect(store.selectedIds).toEqual([second]);
    expect(store.selectedId).toBe(second);
    store.toggleElementSelection(first);
    expect(store.selectedIds).toEqual([second, first]);
    expect(store.selectedId).toBe(first);

    // 다른 칸의 요소를 Shift+클릭하면 그 요소 하나만 선택된다
    store.activePanelId = project.panels[1].id;
    store.addElement(createElement('figure', {}, slots[1]));
    const other = store.selectedId as string;
    store.activePanelId = project.panels[0].id;
    store.toggleElementSelection(other);
    expect(store.selectedIds).toEqual([other]);
    expect(store.activePanelId).toBe(project.panels[1].id);
    store.destroy();
  });

  it('apply의 selectIds로 여러 요소를 선택한 채로 둘 수 있다', () => {
    const { store } = makeStore();
    const slots = slotsForTemplate('four-grid');
    const a = createElement('figure', {}, slots[0]);
    const b = createElement('prop', {}, slots[0]);
    store.apply(
      (p) => ({ ...p, panels: p.panels.map((panel, i) => (i === 0 ? { ...panel, elements: [a, b] } : panel)) }),
      { selectIds: [a.id, b.id], panelId: store.project.panels[0].id, label: '요소 붙여넣기' },
    );
    expect(store.selectedIds).toEqual([a.id, b.id]);
    expect(store.selectedId).toBe(b.id);
    store.destroy();
  });

  it('히스토리 라벨과 jumpBack으로 여러 단계를 한 번에 되돌린다', () => {
    const { store } = makeStore();
    store.apply((p) => ({ ...p, title: '첫 편집' }), { label: '요소 추가' });
    store.apply((p) => ({ ...p, title: '둘째 편집' }), { label: '텍스트 입력' });
    store.apply((p) => ({ ...p, title: '셋째 편집' }), { label: '순서 변경' });
    expect(store.getHistoryEntries()).toEqual([
      { stepsBack: 1, label: '순서 변경' },
      { stepsBack: 2, label: '텍스트 입력' },
      { stepsBack: 3, label: '요소 추가' },
    ]);
    expect(store.jumpBack(2)).toBe(true);
    expect(store.project.title).toBe('첫 편집');
    expect(store.getRedoLabels()).toEqual(['텍스트 입력', '순서 변경']);
    expect(store.canRedo).toBe(true);
    expect(store.redo()).toBe(true);
    expect(store.project.title).toBe('둘째 편집');
    expect(store.getHistoryEntries()[0]).toEqual({ stepsBack: 1, label: '텍스트 입력' });
    expect(store.jumpBack(0)).toBe(false);
    expect(store.jumpBack(99)).toBe(true);
    expect(store.canUndo).toBe(false);
    store.destroy();
  });

  it('타이핑·이동 라벨이 히스토리 항목에 남는다', async () => {
    const { store } = makeStore();
    store.beginTransaction('요소 이동');
    store.updateLive((p) => ({ ...p, title: '이동 중' }));
    store.commitTransaction();
    store.updateCoalesced((p) => ({ ...p, title: '타이핑' }), '텍스트 입력');
    await vi.advanceTimersByTimeAsync(500);
    expect(store.getHistoryEntries().map((e) => e.label)).toEqual(['텍스트 입력', '요소 이동']);
    store.destroy();
  });

  it('retrySave는 저장 실패 상태에서 즉시 다시 저장한다', async () => {
    const save = vi.fn(async () => undefined);
    save.mockRejectedValueOnce(new Error('quota'));
    const { store } = makeStore(save);
    store.apply((p) => ({ ...p, title: '다시 시도' }));
    await vi.advanceTimersByTimeAsync(1000);
    expect(store.saveStatus).toBe('error');
    expect(store.retrySave()).toBe(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(store.saveStatus).toBe('saved');
    expect(save).toHaveBeenCalledTimes(2);
    expect(store.retrySave()).toBe(false);
    store.destroy();
  });
});
