import type {
  BubbleElement,
  CaptionElement,
  ComicElement,
  ComicProject,
  Panel,
  PanelSlot,
  TailDirection,
  TruthTag,
} from '../domain/types';
import {
  CAPTION_PAD_X,
  CAPTION_PAD_Y,
  BUBBLE_PAD_X,
  BUBBLE_PAD_Y,
  FONT_DISPLAY,
  FONT_MONO,
  FONT_SANS,
  layoutBubbleText,
  layoutCaptionText,
  measureText,
  type TextLayout,
} from './text-wrap';
import {
  FOOTER_BOX,
  HEADER_BOX,
  PANEL_BORDER,
  PAGE_HEIGHT,
  PAGE_WIDTH,
  USABLE_BOX,
  elementPageBox,
  fitFontSize,
  resolveBubbleTail,
} from '../domain/layout';
import { buildElementNames } from '../domain/elements';
import { TRUTH_TAG_LABELS } from '../domain/labels';
import { formatMastheadDate } from '../domain/news';
import { getTemplate, slotsForTemplate } from '../domain/templates';
import { renderFigureInto } from './figure';
import { renderBackgroundGraphic, renderEffectInto, renderPropInto, nextBgUid } from './props';
import {
  INK,
  INK_SOFT,
  ORANGE,
  PAPER,
  TEAL,
  YELLOW,
  svgCircle,
  svgEl,
  svgLine,
  svgPath,
  svgRect,
  svgTextEl,
} from './svg';

const SEL = '#c2410c';
const ORANGE_TEXT = '#a83715';

export interface RenderGuides {
  panelId: string;
  centerX: boolean;
  centerY: boolean;
  /** 다른 요소와 정렬된 페이지 좌표(선택) */
  alignX?: number[];
  alignY?: number[];
}

export interface RenderComicOptions {
  mode?: 'edit' | 'final';
  selectedId?: string | null;
  selectedIds?: string[];
  highContrast?: boolean;
  activePanelId?: string | null;
  guides?: RenderGuides | null;
  asString?: boolean;
  width?: number | string;
  height?: number | string;
  idPrefix?: string;
}

let renderCounter = 0;

export function comicSummary(project: ComicProject): string {
  const count = project.panels.length;
  return `${count}컷 만화: ${project.newsItem.title} 소식을 다룬 ${count}개의 장면`;
}

function elementTranscript(el: ComicElement, name: string): string {
  switch (el.type) {
    case 'bubble':
      return `${name}: ${el.text || '(빈 말풍선)'}`;
    case 'caption':
      return `${name}: ${el.text || '(빈 자막)'}`;
    default:
      return `${name}`;
  }
}

export function transcriptText(project: ComicProject): string {
  const names = buildElementNames(project);
  const lines: string[] = [
    `제호: ${project.masthead.paperName}`,
    `소식 제목: ${project.newsItem.title}`,
    `출처: ${project.newsItem.sourceLabel}`,
  ];
  if (project.masthead.authorAlias) lines.push(`작가: ${project.masthead.authorAlias}`);
  if (project.newsItem.isExample) lines.push('예시 소식 · 실제 기사가 아닙니다');
  project.panels.forEach((panel, index) => {
    lines.push(`${index + 1}번째 칸`);
    const sorted = [...panel.elements].sort((a, b) => a.z - b.z);
    for (const el of sorted) {
      lines.push(elementTranscript(el, names.get(el.id) ?? el.type));
    }
  });
  return lines.join('\n');
}

interface TailGeometry {
  a: { x: number; y: number };
  b: { x: number; y: number };
  tip: { x: number; y: number };
}

function tailGeometry(
  x: number,
  y: number,
  w: number,
  h: number,
  tail: TailDirection,
): TailGeometry {
  const t = 3.0;
  const baseOffset = 0.35;
  switch (tail) {
    case 'br':
      return {
        a: { x: x + w * 0.66, y: y + h - baseOffset },
        b: { x: x + w * 0.84, y: y + h - baseOffset },
        tip: { x: x + w + 0.4, y: y + h + t },
      };
    case 'tl':
      return {
        a: { x: x + w * 0.16, y: y + baseOffset },
        b: { x: x + w * 0.34, y: y + baseOffset },
        tip: { x: x - 0.4, y: y - t },
      };
    case 'tr':
      return {
        a: { x: x + w * 0.66, y: y + baseOffset },
        b: { x: x + w * 0.84, y: y + baseOffset },
        tip: { x: x + w + 0.4, y: y - t },
      };
    case 'bl':
    default:
      return {
        a: { x: x + w * 0.16, y: y + h - baseOffset },
        b: { x: x + w * 0.34, y: y + h - baseOffset },
        tip: { x: x - 0.4, y: y + h + t },
      };
  }
}

function pointsAttr(points: Array<{ x: number; y: number }>): string {
  return points.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ');
}

