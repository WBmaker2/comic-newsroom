import type {
  BubbleElement,
  CaptionElement,
  ComicElement,
  PageBox,
  Panel,
  PanelSlot,
  TailDirection,
} from './types';
import {
  BUBBLE_FONT_DEFAULT,
  BUBBLE_PAD_X,
  BUBBLE_FONT_MAX,
  BUBBLE_FONT_MIN,
  BUBBLE_MAX_CHARS,
  CAPTION_FONT_DEFAULT,
  CAPTION_FONT_MAX,
  CAPTION_FONT_MIN,
  CAPTION_MAX_CHARS,
  bubbleRequiredHeight,
  bubbleRequiredWidth,
  captionRequiredHeight,
  captionRequiredWidth,
  layoutBubbleText,
  layoutCaptionText,
  measureText,
  wrapBubbleText,
  wrapTextToWidth,
} from '../render/text-wrap';

export {
  BUBBLE_FONT_DEFAULT,
  BUBBLE_FONT_MAX,
  BUBBLE_FONT_MIN,
  BUBBLE_MAX_CHARS,
  CAPTION_FONT_DEFAULT,
  CAPTION_FONT_MAX,
  CAPTION_FONT_MIN,
  CAPTION_MAX_CHARS,
  layoutBubbleText,
  layoutCaptionText,
  measureText,
  wrapBubbleText,
  wrapTextToWidth,
};

export const PAGE_WIDTH = 210;
export const PAGE_HEIGHT = 297;
export const PAGE_MARGIN = 10;
export const HEADER_Y = 10;
export const HEADER_HEIGHT = 34;
export const FOOTER_HEIGHT = 12;
export const FOOTER_Y = PAGE_HEIGHT - PAGE_MARGIN - FOOTER_HEIGHT; // 275
export const USABLE_Y = HEADER_Y + HEADER_HEIGHT; // 44
export const USABLE_WIDTH = PAGE_WIDTH - PAGE_MARGIN * 2; // 190
export const USABLE_HEIGHT = FOOTER_Y - USABLE_Y; // 231
export const GUTTER = 4;
export const PANEL_BORDER = 1.2;

export const HEADER_BOX: PanelSlot = {
  x: PAGE_MARGIN,
  y: HEADER_Y,
  w: USABLE_WIDTH,
  h: HEADER_HEIGHT,
};

export const USABLE_BOX: PanelSlot = {
  x: PAGE_MARGIN,
  y: USABLE_Y,
  w: USABLE_WIDTH,
  h: USABLE_HEIGHT,
};

export const FOOTER_BOX: PanelSlot = {
  x: PAGE_MARGIN,
  y: FOOTER_Y,
  w: USABLE_WIDTH,
  h: FOOTER_HEIGHT,
};

