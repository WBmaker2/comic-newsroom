import type { ComicElement, ComicProject } from '../domain/types';
import { History } from '../domain/history';
import {
  MAX_ELEMENTS_PER_PANEL,
  MAX_ELEMENTS_TOTAL,
  clampToPanel,
} from '../domain/elements';

export type SaveStatus = 'saved' | 'dirty' | 'saving' | 'error';

export type StoreEvent =
  | { type: 'live'; project: ComicProject }
  | { type: 'change'; project: ComicProject }
  | { type: 'select'; project: ComicProject }
  | { type: 'history'; project: ComicProject }
  | { type: 'historyState'; canUndo: boolean; canRedo: boolean }
  | { type: 'saveStatus'; status: SaveStatus };

export interface EditorStoreOptions {
  save: (project: ComicProject) => Promise<void>;
  saveDelayMs?: number;
  historyDelayMs?: number;
  historyLimit?: number;
  now?: () => number;
}

export type AddElementResult =
  | { ok: true; element: ComicElement; panelId: string }
  | { ok: false; reason: 'panel-full' | 'total-full' | 'no-panel' };

export interface ApplyOptions {
  select?: string | null;
  selectIds?: string[];
  panelId?: string;
  label?: string;
}

export interface HistoryEntry {
  stepsBack: number;
  label: string;
}

function findPanel(project: ComicProject, panelId: string) {
  return project.panels.find((panel) => panel.id === panelId) ?? null;
}

function locateElement(project: ComicProject, elementId: string) {
  for (const panel of project.panels) {
    const element = panel.elements.find((el) => el.id === elementId);
    if (element) return { panel, element };
  }
  return null;
}

function countElements(project: ComicProject): number {
  return project.panels.reduce((sum, panel) => sum + panel.elements.length, 0);
}

/**
 * 편집기 상태 저장소.
 * - 즉시 편집(apply): 히스토리 한 단계 + 1초 디바운스 자동 저장
 * - 드래그·타이핑(updateLive/updateCoalesced): 500ms 히스토리 병합 + 자동 저장
 * - Undo/Redo 20단계(라벨 포함), 같은 칸 다중 선택, 선택/활성 칸 상태
 */
export class EditorStore {
  project: ComicProject;
  /** 주 선택 요소. Inspector는 이 요소를 편집한다. */
  selectedId: string | null = null;
  /** 같은 칸에서 함께 선택된 요소 ID 목록(주 선택 포함, 마지막이 주 선택). */
  selectedIds: string[] = [];
  activePanelId: string;
  readonly history: History<ComicProject>;
  onEvent?: (event: StoreEvent) => void;

  private readonly save: (project: ComicProject) => Promise<void>;
  private readonly saveDelayMs: number;
  private readonly historyDelayMs: number;
  private readonly now: () => number;

  private txBase: ComicProject | null = null;
  private txLabel = '편집';
  private historyTimer: ReturnType<typeof setTimeout> | null = null;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private savePromise: Promise<void> | null = null;
  private revision = 0;
  private savedRevision = 0;
  private status: SaveStatus = 'saved';

  constructor(project: ComicProject, options: EditorStoreOptions) {
    this.project = project;
    this.save = options.save;
    this.saveDelayMs = options.saveDelayMs ?? 1000;
    this.historyDelayMs = options.historyDelayMs ?? 500;
    this.now = options.now ?? (() => Date.now());
    this.history = new History<ComicProject>(options.historyLimit ?? 20);
    this.activePanelId = project.panels[0]?.id ?? '';
  }

  // ── 조회 ──────────────────────────────────────────────────
  get canUndo(): boolean {
    return this.history.canUndo || (this.txBase !== null && this.txBase !== this.project);
  }

  get canRedo(): boolean {
    return this.history.canRedo;
  }

  get saveStatus(): SaveStatus {
    return this.status;
  }

  get isDirty(): boolean {
    return this.revision !== this.savedRevision;
  }

  getSelected(): ComicElement | null {
    if (!this.selectedId) return null;
    return locateElement(this.project, this.selectedId)?.element ?? null;
  }

  getSelectedPanelId(): string | null {
    if (!this.selectedId) return null;
    return locateElement(this.project, this.selectedId)?.panel.id ?? null;
  }