function drawTailPolygon(t: TailGeometry, withStroke: boolean): SVGPolygonElement {
  return svgEl('polygon', {
    points: pointsAttr([t.a, t.b, t.tip]),
    fill: PAPER,
    stroke: withStroke ? INK : 'none',
    'stroke-width': withStroke ? 0.75 : 0,
    'stroke-linejoin': 'round',
  });
}

function drawTailSides(t: TailGeometry): SVGPathElement {
  return svgPath(`M${t.a.x} ${t.a.y} L${t.tip.x} ${t.tip.y} L${t.b.x} ${t.b.y}`, {
    fill: 'none',
    stroke: INK,
    'stroke-width': 0.75,
    'stroke-linejoin': 'round',
    'stroke-linecap': 'round',
  });
}

function thoughtCircles(
  x: number,
  y: number,
  w: number,
  h: number,
  tail: TailDirection,
): SVGCircleElement[] {
  const config: Record<TailDirection, { sx: number; sy: number; dx: number; dy: number }> = {
    bl: { sx: x + 1.4, sy: y + h - 1.4, dx: -0.707, dy: 0.707 },
    br: { sx: x + w - 1.4, sy: y + h - 1.4, dx: 0.707, dy: 0.707 },
    tl: { sx: x + 1.4, sy: y + 1.4, dx: -0.707, dy: -0.707 },
    tr: { sx: x + w - 1.4, sy: y + 1.4, dx: 0.707, dy: -0.707 },
  };
  const c = config[tail];
  const bubbles: Array<[number, number]> = [
    [2.4, 1.9],
    [5.0, 1.3],
    [7.2, 0.8],
  ];
  return bubbles.map(([dist, r]) =>
    svgCircle(c.sx + c.dx * dist, c.sy + c.dy * dist, r, {
      fill: PAPER,
      stroke: INK,
      'stroke-width': 0.75,
    }),
  );
}

function burstPoints(cx: number, cy: number, rx: number, ry: number, spikes = 14): string {
  const pts: string[] = [];
  for (let i = 0; i < spikes * 2; i += 1) {
    const angle = -Math.PI / 2 + (i * Math.PI) / spikes;
    const k = i % 2 === 0 ? 1.09 : 0.86;
    pts.push(`${(cx + Math.cos(angle) * rx * k).toFixed(2)},${(cy + Math.sin(angle) * ry * k).toFixed(2)}`);
  }
  return pts.join(' ');
}

function renderBlockText(
  layout: TextLayout,
  box: { x: number; y: number; w: number; h: number; cx: number; cy: number },
  padding: { x: number; y: number },
  anchor: 'middle' | 'start',
): SVGGElement | null {
  const fs = layout.fontSize;
  if (layout.columns.length > 0) {
    const columns = layout.columns.filter((col) => col.length > 0);
    if (!columns.length) return null;
    const group = svgEl('g', { class: 'block-text block-text--vertical' });
    const topBaseline = box.y + padding.y + fs * 0.86;
    columns.forEach((col, colIndex) => {
      const colX = box.x + box.w - padding.x - layout.colWidth / 2 - colIndex * layout.colWidth;
      const text = svgEl('text', {
        x: colX,
        y: topBaseline,
        'text-anchor': 'middle',
        'font-family': FONT_SANS,
        'font-size': fs,
        'font-weight': 700,
        fill: INK,
      });
      col.forEach((ch, i) => {
        text.appendChild(
          svgEl('tspan', { x: colX, dy: i === 0 ? 0 : layout.colWidth }, [ch]),
        );
      });
      group.appendChild(text);
    });
    return group;
  }

  const lines = layout.lines;
  if (!lines.length) return null;
  const x = anchor === 'middle' ? box.cx : box.x + padding.x;
  const firstBaseline =
    anchor === 'middle'
      ? box.cy - ((lines.length - 1) * layout.lineHeight) / 2 + fs * 0.34
      : box.y + padding.y + fs * 0.88;
  const text = svgEl('text', {
    x,
    y: firstBaseline,
    'text-anchor': anchor,
    'font-family': FONT_SANS,
    'font-size': fs,
    'font-weight': 700,
    fill: INK,
  });
  lines.forEach((line, i) => {
    text.appendChild(
      svgEl('tspan', { x, ...(i === 0 ? { y: firstBaseline } : { dy: layout.lineHeight }) }, [line]),
    );
  });
  return svgEl('g', { class: 'block-text' }, [text]);
}

