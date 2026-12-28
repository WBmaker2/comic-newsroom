import type {
  BubbleKind,
  ComicElement,
  FigureFace,
  FigurePose,
  PanelBackground,
} from '../domain/types';
import {
  BUBBLE_KIND_LABELS,
  BUBBLE_KINDS,
  EFFECT_LABELS,
  EFFECT_ORDER,
  POSE_LABELS,
  POSE_ORDER,
  PROP_LABELS,
  PROP_ORDER,
} from '../domain/labels';
import { renderFigureInto } from '../render/figure';
import { renderEffectInto, renderPropInto } from '../render/props';
import { INK, PAPER, YELLOW, svgEl, svgPath, svgRect } from '../render/svg';
import { createBackgroundPicker } from './background-picker';
import { clearNode, el } from './dom';
import { icon, type IconName } from './icons';

export type ToolId = 'figure' | 'bubble' | 'caption' | 'prop' | 'effect' | 'background' | 'masthead' | 'more';

export type MoreAction = 'template' | 'storyboard' | 'transcript' | 'history' | 'snapshots' | 'exhibition';

export interface MoreActionDefinition {
  id: MoreAction;
  label: string;
  description: string;
  icon: IconName;
}

export const MORE_ACTIONS: MoreActionDefinition[] = [
  { id: 'template', label: '템플릿 바꾸기', description: '칸 구성을 바꾸고 요소는 유지해요', icon: 'masthead' },
  { id: 'storyboard', label: '스토리보드 메모', description: '칸마다 누가·어디서·무엇을·왜를 적어요', icon: 'book' },
  { id: 'transcript', label: '만화 글로 보기', description: '말풍선과 자막을 설명글로 보고 복사해요', icon: 'caption' },
  { id: 'history', label: '편집 기록', description: '최근 편집 단계를 보고 그 시점으로 되돌려요', icon: 'history' },
  { id: 'snapshots', label: '복원 지점', description: '최근 자동 저장본 3개를 복원해요', icon: 'rotate' },
  { id: 'exhibition', label: '관점 비교 전시', description: '두 작품을 나란히 놓고 비교해요', icon: 'sparkles' },
];

export interface ToolPanelState {
  activeTool: ToolId;
  panelLabel: string;
  background: PanelBackground | null;
  simpleMode?: boolean;
}

export interface ToolbarCallbacks {
  onSelectTool(tool: ToolId): void;
  onAdd(type: ComicElement['type'], partial: Record<string, unknown>): void;
  onBackground(background: PanelBackground): void;
  onFocusMasthead(): void;
  onMoreAction(action: MoreAction): void;
  onTrayDragStart?(event: DragEvent, type: ComicElement['type'], partial: Record<string, unknown>): void;
}

export interface ToolDefinition {
  id: ToolId;
  label: string;
  icon: IconName;
}

export const TOOL_DEFINITIONS: ToolDefinition[] = [
  { id: 'figure', label: '스틱맨', icon: 'figure' },
  { id: 'bubble', label: '말풍선', icon: 'bubble' },
  { id: 'caption', label: '자막', icon: 'caption' },
  { id: 'prop', label: '소품', icon: 'prop' },
  { id: 'effect', label: '효과', icon: 'effect' },
  { id: 'background', label: '배경', icon: 'background' },
  { id: 'masthead', label: '머리말', icon: 'masthead' },
  { id: 'more', label: '작업', icon: 'sparkles' },
];

const POSE_FACE: Record<FigurePose, FigureFace> = {
  stand: 'neutral',
  walk: 'neutral',
  surprise: 'surprised',
  laugh: 'happy',
  angry: 'angry',
  point: 'neutral',
  sit: 'neutral',
  run: 'worried',
  wave: 'happy',
};

function figureThumb(pose: FigurePose): SVGSVGElement {
  return svgEl(
    'svg',
    { viewBox: '0 0 100 150', class: 'tray-svg tray-svg--figure', 'aria-hidden': 'true', focusable: 'false' },
    [renderFigureInto(pose, POSE_FACE[pose])],
  );
}

