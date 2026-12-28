import type {
  BubbleElement,
  BubbleKind,
  CaptionElement,
  ComicElement,
  EffectElement,
  EffectKind,
  ElementType,
  FigureElement,
  FigureFace,
  FigurePose,
  Panel,
  PanelBackground,
  PanelSlot,
  PatternKind,
  PropElement,
  PropKind,
  ResizeHandleId,
  TailDirection,
  BaseTone,
  PageBox,
  ComicProject,
} from './types';
import {
  EFFECT_LABELS,
  FACE_LABELS,
  POSE_LABELS,
  PROP_LABELS,
  BACKGROUND_OPTIONS,
} from './labels';
import {
  DEFAULT_BUBBLE_TEXT,
  DEFAULT_CAPTION_TEXT,
  USABLE_BOX,
  clamp,
  elementPageBox,
  round2,
} from './layout';
import {
  BUBBLE_FONT_DEFAULT,
  BUBBLE_FONT_MAX,
  BUBBLE_FONT_MIN,
  BUBBLE_MAX_CHARS,
  CAPTION_FONT_DEFAULT,
  CAPTION_FONT_MAX,
  CAPTION_FONT_MIN,
  CAPTION_MAX_CHARS,
  wrapTextToWidth,
} from '../render/text-wrap';
import { cleanText, sanitizeMultiline, codePointLength } from './news';

export { elementPageBox };

export const MAX_ELEMENTS_PER_PANEL = 40;
export const MAX_ELEMENTS_TOTAL = 100;
export const SNAP_STEP = 10;

export const MIN_SIZE_BY_TYPE: Record<ElementType, { w: number; h: number }> = {
  figure: { w: 6, h: 8 },
  bubble: { w: 10, h: 6 },
  caption: { w: 12, h: 5 },
  prop: { w: 6, h: 6 },
  effect: { w: 5, h: 5 },
};

export function newId(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  const rand = Math.random().toString(36).slice(2, 10);
  return `id-${Date.now().toString(36)}-${rand}`;
}

export function elementBaseLabel(type: ElementType): string {
  switch (type) {
    case 'figure':
      return '스틱맨';
    case 'bubble':
      return '말풍선';
    case 'caption':
      return '자막';
    case 'prop':
      return '소품';
    case 'effect':
      return '효과';
    default:
      return '요소';
  }
}

export function elementSummary(el: ComicElement): string {
  switch (el.type) {
    case 'bubble':
    case 'caption': {
      const text = el.text.replace(/\s+/g, ' ').trim();
      if (!text) return '아직 글이 없어요';
      return codePointLength(text) > 26 ? `${Array.from(text).slice(0, 26).join('')}…` : text;
    }
    case 'figure':
      return `${POSE_LABELS[el.pose]} · ${FACE_LABELS[el.face]}`;
    case 'prop':
      return PROP_LABELS[el.kind];
    case 'effect':
      return EFFECT_LABELS[el.kind];
    default:
      return '';
  }
}

export function buildElementNames(project: ComicProject): Map<string, string> {
  const names = new Map<string, string>();
  const counters: Record<ElementType, number> = {
    figure: 0,
    bubble: 0,
    caption: 0,
    prop: 0,
    effect: 0,
  };
  for (const panel of project.panels) {
    const sorted = [...panel.elements].sort((a, b) => a.z - b.z);
    for (const el of sorted) {
      counters[el.type] += 1;
      names.set(el.id, `${elementBaseLabel(el.type)} ${counters[el.type]}`);
    }
  }
  return names;
}

export type FigureDraft = Partial<Omit<FigureElement, 'id' | 'type' | 'z'>>;
export type BubbleDraft = Partial<Omit<BubbleElement, 'id' | 'type' | 'z'>>;
export type CaptionDraft = Partial<Omit<CaptionElement, 'id' | 'type' | 'z'>>;
export type PropDraft = Partial<Omit<PropElement, 'id' | 'type' | 'z'>>;
export type EffectDraft = Partial<Omit<EffectElement, 'id' | 'type' | 'z'>>;
export type ElementDraft =
  | FigureDraft
  | BubbleDraft
  | CaptionDraft
  | PropDraft
  | EffectDraft;