function renderBubbleContent(
  el: BubbleElement,
  slot: PanelSlot,
  tailDir: TailDirection,
): SVGElement[] {
  const box = elementPageBox(el, slot);
  const { x, y, w, h, cx, cy } = box;
  const nodes: SVGElement[] = [];

  if (el.kind === 'thought') {
    for (const c of thoughtCircles(x, y, w, h, tailDir)) nodes.push(c);
    const rx = Math.min(h * 0.46, 11);
    nodes.push(
      svgEl('rect', {
        x,
        y,
        width: w,
        height: h,
        rx,
        fill: PAPER,
        stroke: INK,
        'stroke-width': 0.8,
      }),
    );
  } else if (el.kind === 'shout') {
    nodes.push(drawTailPolygon(tailGeometry(x, y, w, h, tailDir), true));
    nodes.push(
      svgEl('polygon', {
        points: burstPoints(cx, cy, w / 2, h / 2),
        fill: PAPER,
        stroke: INK,
        'stroke-width': 0.8,
        'stroke-linejoin': 'round',
      }),
    );
  } else {
    const rx = Math.min(9, Math.max(2.4, Math.min(w, h) * 0.3));
    nodes.push(
      svgEl('rect', {
        x,
        y,
        width: w,
        height: h,
        rx,
        fill: PAPER,
        stroke: INK,
        'stroke-width': 0.8,
      }),
    );
    const tail = tailGeometry(x, y, w, h, tailDir);
    nodes.push(drawTailPolygon(tail, false));
    nodes.push(drawTailSides(tail));
  }

  const layout = layoutBubbleText(el.text, w, h, {
    fontSize: el.fontSize,
    vertical: el.vertical === true,
  });
  const text = renderBlockText(layout, box, { x: BUBBLE_PAD_X, y: BUBBLE_PAD_Y }, 'middle');
  if (text) nodes.push(text);
  return nodes;
}

function renderCaptionContent(el: CaptionElement, slot: PanelSlot): SVGElement[] {
  const box = elementPageBox(el, slot);
  const { x, y, w, h } = box;
  const fill = el.position === 'top' ? '#fff0b5' : '#ffffff';
  const nodes: SVGElement[] = [
    svgRect(x + 0.9, y + 0.9, w, h, { rx: 0.9, fill: INK }),
    svgRect(x, y, w, h, {
      rx: 0.9,
      fill,
      stroke: INK,
      'stroke-width': 0.75,
    }),
  ];
  const layout = layoutCaptionText(el.text, w, h, {
    fontSize: el.fontSize,
    vertical: el.vertical === true,
  });
  const text = renderBlockText(layout, box, { x: CAPTION_PAD_X, y: CAPTION_PAD_Y }, 'start');
  if (text) nodes.push(text);
  return nodes;
}

function renderElementGraphic(
  el: ComicElement,
  panel: Panel,
  slot: PanelSlot,
  inEditor: boolean,
): { transform: string; box: ReturnType<typeof elementPageBox>; children: SVGElement[] } {
  const box = elementPageBox(el, slot);
  const flip = el.flipX ? -1 : 1;
  const transform = `translate(${box.cx} ${box.cy}) rotate(${el.rot}) scale(${flip} 1) translate(${-box.cx} ${-box.cy})`;
  const children: SVGElement[] = [];

  if (inEditor) {
    children.push(
      svgEl('rect', {
        class: 'comic-hitbox',
        x: box.x,
        y: box.y,
        width: box.w,
        height: box.h,
        fill: 'transparent',
        stroke: 'none',
      }),
    );
  }

  if (el.type === 'bubble') {
    const effectiveTail = resolveBubbleTail(el, panel, slot);
    children.push(...renderBubbleContent(el, slot, effectiveTail));
  } else if (el.type === 'caption') {
    children.push(...renderCaptionContent(el, slot));
  } else if (el.type === 'figure') {
    children.push(
      svgEl(
        'svg',
        {
          x: box.x,
          y: box.y,
          width: box.w,
          height: box.h,
          viewBox: '0 0 100 150',
          preserveAspectRatio: 'xMidYMid meet',
        },
        [renderFigureInto(el.pose, el.face)],
      ),
    );
  } else if (el.type === 'prop') {
    children.push(
      svgEl(
        'svg',
        {
          x: box.x,
          y: box.y,
          width: box.w,
          height: box.h,
          viewBox: '0 0 100 100',
          preserveAspectRatio: 'xMidYMid meet',
        },
        [renderPropInto(el.kind)],
      ),
    );
  } else {
    children.push(
      svgEl(
        'svg',
        {
          x: box.x,
          y: box.y,
          width: box.w,
          height: box.h,
          viewBox: '0 0 100 100',
          preserveAspectRatio: 'xMidYMid meet',
        },
        [renderEffectInto(el.kind)],
      ),
    );
  }

  return { transform, box, children };
}