function propThumb(kind: (typeof PROP_ORDER)[number]): SVGSVGElement {
  return svgEl(
    'svg',
    { viewBox: '0 0 100 100', class: 'tray-svg', 'aria-hidden': 'true', focusable: 'false' },
    [renderPropInto(kind)],
  );
}

function effectThumb(kind: (typeof EFFECT_ORDER)[number]): SVGSVGElement {
  return svgEl(
    'svg',
    { viewBox: '0 0 100 100', class: 'tray-svg', 'aria-hidden': 'true', focusable: 'false' },
    [renderEffectInto(kind)],
  );
}

function bubbleThumb(kind: BubbleKind): SVGSVGElement {
  const root = svgEl('svg', {
    viewBox: '0 0 80 56',
    class: 'tray-svg tray-svg--bubble',
    'aria-hidden': 'true',
    focusable: 'false',
  });
  if (kind === 'thought') {
    root.appendChild(svgEl('ellipse', { cx: 40, cy: 24, rx: 30, ry: 17, fill: PAPER, stroke: INK, 'stroke-width': 3 }));
    root.appendChild(svgEl('circle', { cx: 20, cy: 43, r: 4, fill: PAPER, stroke: INK, 'stroke-width': 2.6 }));
    root.appendChild(svgEl('circle', { cx: 13, cy: 50, r: 2.4, fill: PAPER, stroke: INK, 'stroke-width': 2.2 }));
    for (const [x, w] of [[26, 28], [28, 18]] as const) {
      root.appendChild(svgRect(x, x === 26 ? 19 : 29, w, 3, { rx: 1.5, fill: INK, opacity: 0.25 }));
    }
  } else if (kind === 'shout') {
    const pts: string[] = [];
    for (let i = 0; i < 24; i += 1) {
      const a = -Math.PI / 2 + (i * Math.PI) / 12;
      const k = i % 2 === 0 ? 1 : 0.78;
      pts.push(`${(40 + Math.cos(a) * 36 * k).toFixed(1)},${(24 + Math.sin(a) * 21 * k).toFixed(1)}`);
    }
    root.appendChild(svgEl('polygon', { points: pts.join(' '), fill: PAPER, stroke: INK, 'stroke-width': 3, 'stroke-linejoin': 'round' }));
    root.appendChild(svgEl('polygon', { points: '22,38 12,54 36,44', fill: PAPER, stroke: INK, 'stroke-width': 3, 'stroke-linejoin': 'round' }));
    root.appendChild(svgPath('M26 24h28 M32 32h16', { stroke: INK, 'stroke-width': 3, 'stroke-linecap': 'round', opacity: 0.3 }));
  } else {
    root.appendChild(svgRect(6, 6, 68, 34, { rx: 12, fill: PAPER, stroke: INK, 'stroke-width': 3 }));
    root.appendChild(svgEl('polygon', { points: '18,38 12,54 34,40', fill: PAPER, stroke: 'none' }));
    root.appendChild(svgPath('M18 39 L12 54 L34 40', { fill: 'none', stroke: INK, 'stroke-width': 3, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
    root.appendChild(svgPath('M22 23h36 M28 31h24', { stroke: INK, 'stroke-width': 3, 'stroke-linecap': 'round', opacity: 0.3 }));
  }
  return root;
}

function captionThumb(position: 'top' | 'bottom'): SVGSVGElement {
  const root = svgEl('svg', {
    viewBox: '0 0 80 56',
    class: 'tray-svg tray-svg--caption',
    'aria-hidden': 'true',
    focusable: 'false',
  });
  root.appendChild(svgRect(10, 13, 60, 30, { rx: 3, fill: INK }));
  root.appendChild(
    svgRect(8, 11, 60, 30, {
      rx: 3,
      fill: position === 'top' ? YELLOW : '#ffffff',
      stroke: INK,
      'stroke-width': 3,
    }),
  );
  root.appendChild(svgPath('M17 21h36 M17 29h26', { stroke: INK, 'stroke-width': 3, 'stroke-linecap': 'round' }));
  return root;
}

function trayOption(
  label: string,
  testId: string,
  visual: SVGElement,
  onClick: () => void,
  drag?: {
    type: ComicElement['type'];
    partial: Record<string, unknown>;
    onDragStart?: (event: DragEvent, type: ComicElement['type'], partial: Record<string, unknown>) => void;
  },
): HTMLButtonElement {
  const attrs: Parameters<typeof el>[1] = {
    type: 'button',
    class: 'tray-option',
    'aria-label': `${label} 추가`,
    'data-testid': testId,
    title: `${label} 추가 — 누르거나 캔버스로 끌어다 놓아요`,
    on: { click: onClick },
  };
  if (drag?.onDragStart) {
    attrs.draggable = 'true';
    attrs.on = {
      ...(attrs.on ?? {}),
      dragstart: (event) => drag.onDragStart?.(event as DragEvent, drag.type, drag.partial),
    };
  }
  return el('button', attrs, [visual, el('span', { class: 'tray-option-label' }, label)]) as HTMLButtonElement;
}

/** 왼쪽 도구 패널: 도구 탭과 선택한 도구의 요소 고르기. */
export function renderToolPanel(
  container: HTMLElement,
  state: ToolPanelState,
  cbs: ToolbarCallbacks,
): void {
  clearNode(container);

  container.appendChild(
    el('div', { class: 'rail-head' }, [
      el('h2', { class: 'rail-title' }, '도구'),
      el('span', { class: 'rail-panel-chip' }, state.panelLabel),
    ]),
  );

  const visibleTools = state.simpleMode
    ? TOOL_DEFINITIONS.filter((tool) => tool.id !== 'background' && tool.id !== 'masthead')
    : TOOL_DEFINITIONS;
  const tabs = el('div', { class: 'tool-tabs', role: 'group', 'aria-label': '요소 도구' }, visibleTools.map((tool) => {
    const isActive = tool.id !== 'masthead' && state.activeTool === tool.id;
    return el(
      'button',
      {
        type: 'button',
        class: 'tool-tab',
        'aria-pressed': String(isActive),
        'data-testid': `tool-${tool.id}`,
        on: {
          click: () => {
            if (tool.id === 'masthead') cbs.onFocusMasthead();
            else cbs.onSelectTool(tool.id);
          },
        },
      },
      [icon(tool.icon, 20), el('span', {}, tool.label)],
    );
  }));
  container.appendChild(tabs);

  const tray = el('div', { class: 'tool-tray', 'data-testid': 'tool-tray' });
  const addTrayHead = (title: string, hint: string) => {
    tray.appendChild(
      el('div', { class: 'tray-head' }, [
        el('h3', {}, title),
        el('p', {}, hint),
      ]),
    );
  };

  switch (state.activeTool) {
    case 'figure': {
      addTrayHead('스틱맨 추가', '포즈를 고르면 지금 칸 가운데에 들어가요. 표정·크기·반전은 오른쪽 속성에서 바꿔요.');
      const grid = el('div', { class: 'tray-grid tray-grid--poses' });
      for (const pose of POSE_ORDER) {
        grid.appendChild(
          trayOption(POSE_LABELS[pose], `add-figure-${pose}`, figureThumb(pose), () =>
            cbs.onAdd('figure', { pose, face: POSE_FACE[pose] }),
            { type: 'figure', partial: { pose, face: POSE_FACE[pose] }, onDragStart: cbs.onTrayDragStart },
          ),
        );
      }
      tray.appendChild(grid);
      break;
    }
    case 'bubble': {
      addTrayHead('말풍선 추가', '종류를 고르면 대사를 바로 적을 수 있어요. 꼬리는 가까운 스틱맨을 자동으로 따라가고, 방향과 글자 크기는 오른쪽에서 바꿔요.');
      const grid = el('div', { class: 'tray-grid tray-grid--three' });
      for (const kind of BUBBLE_KINDS) {
        grid.appendChild(
          trayOption(BUBBLE_KIND_LABELS[kind], `add-bubble-${kind}`, bubbleThumb(kind), () =>
            cbs.onAdd('bubble', { kind, autoTail: true }),
            { type: 'bubble', partial: { kind, autoTail: true }, onDragStart: cbs.onTrayDragStart },
          ),
        );
      }
      tray.appendChild(grid);
      break;
    }
    case 'caption': {
      addTrayHead('자막 추가', '장면을 설명하는 짧은 글이에요. 위 자막은 노란 상자, 아래 자막은 흰 상자로 들어가요.');
      const grid = el('div', { class: 'tray-grid tray-grid--two' });
      grid.appendChild(
        trayOption('위 자막', 'add-caption-top', captionThumb('top'), () =>
          cbs.onAdd('caption', { position: 'top' }),
          { type: 'caption', partial: { position: 'top' }, onDragStart: cbs.onTrayDragStart },
        ),
      );
      grid.appendChild(
        trayOption('아래 자막', 'add-caption-bottom', captionThumb('bottom'), () =>
          cbs.onAdd('caption', { position: 'bottom' }),
          { type: 'caption', partial: { position: 'bottom' }, onDragStart: cbs.onTrayDragStart },
        ),
      );
      tray.appendChild(grid);
      break;
    }
    case 'prop': {
      addTrayHead('소품 추가', '장소와 분위기를 알려 주는 16가지 소품이에요.');
      const grid = el('div', { class: 'tray-grid tray-grid--three' });
      for (const kind of PROP_ORDER) {
        grid.appendChild(
          trayOption(PROP_LABELS[kind], `add-prop-${kind}`, propThumb(kind), () =>
            cbs.onAdd('prop', { kind }),
            { type: 'prop', partial: { kind }, onDragStart: cbs.onTrayDragStart },
          ),
        );
      }
      tray.appendChild(grid);
      break;
    }
    case 'effect': {
      addTrayHead('효과 추가', '놀람·화남·기쁨 같은 감정과 움직임을 강조해요.');
      const grid = el('div', { class: 'tray-grid tray-grid--three' });
      for (const kind of EFFECT_ORDER) {
        grid.appendChild(
          trayOption(EFFECT_LABELS[kind], `add-effect-${kind}`, effectThumb(kind), () =>
            cbs.onAdd('effect', { kind }),
            { type: 'effect', partial: { kind }, onDragStart: cbs.onTrayDragStart },
          ),
        );
      }
      tray.appendChild(grid);
      break;
    }
    case 'background': {
      addTrayHead(`${state.panelLabel} 배경`, '단색 3종, 무늬 3종, 계절 배경 4종 중에서 골라요. 캔버스에서 칸을 바꿔 고를 수도 있어요.');
      tray.appendChild(
        createBackgroundPicker(state.background ?? 'white', (bg) => cbs.onBackground(bg), `${state.panelLabel} 배경 고르기`),
      );
      break;
    }
    case 'more': {
      addTrayHead('작업 도구', '템플릿·스토리보드·기록·복원 등 편집을 돕는 도구예요.');
      const list = el('div', { class: 'more-actions' });
      for (const action of MORE_ACTIONS) {
        list.appendChild(
          el(
            'button',
            {
              type: 'button',
              class: 'more-action',
              'data-testid': `more-${action.id}`,
              on: { click: () => cbs.onMoreAction(action.id) },
            },
            [
              el('span', { class: 'more-action-icon', 'aria-hidden': 'true' }, icon(action.icon, 18)),
              el('span', { class: 'more-action-text' }, [
                el('strong', {}, action.label),
                el('small', {}, action.description),
              ]),
            ],
          ),
        );
      }
      tray.appendChild(list);
      break;
    }
    default:
      break;
  }

  container.appendChild(tray);
}
