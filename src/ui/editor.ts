import type { AppContext, MountedView } from '../app/context';
import type {
  ComicElement,
  ComicProject,
  Panel,
  PanelBackground,
  PanelSlot,
  TruthTag,
} from '../domain/types';
import { EditorStore, type SaveStatus, type StoreEvent } from '../app/store';
import {
  BUBBLE_MAX_CHARS,
  CAPTION_MAX_CHARS,
  autoSizeElement,
  clamp,
} from '../domain/layout';
import {
  alignElements,
  buildElementNames,
  clampToPanel,
  distributeElements,
  duplicateElements,
  elementBaseLabel,
  findFreePlacement,
  pasteElements,
  reorderZ,
  textCount,
  type AlignMode,
} from '../domain/elements';
import {
  cleanText,
  containsPersonalPattern,
  sanitizeMultiline,
  ValidationError,
} from '../domain/news';
import {
  validateComicProject,
  PROJECT_LIMITS,
  updateElementInProject,
} from '../domain/project';
import { getTemplate } from '../domain/templates';
import { slotsForTemplate } from '../domain/templates';
import {
  type BubbleDraft,
  type CaptionDraft,
  type EffectDraft,
  type FigureDraft,
  type PropDraft,
  createElement,
} from '../domain/elements';
import { attachCanvasPointer, type CanvasGuides } from '../editor/pointer';
import { attachEditorKeyboard } from '../editor/keyboard';
import {
  Inspector,
  type GeometryField,
  type InspectorAction,
  type MastheadField,
  type MastheadInputResult,
  type PatchOptions,
  type TextInputResult,
} from '../editor/inspector';
import { renderComicSvg } from '../render/comic-svg';
import { renderToolPanel, type MoreAction, type ToolId } from './toolbar';
import { renderElementList } from './element-list';
import { openPreviewModal } from './preview';
import { openPromptCardsModal } from './prompt-cards';
import { openTemplateChangeModal } from './template-change';
import { openStoryboardModal } from './storyboard';
import { openHistoryModal } from './history-panel';
import { openSnapshotsModal } from './snapshots';
import { openTranscriptModal } from './transcript';
import { openExhibitionModal } from './exhibition';
import { createFlowHeader, createNotFound } from './flow-chrome';
import { announce, clearNode, el } from './dom';
import { icon } from './icons';
import { openConfirm, openMessageDialog } from './modal';
import { showToast } from './toast';
import { getProject, putProject } from '../storage/idb';
import { recordProjectSnapshot } from '../storage/snapshots';
import { downloadProjectPng } from '../export/png';
import {
  projectExportFilename,
  serializeProject,
} from '../export/project-json';
import { compactDateLabel, downloadTextFile } from '../export/download';
import {
  MAX_CUT_CARD_BYTES,
  mergeCutIntoProject,
  parseCutCardImport,
  serializeCutCard,
} from '../export/cut-card';
import { prepareComicPrint, printComic } from '../export/print';

const SAVE_ERROR_TEXT = '이 기기 저장 공간이 부족해요. 사용하지 않는 작품을 정리해 주세요.';

function createFromTool(
  type: ComicElement['type'],
  partial: Record<string, unknown>,
  slot: PanelSlot,
): ComicElement {
  switch (type) {
    case 'figure':
      return createElement('figure', partial as FigureDraft, slot);
    case 'bubble':
      return createElement('bubble', partial as BubbleDraft, slot);
    case 'caption':
      return createElement('caption', partial as CaptionDraft, slot);
    case 'prop':
      return createElement('prop', partial as PropDraft, slot);
    default:
      return createElement('effect', partial as EffectDraft, slot);
  }
}

function panelIndexOf(project: ComicProject, panelId: string): number {
  return project.panels.findIndex((panel) => panel.id === panelId);
}

function buildEditorSkeleton(): {
  shell: HTMLElement;
  topbar: HTMLElement;
  toolsPanel: HTMLElement;
  elementsPanel: HTMLElement;
  canvasPanel: HTMLElement;
  canvasStage: HTMLElement;
  inspectorPanel: HTMLElement;
  saveErrorBanner: HTMLElement;
} {
  const toolsPanel = el('section', { class: 'tools-panel', id: 'tools-panel', 'aria-label': '요소 도구' });
  const elementsPanel = el('section', { class: 'elements-panel', id: 'elements-panel', 'aria-label': '요소 목록' });
  const canvasStage = el('div', {
    class: 'canvas-stage',
    'data-testid': 'canvas-stage',
    'aria-label': '만화 편집 캔버스. 요소 목록과 속성 패널에서도 편집할 수 있어요.',
  });
  const saveErrorBanner = el(
    'div',
    { class: 'save-error-banner', role: 'alert', 'data-testid': 'save-error-banner', hidden: true },
    [icon('alert', 18), el('span', {}, SAVE_ERROR_TEXT)],
  );
  const canvasPanel = el('section', { class: 'canvas-panel', 'aria-label': '편집 캔버스' }, [
    saveErrorBanner,
    canvasStage,
    el('p', { class: 'canvas-hint' }, [
      icon('info', 16),
      el('span', {}, '칸을 누르고 요소를 끌어 옮겨 보세요. 모서리 핸들은 크기, 위쪽 동그라미는 회전(15° 스냅), Shift+드래그는 스냅 잠시 끄기예요.'),
    ]),
  ]);
  const inspectorPanel = el('aside', {
    class: 'inspector-panel',
    id: 'inspector-panel',
    'aria-label': '속성 패널',
    tabindex: '-1',
    'data-testid': 'inspector-panel',
  });
  const topbar = el('header', { class: 'editor-topbar' });
  const layout = el('div', { class: 'editor-layout' }, [
    toolsPanel,
    canvasPanel,
    elementsPanel,
    inspectorPanel,
  ]);
  const shell = el('div', { class: 'editor-shell' }, [topbar, layout]);
  return { shell, topbar, toolsPanel, elementsPanel, canvasPanel, canvasStage, inspectorPanel, saveErrorBanner };
}