function renderMasthead(project: ComicProject): SVGGElement {
  const children: SVGElement[] = [];
  const { paperName, dateLabel, authorAlias } = project.masthead;
  const x = HEADER_BOX.x;
  const right = HEADER_BOX.x + HEADER_BOX.w;

  // 왼쪽 오렌지 마크 + 제호
  children.push(svgRect(x, 12.6, 3.2, 7.2, { fill: ORANGE, rx: 0.5 }));
  const paperFont = fitFontSize(paperName, 114, 8.4, 5.0);
  children.push(
    svgTextEl(paperName, {
      x: x + 5.4,
      y: 19.4,
      'font-family': FONT_DISPLAY,
      'font-size': paperFont,
      'font-weight': 800,
      fill: INK,
    }),
  );

  // 날짜·별명
  children.push(
    svgTextEl(formatMastheadDate(dateLabel), {
      x: right,
      y: 15.2,
      'text-anchor': 'end',
      'font-family': FONT_MONO,
      'font-size': 4.2,
      'font-weight': 700,
      fill: INK,
    }),
  );
  if (authorAlias) {
    children.push(
      svgTextEl(`글 · ${authorAlias}`, {
        x: right,
        y: 20.4,
        'text-anchor': 'end',
        'font-family': FONT_SANS,
        'font-size': 3.6,
        'font-weight': 600,
        fill: INK_SOFT,
      }),
    );
  }

  // 이중 괘선
  children.push(
    svgLine(x, 22.2, right, 22.2, { stroke: INK, 'stroke-width': 0.85 }),
    svgLine(x, 23.5, right, 23.5, { stroke: INK, 'stroke-width': 0.25 }),
  );

  let titleBaseline = 33.8;
  let titleBaseSize = 7.7;
  if (project.subtitle) {
    const subFont = fitFontSize(project.subtitle, HEADER_BOX.w, 3.9, 2.9);
    children.push(
      svgTextEl(project.subtitle, {
        x,
        y: 27.6,
        'font-family': FONT_SANS,
        'font-size': subFont,
        'font-weight': 700,
        fill: ORANGE_TEXT,
      }),
    );
    titleBaseline = 36.4;
    titleBaseSize = 6.9;
  }
  const titleFont = fitFontSize(project.newsItem.title, HEADER_BOX.w, titleBaseSize, 4.4);
  children.push(
    svgTextEl(project.newsItem.title, {
      x,
      y: titleBaseline,
      'font-family': FONT_SANS,
      'font-size': titleFont,
      'font-weight': 800,
      fill: INK,
    }),
  );

  return svgEl('g', { class: 'masthead' }, children);
}

function truthFlags(project: ComicProject): { fact: boolean; opinion: boolean; imagination: boolean } {
  let fact = false;
  let opinion = false;
  let imagination = false;
  for (const panel of project.panels) {
    if (panel.truthTag === 'fact') fact = true;
    if (panel.truthTag === 'opinion') opinion = true;
    if (panel.truthTag === 'imagination') imagination = true;
    for (const el of panel.elements) {
      if (el.truthTag === 'fact') fact = true;
      if (el.truthTag === 'opinion') opinion = true;
      if (el.truthTag === 'imagination') imagination = true;
    }
  }
  return { fact, opinion, imagination };
}

function truthBadgeWidth(tag: TruthTag): number {
  return measureText(TRUTH_TAG_LABELS[tag], 3.1) + 4.6;
}

/** 사실은 진한 채움, 상상은 흰 바탕+테두리로 흑백에서도 구분되게 그린다. */
function renderTruthBadge(tag: TruthTag, x: number, y: number): SVGGElement {
  const w = truthBadgeWidth(tag);
  const h = 4.8;
  const isFact = tag === 'fact';
  const isOpinion = tag === 'opinion';
  return svgEl(
    'g',
    { class: `truth-badge truth-badge--${tag}`, 'data-truth-tag': tag },
    [
      svgRect(x, y, w, h, {
        rx: 1.2,
        fill: isFact ? '#0e5f5a' : isOpinion ? YELLOW : PAPER,
        stroke: isFact ? '#0e5f5a' : INK,
        'stroke-width': isFact ? 0.4 : 0.55,
      }),
      svgTextEl(TRUTH_TAG_LABELS[tag], {
        x: x + w / 2,
        y: y + 3.45,
        'text-anchor': 'middle',
        'font-family': FONT_SANS,
        'font-size': 3.1,
        'font-weight': 800,
        fill: isFact ? PAPER : INK,
      }),
    ],
  );
}