export function createElement(
  type: 'figure',
  partial?: FigureDraft,
  panel?: PanelSlot,
): FigureElement;
export function createElement(
  type: 'bubble',
  partial?: BubbleDraft,
  panel?: PanelSlot,
): BubbleElement;
export function createElement(
  type: 'caption',
  partial?: CaptionDraft,
  panel?: PanelSlot,
): CaptionElement;
export function createElement(
  type: 'prop',
  partial?: PropDraft,
  panel?: PanelSlot,
): PropElement;
export function createElement(
  type: 'effect',
  partial?: EffectDraft,
  panel?: PanelSlot,
): EffectElement;
export function createElement(
  type: ElementType,
  partial: ElementDraft = {},
  panel: PanelSlot = USABLE_BOX,
): ComicElement {
  const slot = panel && panel.w > 0 && panel.h > 0 ? panel : USABLE_BOX;
  const p = partial as Record<string, unknown>;
  const baseId = newId();

  const norm = (pageUnits: number, axis: 'w' | 'h') =>
    round2(clamp((pageUnits / (axis === 'w' ? slot.w : slot.h)) * 100, 0, 100));

  const placeCentered = (w: number, h: number, yPct = 50 - h / 2) => ({
    x: round2(clamp(50 - w / 2, 0, 100 - w)),
    y: round2(clamp(yPct, 0, 100 - h)),
  });

  let element: ComicElement;

  switch (type) {
    case 'figure': {
      const w = norm(16, 'w');
      const h = norm(26, 'h');
      const pos = placeCentered(w, h, 50 - h / 2);
      element = {
        id: baseId,
        type: 'figure',
        x: pos.x,
        y: pos.y,
        w,
        h,
        rot: 0,
        z: 0,
        pose: (p.pose as FigurePose) ?? 'stand',
        face: (p.face as FigureFace) ?? 'neutral',
        ...(p.flipX ? { flipX: true } : {}),
      };
      break;
    }
    case 'bubble': {
      const w = norm(26, 'w');
      const h = norm(14, 'h');
      const x = round2(clamp(50 - w / 2, 0, 100 - w));
      const y = round2(clamp(12, 0, Math.max(0, 100 - h)));
      const rawFont = typeof p.fontSize === 'number' ? p.fontSize : BUBBLE_FONT_DEFAULT;
      element = {
        id: baseId,
        type: 'bubble',
        x,
        y,
        w,
        h,
        rot: 0,
        z: 0,
        kind: (p.kind as BubbleKind) ?? 'speech',
        tail: (p.tail as TailDirection) ?? 'bl',
        text:
          p.text !== undefined
            ? sanitizeMultiline(String(p.text), BUBBLE_MAX_CHARS)
            : DEFAULT_BUBBLE_TEXT,
        fontSize: round2(clamp(rawFont, BUBBLE_FONT_MIN, BUBBLE_FONT_MAX)),
        ...(p.vertical ? { vertical: true } : {}),
        ...(p.autoTail === true ? { autoTail: true } : {}),
      };
      break;
    }
    case 'caption': {
      const w = norm(40, 'w');
      const h = norm(9, 'h');
      const position = p.position === 'bottom' ? 'bottom' : 'top';
      const x = round2(clamp(50 - w / 2, 0, 100 - w));
      const y = position === 'top' ? 4 : round2(clamp(100 - h - 4, 0, 100 - h));
      const rawFont = typeof p.fontSize === 'number' ? p.fontSize : CAPTION_FONT_DEFAULT;
      element = {
        id: baseId,
        type: 'caption',
        x,
        y,
        w,
        h,
        rot: 0,
        z: 0,
        position,
        text:
          p.text !== undefined
            ? sanitizeMultiline(String(p.text), CAPTION_MAX_CHARS)
            : DEFAULT_CAPTION_TEXT,
        fontSize: round2(clamp(rawFont, CAPTION_FONT_MIN, CAPTION_FONT_MAX)),
        ...(p.vertical ? { vertical: true } : {}),
      };
      break;
    }
    case 'prop': {
      const w = norm(20, 'w');
      const h = norm(20, 'h');
      const pos = placeCentered(w, h);
      element = {
        id: baseId,
        type: 'prop',
        x: pos.x,
        y: pos.y,
        w,
        h,
        rot: 0,
        z: 0,
        kind: (p.kind as PropKind) ?? 'tree',
        ...(p.flipX ? { flipX: true } : {}),
      };
      break;
    }
    case 'effect': {
      const w = norm(14, 'w');
      const h = norm(14, 'h');
      const pos = placeCentered(w, h, 18);
      element = {
        id: baseId,
        type: 'effect',
        x: pos.x,
        y: pos.y,
        w,
        h,
        rot: 0,
        z: 0,
        kind: (p.kind as EffectKind) ?? 'star',
        ...(p.flipX ? { flipX: true } : {}),
      };
      break;
    }
    default:
      throw new Error(`알 수 없는 요소 종류예요: ${String(type)}`);
  }

  // 부분 지정값을 덮어쓰되, 이미 정리한 글자는 원본 입력으로 덮어쓰지 않는다.
  const overrides: Record<string, unknown> = { ...p };
  delete overrides.text;
  delete overrides.type;
  delete overrides.id;
  const merged = { ...element, ...overrides, id: baseId, type } as ComicElement;
  return clampToPanel(merged, slot);
}