  /** 현재 선택된 요소들(활성 칸 기준, z 순). */
  getSelectedElements(): ComicElement[] {
    if (!this.selectedIds.length) return [];
    const wanted = new Set(this.selectedIds);
    const panel = findPanel(this.project, this.activePanelId);
    if (!panel) return [];
    return panel.elements.filter((el) => wanted.has(el.id)).sort((a, b) => a.z - b.z);
  }

  // ── 선택 ──────────────────────────────────────────────────
  selectElement(id: string | null, panelId?: string | null): void {
    if (id === null) {
      this.selectedId = null;
      this.selectedIds = [];
      if (panelId && findPanel(this.project, panelId)) this.activePanelId = panelId;
      this.onEvent?.({ type: 'select', project: this.project });
      return;
    }
    const found = locateElement(this.project, id);
    if (!found) return;
    this.selectedId = id;
    this.selectedIds = [id];
    this.activePanelId = found.panel.id;
    this.onEvent?.({ type: 'select', project: this.project });
  }

  /** 여러 요소를 한 번에 선택한다. 첫 요소가 있는 칸의 요소만 남긴다. */
  selectMany(ids: string[], panelId?: string | null): void {
    const unique = Array.from(new Set(ids));
    const located: Array<{ id: string; panelId: string }> = [];
    for (const id of unique) {
      const found = locateElement(this.project, id);
      if (found) located.push({ id, panelId: found.panel.id });
    }
    if (!located.length) {
      this.selectElement(null, panelId ?? null);
      return;
    }
    const targetPanelId = panelId ?? located[0].panelId;
    const inPanel = located.filter((entry) => entry.panelId === targetPanelId).map((entry) => entry.id);
    if (!inPanel.length) {
      this.selectElement(null, targetPanelId);
      return;
    }
    this.selectedIds = inPanel;
    this.selectedId = inPanel[inPanel.length - 1];
    this.activePanelId = targetPanelId;
    this.onEvent?.({ type: 'select', project: this.project });
  }

  /** Shift/Ctrl+클릭: 같은 칸 요소를 선택 묶음에 더하거나 뺀다. */
  toggleElementSelection(id: string): void {
    const found = locateElement(this.project, id);
    if (!found) return;
    if (!this.selectedIds.length) {
      this.selectElement(id, found.panel.id);
      return;
    }
    if (found.panel.id !== this.activePanelId) {
      this.selectElement(id, found.panel.id);
      return;
    }
    if (this.selectedIds.includes(id)) {
      const remaining = this.selectedIds.filter((item) => item !== id);
      if (!remaining.length) {
        this.selectedId = null;
        this.selectedIds = [];
      } else {
        this.selectedIds = remaining;
        this.selectedId = remaining[remaining.length - 1];
      }
      this.onEvent?.({ type: 'select', project: this.project });
      return;
    }
    this.selectedIds = [...this.selectedIds, id];
    this.selectedId = id;
    this.onEvent?.({ type: 'select', project: this.project });
  }

  selectPanel(panelId: string): void {
    if (!findPanel(this.project, panelId)) return;
    this.selectedId = null;
    this.selectedIds = [];
    this.activePanelId = panelId;
    this.onEvent?.({ type: 'select', project: this.project });
  }

  // ── 즉시 편집 ─────────────────────────────────────────────
  apply(
    mutator: (project: ComicProject) => ComicProject,
    opts: ApplyOptions = {},
  ): boolean {
    this.flushHistoryCommit();
    const next = mutator(this.project);
    if (next === this.project) return false;
    this.history.push(this.project, opts.label ?? '편집');
    this.txBase = null;
    this.txLabel = '편집';
    this.project = { ...next, updatedAt: this.now() };
    this.revision += 1;
    if (opts.selectIds !== undefined) {
      this.selectedIds = [...opts.selectIds];
      this.selectedId = this.selectedIds[this.selectedIds.length - 1] ?? null;
    } else if (opts.select !== undefined) {
      this.selectedId = opts.select;
      this.selectedIds = opts.select ? [opts.select] : [];
    }
    if (opts.panelId && findPanel(this.project, opts.panelId)) this.activePanelId = opts.panelId;
    this.ensureSelection();
    this.onEvent?.({ type: 'change', project: this.project });
    this.emitHistoryState();
    this.scheduleSave();
    return true;
  }