function renderFooter(project: ComicProject): SVGGElement {
  const children: SVGElement[] = [];
  const { x, y, w } = FOOTER_BOX;
  const right = x + w;
  children.push(svgLine(x, y + 0.6, right, y + 0.6, { stroke: INK, 'stroke-width': 0.6 }));

  const badgeText = project.newsItem.isExample ? '예시 소식 · 실제 기사가 아닙니다' : '직접 입력 소식';
  const badgeFont = 3.15;
  const badgeW = measureText(badgeText, badgeFont) + 7;
  const badgeH = 6.4;
  const badgeX = right - badgeW;
  const badgeY = y + 2.9;

  // 사실/상상 범례(태그가 하나라도 있을 때만)
  const flags = truthFlags(project);
  const legendItems: TruthTag[] = [];
  if (flags.fact) legendItems.push('fact');
  if (flags.opinion) legendItems.push('opinion');
  if (flags.imagination) legendItems.push('imagination');
  let legendLeft = badgeX;
  if (legendItems.length) {
    const font = 2.9;
    const itemGap = 2.2;
    const circleR = 1.1;
    const symbolGap = 0.9;
    const widths = legendItems.map(
      (tag) => circleR * 2 + symbolGap + measureText(TRUTH_TAG_LABELS[tag], font),
    );
    const total = widths.reduce((sum, item) => sum + item, 0) + itemGap * (legendItems.length - 1);
    legendLeft = badgeX - 3.2 - total;
    let cursor = legendLeft;
    const centerY = y + 6.45;
    legendItems.forEach((tag, index) => {
      if (tag === 'fact') {
        children.push(svgCircle(cursor + circleR, centerY, circleR, { fill: INK, stroke: INK, 'stroke-width': 0.4 }));
      } else if (tag === 'opinion') {
        children.push(svgCircle(cursor + circleR, centerY, circleR, { fill: YELLOW, stroke: INK, 'stroke-width': 0.55 }));
      } else {
        children.push(svgCircle(cursor + circleR, centerY, circleR, { fill: PAPER, stroke: INK, 'stroke-width': 0.55 }));
      }
      children.push(
        svgTextEl(TRUTH_TAG_LABELS[tag], {
          x: cursor + circleR * 2 + symbolGap,
          y: y + 7.4,
          'font-family': FONT_SANS,
          'font-size': font,
          'font-weight': 700,
          fill: INK,
        }),
      );
      cursor += widths[index] + itemGap;
    });
  }

  const sourceText = `출처: ${project.newsItem.sourceLabel}`;
  const sourceMaxW = Math.max(20, legendLeft - x - (legendItems.length ? 3.5 : 4));
  const sourceFont = fitFontSize(sourceText, sourceMaxW, 4.0, 2.4);
  children.push(
    svgTextEl(sourceText, {
      x,
      y: y + 7.6,
      'font-family': FONT_SANS,
      'font-size': sourceFont,
      'font-weight': 700,
      fill: INK,
    }),
  );

  if (project.newsItem.isExample) {
    children.push(
      svgRect(badgeX, badgeY, badgeW, badgeH, { rx: 1.3, fill: INK }),
      svgTextEl(badgeText, {
        x: badgeX + badgeW / 2,
        y: badgeY + 4.2,
        'text-anchor': 'middle',
        'font-family': FONT_SANS,
        'font-size': badgeFont,
        'font-weight': 700,
        fill: PAPER,
      }),
    );
  } else {
    children.push(
      svgRect(badgeX, badgeY, badgeW, badgeH, {
        rx: 1.3,
        fill: 'none',
        stroke: INK,
        'stroke-width': 0.4,
      }),
      svgTextEl(badgeText, {
        x: badgeX + badgeW / 2,
        y: badgeY + 4.2,
        'text-anchor': 'middle',
        'font-family': FONT_SANS,
        'font-size': badgeFont,
        'font-weight': 700,
        fill: INK,
      }),
    );
  }
  const evidenceItems: string[] = [];
  for (const panel of project.panels) {
    if (panel.evidence) evidenceItems.push(panel.evidence);
    for (const el of panel.elements) {
      if (el.hidden !== true && el.evidence) evidenceItems.push(el.evidence);
    }
  }
  const uniqueEvidence = Array.from(new Set(evidenceItems));
  if (uniqueEvidence.length) {
    const full = `근거: ${uniqueEvidence.join(' · ')}`;
    const chars = Array.from(full);
    const clipped = chars.length > 118 ? `${chars.slice(0, 117).join('')}…` : full;
    children.push(
      svgTextEl(clipped, {
        x,
        y: y + 11.3,
        'font-family': FONT_SANS,
        'font-size': 2.25,
        'font-weight': 600,
        fill: INK_SOFT,
      }),
    );
  }
  return svgEl('g', { class: 'source-strip' }, children);
}