export async function renderEditor(
  container: HTMLElement,
  params: { projectId: string },
  ctx: AppContext,
): Promise<MountedView> {
  clearNode(container);
  document.body.dataset.view = 'editor';

  let rawProject: ComicProject | undefined;
  try {
    rawProject = await getProject(params.projectId);
  } catch {
    rawProject = undefined;
  }

  let project: ComicProject | null = null;
  if (rawProject) {
    try {
      project = validateComicProject(rawProject);
    } catch (error) {
      project = null;
      const message = error instanceof ValidationError ? error.message : '저장된 작품을 읽지 못했어요.';
      container.appendChild(
        el('div', { class: 'site-shell flow-shell' }, [
          createFlowHeader(4),
          createNotFound('작품을 열 수 없어요', message),
        ]),
      );
      return {};
    }
  }

  if (!project) {
    container.appendChild(
      el('div', { class: 'site-shell flow-shell' }, [
        createFlowHeader(4),
        createNotFound(
          '작품을 찾을 수 없어요',
          '삭제되었거나 이 기기에 저장되지 않은 작품이에요. 홈에서 새 만화를 시작해 주세요.',
        ),
      ]),
    );
    return {};
  }

  const loadedProject = project;
  const store = new EditorStore(loadedProject, {
    save: async (next) => {
      await putProject(next);
      try {
        await recordProjectSnapshot(next);
      } catch {
        // 복원 지점 저장 실패가 본 저장을 막지 않게 한다.
      }
    },
    saveDelayMs: 1000,
    historyDelayMs: 500,
    historyLimit: 20,
  });

  ctx.updateSettings({ lastProjectId: loadedProject.id });
  document.body.classList.add('editor-open');

  const dom = buildEditorSkeleton();
  container.appendChild(dom.shell);
  const cutCardFileInput = el('input', {
    type: 'file',
    accept: '.json,application/json',
    class: 'visually-hidden-file',
    tabindex: '-1',
    'aria-hidden': 'true',
    'data-testid': 'cut-card-file',
  }) as HTMLInputElement;
  dom.shell.appendChild(cutCardFileInput);
  cutCardFileInput.addEventListener('change', () => {
    const file = cutCardFileInput.files?.[0];
    cutCardFileInput.value = '';
    if (file) void handleCutCardFile(file);
  });
  void recordProjectSnapshot(loadedProject).catch(() => undefined);

  // ── 상단 바 ──────────────────────────────────────────────
  const titleEl = el('strong', { class: 'topbar-title', 'data-testid': 'editor-title' }, loadedProject.title);
  const saveChip = el('span', {
    class: 'save-chip',
    'data-testid': 'save-chip',
    'data-status': 'saved',
    role: 'status',
    'aria-live': 'polite',
  });

  const updateSaveChip = (status: SaveStatus): void => {
    saveChip.dataset.status = status;
    clearNode(saveChip);
    if (status === 'saved') {
      saveChip.appendChild(icon('checkCircle', 16));
      saveChip.appendChild(el('span', {}, '저장됨 ✓'));
    } else if (status === 'error') {
      saveChip.appendChild(icon('alert', 16));
      saveChip.appendChild(el('span', {}, '저장 실패'));
    } else {
      saveChip.appendChild(icon('refresh', 16));
      saveChip.appendChild(el('span', {}, '저장 중…'));
    }
    if (status === 'error') dom.saveErrorBanner.hidden = false;
    else if (status === 'saved') dom.saveErrorBanner.hidden = true;
  };
  const saveRetryBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn--sm save-retry-btn',
      'data-testid': 'save-retry',
      on: {
        click: () => {
          if (store.retrySave()) announce('저장을 다시 시도해요.');
        },
      },
    },
    [icon('refresh', 16), '다시 시도'],
  );
  dom.saveErrorBanner.appendChild(saveRetryBtn);

  let focusMode = false;
  const focusBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn--ghost btn--icon topbar-icon-btn',
      'aria-label': '집중 모드',
      'aria-pressed': 'false',
      title: '집중 모드 — 도구와 목록을 숨기고 캔버스를 크게 봐요',
      'data-testid': 'focus-mode-toggle',
      on: {
        click: () => {
          focusMode = !focusMode;
          dom.shell.classList.toggle('is-focus-mode', focusMode);
          focusBtn.setAttribute('aria-pressed', String(focusMode));
          announce(
            focusMode
              ? '집중 모드를 켰어요. 캔버스를 크게 보고 속성 패널로 편집해요.'
              : '집중 모드를 껐어요.',
          );
        },
      },
    },
    icon('focus', 20),
  ) as HTMLButtonElement;

  const historyBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn--ghost btn--icon topbar-icon-btn',
      'aria-label': '편집 기록',
      title: '편집 기록',
      'data-testid': 'history-open',
      on: { click: () => openHistoryModal(store) },
    },
    icon('history', 20),
  );
  const snapshotsBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn--ghost btn--icon topbar-icon-btn',
      'aria-label': '복원 지점',
      title: '복원 지점',
      'data-testid': 'snapshots-open',
      on: { click: () => openSnapshotsPanel() },
    },
    icon('rotate', 20),
  );

  const undoBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn--ghost btn--icon topbar-icon-btn',
      'aria-label': '되돌리기',
      title: '되돌리기 (Ctrl/⌘+Z)',
      'data-testid': 'undo',
      disabled: true,
      on: { click: () => store.undo() },
    },
    icon('undo', 20),
  ) as HTMLButtonElement;

  const redoBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn--ghost btn--icon topbar-icon-btn',
      'aria-label': '다시 실행',
      title: '다시 실행 (Shift+Ctrl/⌘+Z)',
      'data-testid': 'redo',
      disabled: true,
      on: { click: () => store.redo() },
    },
    icon('redo', 20),
  ) as HTMLButtonElement;

  const updateHistoryButtons = (): void => {
    undoBtn.disabled = !store.canUndo;
    redoBtn.disabled = !store.canRedo;
  };

  const previewBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn--outline btn--sm topbar-btn',
      'aria-label': '미리보기 열기',
      title: '미리보기',
      'data-testid': 'preview-open',
      on: {
        click: () => {
          store.flushHistoryCommit();
          openPreviewModal({
            project: store.project,
            highContrast: ctx.getSettings().highContrast,
            onPrint: () => printComic(store.project, { highContrast: ctx.getSettings().highContrast }),
          });
        },
      },
    },
    [icon('eye', 18), el('span', {}, '미리보기')],
  );

  const pngBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn--primary btn--sm topbar-btn',
      'aria-label': 'PNG로 저장',
      title: 'PNG로 저장',
      'data-testid': 'png-save',
      on: { click: handlePngDownload },
    },
    [icon('image', 18), el('span', {}, 'PNG 저장')],
  ) as HTMLButtonElement;

  const printBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn--outline btn--sm topbar-btn',
      'aria-label': '인쇄 또는 PDF로 저장',
      title: '인쇄 / PDF',
      'data-testid': 'print-button',
      on: { click: handlePrint },
    },
    [icon('printer', 18), el('span', {}, '인쇄/PDF')],
  );

  const jsonBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn--outline btn--sm topbar-btn topbar-btn--json',
      'aria-label': '프로젝트 JSON 내보내기',
      title: '프로젝트 JSON 내보내기',
      'data-testid': 'json-export',
      on: { click: handleJsonExport },
    },
    [icon('fileJson', 18), el('span', {}, 'JSON')],
  );

  dom.topbar.append(
    el('div', { class: 'topbar-left' }, [
      el(
        'a',
        {
          class: 'btn btn--ghost btn--icon topbar-icon-btn',
          href: '#/home',
          'aria-label': '홈으로 돌아가기',
          title: '홈으로 돌아가기',
          'data-testid': 'editor-home',
        },
        icon('arrowLeft', 20),
      ),
      el('div', { class: 'topbar-title-group' }, [
        el('span', { class: 'topbar-kicker' }, '편집기'),
        titleEl,
      ]),
      saveChip,
      focusBtn,
    ]),
    el('div', { class: 'topbar-actions' }, [
      el('div', { class: 'topbar-group', role: 'group', 'aria-label': '되돌리기와 다시 실행' }, [undoBtn, redoBtn]),
      el('div', { class: 'topbar-group topbar-group--records', role: 'group', 'aria-label': '기록과 복원' }, [historyBtn, snapshotsBtn]),
      el('div', { class: 'topbar-group topbar-group--exports' }, [previewBtn, pngBtn, printBtn, jsonBtn]),
    ]),
  );

  // ── 상태 ──────────────────────────────────────────────────
  let activeTool: ToolId = 'figure';
  let snapGuides: CanvasGuides | null = null;
  let renderedPanelId: string | null = null;
  let renderedBackgroundKey: string | null = null;
  let rafId: number | null = null;
  let pngBusy = false;
  let copiedElements: ComicElement[] = [];

  const getPanel = (panelId: string): Panel | null =>
    store.project.panels.find((panel) => panel.id === panelId) ?? null;

  const getSlotForPanel = (panelId: string): { panel: Panel; slot: PanelSlot; panelIndex: number } | null => {
    const panel = getPanel(panelId);
    if (!panel) return null;
    const panelIndex = panelIndexOf(store.project, panelId);
    const slot = slotsForTemplate(store.project.templateId)[panelIndex];
    if (!slot) return null;
    return { panel, slot, panelIndex };
  };

  const getElementContext = (elementId: string) => {
    for (let i = 0; i < store.project.panels.length; i += 1) {
      const panel = store.project.panels[i];
      const element = panel.elements.find((item) => item.id === elementId);
      if (element) {
        const slot = slotsForTemplate(store.project.templateId)[i];
        if (slot) return { panel, element, slot, panelIndex: i };
      }
    }
    return null;
  };

  // ── 캔버스 ────────────────────────────────────────────────
  const renderCanvasNow = (): void => {
    const svg = renderComicSvg(store.project, {
      mode: 'edit',
      selectedId: store.selectedId,
      selectedIds: store.selectedIds,
      activePanelId: store.activePanelId,
      guides: snapGuides,
      idPrefix: 'editor',
      highContrast: ctx.getSettings().highContrast,
    }) as SVGSVGElement;
    clearNode(dom.canvasStage);
    dom.canvasStage.appendChild(svg);
  };

  const scheduleCanvas = (): void => {
    if (rafId !== null) return;
    rafId = window.requestAnimationFrame(() => {
      rafId = null;
      renderCanvasNow();
    });
  };

  // ── 도구 패널 ─────────────────────────────────────────────
  const ensureToolsFresh = (): void => {
    const panel = getPanel(store.activePanelId) ?? store.project.panels[0];
    if (!panel) return;
    const bgKey = `${panel.id}:${JSON.stringify(panel.background)}`;
    if (renderedPanelId === panel.id && renderedBackgroundKey === bgKey) return;
    renderTools();
  };

  const renderTools = (): void => {
    const panel = getPanel(store.activePanelId) ?? store.project.panels[0];
    if (!panel) return;
    const panelIndex = panelIndexOf(store.project, panel.id);
    renderedPanelId = panel.id;
    renderedBackgroundKey = `${panel.id}:${JSON.stringify(panel.background)}`;
    renderToolPanel(
      dom.toolsPanel,
      {
        activeTool,
        panelLabel: `${panelIndex + 1}번째 칸`,
        background: panel.background,
      },
      {
        onSelectTool: (tool) => {
          activeTool = tool;
          renderTools();
        },
        onAdd: (type, partial) => addElementFromTool(type, partial),
        onBackground: (background) => {
          applyBackground(background);
          if (!store.selectedId) inspector.render();
          window.setTimeout(() => {
            const btn = dom.toolsPanel.querySelector<HTMLButtonElement>('.bg-option[aria-pressed="true"]');
            btn?.focus();
          }, 0);
        },
        onFocusMasthead: focusMastheadEditor,
        onMoreAction: (action) => handleMoreAction(action),
      },
    );
  };

  // ── 요소 목록 ─────────────────────────────────────────────
  const renderElements = (): void => {
    renderElementList(dom.elementsPanel, store.project, store.selectedIds, {
      onSelect: (id, panelId, additive) => {
        if (additive) store.toggleElementSelection(id);
        else store.selectElement(id, panelId);
      },
      onFocusInspector: () => inspector.focusFirst(),
    });
  };

  // ── 속성 패널 ─────────────────────────────────────────────
  const inspector: Inspector = new Inspector(dom.inspectorPanel, {
    getProject: () => store.project,
    getSelected: () => store.getSelected(),
    getSelectedName: () => {
      const id = store.selectedId;
      if (!id) return null;
      // Inspector가 렌더링할 때와 같은 이름 규칙을 쓴다.
      const names = buildNamesSnapshot();
      const base = names.get(id) ?? null;
      if (!base) return null;
      const count = store.selectedIds.length;
      return count > 1 ? `${base} 외 ${count - 1}개` : base;
    },
    getActivePanelId: () => store.activePanelId,
    getSelectedIds: () => [...store.selectedIds],
    onTextInput: (id, raw) => handleTextInput(id, raw),
    onPatchElement: (id, patch, opts) => handlePatchElement(id, patch, opts),
    onGeometry: (field, value) => handleGeometry(field, value),
    onAction: (action) => handleInspectorAction(action),
    onBackground: (background) => {
      applyBackground(background);
    },
    onMastheadInput: (field, value) => handleMastheadInput(field, value),
    onOpenPrompts: () => openPromptCardsModal(0),
    onPanelTruthTag: (tag) => handlePanelTruthTag(tag),
    onAlign: (mode) => handleAlign(mode),
    onDistribute: (axis) => handleDistribute(axis),
    onOpenStoryboard: () => openStoryboard(),
    onOpenTemplateChange: () => openTemplateChange(),
    onCutCardExport: () => exportCutCard(),
    onCutCardImport: () => importCutCard(),
  });

  let cachedNames: { project: ComicProject; names: Map<string, string> } | null = null;
  const buildNamesSnapshot = (): Map<string, string> => {
    if (cachedNames && cachedNames.project === store.project) return cachedNames.names;
    const names = buildElementNames(store.project);
    cachedNames = { project: store.project, names };
    return names;
  };

  const refreshSelectionViews = (): void => {
    ensureToolsFresh();
    renderElements();
    inspector.render();
    scheduleCanvas();
    updateHistoryButtons();
    syncTopbarTitle();
  };

  const refreshAll = (): void => {
    renderTools();
    renderElements();
    inspector.render();
    scheduleCanvas();
    updateHistoryButtons();
    syncTopbarTitle();
  };

  function syncTopbarTitle(): void {
    const title = store.project.title.trim() || '제목 없는 만화';
    titleEl.textContent = title;
    document.title = `${title} · 만화 신문 편집국`;
  }

  // ── 편집 동작 ─────────────────────────────────────────────
  const announceSelection = (): void => {
    if (!store.selectedId) return;
    const names = buildNamesSnapshot();
    const element = store.getSelected();
    if (!element) return;
    const base = names.get(element.id) ?? elementBaseLabel(element.type);
    const count = store.selectedIds.length;
    announce(count > 1 ? `${base} 외 ${count - 1}개 선택됨` : `${base} 선택됨`);
  };

  const storeEventHandler = (event: StoreEvent): void => {
    switch (event.type) {
      case 'live':
        updateHistoryButtons();
        syncTopbarTitle();
        inspector.syncGeometry(store.getSelected());
        scheduleCanvas();
        break;
      case 'change':
        updateHistoryButtons();
        syncTopbarTitle();
        inspector.syncGeometry(store.getSelected());
        renderElements();
        scheduleCanvas();
        break;
      case 'select':
        refreshSelectionViews();
        announceSelection();
        break;
      case 'history':
        refreshAll();
        announce('편집을 되돌리거나 다시 실행했어요.');
        break;
      case 'historyState':
        updateHistoryButtons();
        renderElements();
        break;
      case 'saveStatus':
        updateSaveChip(event.status);
        break;
      default:
        break;
    }
  };
  store.onEvent = storeEventHandler;

  function addElementFromTool(type: ComicElement['type'], partial: Record<string, unknown>): void {
    const panel = getPanel(store.activePanelId) ?? store.project.panels[0];
    if (!panel) return;
    const ctxInfo = getSlotForPanel(panel.id);
    if (!ctxInfo) return;
    const { slot } = ctxInfo;
    const base = createFromTool(type, partial, slot);
    const spot = findFreePlacement(
      panel,
      slot,
      { w: base.w, h: base.h },
      { x: base.x, y: base.y },
    );
    let created: ComicElement = clampToPanel({ ...base, x: spot.x, y: spot.y });
    created = autoSizeElement(created, slot, { shrink: true, balance: true, maxLines: 3 });
    created = clampToPanel(created);
    const result = store.addElement(created, '요소 추가');
    if (!result.ok) {
      const message =
        result.reason === 'panel-full'
          ? '이 칸에는 요소를 40개까지 넣을 수 있어요. 다른 칸을 골라 주세요.'
          : result.reason === 'total-full'
            ? '한 만화에는 요소를 모두 100개까지 넣을 수 있어요.'
            : '요소를 넣을 칸이 없어요.';
      showToast(message, 'error');
      announce(message);
      return;
    }
    refreshSelectionViews();
    announce(`${elementBaseLabel(created.type)}을(를) 추가했어요.`);
    if (created.type === 'bubble' || created.type === 'caption') {
      window.setTimeout(() => {
        const textarea = dom.inspectorPanel.querySelector<HTMLTextAreaElement>('textarea');
        textarea?.focus();
        textarea?.select();
      }, 0);
    }
  }

  function applyBackground(background: PanelBackground): void {
    const ctxInfo = getSlotForPanel(store.activePanelId);
    if (!ctxInfo) return;
    const { panel } = ctxInfo;
    const currentKey = JSON.stringify(panel.background);
    if (currentKey === JSON.stringify(background)) return;
    store.apply(
      (p) => ({
        ...p,
        panels: p.panels.map((item) => (item.id === panel.id ? { ...item, background } : item)),
      }),
      { label: '칸 배경 변경' },
    );
    renderTools();
  }

  function handleTextInput(id: string, raw: string): TextInputResult {
    const ctxInfo = getElementContext(id);
    if (!ctxInfo || (ctxInfo.element.type !== 'bubble' && ctxInfo.element.type !== 'caption')) {
      return { text: '', count: 0, max: 0 };
    }
    const max = ctxInfo.element.type === 'bubble' ? BUBBLE_MAX_CHARS : CAPTION_MAX_CHARS;
    if (containsPersonalPattern(raw)) {
      return {
        text: ctxInfo.element.text,
        count: textCount(ctxInfo.element.text),
        max,
        error: '연락처나 이름은 빼고 적어 주세요. 이메일·전화번호는 글에 쓸 수 없어요.',
      };
    }
    const cleaned = sanitizeMultiline(raw, max);
    store.updateCoalesced(
      (p) =>
        updateElementInProject(p, ctxInfo.panel.id, id, (element) => {
          if (element.type !== 'bubble' && element.type !== 'caption') return element;
          return autoSizeElement({ ...element, text: cleaned }, ctxInfo.slot, {
            shrink: false,
            balance: true,
            maxLines: 3,
          });
        }),
      '텍스트 입력',
    );
    return { text: cleaned, count: textCount(cleaned), max };
  }

  function patchLabel(patch: Record<string, unknown>): string {
    if ('truthTag' in patch) return '사실·상상 표시';
    if ('tail' in patch || 'autoTail' in patch) return '꼬리 방향';
    if ('fontSize' in patch || 'vertical' in patch) return '글자 모양';
    if ('position' in patch) return '자막 위치';
    if ('flipX' in patch) return '좌우 반전';
    return '요소 속성';
  }

  function handlePatchElement(
    id: string,
    patch: Record<string, unknown>,
    opts: PatchOptions = {},
  ): void {
    const ctxInfo = getElementContext(id);
    if (!ctxInfo) return;
    const { panel, slot } = ctxInfo;
    const mutate = (element: ComicElement): ComicElement => {
      let next = { ...element, ...patch } as ComicElement;
      if (opts.repositionCaption && next.type === 'caption') {
        next = autoSizeElement(next, slot, { shrink: false });
        const y = next.position === 'top' ? 4 : 100 - next.h - 4;
        next = { ...next, y: clamp(y, 0, 100 - next.h) };
      }
      if (opts.autoSize) {
        next = autoSizeElement(next, slot, {
          shrink: false,
          balance: next.type === 'bubble',
          maxLines: 3,
        });
      }
      return next;
    };
    if (opts.coalesce) {
      store.updateCoalesced(
        (p) => updateElementInProject(p, panel.id, id, mutate),
        patchLabel(patch),
      );
    } else {
      store.apply((p) => updateElementInProject(p, panel.id, id, mutate), {
        label: patchLabel(patch),
      });
    }
  }

  function handleGeometry(field: GeometryField, value: number): void {
    const selected = store.getSelected();
    if (!selected) return;
    const ctxInfo = getElementContext(selected.id);
    if (!ctxInfo) return;
    const { panel, slot } = ctxInfo;
    store.updateCoalesced(
      (p) =>
        updateElementInProject(p, panel.id, selected.id, (element) => {
          let next: ComicElement = { ...element, [field]: value };
          if (field === 'w') {
            if (next.type === 'bubble' || next.type === 'caption') {
              next = autoSizeElement(next, slot, {
                shrink: false,
                balance: next.type === 'bubble',
                maxLines: 3,
              });
            }
          }
          return next;
        }),
      '위치·크기 수정',
    );
    inspector.syncGeometry(store.getSelected());
  }

  function duplicateSelected(): void {
    const selected = store.getSelected();
    if (!selected) return;
    const ctxInfo = getElementContext(selected.id);
    if (!ctxInfo) return;
    const { panel, slot } = ctxInfo;
    const ids = store.selectedIds.length ? [...store.selectedIds] : [selected.id];
    const total = store.project.panels.reduce((sum, item) => sum + item.elements.length, 0);
    if (panel.elements.length + ids.length > 40) {
      const message = '이 칸에는 요소를 40개까지 넣을 수 있어요.';
      showToast(message, 'error');
      announce(message);
      return;
    }
    if (total + ids.length > 100) {
      const message = '한 만화에는 요소를 모두 100개까지 넣을 수 있어요.';
      showToast(message, 'error');
      announce(message);
      return;
    }
    const result = duplicateElements(panel, ids, slot);
    if (!result) return;
    const newIds = result.elements.map((el) => el.id);
    store.apply(
      (p) => ({
        ...p,
        panels: p.panels.map((item) => (item.id === panel.id ? result.panel : item)),
      }),
      { selectIds: newIds, panelId: panel.id, label: `요소 ${newIds.length}개 복제` },
    );
    refreshSelectionViews();
    const message = `${newIds.length}개 요소를 복제했어요.`;
    announce(message);
  }

  function deleteSelected(): void {
    const selected = store.getSelected();
    if (!selected) return;
    const ctxInfo = getElementContext(selected.id);
    if (!ctxInfo) return;
    const { panel } = ctxInfo;
    const ids = store.selectedIds.length ? [...store.selectedIds] : [selected.id];
    const wanted = new Set(ids);
    store.apply(
      (p) => ({
        ...p,
        panels: p.panels.map((item) => {
          if (item.id !== panel.id) return item;
          const remaining = item.elements.filter((el) => !wanted.has(el.id));
          return { ...item, elements: remaining.map((el, index) => ({ ...el, z: index })) };
        }),
      }),
      { select: null, panelId: panel.id, label: `요소 ${ids.length}개 삭제` },
    );
    refreshSelectionViews();
    announce(
      ids.length > 1
        ? `${ids.length}개 요소를 삭제했어요. 되돌리려면 Ctrl+Z를 누르세요.`
        : `${elementBaseLabel(selected.type)}을(를) 삭제했어요. 되돌리려면 Ctrl+Z를 누르세요.`,
    );
  }

  function copySelected(): void {
    const elements = store.getSelectedElements();
    if (!elements.length) {
      showToast('복사할 요소를 먼저 선택해 주세요.', 'info');
      return;
    }
    copiedElements = elements.map((item) => JSON.parse(JSON.stringify(item)) as ComicElement);
    showToast(`${copiedElements.length}개 요소를 복사했어요. 다른 칸을 골라 붙여넣을 수 있어요.`, 'success');
    announce(`${copiedElements.length}개 요소를 복사했어요.`);
  }

  function pasteCopied(): void {
    if (!copiedElements.length) {
      showToast('복사한 요소가 없어요. 요소를 고른 뒤 Ctrl/⌘+C로 복사해 주세요.', 'info');
      return;
    }
    const ctxInfo = getSlotForPanel(store.activePanelId) ?? getSlotForPanel(store.project.panels[0]?.id ?? '');
    if (!ctxInfo) return;
    const { panel, slot } = ctxInfo;
    const total = store.project.panels.reduce((sum, item) => sum + item.elements.length, 0);
    if (panel.elements.length + copiedElements.length > 40) {
      const message = '이 칸에는 요소를 40개까지 넣을 수 있어요. 붙여넣을 요소 수를 줄여 주세요.';
      showToast(message, 'error');
      announce(message);
      return;
    }
    if (total + copiedElements.length > 100) {
      const message = '한 만화에는 요소를 모두 100개까지 넣을 수 있어요.';
      showToast(message, 'error');
      announce(message);
      return;
    }
    const nextPanel = pasteElements(panel, copiedElements, slot);
    if (!nextPanel) return;
    const newIds = nextPanel.elements.slice(-copiedElements.length).map((el) => el.id);
    const targetIndex = panelIndexOf(store.project, panel.id);
    store.apply(
      (p) => ({
        ...p,
        panels: p.panels.map((item) => (item.id === panel.id ? nextPanel : item)),
      }),
      {
        selectIds: newIds,
        panelId: panel.id,
        label: `요소 ${newIds.length}개 붙여넣기`,
      },
    );
    refreshSelectionViews();
    const message = `${newIds.length}개 요소를 ${targetIndex + 1}번째 칸에 붙여넣었어요.`;
    showToast(message, 'success');
    announce(message);
  }

  function handleAlign(mode: AlignMode): void {
    const panel = getPanel(store.activePanelId);
    const ids = [...store.selectedIds];
    if (!panel || ids.length < 2) return;
    const changed = store.apply(
      (p) => {
        let didChange = false;
        const panels = p.panels.map((item) => {
          if (item.id !== panel.id) return item;
          const nextElements = alignElements(item.elements, ids, mode);
          if (nextElements === item.elements) return item;
          didChange = true;
          return { ...item, elements: nextElements };
        });
        return didChange ? { ...p, panels } : p;
      },
      { label: '요소 정렬' },
    );
    if (changed) {
      const message = '선택한 요소를 정렬했어요.';
      announce(message);
    }
  }

  function handleDistribute(axis: 'x' | 'y'): void {
    const panel = getPanel(store.activePanelId);
    const ids = [...store.selectedIds];
    if (!panel) return;
    if (ids.length < 3) {
      showToast('균등 배분은 요소 3개 이상을 골랐을 때 할 수 있어요.', 'info');
      return;
    }
    const changed = store.apply(
      (p) => {
        let didChange = false;
        const panels = p.panels.map((item) => {
          if (item.id !== panel.id) return item;
          const nextElements = distributeElements(item.elements, ids, axis);
          if (nextElements === item.elements) return item;
          didChange = true;
          return { ...item, elements: nextElements };
        });
        return didChange ? { ...p, panels } : p;
      },
      { label: axis === 'x' ? '가로 균등 배분' : '세로 균등 배분' },
    );
    if (changed) {
      const message = axis === 'x' ? '요소를 가로로 균등 배분했어요.' : '요소를 세로로 균등 배분했어요.';
      announce(message);
    }
  }

  function handlePanelTruthTag(tag: TruthTag | null): void {
    const panelId = store.activePanelId;
    if (!getPanel(panelId)) return;
    store.apply(
      (p) => ({
        ...p,
        panels: p.panels.map((panel) =>
          panel.id === panelId ? { ...panel, truthTag: tag ?? undefined } : panel,
        ),
      }),
      { label: '칸 사실·상상 표시' },
    );
  }

  function openTemplateChange(): void {
    openTemplateChangeModal(store.project, ({ project: next, message }) => {
      const keepPanelId = next.panels.some((panel) => panel.id === store.activePanelId)
        ? store.activePanelId
        : next.panels[0]?.id;
      const changed = store.apply(() => next, {
        select: null,
        panelId: keepPanelId,
        label: `템플릿 변경 (${getTemplate(next.templateId).label})`,
      });
      if (!changed) return;
      refreshAll();
      showToast(message, 'success');
      announce(message);
    });
  }

  function openStoryboard(): void {
    openStoryboardModal(store.project, ({ panels }) => {
      const changed = store.apply(
        (p) => ({
          ...p,
          panels: p.panels.map((panel, index) => {
            const value = panels[index];
            const nextPanel: Panel = { ...panel };
            const hasValue = value && (value.who || value.where || value.what || value.why);
            if (hasValue) nextPanel.storyboard = value;
            else delete nextPanel.storyboard;
            return nextPanel;
          }),
        }),
        { label: '스토리보드 메모' },
      );
      if (changed) {
        showToast('스토리보드 메모를 저장했어요.', 'success');
        announce('스토리보드 메모를 저장했어요.');
      }
    });
  }

  function restoreSnapshotProject(next: ComicProject): void {
    const current = store.project;
    const restored: ComicProject = { ...next, id: current.id, createdAt: current.createdAt };
    const keepPanelId = restored.panels.some((panel) => panel.id === store.activePanelId)
      ? store.activePanelId
      : restored.panels[0]?.id;
    const changed = store.apply(() => restored, {
      select: null,
      panelId: keepPanelId,
      label: '복원 지점 복원',
    });
    if (changed) {
      refreshAll();
      announce('복원 지점으로 되돌렸어요.');
    }
  }

  function openSnapshotsPanel(): void {
    openSnapshotsModal({
      project: store.project,
      onSaveNow: async () => {
        await recordProjectSnapshot(store.project, { force: true });
      },
      onRestore: (snapshotProject) => restoreSnapshotProject(snapshotProject),
    });
  }

  function exportCutCard(): void {
    const ctxInfo = getSlotForPanel(store.activePanelId);
    if (!ctxInfo) return;
    try {
      const text = serializeCutCard(store.project, ctxInfo.panelIndex);
      const filename = `comic-newsroom-cut_${compactDateLabel(store.project.masthead.dateLabel)}_${ctxInfo.panelIndex + 1}컷.json`;
      downloadTextFile(filename, text, 'application/json');
      showToast(`이 칸을 컷 카드로 저장했어요: ${filename}`, 'success');
      announce(`${ctxInfo.panelIndex + 1}번째 칸을 컷 카드로 내보냈어요.`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : '컷 카드를 내보내지 못했어요.', 'error');
    }
  }

  function importCutCard(): void {
    cutCardFileInput.value = '';
    cutCardFileInput.click();
  }

  async function handleCutCardFile(file: File): Promise<void> {
    if (file.size > MAX_CUT_CARD_BYTES) {
      await openMessageDialog({
        title: '컷 카드를 가져오지 못했어요',
        message: '컷 카드는 500KB(500,000바이트) 이하여야 해요.',
      });
      return;
    }
    let text: string;
    try {
      text = await file.text();
    } catch {
      await openMessageDialog({ title: '컷 카드를 가져오지 못했어요', message: '파일을 읽지 못했어요.' });
      return;
    }
    const parsed = parseCutCardImport(text);
    if (!parsed.ok) {
      await openMessageDialog({ title: '컷 카드를 가져오지 못했어요', message: parsed.error });
      return;
    }
    const target = getPanel(store.activePanelId) ?? store.project.panels[0];
    if (!target) return;
    const targetIndex = panelIndexOf(store.project, target.id);
    if (target.elements.length) {
      const ok = await openConfirm({
        title: '이 칸을 컷 카드로 바꿀까요?',
        message: `“${parsed.cut.sourceTitle || '친구 작품'}”의 ${parsed.cut.panelIndex + 1}번째 컷(요소 ${parsed.cut.panel.elements.length}개)으로 ${targetIndex + 1}번째 칸을 바꿔요. 지금 칸의 요소는 사라지지만 Ctrl/⌘+Z로 되돌릴 수 있어요.`,
        confirmLabel: '컷 카드 넣기',
        cancelLabel: '취소',
        danger: false,
      });
      if (!ok) return;
    }
    try {
      const merged = mergeCutIntoProject(store.project, target.id, parsed.cut.panel);
      const changed = store.apply(() => merged, {
        select: null,
        panelId: target.id,
        label: '컷 카드 합치기',
      });
      if (!changed) return;
      refreshAll();
      const message = `컷 카드를 ${targetIndex + 1}번째 칸에 넣었어요.`;
      showToast(message, 'success');
      announce(message);
    } catch (error) {
      await openMessageDialog({
        title: '컷 카드를 넣지 못했어요',
        message: error instanceof Error ? error.message : '잘못된 컷 카드예요.',
      });
    }
  }

  function handleMoreAction(action: MoreAction): void {
    switch (action) {
      case 'template':
        openTemplateChange();
        break;
      case 'storyboard':
        openStoryboard();
        break;
      case 'transcript':
        openTranscriptModal(store.project);
        break;
      case 'history':
        openHistoryModal(store);
        break;
      case 'snapshots':
        openSnapshotsPanel();
        break;
      case 'exhibition':
        void openExhibitionModal(store.project.id);
        break;
      default:
        break;
    }
  }

  function handleInspectorAction(action: InspectorAction): void {
    const selected = store.getSelected();
    if (!selected) return;
    if (action === 'delete') {
      deleteSelected();
      return;
    }
    if (action === 'duplicate') {
      duplicateSelected();
      return;
    }
    if (action === 'copy') {
      copySelected();
      return;
    }
    if (action === 'paste') {
      pasteCopied();
      return;
    }
    const ctxInfo = getElementContext(selected.id);
    if (!ctxInfo) return;
    const { panel } = ctxInfo;
    if (action === 'flip') {
      handlePatchElement(selected.id, { flipX: !(selected.flipX === true) });
      inspector.render();
      return;
    }
    const dir = action === 'front' ? 'front' : 'back';
    const ids = store.selectedIds.length ? [...store.selectedIds] : [selected.id];
    store.apply(
      (p) => ({
        ...p,
        panels: p.panels.map((item) => {
          if (item.id !== panel.id) return item;
          let next = item;
          for (const id of ids) next = reorderZ(next, id, dir);
          return next;
        }),
      }),
      { label: '순서 변경' },
    );
    announce(
      ids.length > 1
        ? `${ids.length}개 요소를 ${action === 'front' ? '맨 앞' : '맨 뒤'}으로 옮겼어요.`
        : action === 'front'
          ? '요소를 맨 앞으로 가져왔어요.'
          : '요소를 맨 뒤로 보냈어요.',
    );
  }

  function handleMastheadInput(field: MastheadField, raw: string): MastheadInputResult {
    const limits: Record<MastheadField, number> = {
      paperName: PROJECT_LIMITS.paperName.max,
      title: PROJECT_LIMITS.title.max,
      subtitle: PROJECT_LIMITS.subtitle.max,
      authorAlias: PROJECT_LIMITS.authorAlias.max,
    };
    const max = limits[field];
    if (containsPersonalPattern(raw)) {
      const currentValue =
        field === 'title'
          ? store.project.title
          : field === 'subtitle'
            ? store.project.subtitle ?? ''
            : store.project.masthead[field];
      return {
        ok: false,
        value: currentValue,
        max,
        error: '연락처나 이름은 빼고 적어 주세요. 이메일·전화번호는 머리말에 넣을 수 없어요.',
      };
    }
    const cleaned = cleanText(raw, max);
    if (field !== 'subtitle' && field !== 'authorAlias' && cleaned.length === 0) {
      return {
        ok: false,
        value: cleaned,
        max,
        error: field === 'paperName' ? '제호를 한 글자 이상 적어 주세요.' : '작품 제목을 한 글자 이상 적어 주세요.',
      };
    }

    const project = store.project;
    const currentValue =
      field === 'title'
        ? project.title
        : field === 'subtitle'
          ? project.subtitle ?? ''
          : project.masthead[field];
    if (currentValue !== cleaned) {
      store.updateCoalesced(
        (p) => {
          if (field === 'title') return { ...p, title: cleaned };
          if (field === 'subtitle') return { ...p, subtitle: cleaned || undefined };
          return { ...p, masthead: { ...p.masthead, [field]: cleaned } };
        },
        '머리말 수정',
      );
    }
    return { ok: true, value: cleaned, max };
  }

  function focusMastheadEditor(): void {
    if (store.selectedId) {
      store.selectElement(null, store.activePanelId);
    }
    inspector.render();
    const input = dom.inspectorPanel.querySelector<HTMLInputElement>('#insp-paperName');
    input?.focus();
    input?.select();
    announce('머리말 입력으로 이동했어요.');
  }

  // ── 내보내기 동작 ─────────────────────────────────────────
  async function handlePngDownload(): Promise<void> {
    if (pngBusy) return;
    pngBusy = true;
    pngBtn.disabled = true;
    const label = pngBtn.querySelector('span');
    const previousLabel = label?.textContent ?? 'PNG 저장';
    if (label) label.textContent = '만드는 중…';
    try {
      const { filename } = await downloadProjectPng(store.project);
      showToast(`PNG로 저장했어요: ${filename}`, 'success');
    } catch (error) {
      await openMessageDialog({
        title: 'PNG를 저장하지 못했어요',
        message:
          error instanceof Error
            ? `${error.message} 잠시 후 다시 시도해 주세요.`
            : '잠시 후 다시 시도해 주세요.',
      });
    } finally {
      pngBusy = false;
      pngBtn.disabled = false;
      if (label) label.textContent = previousLabel;
    }
  }

  function handlePrint(): void {
    printComic(store.project, { highContrast: ctx.getSettings().highContrast });
  }

  function handleJsonExport(): void {
    const text = serializeProject(store.project);
    const filename = projectExportFilename(store.project);
    downloadTextFile(filename, text, 'application/json');
    showToast(`프로젝트 JSON을 저장했어요: ${filename}`, 'success');
  }

  // ── 포인터·키보드·수명주기 ────────────────────────────────
  const detachPointer = attachCanvasPointer(dom.canvasStage, {
    getProject: () => store.project,
    getSelectedId: () => store.selectedId,
    getSelectedIds: () => [...store.selectedIds],
    getSvg: () => dom.canvasStage.querySelector<SVGSVGElement>('svg.comic-svg--edit'),
    selectElement: (id, panelId) => {
      if (store.selectedId === id && store.selectedIds.length <= 1 && (!panelId || store.activePanelId === panelId)) return;
      store.selectElement(id, panelId);
    },
    toggleElementSelection: (id) => store.toggleElementSelection(id),
    selectPanel: (panelId) => {
      if (!store.selectedId && store.activePanelId === panelId) return;
      store.selectPanel(panelId);
    },
    beginTransaction: (label) => store.beginTransaction(label ?? '편집'),
    updateLive: (mutator) => store.updateLive(mutator),
    commitTransaction: () => store.commitTransaction(),
    cancelTransaction: () => store.cancelTransaction(),
    setSnapGuides: (guides) => {
      snapGuides = guides;
      scheduleCanvas();
    },
    activateElement: (id) => {
      store.selectElement(id);
      const element = store.getSelected();
      if (element && (element.type === 'bubble' || element.type === 'caption')) {
        const textarea = dom.inspectorPanel.querySelector<HTMLTextAreaElement>('textarea');
        textarea?.focus();
        textarea?.select();
      } else {
        inspector.focusFirst();
      }
    },
  });

  const selectPanelByOffset = (offset: number): void => {
    const panels = store.project.panels;
    if (!panels.length) return;
    const current = Math.max(0, panelIndexOf(store.project, store.activePanelId));
    const targetIndex = (current + offset + panels.length) % panels.length;
    const target = panels[targetIndex];
    store.selectPanel(target.id);
    announce(`${targetIndex + 1}번째 칸으로 이동했어요.`);
  };

  const detachKeyboard = attachEditorKeyboard({
    hasSelection: () => store.selectedId !== null,
    moveSelected: (dx, dy) => {
      const selected = store.getSelected();
      if (!selected) return;
      const ctxInfo = getElementContext(selected.id);
      if (!ctxInfo) return;
      const ids = store.selectedIds.length ? [...store.selectedIds] : [selected.id];
      store.updateCoalesced(
        (p) => {
          let next = p;
          for (const id of ids) {
            next = updateElementInProject(next, ctxInfo.panel.id, id, (element) => ({
              ...element,
              x: element.x + dx,
              y: element.y + dy,
            }));
          }
          return next;
        },
        ids.length > 1 ? '선택 요소 함께 이동' : '방향키 이동',
      );
    },
    deleteSelected: () => deleteSelected(),
    duplicateSelected: () => duplicateSelected(),
    undo: () => {
      store.undo();
    },
    redo: () => {
      store.redo();
    },
    deselect: () => {
      if (store.selectedId) store.selectElement(null);
    },
    selectPrevPanel: () => selectPanelByOffset(-1),
    selectNextPanel: () => selectPanelByOffset(1),
    bringToFront: () => {
      if (store.selectedId) handleInspectorAction('front');
    },
    sendToBack: () => {
      if (store.selectedId) handleInspectorAction('back');
    },
    selectAllInPanel: () => {
      const panel = getPanel(store.activePanelId);
      if (!panel || !panel.elements.length) return;
      store.selectMany(panel.elements.map((element) => element.id), panel.id);
      announce(`${panel.elements.length}개 요소를 모두 선택했어요.`);
    },
    copySelected: () => copySelected(),
    pasteCopied: () => pasteCopied(),
  });

  const onBeforeUnload = (): void => {
    void store.flushSave();
  };
  const onVisibilityChange = (): void => {
    if (document.visibilityState === 'hidden') void store.flushSave();
  };
  window.addEventListener('beforeunload', onBeforeUnload);
  document.addEventListener('visibilitychange', onVisibilityChange);

  ctx.setPrintProvider(() =>
    prepareComicPrint(store.project, { highContrast: ctx.getSettings().highContrast }),
  );

  // ── 첫 렌더 ───────────────────────────────────────────────
  updateSaveChip('saved');
  refreshAll();
  document.title = `${store.project.title} · 만화 신문 편집국`;

  // 디버그·테스트용 최소 핸들(전역 오염 없이 DOM dataset으로만 노출)
  dom.shell.dataset.projectId = store.project.id;

  return {
    cleanup: async () => {
      try {
        await store.flushSave();
      } catch {
        // 화면을 떠날 때는 저장 실패 배너를 보여 줄 수 없으므로 무시한다.
      }
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      detachPointer();
      detachKeyboard();
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      ctx.setPrintProvider(null);
      store.onEvent = undefined;
      store.destroy();
      document.body.classList.remove('editor-open');
      document.title = '만화 신문 편집국';
    },
  };
}