export function normalizeRotation(rot: number): number {
  if (!Number.isFinite(rot)) return 0;
  const rounded = round2(rot);
  let normalized = ((((rounded + 180) % 360) + 360) % 360) - 180;
  if (normalized === -180 && rounded > 0) normalized = 180;
  if (Object.is(normalized, -0)) normalized = 0;
  return round2(normalized);
}

/** 요소를 칸 기준 0~100 경계 안으로 넣는다. 최소 크기와 회전 범위도 보정한다. */
export function clampToPanel<T extends ComicElement>(
  el: T,
  _panel: PanelSlot = USABLE_BOX,
): T {
  const min = MIN_SIZE_BY_TYPE[el.type] ?? { w: 4, h: 4 };
  const w = round2(clamp(Number.isFinite(el.w) ? el.w : min.w, min.w, 100));
  const h = round2(clamp(Number.isFinite(el.h) ? el.h : min.h, min.h, 100));
  const x = round2(clamp(Number.isFinite(el.x) ? el.x : 0, 0, 100 - w));
  const y = round2(clamp(Number.isFinite(el.y) ? el.y : 0, 0, 100 - h));
  const rot = normalizeRotation(el.rot);
  const z = Number.isFinite(el.z) ? Math.max(0, Math.floor(el.z)) : 0;
  return { ...el, x, y, w, h, rot, z };
}