  /** 활성 칸에 요소를 추가한다. 상한을 넘으면 이유를 돌려준다. */
  addElement(element: ComicElement, label = '요소 추가'): AddElementResult {
    const panel = findPanel(this.project, this.activePanelId) ?? this.project.panels[0];
    if (!panel) return { ok: false, reason: 'no-panel' };
    if (panel.elements.length >= MAX_ELEMENTS_PER_PANEL) {
      return { ok: false, reason: 'panel-full' };
    }
    if (countElements(this.project) >= MAX_ELEMENTS_TOTAL) {
      return { ok: false, reason: 'total-full' };
    }
    const nextZ = panel.elements.reduce((max, el) => Math.max(max, el.z), -1) + 1;
    const created = clampToPanel({ ...element, z: nextZ });
    this.apply(
      (p) => ({
        ...p,
        panels: p.panels.map((item) =>
          item.id === panel.id ? { ...item, elements: [...item.elements, created] } : item,
        ),
      }),
      { select: created.id, panelId: panel.id, label },
    );
    return { ok: true, element: created, panelId: panel.id };
  }

  // ── 트랜잭션(드래그) ──────────────────────────────────────
  beginTransaction(label = '편집'): void {
    this.flushHistoryCommit();
    if (!this.txBase) {
      this.txBase = this.project;
      this.txLabel = label;
    }
  }

  updateLive(mutator: (project: ComicProject) => ComicProject): void {
    if (!this.txBase) {
      this.txBase = this.project;
      this.txLabel = '편집';
    }
    const next = mutator(this.project);
    if (next === this.project) return;
    this.project = { ...next, updatedAt: this.now() };
    this.revision += 1;
    this.onEvent?.({ type: 'live', project: this.project });
    this.scheduleSave();
  }

  commitTransaction(): void {
    this.clearHistoryTimer();
    if (!this.txBase) return;
    const base = this.txBase;
    const label = this.txLabel;
    this.txBase = null;
    this.txLabel = '편집';
    if (base !== this.project) {
      this.history.push(base, label);
      this.emitHistoryState();
    }
  }

  cancelTransaction(): void {
    this.clearHistoryTimer();
    if (!this.txBase) return;
    this.project = this.txBase;
    this.txBase = null;
    this.txLabel = '편집';
    this.revision += 1;
    this.onEvent?.({ type: 'change', project: this.project });
    this.emitHistoryState();
    this.scheduleSave();
  }

  // ── 타이핑·숫자 입력(500ms 히스토리 병합) ─────────────────
  updateCoalesced(mutator: (project: ComicProject) => ComicProject, label = '편집'): void {
    if (this.txBase && this.txLabel !== label) this.flushHistoryCommit();
    this.clearHistoryTimer();
    if (!this.txBase) {
      this.txBase = this.project;
      this.txLabel = label;
    }
    const next = mutator(this.project);
    if (next === this.project) return;
    this.project = { ...next, updatedAt: this.now() };
    this.revision += 1;
    this.onEvent?.({ type: 'live', project: this.project });
    this.scheduleSave();
    this.historyTimer = setTimeout(() => {
      this.historyTimer = null;
      this.flushHistoryCommit();
    }, this.historyDelayMs);
  }

  /** 아직 히스토리에 넣지 않은 묶인 편집을 한 단계로 확정한다. */
  flushHistoryCommit(): void {
    this.clearHistoryTimer();
    if (!this.txBase) return;
    const base = this.txBase;
    const label = this.txLabel;
    this.txBase = null;
    this.txLabel = '편집';
    if (base !== this.project) {
      this.history.push(base, label);
      this.emitHistoryState();
    }
  }

  // ── Undo / Redo / 기록 ────────────────────────────────────
  undo(): boolean {
    this.flushHistoryCommit();
    const previous = this.history.undo(this.project);
    if (!previous) return false;
    this.project = { ...previous, updatedAt: this.now() };
    this.revision += 1;
    this.ensureSelection();
    this.onEvent?.({ type: 'history', project: this.project });
    this.emitHistoryState();
    this.scheduleSave();
    return true;
  }

  redo(): boolean {
    this.flushHistoryCommit();
    const next = this.history.redo(this.project);
    if (!next) return false;
    this.project = { ...next, updatedAt: this.now() };
    this.revision += 1;
    this.ensureSelection();
    this.onEvent?.({ type: 'history', project: this.project });
    this.emitHistoryState();
    this.scheduleSave();
    return true;
  }

  /** 최근 편집부터 거꾸로 나열한 되돌리기 기록. */
  getHistoryEntries(): HistoryEntry[] {
    this.flushHistoryCommit();
    const labels = this.history.pastLabels;
    return labels
      .map((label, index) => ({ stepsBack: labels.length - index, label }))
      .reverse();
  }