function renderSelectionOverlay(
  el: ComicElement,
  slot: PanelSlot,
): SVGGElement {
  const box = elementPageBox(el, slot);
  const transform = `translate(${box.cx} ${box.cy}) rotate(${el.rot}) translate(${-box.cx} ${-box.cy})`;
  const children: SVGElement[] = [
    svgEl('rect', {
      x: box.x,
      y: box.y,
      width: box.w,
      height: box.h,
      fill: 'none',
      stroke: SEL,
      'stroke-width': 0.7,
      'stroke-dasharray': '2.2 1.5',
      'pointer-events': 'none',
    }),
  ];
  if (el.locked === true) {
    return svgEl(
      'g',
      {
        class: 'selection-overlay selection-overlay--locked',
        transform,
        'aria-hidden': 'true',
        'data-selected-id': el.id,
      },
      children,
    );
  }
  const handles: Array<[HandleName, number, number]> = [
    ['nw', box.x, box.y],
    ['ne', box.x + box.w, box.y],
    ['sw', box.x, box.y + box.h],
    ['se', box.x + box.w, box.y + box.h],
  ];
  const size = 4.6;
  for (const [name, hx, hy] of handles) {
    children.push(
      svgEl('g', { class: 'sel-handle', 'data-handle': name }, [
        svgEl('rect', {
          x: hx - 7,
          y: hy - 7,
          width: 14,
          height: 14,
          fill: 'transparent',
          stroke: 'none',
        }),
        svgRect(hx - size / 2, hy - size / 2, size, size, {
          rx: 0.6,
          fill: PAPER,
          stroke: SEL,
          'stroke-width': 0.65,
        }),
      ]),
    );
  }
  const topX = box.cx;
  const topY = box.y;
  const rotY = topY - 5.6;
  children.push(
    svgLine(topX, topY, topX, rotY + 2.1, { stroke: SEL, 'stroke-width': 0.45 }),
    svgEl('g', { class: 'sel-handle sel-handle--rotate', 'data-handle': 'rotate' }, [
      svgCircle(topX, rotY, 6.2, { fill: 'transparent', stroke: 'none' }),
      svgCircle(topX, rotY, 3, {
        fill: PAPER,
        stroke: SEL,
        'stroke-width': 0.65,
      }),
      svgPath(
        `M${topX - 1.25} ${rotY + 0.35} A1.3 1.3 0 1 1 ${topX + 0.55} ${rotY + 1.05}`,
        {
          fill: 'none',
          stroke: SEL,
          'stroke-width': 0.38,
          'stroke-linecap': 'round',
        },
      ),
    ]),
  );
  return svgEl(
    'g',
    {
      class: 'selection-overlay',
      transform,
      'aria-hidden': 'true',
      'data-selected-id': el.id,
    },
    children,
  );
}

type HandleName = 'nw' | 'ne' | 'sw' | 'se';