export function moveElement<T extends ComicElement>(
  el: T,
  dx: number,
  dy: number,
  panel: PanelSlot = USABLE_BOX,
): T {
  return clampToPanel({ ...el, x: el.x + dx, y: el.y + dy }, panel);
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 반대쪽 모서리를 고정하고 정규화 좌표계에서 크기를 바꾼다. */
export function resizeElementBox(
  start: Box,
  handle: ResizeHandleId,
  dx: number,
  dy: number,
  minW = 4,
  minH = 4,
): Box {
  const right = start.x + start.w;
  const bottom = start.y + start.h;
  let x = start.x;
  let y = start.y;
  let w = start.w;
  let h = start.h;

  if (handle === 'se' || handle === 'ne') {
    w = clamp(start.w + dx, minW, Math.max(minW, 100 - start.x));
  }
  if (handle === 'sw' || handle === 'nw') {
    const nextX = clamp(start.x + dx, 0, Math.max(0, right - minW));
    x = nextX;
    w = right - nextX;
  }
  if (handle === 'se' || handle === 'sw') {
    h = clamp(start.h + dy, minH, Math.max(minH, 100 - start.y));
  }
  if (handle === 'ne' || handle === 'nw') {
    const nextY = clamp(start.y + dy, 0, Math.max(0, bottom - minH));
    y = nextY;
    h = bottom - nextY;
  }

  return { x: round2(x), y: round2(y), w: round2(w), h: round2(h) };
}

export function resizeElement<T extends ComicElement>(
  el: T,
  handle: ResizeHandleId,
  dx: number,
  dy: number,
): T {
  const min = MIN_SIZE_BY_TYPE[el.type] ?? { w: 4, h: 4 };
  const box = resizeElementBox(el, handle, dx, dy, min.w, min.h);
  return { ...el, ...box };
}

export interface SnapThreshold {
  x: number;
  y: number;
}

export interface SnapResult {
  x: number;
  y: number;
  centerX: boolean;
  centerY: boolean;
  snappedX: boolean;
  snappedY: boolean;
}

function snapAxis(
  pos: number,
  size: number,
  threshold: number,
  step: number,
): { value: number; center: boolean; snapped: boolean } {
  const maxPos = Math.max(0, 100 - size);
  const clampedPos = clamp(pos, 0, maxPos);
  if (threshold <= 0) return { value: round2(clampedPos), center: false, snapped: false };

  const centerValue = maxPos / 2;
  const gridValue = clamp(Math.round(clampedPos / step) * step, 0, maxPos);
  const candidates = [
    { value: centerValue, center: true, priority: -0.0001 },
    { value: gridValue, center: false, priority: 0 },
    { value: 0, center: false, priority: 0 },
    { value: maxPos, center: false, priority: 0 },
  ];
  let best = candidates[0];
  let bestDist = Math.abs(candidates[0].value - clampedPos) + candidates[0].priority;
  for (const cand of candidates.slice(1)) {
    const dist = Math.abs(cand.value - clampedPos) + cand.priority;
    if (dist < bestDist) {
      best = cand;
      bestDist = dist;
    }
  }
  if (Math.abs(best.value - clampedPos) <= threshold + 0.0001) {
    return {
      value: round2(clamp(best.value, 0, maxPos)),
      center: best.center,
      snapped: true,
    };
  }
  return { value: round2(clampedPos), center: false, snapped: false };
}

/**
 * 요소 왼쪽 위(x,y)를 10단위 격자·중앙 가이드·가장자리에 스냅한다.
 * threshold는 칸 정규화 단위(0~100) 기준.
 */
export function snapBoxPosition(
  box: Box,
  _panel: PanelSlot = USABLE_BOX,
  threshold: SnapThreshold = { x: 1.5, y: 1.5 },
  step = SNAP_STEP,
): SnapResult {
  const sx = snapAxis(box.x, box.w, threshold.x, step);
  const sy = snapAxis(box.y, box.h, threshold.y, step);
  return {
    x: sx.value,
    y: sy.value,
    centerX: sx.center,
    centerY: sy.center,
    snappedX: sx.snapped,
    snappedY: sy.snapped,
  };
}

export function sortElementsByZ(elements: ComicElement[]): ComicElement[] {
  return elements
    .map((el, index) => ({ el, index }))
    .sort((a, b) => a.el.z - b.el.z || a.index - b.index)
    .map((entry) => ({ ...entry.el }));
}

export function normalizeZ(panel: Panel): Panel {
  const sorted = sortElementsByZ(panel.elements);
  return { ...panel, elements: sorted.map((el, index) => ({ ...el, z: index })) };
}

/** 맨 앞(front) 또는 맨 뒤(back)로 보내고 z를 0부터 다시 매긴다. */
export function reorderZ(panel: Panel, id: string, dir: 'front' | 'back'): Panel {
  const sorted = sortElementsByZ(panel.elements);
  const targetIndex = sorted.findIndex((el) => el.id === id);
  if (targetIndex === -1) return panel;
  const [target] = sorted.splice(targetIndex, 1);
  if (dir === 'front') sorted.push(target);
  else sorted.unshift(target);
  return { ...panel, elements: sorted.map((el, index) => ({ ...el, z: index })) };
}

/** 요소를 복제해 새 ID를 붙이고 오른쪽 아래로 살짝 옮긴다. */
export function duplicateElement(
  panel: Panel,
  id: string,
  panelSlot: PanelSlot = USABLE_BOX,
): { panel: Panel; element: ComicElement } | null {
  const source = panel.elements.find((el) => el.id === id);
  if (!source) return null;
  const nextZ = panel.elements.reduce((max, el) => Math.max(max, el.z), -1) + 1;
  const clone = clampToPanel(
    {
      ...source,
      id: newId(),
      x: source.x + 4,
      y: source.y + 4,
      z: nextZ,
    },
    panelSlot,
  );
  return {
    panel: { ...panel, elements: [...panel.elements, clone] },
    element: clone,
  };
}

export function replacePanelElement<T extends ComicElement>(
  panel: Panel,
  element: T,
): Panel {
  return {
    ...panel,
    elements: panel.elements.map((el) => (el.id === element.id ? element : el)),
  };
}

export function removePanelElement(panel: Panel, id: string): Panel {
  const remaining = panel.elements.filter((el) => el.id !== id);
  return {
    ...panel,
    elements: remaining.map((el, index) => ({ ...el, z: index })),
  };
}

/** 같은 칸의 여러 요소를 복제한다. 새 ID를 발급하고 오른쪽 아래로 살짝 옮긴다. */
export function duplicateElements(
  panel: Panel,
  ids: string[],
  panelSlot: PanelSlot = USABLE_BOX,
): { panel: Panel; elements: ComicElement[] } | null {
  const wanted = new Set(ids);
  const sources = panel.elements.filter((el) => wanted.has(el.id));
  if (!sources.length) return null;
  let nextZ = panel.elements.reduce((max, el) => Math.max(max, el.z), -1) + 1;
  const clones = sources.map((source) => {
    const clone = clampToPanel(
      {
        ...source,
        id: newId(),
        x: source.x + 4,
        y: source.y + 4,
        z: nextZ,
      },
      panelSlot,
    );
    nextZ += 1;
    return clone;
  });
  return {
    panel: { ...panel, elements: [...panel.elements, ...clones] },
    elements: clones,
  };
}

function overlapArea(a: Box, b: Box): number {
  const dx = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const dy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return dx > 0 && dy > 0 ? dx * dy : 0;
}

export interface PlacementPreference {
  x: number;
  y: number;
}

/**
 * 칸 안에서 기존 요소와 가장 덜 겹치는 자리를 찾는다.
 * 10단위 격자·가장자리·가운데 후보를 훑고, 겹침이 같으면 원하는 위치에 가까운 곳을 고른다.
 */
export function findFreePlacement(
  panel: Panel,
  _panelSlot: PanelSlot,
  box: { w: number; h: number },
  preferred: PlacementPreference,
  step = SNAP_STEP,
): { x: number; y: number } {
  const w = clamp(box.w, 0, 100);
  const h = clamp(box.h, 0, 100);
  const maxX = Math.max(0, 100 - w);
  const maxY = Math.max(0, 100 - h);
  const prefX = clamp(preferred.x, 0, maxX);
  const prefY = clamp(preferred.y, 0, maxY);
  if (!panel.elements.length) return { x: round2(prefX), y: round2(prefY) };

  const xs = new Set<number>([0, round2(maxX), round2(maxX / 2), round2(prefX)]);
  const ys = new Set<number>([0, round2(maxY), round2(maxY / 2), round2(prefY)]);
  for (let v = 0; v <= maxX + 0.001; v += step) xs.add(round2(clamp(v, 0, maxX)));
  for (let v = 0; v <= maxY + 0.001; v += step) ys.add(round2(clamp(v, 0, maxY)));
  xs.add(round2(maxX));
  ys.add(round2(maxY));

  let best = { x: round2(prefX), y: round2(prefY) };
  let bestOverlap = Infinity;
  let bestDistance = Infinity;
  for (const y of ys) {
    for (const x of xs) {
      const candidate = { x, y, w, h };
      const overlap = panel.elements.reduce(
        (sum, el) => sum + overlapArea(candidate, { x: el.x, y: el.y, w: el.w, h: el.h }),
        0,
      );
      const distance = Math.abs(x - prefX) + Math.abs(y - prefY);
      if (
        overlap < bestOverlap - 0.001 ||
        (Math.abs(overlap - bestOverlap) <= 0.001 && distance < bestDistance)
      ) {
        bestOverlap = overlap;
        bestDistance = distance;
        best = { x, y };
      }
    }
  }
  return best;
}

/** 복사해 둔 요소들을 새 ID로 칸에 붙여 넣는다. 40개 상한을 넘으면 null. */
export function pasteElements(
  panel: Panel,
  copies: ComicElement[],
  panelSlot: PanelSlot = USABLE_BOX,
): Panel | null {
  if (!copies.length) return null;
  if (panel.elements.length + copies.length > MAX_ELEMENTS_PER_PANEL) return null;
  let working: Panel = { ...panel, elements: [...panel.elements] };
  let nextZ = working.elements.reduce((max, el) => Math.max(max, el.z), -1) + 1;
  for (const copy of copies) {
    const preferred = {
      x: clamp(copy.x + 4, 0, Math.max(0, 100 - copy.w)),
      y: clamp(copy.y + 4, 0, Math.max(0, 100 - copy.h)),
    };
    const spot = findFreePlacement(working, panelSlot, { w: copy.w, h: copy.h }, preferred);
    const pasted = clampToPanel(
      {
        ...copy,
        id: newId(),
        x: spot.x,
        y: spot.y,
        z: nextZ,
      },
      panelSlot,
    );
    nextZ += 1;
    working = { ...working, elements: [...working.elements, pasted] };
  }
  return working;
}

export type AlignMode = 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom';

/** 선택 요소들을 같은 칸 안에서 정렬한다. 2개 미만이면 원본 배열을 그대로 돌려준다. */
export function alignElements(elements: ComicElement[], ids: string[], mode: AlignMode): ComicElement[] {
  const wanted = new Set(ids);
  const selected = elements.filter((el) => wanted.has(el.id));
  if (selected.length < 2) return elements;
  const minX = Math.min(...selected.map((el) => el.x));
  const maxRight = Math.max(...selected.map((el) => el.x + el.w));
  const minY = Math.min(...selected.map((el) => el.y));
  const maxBottom = Math.max(...selected.map((el) => el.y + el.h));
  const centerXValue = (minX + maxRight) / 2;
  const centerYValue = (minY + maxBottom) / 2;

  return elements.map((el) => {
    if (!wanted.has(el.id)) return el;
    let x = el.x;
    let y = el.y;
    if (mode === 'left') x = minX;
    else if (mode === 'right') x = maxRight - el.w;
    else if (mode === 'centerX') x = centerXValue - el.w / 2;
    else if (mode === 'top') y = minY;
    else if (mode === 'bottom') y = maxBottom - el.h;
    else if (mode === 'centerY') y = centerYValue - el.h / 2;
    return clampToPanel({ ...el, x: round2(x), y: round2(y) });
  });
}

/** 선택 요소 3개 이상을 가로(x) 또는 세로(y)로 같은 간격이 되게 배치한다. */
export function distributeElements(
  elements: ComicElement[],
  ids: string[],
  axis: 'x' | 'y',
): ComicElement[] {
  const wanted = new Set(ids);
  const selected = elements.filter((el) => wanted.has(el.id));
  if (selected.length < 3) return elements;
  const sizeKey = axis === 'x' ? 'w' : 'h';
  const posKey = axis === 'x' ? 'x' : 'y';
  const ordered = [...selected].sort((a, b) => a[posKey] - b[posKey]);
  const first = ordered[0];
  const last = ordered[ordered.length - 1];
  const totalSize = ordered.reduce((sum, el) => sum + el[sizeKey], 0);
  const span = last[posKey] + last[sizeKey] - first[posKey];
  const gap = Math.max(0, (span - totalSize) / (ordered.length - 1));
  const positions = new Map<string, number>();
  let cursor = first[posKey];
  for (const el of ordered) {
    positions.set(el.id, round2(cursor));
    cursor += el[sizeKey] + gap;
  }
  return elements.map((el) => {
    const next = positions.get(el.id);
    if (next === undefined) return el;
    return clampToPanel(
      axis === 'x' ? { ...el, x: next } : { ...el, y: next },
    );
  });
}

export function getPageBox(el: ComicElement, slot: PanelSlot): PageBox {
  return elementPageBox(el, slot);
}

const TONES: BaseTone[] = ['white', 'cream', 'gray'];
const PATTERNS: PatternKind[] = ['dots', 'hatch', 'waves', 'spring', 'summer', 'autumn', 'winter'];

export function isValidBackground(value: unknown): value is PanelBackground {
  if (typeof value === 'string') return (TONES as string[]).includes(value);
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const bg = value as Record<string, unknown>;
  return (
    (TONES as string[]).includes(bg.base as string) &&
    (PATTERNS as string[]).includes(bg.pattern as string)
  );
}

export function backgroundKey(bg: PanelBackground): string {
  if (typeof bg === 'string') return bg;
  return `${bg.pattern}:${bg.base}`;
}

export function parseBackgroundKey(key: string): PanelBackground {
  const found = BACKGROUND_OPTIONS.find((opt) => opt.key === key);
  if (found) return found.value;
  return 'white';
}

export function getBackgroundOption(bg: PanelBackground) {
  const key = backgroundKey(bg);
  return BACKGROUND_OPTIONS.find((opt) => opt.key === key) ?? BACKGROUND_OPTIONS[0];
}

/** 말풍선/자막 글자 수를 UI 표시용으로 센다. */
export function textCount(text: string): number {
  return codePointLength(text);
}

/** 캔버스 더블클릭 등에서 텍스트를 정리할 때 쓴다. */
export function cleanElementText(type: 'bubble' | 'caption', text: string): string {
  return type === 'bubble'
    ? sanitizeMultiline(text, BUBBLE_MAX_CHARS)
    : sanitizeMultiline(text, CAPTION_MAX_CHARS);
}

export function cleanSingleLine(text: string, maxLen: number): string {
  return cleanText(text, maxLen);
}

/** 테스트/디버그용: 줄바꿈 폭을 글자 수로 계산한 말풍선 줄 목록. */
export function previewBubbleLines(text: string, contentWidth: number, fontSize = BUBBLE_FONT_DEFAULT) {
  return wrapTextToWidth(text, contentWidth, fontSize, { maxChars: BUBBLE_MAX_CHARS });
}

/**
 * 요소 목록에서 dragId를 targetId 위치(앞/뒤)로 옮기고 z를 0..n-1로 다시 매긴다.
 * 목록은 z 내림차순(맨 앞이 위)으로 보여 주므로 targetId 앞에 놓는다.
 */
export function moveElementOrder(
  elements: ComicElement[],
  dragId: string,
  targetId: string,
): ComicElement[] {
  if (dragId === targetId) return elements;
  const drag = elements.find((el) => el.id === dragId);
  const target = elements.find((el) => el.id === targetId);
  if (!drag || !target) return elements;
  const sorted = [...elements].sort((a, b) => a.z - b.z);
  const without = sorted.filter((el) => el.id !== dragId);
  const targetIndex = without.findIndex((el) => el.id === targetId);
  if (targetIndex < 0) return elements;
  // 화면 목록(z 내림차순)에서 drag를 target 바로 위에 놓으려면
  // z 오름차순 배열에서는 target 바로 뒤에 넣는다.
  const insertAt = targetIndex + 1;
  const next = [...without.slice(0, insertAt), drag, ...without.slice(insertAt)];
  return next.map((el, index) => (el.z === index ? el : { ...el, z: index }));
}