export const DEFAULT_BUBBLE_TEXT = '여기에 대사를 써요';
export const DEFAULT_CAPTION_TEXT = '여기에 자막을 써요';

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function clamp(value: number, min: number, max: number): number {
  if (min > max) return min;
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/** 요소의 정규화 좌표(0~100)를 페이지 단위 박스로 바꾼다. */
export function elementPageBox(
  el: Pick<ComicElement, 'x' | 'y' | 'w' | 'h'>,
  slot: PanelSlot,
): PageBox {
  const x = slot.x + (el.x / 100) * slot.w;
  const y = slot.y + (el.y / 100) * slot.h;
  const w = (el.w / 100) * slot.w;
  const h = (el.h / 100) * slot.h;
  return { x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
}

/** 페이지 좌표를 칸 기준 정규화 좌표(0~100)로 바꾼다. */
export function pagePointToNorm(
  px: number,
  py: number,
  slot: PanelSlot,
): { x: number; y: number } {
  return {
    x: ((px - slot.x) / slot.w) * 100,
    y: ((py - slot.y) / slot.h) * 100,
  };
}

/** 긴 제목이 폭을 넘지 않도록 글자 폭을 어림해 글자 크기를 줄인다. */
export function fitFontSize(
  text: string,
  maxWidth: number,
  baseSize: number,
  minSize: number,
): number {
  const width = measureText(text, baseSize);
  if (width <= maxWidth || width <= 0) return baseSize;
  return round2(Math.max(minSize, baseSize * (maxWidth / width)));
}

function bubbleFont(el: BubbleElement): number {
  const requested = el.fontSize ?? BUBBLE_FONT_DEFAULT;
  return clamp(requested, BUBBLE_FONT_MIN, BUBBLE_FONT_MAX);
}

function captionFont(el: CaptionElement): number {
  const requested = el.fontSize ?? CAPTION_FONT_DEFAULT;
  return clamp(requested, CAPTION_FONT_MIN, CAPTION_FONT_MAX);
}

export interface AutoSizeOptions {
  /** true면 필요한 크기로 줄이기도 한다. 기본은 확장만. */
  shrink?: boolean;
  /** 가로 말풍선이 maxLines를 넘으면 폭을 넓혀 줄 수를 맞춘다. */
  balance?: boolean;
  /** 균형 맞춤 목표 줄 수(기본 3). */
  maxLines?: number;
}

/**
 * 말풍선·자막 상자를 텍스트에 맞춰 자동으로 키운다.
 * 말풍선/자막이 없으면 같은 객체를 그대로 돌려준다.
 */
export function autoSizeElement<T extends ComicElement>(
  el: T,
  slot: PanelSlot,
  opts: AutoSizeOptions = {},
): T {
  if (el.type !== 'bubble' && el.type !== 'caption') return el;

  const shrink = opts.shrink ?? false;
  const box = elementPageBox(el, slot);
  const isBubble = el.type === 'bubble';
  const fontSize = isBubble ? bubbleFont(el) : captionFont(el);
  const maxChars = isBubble ? BUBBLE_MAX_CHARS : CAPTION_MAX_CHARS;
  const balance = opts.balance === true;
  let next: T = { ...el };
  let changed = false;

  if (el.vertical) {
    const requiredW = isBubble
      ? bubbleRequiredWidth(el.text, box.h, fontSize, maxChars)
      : captionRequiredWidth(el.text, box.h, fontSize, maxChars);
    const targetPageW = Math.min(slot.w, shrink ? requiredW : Math.max(box.w, requiredW));
    const nextW = round2(clamp((targetPageW / slot.w) * 100, 0, 100));
    if (nextW !== el.w) {
      next = { ...next, w: nextW };
      changed = true;
    }
    const maxX = Math.max(0, 100 - nextW);
    const nextX = round2(clamp(el.x, 0, maxX));
    next = { ...next, x: nextX };
    changed = changed || nextX !== el.x;
  } else {
    // 가로 말풍선 균형: 줄이 너무 많으면 폭을 먼저 넓혀 2~3줄에 맞춘다.
    let pageW = box.w;
    if (balance && isBubble) {
      const maxLines = Math.max(1, opts.maxLines ?? 3);
      const maxWPage = slot.w * 0.9;
      const lineCount = (candidateW: number) =>
        wrapTextToWidth(el.text, Math.max(1, candidateW - BUBBLE_PAD_X * 2), fontSize, {
          maxChars,
        }).length;
      if (lineCount(pageW) > maxLines && pageW < maxWPage - 0.01) {
        const step = Math.max(2, slot.w * 0.04);
        let candidate = Math.min(maxWPage, pageW + step);
        while (candidate < maxWPage - 0.01 && lineCount(candidate) > maxLines) {
          candidate = Math.min(maxWPage, candidate + step);
        }
        const nextW = round2(clamp((candidate / slot.w) * 100, el.w, 90));
        if (nextW !== el.w) {
          next = { ...next, w: nextW };
          const nextX = round2(clamp(el.x, 0, Math.max(0, 100 - nextW)));
          next = { ...next, x: nextX };
          changed = true;
          pageW = (nextW / 100) * slot.w;
        }
      }
    }

    const requiredH = isBubble
      ? bubbleRequiredHeight(el.text, pageW, fontSize, maxChars)
      : captionRequiredHeight(el.text, pageW, fontSize, maxChars);
    const targetPageH = Math.min(slot.h, shrink ? requiredH : Math.max(box.h, requiredH));
    const nextH = round2(clamp((targetPageH / slot.h) * 100, 0, 100));
    if (nextH !== el.h) {
      next = { ...next, h: nextH };
      changed = true;
    }
    const maxY = Math.max(0, 100 - nextH);
    const nextY = round2(clamp(next.y, 0, maxY));
    next = { ...next, y: nextY };
    changed = changed || nextY !== el.y;
  }

  return changed ? next : el;
}

/**
 * autoTail이 켜진 말풍선의 꼬리 방향을 정한다.
 * 같은 칸에서 가장 가까운 스틱맨을 향하고, 없으면 칸 중앙 아래쪽을 향한다.
 */
export function resolveBubbleTail(
  el: BubbleElement,
  panel: Panel,
  slot: PanelSlot,
): TailDirection {
  if (!el.autoTail) return el.tail;
  const box = elementPageBox(el, slot);
  let targetX = slot.x + slot.w / 2;
  let targetY = slot.y + slot.h * 0.8;
  let best = Infinity;
  for (const item of panel.elements) {
    if (item.type !== 'figure' || item.id === el.id) continue;
    const figureBox = elementPageBox(item, slot);
    const dist = (figureBox.cx - box.cx) ** 2 + (figureBox.cy - box.cy) ** 2;
    if (dist < best) {
      best = dist;
      targetX = figureBox.cx;
      targetY = figureBox.cy;
    }
  }
  const dx = targetX - box.cx;
  const dy = targetY - box.cy;
  if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) return 'bl';
  return `${dy >= 0 ? 'b' : 't'}${dx >= 0 ? 'r' : 'l'}` as TailDirection;
}

export { bubbleRequiredHeight, bubbleRequiredWidth, captionRequiredHeight, captionRequiredWidth };