function renderEditOverlays(
  project: ComicProject,
  slots: PanelSlot[],
  selectedId: string | null | undefined,
  selectedIds: string[] | undefined,
  activePanelId: string | null | undefined,
  guides: RenderGuides | null | undefined,
): SVGGElement[] {
  const nodes: SVGGElement[] = [];

  // 1) 격자와 중앙 가이드
  project.panels.forEach((panel, index) => {
    const slot = slots[index];
    if (!slot) return;
    const grid = svgEl('g', {
      class: 'editor-grid',
      'pointer-events': 'none',
      'aria-hidden': 'true',
    });
    for (let k = 1; k <= 9; k += 1) {
      if (k === 5) continue;
      const gx = slot.x + (slot.w * k) / 10;
      const gy = slot.y + (slot.h * k) / 10;
      grid.appendChild(
        svgLine(gx, slot.y, gx, slot.y + slot.h, {
          stroke: TEAL,
          'stroke-width': 0.22,
          opacity: 0.26,
        }),
      );
      grid.appendChild(
        svgLine(slot.x, gy, slot.x + slot.w, gy, {
          stroke: TEAL,
          'stroke-width': 0.22,
          opacity: 0.26,
        }),
      );
    }
    const midX = slot.x + slot.w / 2;
    const midY = slot.y + slot.h / 2;
    grid.appendChild(
      svgLine(midX, slot.y, midX, slot.y + slot.h, {
        stroke: TEAL,
        'stroke-width': 0.32,
        opacity: 0.5,
        'stroke-dasharray': '1.5 1.2',
      }),
    );
    grid.appendChild(
      svgLine(slot.x, midY, slot.x + slot.w, midY, {
        stroke: TEAL,
        'stroke-width': 0.32,
        opacity: 0.5,
        'stroke-dasharray': '1.5 1.2',
      }),
    );
    if (panel.elements.length === 0) {
      grid.appendChild(
        svgTextEl('여기에 장면을', {
          x: midX,
          y: midY - 1.2,
          'text-anchor': 'middle',
          'font-family': FONT_SANS,
          'font-size': 4.2,
          'font-weight': 700,
          fill: '#6f6352',
        }),
      );
      grid.appendChild(
        svgTextEl('그려 보세요', {
          x: midX,
          y: midY + 4.4,
          'text-anchor': 'middle',
          'font-family': FONT_SANS,
          'font-size': 4.2,
          'font-weight': 700,
          fill: '#6f6352',
        }),
      );
    }
    nodes.push(grid);
  });

  // 2) 칸 번호 태그 (클릭하면 칸 선택)
  const tags = svgEl('g', { class: 'panel-tags' });
  project.panels.forEach((panel, index) => {
    const slot = slots[index];
    if (!slot) return;
    const active = panel.id === activePanelId;
    const label = `${index + 1}컷`;
    const width = 14.5;
    tags.appendChild(
      svgEl(
        'g',
        {
          class: `panel-tag${active ? ' panel-tag--active' : ''}`,
          'data-panel-id': panel.id,
          'data-panel-tag': index,
        },
        [
          svgRect(slot.x + 2.4, slot.y + 2.4, width, 5.4, {
            rx: 1.3,
            fill: active ? ORANGE : PAPER,
            stroke: INK,
            'stroke-width': 0.5,
          }),
          svgTextEl(label, {
            x: slot.x + 2.4 + width / 2,
            y: slot.y + 5.9,
            'text-anchor': 'middle',
            'font-family': FONT_SANS,
            'font-size': 3.25,
            'font-weight': 800,
            fill: active ? PAPER : INK,
            'pointer-events': 'none',
          }),
          ...(panel.storyboard
            ? [
                svgCircle(slot.x + 2.4 + width + 1.5, slot.y + 5.1, 1.45, {
                  fill: YELLOW,
                  stroke: INK,
                  'stroke-width': 0.45,
                  class: 'panel-memo-dot',
                }),
              ]
            : []),
        ],
      ),
    );
  });
  nodes.push(tags);

  // 3) 스냅 가이드
  if (guides) {
    const slot = slots[project.panels.findIndex((p) => p.id === guides.panelId)];
    if (slot) {
      const guide = svgEl('g', {
        class: 'snap-guides',
        'pointer-events': 'none',
        'aria-hidden': 'true',
      });
      if (guides.centerX) {
        guide.appendChild(
          svgLine(slot.x + slot.w / 2, slot.y, slot.x + slot.w / 2, slot.y + slot.h, {
            stroke: '#0f766e',
            'stroke-width': 0.6,
            'stroke-dasharray': '2.4 1.4',
          }),
        );
      }
      if (guides.centerY) {
        guide.appendChild(
          svgLine(slot.x, slot.y + slot.h / 2, slot.x + slot.w, slot.y + slot.h / 2, {
            stroke: '#0f766e',
            'stroke-width': 0.6,
            'stroke-dasharray': '2.4 1.4',
          }),
        );
      }
      for (const gx of guides.alignX ?? []) {
        guide.appendChild(
          svgLine(gx, slot.y, gx, slot.y + slot.h, {
            stroke: '#c2255c',
            'stroke-width': 0.45,
            'stroke-dasharray': '1.6 1.1',
          }),
        );
      }
      for (const gy of guides.alignY ?? []) {
        guide.appendChild(
          svgLine(slot.x, gy, slot.x + slot.w, gy, {
            stroke: '#c2255c',
            'stroke-width': 0.45,
            'stroke-dasharray': '1.6 1.1',
          }),
        );
      }
      nodes.push(guide);
    }
  }

  // 4) 함께 선택된 다른 요소 점선 박스
  const extraIds = (selectedIds ?? []).filter((id) => id !== selectedId);
  for (const extraId of extraIds) {
    const panelIndex = project.panels.findIndex((p) => p.elements.some((el) => el.id === extraId));
    const slot = slots[panelIndex];
    const extra = panelIndex >= 0 ? project.panels[panelIndex].elements.find((el) => el.id === extraId) : undefined;
    if (!slot || !extra) continue;
    const box = elementPageBox(extra, slot);
    const transform = `translate(${box.cx} ${box.cy}) rotate(${extra.rot}) translate(${-box.cx} ${-box.cy})`;
    nodes.push(
      svgEl(
        'g',
        { class: 'selection-extra', transform, 'aria-hidden': 'true', 'data-extra-id': extra.id },
        [
          svgEl('rect', {
            x: box.x,
            y: box.y,
            width: box.w,
            height: box.h,
            fill: 'none',
            stroke: SEL,
            'stroke-width': 0.65,
            'stroke-dasharray': '1.6 1.3',
            'pointer-events': 'none',
          }),
        ],
      ),
    );
  }

  // 5) 주 선택 요소 핸들
  if (selectedId) {
    const panel = project.panels.find((p) => p.elements.some((el) => el.id === selectedId));
    if (panel) {
      const slot = slots[project.panels.indexOf(panel)];
      const el = panel.elements.find((e) => e.id === selectedId);
      if (slot && el) nodes.push(renderSelectionOverlay(el, slot));
    }
  }

  return nodes;
}

