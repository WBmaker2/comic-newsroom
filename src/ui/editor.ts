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
import { registerFlushSave } from '../app/bridge';
import { ProjectTabLock, createLockChannel } from '../app/tab-lock';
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
  moveElementOrder,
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
import { downloadTextFile } from '../export/download';
import { projectCutCardFilename, projectPrivacyWarning } from '../export/file-names';
import {
  MAX_CUT_CARD_BYTES,
  mergeCutIntoProject,
  parseCutCardImport,
  serializeCutCard,
} from '../export/cut-card';
import { prepareComicPrint, printComic } from '../export/print';

const SAVE_ERROR_TEXT = '이 기기 저장 공간이 부족해요. 사용하지 않는 작품을 정리해 주세요.';

function round2Number(value: number): number {
  return Math.round(value * 100) / 100;
}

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
  canvasScroll: HTMLElement;
  canvasTools: HTMLElement;
  editorGuide: HTMLElement;
  readonlyBanner: HTMLElement;
  inspectorPanel: HTMLElement;
  saveErrorBanner: HTMLElement;
  layout: HTMLElement;
} {
  const toolsPanel = el('section', { class: 'tools-panel', id: 'tools-panel', 'aria-label': '요소 도구' });
  const elementsPanel = el('section', { class: 'elements-panel', id: 'elements-panel', 'aria-label': '요소 목록' });
  const canvasStage = el('div', {
    class: 'canvas-stage',
    'data-testid': 'canvas-stage',
    'aria-label': '만화 편집 캔버스. 요소 목록과 속성 패널에서도 편집할 수 있어요.',
  });
  const canvasScroll = el('div', { class: 'canvas-scroll' }, [canvasStage]);
  const canvasTools = el('div', { class: 'canvas-toolbar', 'aria-label': '캔버스 확대와 축소' });
  const editorGuide = el('div', { class: 'editor-guide' });
  const readonlyBanner = el(
    'div',
    { class: 'readonly-banner', role: 'status', 'data-testid': 'readonly-banner', hidden: true },
    [icon('lock', 18), el('span', {}, '다른 탭에서 이 작품을 편집하고 있어요. 이 탭은 읽기 전용이에요. 작품을 내보내거나 미리보기만 할 수 있어요.')],
  );
  const saveErrorBanner = el(
    'div',
    { class: 'save-error-banner', role: 'alert', 'data-testid': 'save-error-banner', hidden: true },
    [icon('alert', 18), el('span', {}, SAVE_ERROR_TEXT)],
  );
  const canvasPanel = el('section', { class: 'canvas-panel', 'aria-label': '편집 캔버스' }, [
    saveErrorBanner,
    readonlyBanner,
    editorGuide,
    canvasTools,
    canvasScroll,
    el('p', { class: 'canvas-hint' }, [
      icon('info', 16),
      el('span', {}, '칸을 누르고 요소를 끌어 옮겨 보세요. 모서리 핸들은 크기, 위쪽 동그라미는 회전(15° 스냅), Shift+드래그는 스냅 잠시 끄기예요. 도구를 캔버스로 끌어다 놓아도 돼요.'),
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
  return { shell, topbar, toolsPanel, elementsPanel, canvasPanel, canvasStage, canvasScroll, canvasTools, editorGuide, readonlyBanner, inspectorPanel, saveErrorBanner, layout };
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

  // ── 같은 작품 다중 탭 편집 잠금 ─────────────────────────────
  let readOnly = false;
  let onStolenHandler: (() => void) | null = null;
  const tabLock = new ProjectTabLock(loadedProject.id, {
    channel: createLockChannel(),
    onStolen: () => onStolenHandler?.(),
  });
  if (tabLock.acquire() === 'blocked') {
    const continueBtn = el(
      'button',
      {
        type: 'button',
        class: 'btn btn--accent',
        'data-testid': 'lock-continue',
        on: {
          click: () => {
            tabLock.steal();
            ctx.refreshView();
          },
        },
      },
      [icon('lock', 18), '이 탭에서 계속 편집'],
    );
    container.appendChild(
      el('div', { class: 'site-shell flow-shell editor-lock-page' }, [
        createFlowHeader(4),
        el('main', { class: 'page flow-page editor-lock-screen', 'data-testid': 'editor-lock-screen' }, [
          el('p', { class: 'eyebrow' }, '다른 탭에서 편집 중'),
          el('h1', {}, '이 작품은 다른 탭에서 편집하고 있어요'),
          el('p', { class: 'flow-lead' }, '같은 작품을 두 탭에서 동시에 고치면 나중에 저장한 내용이 다른 내용을 덮어쓸 수 있어요. 한 탭에서 먼저 마무리하거나, 이 탭에서 계속 편집할지 골라 주세요.'),
          el('div', { class: 'hero-actions' }, [
            el('a', { class: 'btn btn--outline btn--lg', href: '#/home' }, [icon('arrowLeft', 18), '홈으로']),
            continueBtn,
          ]),
        ]),
      ]),
    );
    return {
      cleanup: () => {
        tabLock.release();
      },
    };
  }
  const store = new EditorStore(loadedProject, {
    save: async (next) => {
      if (readOnly) return;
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
    'aria-label': '컷 카드 JSON 파일 선택',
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
          previewOpened = true;
          renderGuide();
          openPreviewModal({
            project: store.project,
            highContrast: ctx.getSettings().highContrast,
            descriptiveFileNames: ctx.getSettings().descriptiveFileNames,
            rubric: ctx.getSettings().lessonRubric,
            onSaveAltText: saveAltText,
            onPrint: (paper) =>
              printComic(store.project, {
                highContrast: ctx.getSettings().highContrast,
                paper: paper === 'a3' ? 'a3' : 'a4',
              }),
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
  const simpleMode = ctx.getSettings().simpleMode === true;
  if (simpleMode) dom.shell.classList.add('is-simple-mode');
  let activeTool: ToolId = simpleMode ? 'figure' : 'figure';
  let snapGuides: CanvasGuides | null = null;
  let renderedPanelId: string | null = null;
  let renderedBackgroundKey: string | null = null;
  let rafId: number | null = null;
  let pngBusy = false;
  let copiedElements: ComicElement[] = [];
  let previewOpened = false;
  let zoom = 1;
  let contextMenu: HTMLElement | null = null;
  let longPressTimer: ReturnType<typeof setTimeout> | null = null;
  let longPressStart: { x: number; y: number; elementId: string } | null = null;
  const TIP_KEY = 'comic-newsroom:v1:editor-tip-dismissed';
  let tipDismissed = false;
  try {
    tipDismissed = localStorage.getItem(TIP_KEY) === '1';
  } catch {
    tipDismissed = false;
  }

  // ── 수업 모드 안내·체크리스트·처음 사용 팁 ─────────────────
  function renderGuide(): void {
    clearNode(dom.editorGuide);
    const total = store.project.panels.reduce((sum, panel) => sum + panel.elements.length, 0);
    if (simpleMode) {
      const steps: Array<{ label: string; done: boolean; note?: string }> = [
        { label: '소식 읽기', done: true },
        { label: '확인 퀴즈', done: true, note: store.project.checkSkipped ? '건너뜀' : '완료' },
        { label: '템플릿 고르기', done: true },
        { label: '만화 만들기', done: total > 0, note: total > 0 ? `요소 ${total}개` : '요소를 넣어 보세요' },
        { label: '미리보기·전시', done: previewOpened, note: previewOpened ? '확인함' : '미리보기를 열어 보세요' },
      ];
      const list = el('ol', { class: 'editor-checklist-list' });
      steps.forEach((step, index) => {
        list.appendChild(
          el(
            'li',
            {
              class: `editor-checklist-item${step.done ? ' is-done' : ''}`,
              'data-testid': `checklist-step-${index + 1}`,
              'aria-label': `${index + 1}단계 ${step.label} ${step.done ? '완료' : '남음'}${step.note ? ` (${step.note})` : ''}`,
            },
            [
              el('span', { class: 'editor-checklist-mark', 'aria-hidden': 'true' }, step.done ? icon('check', 14) : String(index + 1)),
              el('span', { class: 'editor-checklist-text' }, [
                el('strong', {}, step.label),
                step.note ? el('small', {}, step.note) : null,
              ]),
            ],
          ),
        );
      });
      dom.editorGuide.appendChild(
        el('section', { class: 'editor-checklist', 'aria-label': '수업 모드 5단계 체크리스트' }, [
          el('div', { class: 'editor-checklist-head' }, [
            el('strong', {}, '오늘의 만화 신문 만들기'),
            el(
              'button',
              {
                type: 'button',
                class: 'btn btn--ghost btn--sm',
                'data-testid': 'exit-simple-mode',
                on: {
                  click: () => {
                    ctx.updateSettings({ simpleMode: false });
                    ctx.refreshView();
                  },
                },
              },
              '자세히 보기',
            ),
          ]),
          list,
        ]),
      );
    }
    if (!simpleMode && !tipDismissed) {
      dom.editorGuide.appendChild(
        el('div', { class: 'editor-tip', role: 'note', 'data-testid': 'editor-tip' }, [
          icon('info', 16),
          el('p', {}, [
            el('strong', {}, '처음이세요? '),
            '① 왼쪽 도구를 고르고 ② 칸을 누른 뒤 ③ 요소를 끌어 옮겨 보세요. 도구를 캔버스로 끌어다 놓아도 돼요. 두 번 누르면 글을 바로 고칠 수 있어요.',
          ]),
          el(
            'button',
            {
              type: 'button',
              class: 'btn btn--ghost btn--sm',
              'data-testid': 'dismiss-editor-tip',
              on: {
                click: () => {
                  tipDismissed = true;
                  try {
                    localStorage.setItem(TIP_KEY, '1');
                  } catch {
                    // 무시
                  }
                  renderGuide();
                },
              },
            },
            '확인했어요',
          ),
        ]),
      );
    }
  }

  // ── 캔버스 확대·축소(버튼 + 두 손가락 핀치) ────────────────
  const zoomLabel = el('span', { class: 'canvas-zoom-label', 'data-testid': 'zoom-label', 'aria-live': 'polite' }, '100%');
  const applyZoom = (next: number): void => {
    zoom = Math.max(0.8, Math.min(2, Math.round(next * 100) / 100));
    dom.canvasStage.style.width = zoom === 1 ? '' : `${Math.round(zoom * 100)}%`;
    dom.canvasStage.style.maxWidth = zoom > 1 ? 'none' : '';
    zoomLabel.textContent = `${Math.round(zoom * 100)}%`;
  };
  dom.canvasTools.append(
    el(
      'button',
      {
        type: 'button',
        class: 'btn btn--ghost btn--icon canvas-zoom-btn',
        'aria-label': '캔버스 축소',
        title: '축소',
        'data-testid': 'zoom-out',
        on: { click: () => applyZoom(zoom - 0.1) },
      },
      icon('zoomOut', 18),
    ),
    zoomLabel,
    el(
      'button',
      {
        type: 'button',
        class: 'btn btn--ghost btn--icon canvas-zoom-btn',
        'aria-label': '캔버스 확대',
        title: '확대',
        'data-testid': 'zoom-in',
        on: { click: () => applyZoom(zoom + 0.1) },
      },
      icon('zoomIn', 18),
    ),
    el(
      'button',
      {
        type: 'button',
        class: 'btn btn--ghost btn--sm canvas-zoom-btn',
        'data-testid': 'zoom-reset',
        on: { click: () => applyZoom(1) },
      },
      '100%',
    ),
    el('span', { class: 'canvas-zoom-tip' }, '두 손가락으로도 확대·축소할 수 있어요'),
  );
  let pinchStart: { dist: number; zoom: number } | null = null;
  const touchDistance = (touches: TouchList): number =>
    Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);
  const onCanvasTouchStart = (event: TouchEvent): void => {
    if (event.touches.length === 2) {
      pinchStart = { dist: Math.max(1, touchDistance(event.touches)), zoom };
    }
  };
  const onCanvasTouchMove = (event: TouchEvent): void => {
    if (event.touches.length === 2 && pinchStart) {
      event.preventDefault();
      applyZoom((pinchStart.zoom * touchDistance(event.touches)) / pinchStart.dist);
    }
  };
  const onCanvasTouchEnd = (event: TouchEvent): void => {
    if (event.touches.length < 2) pinchStart = null;
  };
  dom.canvasScroll.addEventListener('touchstart', onCanvasTouchStart, { passive: true });
  dom.canvasScroll.addEventListener('touchmove', onCanvasTouchMove, { passive: false });
  dom.canvasScroll.addEventListener('touchend', onCanvasTouchEnd, { passive: true });
  dom.canvasScroll.addEventListener('touchcancel', onCanvasTouchEnd, { passive: true });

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

  // ── 도구에서 캔버스로 끌어다 놓기 ─────────────────────────
  const onCanvasDragOver = (event: DragEvent): void => {
    if (readOnly) return;
    if (event.dataTransfer?.types.includes('application/x-comic-tool')) {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
      dom.canvasScroll.classList.add('is-drop-target');
    }
  };
  const onCanvasDragLeave = (event: DragEvent): void => {
    const related = event.relatedTarget as Node | null;
    if (!related || !dom.canvasScroll.contains(related)) dom.canvasScroll.classList.remove('is-drop-target');
  };
  const onCanvasDrop = (event: DragEvent): void => {
    dom.canvasScroll.classList.remove('is-drop-target');
    if (readOnly) return;
    const raw = event.dataTransfer?.getData('application/x-comic-tool');
    if (!raw) return;
    event.preventDefault();
    let parsed: { type?: unknown; partial?: unknown } | null = null;
    try {
      parsed = JSON.parse(raw) as { type?: unknown; partial?: unknown };
    } catch {
      parsed = null;
    }
    const type = parsed?.type;
    if (
      type !== 'figure' &&
      type !== 'bubble' &&
      type !== 'caption' &&
      type !== 'prop' &&
      type !== 'effect'
    ) {
      return;
    }
    const partial =
      parsed && typeof parsed.partial === 'object' && parsed.partial !== null
        ? (parsed.partial as Record<string, unknown>)
        : {};
    const svg = dom.canvasStage.querySelector<SVGSVGElement>('svg.comic-svg--edit');
    if (!svg) return;
    const ctm = svg.getScreenCTM();
    if (!ctm) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(ctm.inverse());
    const slots = slotsForTemplate(store.project.templateId);
    const panelIndex = slots.findIndex(
      (slot) => point.x >= slot.x && point.x <= slot.x + slot.w && point.y >= slot.y && point.y <= slot.y + slot.h,
    );
    if (panelIndex < 0) return;
    const panel = store.project.panels[panelIndex];
    if (!panel) return;
    store.selectPanel(panel.id);
    addElementFromTool(type, partial, { panelId: panel.id, pageX: point.x, pageY: point.y });
  };
  dom.canvasScroll.addEventListener('dragover', onCanvasDragOver);
  dom.canvasScroll.addEventListener('dragleave', onCanvasDragLeave);
  dom.canvasScroll.addEventListener('drop', onCanvasDrop);

  // ── 길게 눌러 빠른 메뉴(터치) ─────────────────────────────
  const closeContextMenu = (): void => {
    if (contextMenu) {
      contextMenu.remove();
      contextMenu = null;
    }
    document.removeEventListener('pointerdown', onDocPointerDownForMenu, true);
    document.removeEventListener('keydown', onMenuKeydown, true);
    window.removeEventListener('resize', closeContextMenu);
    window.removeEventListener('scroll', closeContextMenu, true);
  };
  function onMenuKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeContextMenu();
    }
  }
  function onDocPointerDownForMenu(event: PointerEvent): void {
    if (contextMenu && event.target instanceof Node && contextMenu.contains(event.target)) return;
    closeContextMenu();
  }
  function openContextMenu(clientX: number, clientY: number, elementId: string): void {
    if (readOnly) return;
    closeContextMenu();
    const ctxInfo = getElementContext(elementId);
    if (!ctxInfo) return;
    store.selectElement(elementId, ctxInfo.panel.id);
    const item = (label: string, testId: string, action: () => void, danger = false) =>
      el(
        'button',
        {
          type: 'button',
          role: 'menuitem',
          class: `canvas-context-item${danger ? ' canvas-context-item--danger' : ''}`,
          'data-testid': testId,
          on: {
            click: () => {
              closeContextMenu();
              action();
            },
          },
        },
        label,
      );
    const menu = el('div', { class: 'canvas-context-menu', role: 'menu', 'data-testid': 'context-menu', 'aria-label': '요소 빠른 메뉴' }, [
      el('strong', { class: 'canvas-context-title' }, buildNamesSnapshot().get(elementId) ?? '요소'),
      item('복제', 'ctx-duplicate', () => duplicateSelected()),
      item('맨 앞으로', 'ctx-front', () => handleInspectorAction('front')),
      item('맨 뒤로', 'ctx-back', () => handleInspectorAction('back')),
      item('삭제', 'ctx-delete', () => deleteSelected(), true),
      item('닫기', 'ctx-close', () => undefined),
    ]);
    document.body.appendChild(menu);
    const rect = menu.getBoundingClientRect();
    const x = Math.min(Math.max(8, clientX - rect.width / 2), Math.max(8, window.innerWidth - rect.width - 8));
    const y = Math.min(Math.max(8, clientY - rect.height - 12), Math.max(8, window.innerHeight - rect.height - 8));
    menu.style.left = `${Math.round(x)}px`;
    menu.style.top = `${Math.round(y)}px`;
    contextMenu = menu;
    document.addEventListener('pointerdown', onDocPointerDownForMenu, true);
    document.addEventListener('keydown', onMenuKeydown, true);
    window.addEventListener('resize', closeContextMenu);
    window.addEventListener('scroll', closeContextMenu, true);
  }
  const onLongPressDown = (event: PointerEvent): void => {
    if (readOnly || event.pointerType !== 'touch') return;
    const target = event.target instanceof Element ? event.target : null;
    if (!target || target.closest('[data-handle]')) return;
    const elementEl = target.closest('[data-element-id]');
    const id = elementEl?.getAttribute('data-element-id');
    if (!id) return;
    if (longPressTimer !== null) clearTimeout(longPressTimer);
    longPressStart = { x: event.clientX, y: event.clientY, elementId: id };
    longPressTimer = setTimeout(() => {
      longPressTimer = null;
      const start = longPressStart;
      longPressStart = null;
      if (start) openContextMenu(start.x, start.y, start.elementId);
    }, 550);
  };
  const cancelLongPress = (event?: PointerEvent): void => {
    if (event && longPressStart) {
      const dist = Math.hypot(event.clientX - longPressStart.x, event.clientY - longPressStart.y);
      if (dist < 9 && event.type === 'pointermove') return;
    }
    if (longPressTimer !== null) {
      clearTimeout(longPressTimer);
      longPressTimer = null;
    }
    longPressStart = null;
  };
  dom.canvasStage.addEventListener('pointerdown', onLongPressDown, true);
  dom.canvasStage.addEventListener('pointermove', cancelLongPress, true);
  dom.canvasStage.addEventListener('pointerup', cancelLongPress, true);
  dom.canvasStage.addEventListener('pointercancel', cancelLongPress, true);

  // ── 만화 글 설명·근거 메모 ────────────────────────────────
  function saveAltText(raw: string): void {
    if (readOnly) return;
    const cleaned = sanitizeMultiline(raw, 500);
    if (containsPersonalPattern(cleaned)) {
      showToast('만화 설명글에 연락처나 이메일처럼 개인정보로 보이는 내용은 넣을 수 없어요.', 'error');
      return;
    }
    const changed = store.apply(
      (p) => ({ ...p, altText: cleaned || undefined }),
      { label: '만화 글 설명' },
    );
    if (changed) {
      scheduleCanvas();
      showToast(cleaned ? '만화 설명글을 저장했어요.' : '자동 요약 설명으로 되돌렸어요.', 'success');
    }
  }

  function handlePanelEvidence(raw: string): void {
    if (readOnly) return;
    const panelId = store.activePanelId;
    if (!getPanel(panelId)) return;
    const cleaned = cleanText(raw, 60);
    if (containsPersonalPattern(cleaned)) {
      showToast('근거 메모에 연락처나 이메일처럼 개인정보로 보이는 내용은 넣을 수 없어요.', 'error');
      return;
    }
    store.updateCoalesced(
      (p) => ({
        ...p,
        panels: p.panels.map((panel) =>
          panel.id === panelId ? { ...panel, evidence: cleaned || undefined } : panel,
        ),
      }),
      '칸 근거 메모',
    );
  }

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
        simpleMode,
      },
      {
        onSelectTool: (tool) => {
          activeTool = tool;
          renderTools();
        },
        onAdd: (type, partial) => addElementFromTool(type, partial),
        onTrayDragStart: (event, type, partial) => {
          if (readOnly) {
            event.preventDefault();
            return;
          }
          if (event.dataTransfer) {
            event.dataTransfer.effectAllowed = 'copy';
            event.dataTransfer.setData('application/x-comic-tool', JSON.stringify({ type, partial }));
            event.dataTransfer.setData('text/plain', `${type} 추가`);
          }
        },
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
      onReorder: (dragId, targetId, panelId) => {
        if (readOnly) return;
        const changed = store.apply(
          (p) => {
            let didChange = false;
            const panels = p.panels.map((panel) => {
              if (panel.id !== panelId) return panel;
              const nextElements = moveElementOrder(panel.elements, dragId, targetId);
              if (nextElements === panel.elements) return panel;
              didChange = true;
              return { ...panel, elements: nextElements };
            });
            return didChange ? { ...p, panels } : p;
          },
          { label: '레이어 순서 변경' },
        );
        if (changed) {
          refreshSelectionViews();
          announce('레이어 순서를 바꿨어요.');
        }
      },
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
    onPanelEvidence: (text) => handlePanelEvidence(text),
    isSimpleMode: () => simpleMode,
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
    renderGuide();
  };

  const refreshAll = (): void => {
    renderTools();
    renderElements();
    inspector.render();
    scheduleCanvas();
    updateHistoryButtons();
    syncTopbarTitle();
    renderGuide();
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
        renderGuide();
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

  function addElementFromTool(
    type: ComicElement['type'],
    partial: Record<string, unknown>,
    drop?: { panelId: string; pageX: number; pageY: number },
  ): void {
    if (readOnly) return;
    const panel = (drop ? getPanel(drop.panelId) : getPanel(store.activePanelId)) ?? store.project.panels[0];
    if (!panel) return;
    const ctxInfo = getSlotForPanel(panel.id);
    if (!ctxInfo) return;
    const { slot } = ctxInfo;
    const base = createFromTool(type, partial, slot);
    let spot: { x: number; y: number };
    if (drop) {
      const rawX = ((drop.pageX - slot.x) / slot.w) * 100 - base.w / 2;
      const rawY = ((drop.pageY - slot.y) / slot.h) * 100 - base.h / 2;
      spot = {
        x: round2Number(clamp(rawX, 0, Math.max(0, 100 - base.w))),
        y: round2Number(clamp(rawY, 0, Math.max(0, 100 - base.h))),
      };
    } else {
      spot = findFreePlacement(
        panel,
        slot,
        { w: base.w, h: base.h },
        { x: base.x, y: base.y },
      );
    }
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
    if ('truthTag' in patch) return '사실·의견·상상 표시';
    if ('evidence' in patch) return '근거 메모';
    if ('locked' in patch) return '요소 잠금';
    if ('hidden' in patch) return '요소 숨기기';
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
    if (readOnly) return;
    const ctxInfo = getElementContext(id);
    if (!ctxInfo) return;
    const { panel, slot } = ctxInfo;
    let safePatch = patch;
    if ('evidence' in patch) {
      const raw = patch.evidence;
      const cleaned = cleanText(typeof raw === 'string' ? raw : '', 60);
      if (containsPersonalPattern(cleaned)) {
        showToast('근거 메모에 연락처나 이메일처럼 개인정보로 보이는 내용은 넣을 수 없어요.', 'error');
        return;
      }
      safePatch = { ...patch, evidence: cleaned || undefined };
    }
    const mutate = (element: ComicElement): ComicElement => {
      let next = { ...element, ...safePatch } as ComicElement;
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
    if (readOnly) return;
    const selected = store.getSelected();
    if (!selected || selected.locked === true) return;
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
    const allIds = store.selectedIds.length ? [...store.selectedIds] : [selected.id];
    const ids = allIds.filter((id) => panel.elements.find((item) => item.id === id)?.locked !== true);
    if (!ids.length) {
      showToast('잠긴 요소는 복제할 수 없어요. 먼저 잠금을 풀어 주세요.', 'info');
      return;
    }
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
    const newIds = result.elements.filter((el) => !ids.includes(el.id)).map((el) => el.id);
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
    const allIds = store.selectedIds.length ? [...store.selectedIds] : [selected.id];
    const ids = allIds.filter((id) => panel.elements.find((item) => item.id === id)?.locked !== true);
    if (!ids.length) {
      showToast('잠긴 요소는 삭제할 수 없어요. 먼저 잠금을 풀어 주세요.', 'info');
      announce('잠긴 요소는 삭제할 수 없어요.');
      return;
    }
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
    const ids = store.selectedIds.filter(
      (id) => panel?.elements.find((item) => item.id === id)?.locked !== true,
    );
    if (!panel || ids.length < 2) {
      if (panel && store.selectedIds.length >= 2) showToast('잠긴 요소를 뺀 나머지가 2개 미만이라 정렬할 수 없어요.', 'info');
      return;
    }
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
    const ids = store.selectedIds.filter(
      (id) => panel?.elements.find((item) => item.id === id)?.locked !== true,
    );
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
      { label: '칸 사실·의견·상상 표시' },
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
      highContrast: ctx.getSettings().highContrast,
    });
  }

  function exportCutCard(): void {
    const ctxInfo = getSlotForPanel(store.activePanelId);
    if (!ctxInfo) return;
    try {
      const text = serializeCutCard(store.project, ctxInfo.panelIndex);
      const filename = projectCutCardFilename(store.project, ctxInfo.panelIndex, {
        descriptive: ctx.getSettings().descriptiveFileNames,
      });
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
    if (readOnly) return;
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

  function openTranscript(): void {
    store.flushHistoryCommit();
    openTranscriptModal(store.project, {
      descriptive: ctx.getSettings().descriptiveFileNames,
      onSaveAltText: saveAltText,
    });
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
        openTranscript();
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
    if (readOnly) return;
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
    const warning = projectPrivacyWarning(store.project);
    if (warning) {
      await openMessageDialog({ title: 'PNG로 저장하기 전에 확인해 주세요', message: warning });
      return;
    }
    pngBusy = true;
    pngBtn.disabled = true;
    const label = pngBtn.querySelector('span');
    const previousLabel = label?.textContent ?? 'PNG 저장';
    if (label) label.textContent = '만드는 중…';
    try {
      const { filename } = await downloadProjectPng(store.project, {
        descriptive: ctx.getSettings().descriptiveFileNames,
      });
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
    const warning = projectPrivacyWarning(store.project);
    if (warning) {
      void openMessageDialog({ title: 'JSON으로 저장하기 전에 확인해 주세요', message: warning });
      return;
    }
    const text = serializeProject(store.project);
    const filename = projectExportFilename(store.project, ctx.getSettings().descriptiveFileNames);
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
      const allIds = store.selectedIds.length ? [...store.selectedIds] : [selected.id];
      const ids = allIds.filter(
        (id) => ctxInfo.panel.elements.find((item) => item.id === id)?.locked !== true,
      );
      if (!ids.length) return;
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
    isReadOnly: () => readOnly,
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

  // ── 다른 탭에 잠금을 빼앗겼을 때 읽기 전용 ────────────────
  function enterReadOnly(): void {
    if (readOnly) return;
    readOnly = true;
    dom.shell.classList.add('is-readonly');
    document.body.classList.add('editor-readonly');
    dom.readonlyBanner.hidden = false;
    for (const panel of [dom.toolsPanel, dom.canvasPanel, dom.elementsPanel, dom.inspectorPanel]) {
      panel.inert = true;
    }
    undoBtn.disabled = true;
    redoBtn.disabled = true;
    renderGuide();
    announce('다른 탭에서 편집 중이에요. 이 탭은 읽기 전용이에요.');
  }
  onStolenHandler = () => enterReadOnly();
  const unregisterFlush = registerFlushSave(() => store.flushSave());

  // ── 첫 렌더 ───────────────────────────────────────────────
  updateSaveChip('saved');
  refreshAll();
  updateHistoryButtons();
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
      if (longPressTimer !== null) clearTimeout(longPressTimer);
      closeContextMenu();
      dom.canvasScroll.removeEventListener('dragover', onCanvasDragOver);
      dom.canvasScroll.removeEventListener('dragleave', onCanvasDragLeave);
      dom.canvasScroll.removeEventListener('drop', onCanvasDrop);
      dom.canvasScroll.removeEventListener('touchstart', onCanvasTouchStart);
      dom.canvasScroll.removeEventListener('touchmove', onCanvasTouchMove);
      dom.canvasScroll.removeEventListener('touchend', onCanvasTouchEnd);
      dom.canvasScroll.removeEventListener('touchcancel', onCanvasTouchEnd);
      dom.canvasStage.removeEventListener('pointerdown', onLongPressDown, true);
      dom.canvasStage.removeEventListener('pointermove', cancelLongPress, true);
      dom.canvasStage.removeEventListener('pointerup', cancelLongPress, true);
      dom.canvasStage.removeEventListener('pointercancel', cancelLongPress, true);
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      unregisterFlush();
      tabLock.release();
      ctx.setPrintProvider(null);
      store.onEvent = undefined;
      store.destroy();
      document.body.classList.remove('editor-open');
      document.body.classList.remove('editor-readonly');
      document.title = '만화 신문 편집국';
    },
  };
}