  /** 다음에 다시 실행할 편집 라벨 목록(가까운 순). */
  getRedoLabels(): string[] {
    return [...this.history.futureLabels].reverse();
  }

  /** 히스토리에서 stepsBack단계 이전 상태로 한 번에 되돌린다. */
  jumpBack(stepsBack: number): boolean {
    if (!Number.isInteger(stepsBack) || stepsBack < 1) return false;
    this.flushHistoryCommit();
    let current = this.project;
    let changed = false;
    for (let i = 0; i < stepsBack; i += 1) {
      const previous = this.history.undo(current);
      if (!previous) break;
      current = previous;
      changed = true;
    }
    if (!changed) return false;
    this.project = { ...current, updatedAt: this.now() };
    this.revision += 1;
    this.ensureSelection();
    this.onEvent?.({ type: 'history', project: this.project });
    this.emitHistoryState();
    this.scheduleSave();
    return true;
  }

  // ── 저장 ──────────────────────────────────────────────────
  private scheduleSave(): void {
    this.setStatus(this.savedRevision === this.revision ? 'saved' : 'dirty');
    this.clearSaveTimer();
    if (this.savedRevision === this.revision) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      void this.performSave();
    }, this.saveDelayMs);
  }

  private async performSave(): Promise<void> {
    this.clearSaveTimer();
    if (this.savePromise) {
      return this.savePromise;
    }
    const targetRevision = this.revision;
    const snapshot = this.project;
    this.setStatus('saving');
    let failed = false;
    const run = (async () => {
      try {
        await this.save(snapshot);
      } catch {
        failed = true;
      }
    })();
    this.savePromise = run;
    await run;
    this.savePromise = null;
    if (failed) {
      this.setStatus('error');
      return;
    }
    if (targetRevision === this.revision) {
      this.savedRevision = targetRevision;
      this.setStatus('saved');
      return;
    }
    // 저장 중에 편집이 더 들어왔다. 예약된 저장이 없으면 다시 예약한다.
    if (this.savedRevision !== this.revision && this.saveTimer === null) {
      this.setStatus('dirty');
      this.saveTimer = setTimeout(() => {
        this.saveTimer = null;
        void this.performSave();
      }, this.saveDelayMs);
    }
  }

  /** 저장 실패(error) 상태에서 즉시 다시 저장을 시도한다. */
  retrySave(): boolean {
    if (this.status !== 'error') return false;
    this.setStatus('dirty');
    void this.performSave();
    return true;
  }

  /** 대기 중인 저장을 즉시 실행하고, 저장이 끝날 때까지 기다린다. */
  async flushSave(): Promise<void> {
    this.flushHistoryCommit();
    this.clearSaveTimer();
    if (this.savePromise) await this.savePromise;
    if (this.savedRevision === this.revision) return;
    if (this.status === 'error') return;
    await this.performSave();
    if (this.savePromise) await this.savePromise;
  }

  destroy(): void {
    this.clearHistoryTimer();
    this.clearSaveTimer();
  }

  // ── 내부 ──────────────────────────────────────────────────
  private emitHistoryState(): void {
    this.onEvent?.({
      type: 'historyState',
      canUndo: this.history.canUndo,
      canRedo: this.history.canRedo,
    });
  }

  private setStatus(status: SaveStatus): void {
    if (this.status === status) return;
    this.status = status;
    this.onEvent?.({ type: 'saveStatus', status });
  }

  private ensureSelection(): void {
    if (this.selectedId) {
      const primary = locateElement(this.project, this.selectedId);
      if (!primary) {
        this.selectedId = null;
      } else {
        this.activePanelId = primary.panel.id;
      }
    }
    if (this.selectedId) {
      const panelId = this.activePanelId;
      const valid = this.selectedIds.filter(
        (id) => locateElement(this.project, id)?.panel.id === panelId,
      );
      this.selectedIds = valid.includes(this.selectedId) ? valid : [this.selectedId];
    } else {
      this.selectedId = null;
      this.selectedIds = [];
    }
    if (!findPanel(this.project, this.activePanelId)) {
      this.activePanelId = this.project.panels[0]?.id ?? '';
    }
  }

  private clearHistoryTimer(): void {
    if (this.historyTimer !== null) {
      clearTimeout(this.historyTimer);
      this.historyTimer = null;
    }
  }

  private clearSaveTimer(): void {
    if (this.saveTimer !== null) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
  }
}