/** 프로젝트 → SVG DOM(또는 직렬화 문자열). 편집·미리보기·PNG·인쇄가 같은 렌더러를 쓴다. */
export function renderComicSvg(
  project: ComicProject,
  opts: RenderComicOptions = {},
): SVGSVGElement | string {
  const mode = opts.mode ?? 'final';
  const inEditor = mode === 'edit';
  renderCounter += 1;
  const prefix = opts.idPrefix ?? `comic${renderCounter}`;
  const slots = slotsForTemplate(project.templateId);
  const summary = project.altText?.trim() || comicSummary(project);
  const desc = transcriptText(project);
  const names = buildElementNames(project);

  const width = opts.width ?? '100%';
  const height = opts.height;

  const root = svgEl('svg', {
    xmlns: 'http://www.w3.org/2000/svg',
    viewBox: `0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}`,
    width,
    height,
    class: `comic-svg ${inEditor ? 'comic-svg--edit' : 'comic-svg--final'}${opts.highContrast ? ' comic-svg--high-contrast' : ''}`,
    'data-mode': mode,
    'data-template': project.templateId,
    preserveAspectRatio: 'xMidYMid meet',
    role: 'img',
    'aria-label': summary,
    focusable: 'false',
  });

  root.appendChild(svgEl('title', {}, [summary]));
  root.appendChild(svgEl('desc', {}, [desc]));

  // 페이지 바탕
  root.appendChild(
    svgRect(0, 0, PAGE_WIDTH, PAGE_HEIGHT, {
      fill: PAPER,
      'data-role': 'page-bg',
    }),
  );

  const defs = svgEl('defs');
  for (let i = 0; i < project.panels.length; i += 1) {
    const slot = slots[i];
    if (!slot) continue;
    defs.appendChild(
      svgEl('clipPath', { id: `${prefix}-clip-${i}` }, [
        svgRect(slot.x, slot.y, slot.w, slot.h, { rx: 1.2 }),
      ]),
    );
  }
  root.appendChild(defs);

  root.appendChild(renderMasthead(project));

  // 칸
  project.panels.forEach((panel, index) => {
    const slot = slots[index];
    if (!slot) return;
    root.appendChild(renderPanel(panel, index, slot, prefix, inEditor, names));
  });

  if (inEditor) {
    for (const overlay of renderEditOverlays(
      project,
      slots,
      opts.selectedId,
      opts.selectedIds,
      opts.activePanelId,
      opts.guides,
    )) {
      root.appendChild(overlay);
    }
  }

  root.appendChild(renderFooter(project));

  if (opts.asString) {
    return new XMLSerializer().serializeToString(root);
  }
  return root;
}

function renderPanel(
  panel: Panel,
  index: number,
  slot: PanelSlot,
  prefix: string,
  inEditor: boolean,
  names: Map<string, string>,
): SVGGElement {
  const clipId = `${prefix}-clip-${index}`;
  const bgUid = nextBgUid();
  const clipChildren: SVGElement[] = [
    renderBackgroundGraphic(panel.background, slot, bgUid),
  ];

  const sorted = [...panel.elements].filter((el) => el.hidden !== true).sort((a, b) => a.z - b.z);
  const badges: SVGElement[] = [];
  for (const el of sorted) {
    const { transform, children } = renderElementGraphic(el, panel, slot, inEditor);
    const name = names.get(el.id) ?? '요소';
    const label = elementTranscript(el, name);
    clipChildren.push(
      svgEl(
        'g',
        {
          class: `comic-element comic-element--${el.type}`,
          'data-id': el.id,
          'data-element-id': el.id,
          'data-type': el.type,
          transform,
          role: 'img',
          'aria-label': label,
        },
        children,
      ),
    );
    if (el.truthTag) {
      const box = elementPageBox(el, slot);
      const badgeW = truthBadgeWidth(el.truthTag);
      const bx = Math.min(Math.max(slot.x + 0.8, box.x + 1.3), slot.x + slot.w - badgeW - 0.8);
      const by = Math.min(Math.max(slot.y + 0.8, box.y + 1.3), slot.y + slot.h - 5.6);
      badges.push(renderTruthBadge(el.truthTag, bx, by));
    }
  }
  if (panel.truthTag) {
    const badgeW = truthBadgeWidth(panel.truthTag);
    badges.push(
      renderTruthBadge(panel.truthTag, slot.x + slot.w - badgeW - 2.4, slot.y + 2.4),
    );
  }
  clipChildren.push(...badges);

  return svgEl(
    'g',
    {
      class: 'panel',
      'data-panel-id': panel.id,
      'data-panel-index': index,
      role: 'group',
      'aria-label': `${index + 1}번째 칸`,
    },
    [
      svgEl(
        'g',
        {
          class: 'panel-clip',
          'clip-path': `url(#${clipId})`,
          'data-panel-id': panel.id,
        },
        clipChildren,
      ),
      svgRect(slot.x, slot.y, slot.w, slot.h, {
        class: 'panel-border',
        rx: 1.2,
        fill: 'none',
        stroke: INK,
        'stroke-width': PANEL_BORDER,
        'pointer-events': 'none',
      }),
    ],
  );
}

/** XML 선언을 포함한 독립 실행 SVG 문자열. PNG·인쇄에 쓴다. */
export function serializeComicSvg(
  project: ComicProject,
  opts: Omit<RenderComicOptions, 'mode' | 'asString'> = {},
): string {
  const svgString = renderComicSvg(project, {
    ...opts,
    mode: 'final',
    asString: true,
    width: opts.width ?? 1240,
    height: opts.height ?? 1754,
  }) as string;
  return `<?xml version="1.0" encoding="UTF-8"?>\n${svgString}`;
}

export { USABLE_BOX, getTemplate };
