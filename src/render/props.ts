import type { BaseTone, EffectKind, PanelBackground, PatternKind, PropKind } from '../domain/types';
import {
  BLUE,
  BROWN,
  CREAM,
  GRAY,
  GREEN,
  HALFTONE_BG,
  INK,
  LEAF,
  ORANGE,
  PAPER,
  RED,
  SKY,
  TEAL,
  YELLOW,
  svgCircle,
  svgEl,
  svgLine,
  svgPath,
  svgRect,
  svgTextEl,
} from './svg';
import { FONT_SANS } from './text-wrap';

const S = 3.4; // 기본 외곽선 두께
const FONT_SANS_TMPL = FONT_SANS;

function shape(d: string, attrs: Record<string, string | number> = {}): SVGPathElement {
  return svgPath(d, {
    stroke: INK,
    'stroke-width': S,
    'stroke-linejoin': 'round',
    'stroke-linecap': 'round',
    ...attrs,
  });
}

function rect(
  x: number,
  y: number,
  w: number,
  h: number,
  attrs: Record<string, string | number> = {},
): SVGRectElement {
  return svgRect(x, y, w, h, {
    stroke: INK,
    'stroke-width': S,
    'stroke-linejoin': 'round',
    ...attrs,
  });
}

function propTree(): SVGElement[] {
  return [
    svgLine(14, 90, 88, 90, { stroke: INK, 'stroke-width': 3.2, 'stroke-linecap': 'round' }),
    shape('M42 88 L44 58 L58 58 L60 88 Z', { fill: BROWN }),
    svgLine(50, 74, 50, 62, { stroke: INK, 'stroke-width': 2.6, 'stroke-linecap': 'round' }),
    svgCircle(50, 38, 25, { fill: GREEN, stroke: INK, 'stroke-width': S }),
    svgCircle(31, 48, 16, { fill: LEAF, stroke: INK, 'stroke-width': S }),
    svgCircle(69, 48, 16, { fill: LEAF, stroke: INK, 'stroke-width': S }),
    svgPath('M36 37 Q42 29 50 30', {
      fill: 'none',
      stroke: PAPER,
      'stroke-width': 3.2,
      'stroke-linecap': 'round',
      opacity: 0.75,
    }),
  ];
}

function propHouse(): SVGElement[] {
  return [
    svgLine(8, 90, 92, 90, { stroke: INK, 'stroke-width': 3.2, 'stroke-linecap': 'round' }),
    rect(66, 20, 10, 20, { fill: '#d9c7ae' }),
    rect(20, 44, 60, 44, { fill: CREAM }),
    shape('M10 48 L50 14 L90 48 Z', { fill: ORANGE }),
    rect(60, 60, 14, 28, { fill: TEAL }),
    svgCircle(68, 75, 1.8, { fill: YELLOW, stroke: INK, 'stroke-width': 1.4 }),
    rect(29, 56, 16, 16, { fill: YELLOW }),
    svgLine(37, 56, 37, 72, { stroke: INK, 'stroke-width': 2.4 }),
    svgLine(29, 64, 45, 64, { stroke: INK, 'stroke-width': 2.4 }),
    svgPath('M24 38 L50 18 L76 38', { fill: 'none', stroke: '#ffd9a8', 'stroke-width': 3, 'stroke-linecap': 'round' }),
  ];
}

function propDesk(): SVGElement[] {
  return [
    rect(8, 38, 84, 11, { fill: BROWN, rx: 2 }),
    rect(16, 49, 68, 22, { fill: '#e3c293' }),
    svgLine(50, 49, 50, 71, { stroke: INK, 'stroke-width': 2.6 }),
    svgCircle(40, 60, 2.2, { fill: YELLOW, stroke: INK, 'stroke-width': 1.5 }),
    svgCircle(60, 60, 2.2, { fill: YELLOW, stroke: INK, 'stroke-width': 1.5 }),
    rect(14, 71, 8, 20, { fill: '#9c6434' }),
    rect(78, 71, 8, 20, { fill: '#9c6434' }),
    svgPath('M28 38 Q32 24 46 28 Q54 30 54 38 Z', { fill: PAPER }),
    svgPath('M35 39 L36 32 M43 39 L44 30', { stroke: INK, 'stroke-width': 2, 'stroke-linecap': 'round' }),
  ];
}

function propBlackboard(): SVGElement[] {
  return [
    rect(6, 14, 88, 62, { fill: '#c88b52', rx: 3 }),
    rect(12, 20, 76, 48, { fill: '#2f5b4c' }),
    svgPath('M20 36 Q32 27 44 36', { fill: 'none', stroke: PAPER, 'stroke-width': 2.8, 'stroke-linecap': 'round' }),
    svgPath('M28 44 Q32 38 36 43 Q40 48 44 42', { fill: 'none', stroke: YELLOW, 'stroke-width': 2.6, 'stroke-linecap': 'round' }),
    svgLine(52, 32, 80, 32, { stroke: PAPER, 'stroke-width': 2.6, 'stroke-linecap': 'round' }),
    svgLine(52, 40, 74, 40, { stroke: PAPER, 'stroke-width': 2.6, 'stroke-linecap': 'round' }),
    svgLine(52, 48, 68, 48, { stroke: PAPER, 'stroke-width': 2.6, 'stroke-linecap': 'round', opacity: 0.8 }),
    rect(14, 76, 72, 7, { fill: '#dcb07a', rx: 2 }),
    rect(24, 74, 14, 4, { fill: PAPER, rx: 1.5 }),
    rect(42, 74, 10, 4, { fill: YELLOW, rx: 1.5 }),
  ];
}

function propBus(): SVGElement[] {
  return [
    svgLine(8, 86, 92, 86, { stroke: INK, 'stroke-width': 3.2, 'stroke-linecap': 'round' }),
    rect(8, 28, 84, 46, { fill: YELLOW, rx: 9 }),
    rect(14, 35, 16, 17, { fill: SKY, rx: 2 }),
    rect(35, 35, 16, 17, { fill: SKY, rx: 2 }),
    rect(56, 35, 16, 17, { fill: SKY, rx: 2 }),
    rect(18, 37, 4, 10, { fill: PAPER, opacity: 0.7, rx: 1 }),
    rect(39, 37, 4, 10, { fill: PAPER, opacity: 0.7, rx: 1 }),
    rect(76, 35, 10, 32, { fill: TEAL, rx: 2 }),
    svgLine(86, 51, 86, 67, { stroke: INK, 'stroke-width': 2.2 }),
    svgLine(8, 60, 76, 60, { stroke: ORANGE, 'stroke-width': 3.4 }),
    svgCircle(26, 76, 9, { fill: INK }),
    svgCircle(26, 76, 3.4, { fill: GRAY }),
    svgCircle(70, 76, 9, { fill: INK }),
    svgCircle(70, 76, 3.4, { fill: GRAY }),
    svgCircle(86, 64, 3, { fill: YELLOW, stroke: INK, 'stroke-width': 1.8 }),
  ];
}

function propCup(): SVGElement[] {
  return [
    svgPath('M34 18 Q30 12 34 6', { fill: 'none', stroke: INK, 'stroke-width': 2.6, 'stroke-linecap': 'round', opacity: 0.55 }),
    svgPath('M48 18 Q44 11 48 5', { fill: 'none', stroke: INK, 'stroke-width': 2.6, 'stroke-linecap': 'round', opacity: 0.55 }),
    svgEl('ellipse', { cx: 50, cy: 89, rx: 36, ry: 5, fill: GRAY, stroke: INK, 'stroke-width': 3 }),
    svgPath('M56 44 Q78 42 76 61 Q74 78 54 74', {
      fill: 'none',
      stroke: INK,
      'stroke-width': 8,
      'stroke-linecap': 'round',
    }),
    svgPath('M56 44 Q78 42 76 61 Q74 78 54 74', {
      fill: 'none',
      stroke: TEAL,
      'stroke-width': 3.4,
      'stroke-linecap': 'round',
    }),
    shape('M26 34 L74 34 L69 84 Q68 88 62 88 L38 88 Q32 88 31 84 Z', { fill: PAPER }),
    shape('M28 50 L72 50 L70 68 L30 68 Z', { fill: ORANGE, stroke: 'none' }),
    svgLine(30, 50, 72, 50, { stroke: INK, 'stroke-width': 2.4 }),
    svgLine(30, 68, 70, 68, { stroke: INK, 'stroke-width': 2.4 }),
  ];
}

function propBook(): SVGElement[] {
  return [
    shape('M8 30 Q29 22 50 32 Q71 22 92 30 L92 82 Q71 74 50 84 Q29 74 8 82 Z', { fill: TEAL }),
    shape('M14 24 Q32 18 50 28 L50 78 Q32 68 14 74 Z', { fill: PAPER }),
    shape('M86 24 Q68 18 50 28 L50 78 Q68 68 86 74 Z', { fill: CREAM }),
    svgLine(50, 28, 50, 78, { stroke: INK, 'stroke-width': 3.2 }),
    svgPath('M24 40 Q33 37 42 40 M24 50 Q33 47 42 50 M24 60 Q33 57 42 60', {
      fill: 'none',
      stroke: INK,
      'stroke-width': 2.2,
      'stroke-linecap': 'round',
      opacity: 0.7,
    }),
    svgPath('M58 40 Q67 37 76 40 M58 50 Q67 47 76 50 M58 60 Q65 58 70 59', {
      fill: 'none',
      stroke: INK,
      'stroke-width': 2.2,
      'stroke-linecap': 'round',
      opacity: 0.7,
    }),
    svgPath('M72 78 L72 90 L77 86 L82 90 L82 76 Z', { fill: ORANGE, stroke: INK, 'stroke-width': 2.2 }),
  ];
}

function propLaptop(): SVGElement[] {
  return [
    rect(18, 16, 64, 46, { fill: INK, rx: 4 }),
    rect(23, 21, 54, 36, { fill: SKY }),
    svgPath('M30 30 L38 30 L34 35 L38 40 L30 40', { fill: 'none', stroke: INK, 'stroke-width': 2.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
    svgLine(43, 30, 69, 30, { stroke: PAPER, 'stroke-width': 2.6, 'stroke-linecap': 'round' }),
    svgLine(43, 37, 62, 37, { stroke: INK, 'stroke-width': 2.6, 'stroke-linecap': 'round' }),
    svgLine(43, 44, 66, 44, { stroke: PAPER, 'stroke-width': 2.6, 'stroke-linecap': 'round' }),
    shape('M8 64 L92 64 L86 82 L14 82 Z', { fill: '#d9d2c5' }),
    svgLine(38, 73, 62, 73, { stroke: INK, 'stroke-width': 2.6, 'stroke-linecap': 'round', opacity: 0.5 }),
    svgLine(8, 86, 92, 86, { stroke: INK, 'stroke-width': 3, 'stroke-linecap': 'round' }),
  ];
}

function propClock(): SVGElement[] {
  const ticks: SVGElement[] = [];
  for (let i = 0; i < 12; i += 1) {
    const a = (i * Math.PI) / 6;
    const r1 = i % 3 === 0 ? 24 : 27;
    ticks.push(
      svgLine(
        50 + Math.sin(a) * r1,
        52 - Math.cos(a) * r1,
        50 + Math.sin(a) * 31,
        52 - Math.cos(a) * 31,
        { stroke: INK, 'stroke-width': i % 3 === 0 ? 3 : 1.8, 'stroke-linecap': 'round' },
      ),
    );
  }
  return [
    svgCircle(50, 52, 38, { fill: YELLOW, stroke: INK, 'stroke-width': S }),
    svgCircle(50, 52, 31, { fill: PAPER, stroke: INK, 'stroke-width': 2.6 }),
    ...ticks,
    svgLine(50, 52, 50, 31, { stroke: INK, 'stroke-width': 4, 'stroke-linecap': 'round' }),
    svgLine(50, 52, 66, 61, { stroke: ORANGE, 'stroke-width': 4, 'stroke-linecap': 'round' }),
    svgCircle(50, 52, 3.4, { fill: INK }),
    rect(42, 6, 16, 8, { fill: YELLOW, rx: 2 }),
  ];
}

function propPlant(): SVGElement[] {
  return [
    svgLine(10, 90, 90, 90, { stroke: INK, 'stroke-width': 3, 'stroke-linecap': 'round' }),
    svgPath('M50 66 Q50 48 50 30', { fill: 'none', stroke: INK, 'stroke-width': 3.2, 'stroke-linecap': 'round' }),
    shape('M50 54 Q30 54 24 34 Q44 32 50 54 Z', { fill: LEAF }),
    shape('M50 46 Q70 44 78 24 Q58 24 50 46 Z', { fill: GREEN }),
    shape('M50 34 Q34 24 38 10 Q54 16 50 34 Z', { fill: GREEN }),
    shape('M50 62 Q68 60 74 48 Q58 46 50 62 Z', { fill: LEAF }),
    shape('M32 64 L68 64 L62 88 L38 88 Z', { fill: ORANGE }),
    rect(28, 58, 44, 9, { fill: YELLOW, rx: 2 }),
    svgPath('M40 72 L44 72 M54 76 L60 76', { fill: 'none', stroke: INK, 'stroke-width': 2.4, 'stroke-linecap': 'round', opacity: 0.55 }),
  ];
}

function propUmbrella(): SVGElement[] {
  return [
    svgPath('M10 48 Q12 12 50 12 Q88 12 90 48 Q80 38 70 48 Q60 38 50 48 Q40 38 30 48 Q20 38 10 48 Z', {
      fill: TEAL,
      stroke: INK,
      'stroke-width': S,
      'stroke-linejoin': 'round',
    }),
    svgPath('M50 12 L50 48 M50 12 Q32 22 30 48 M50 12 Q68 22 70 48', {
      fill: 'none',
      stroke: INK,
      'stroke-width': 2.4,
      'stroke-linecap': 'round',
      opacity: 0.65,
    }),
    svgPath('M50 48 L50 84 Q50 92 41 92 Q34 92 34 84', {
      fill: 'none',
      stroke: INK,
      'stroke-width': 4.4,
      'stroke-linecap': 'round',
    }),
    svgLine(10, 20, 6, 16, { stroke: BLUE, 'stroke-width': 3, 'stroke-linecap': 'round' }),
    svgLine(86, 28, 92, 26, { stroke: BLUE, 'stroke-width': 3, 'stroke-linecap': 'round' }),
    svgLine(18, 8, 16, 5, { stroke: BLUE, 'stroke-width': 3, 'stroke-linecap': 'round' }),
  ];
}

function propBasketball(): SVGElement[] {
  return [
    svgCircle(50, 52, 36, { fill: ORANGE, stroke: INK, 'stroke-width': S }),
    svgPath('M14 52 Q50 36 86 52', { fill: 'none', stroke: INK, 'stroke-width': 3, 'stroke-linecap': 'round' }),
    svgPath('M14 52 Q50 68 86 52', { fill: 'none', stroke: INK, 'stroke-width': 3, 'stroke-linecap': 'round' }),
    svgPath('M50 16 Q28 52 50 88', { fill: 'none', stroke: INK, 'stroke-width': 3, 'stroke-linecap': 'round' }),
    svgPath('M50 16 Q72 52 50 88', { fill: 'none', stroke: INK, 'stroke-width': 3, 'stroke-linecap': 'round' }),
    svgPath('M25 33 Q30 27 38 25', { fill: 'none', stroke: PAPER, 'stroke-width': 3.4, 'stroke-linecap': 'round', opacity: 0.7 }),
  ];
}

function propLunchtray(): SVGElement[] {
  return [
    rect(10, 28, 80, 48, { rx: 7, fill: CREAM }),
    svgPath('M38 28 L38 76 M64 28 L64 52 M64 52 L90 52', { fill: 'none', stroke: INK, 'stroke-width': 2.8 }),
    svgCircle(24, 52, 10, { fill: '#f3c98b', stroke: INK, 'stroke-width': 2.2 }),
    svgPath('M7 20 Q14 12 22 17 Q30 10 38 19 Q29 25 21 22 Q14 26 7 20 Z', { fill: GREEN, stroke: INK, 'stroke-width': 2.2 }),
    svgCircle(77, 40, 9, { fill: RED, stroke: INK, 'stroke-width': 2.2 }),
    svgPath('M77 31 Q82 36 80 42', { fill: 'none', stroke: PAPER, 'stroke-width': 2, 'stroke-linecap': 'round', opacity: 0.7 }),
    svgPath('M52 64 Q57 60 62 64', { fill: 'none', stroke: INK, 'stroke-width': 2.4, 'stroke-linecap': 'round' }),
  ];
}

function propLocker(): SVGElement[] {
  return [
    rect(26, 12, 48, 78, { rx: 4, fill: BLUE }),
    svgRect(30, 16, 19, 32, { fill: PAPER, stroke: INK, 'stroke-width': 2.4 }),
    svgRect(51, 16, 19, 32, { fill: PAPER, stroke: INK, 'stroke-width': 2.4 }),
    svgRect(30, 52, 19, 34, { fill: PAPER, stroke: INK, 'stroke-width': 2.4 }),
    svgRect(51, 52, 19, 34, { fill: PAPER, stroke: INK, 'stroke-width': 2.4 }),
    svgLine(44, 39, 44, 50, { stroke: INK, 'stroke-width': 3.2, 'stroke-linecap': 'round' }),
    svgLine(56, 39, 56, 50, { stroke: INK, 'stroke-width': 3.2, 'stroke-linecap': 'round' }),
    svgLine(44, 76, 44, 83, { stroke: INK, 'stroke-width': 3.2, 'stroke-linecap': 'round' }),
    svgLine(56, 76, 56, 83, { stroke: INK, 'stroke-width': 3.2, 'stroke-linecap': 'round' }),
    svgLine(36, 23, 43, 23, { stroke: INK, 'stroke-width': 2, 'stroke-linecap': 'round', opacity: 0.5 }),
    svgLine(36, 59, 43, 59, { stroke: INK, 'stroke-width': 2, 'stroke-linecap': 'round', opacity: 0.5 }),
  ];
}

function propTablet(): SVGElement[] {
  return [
    rect(16, 22, 68, 56, { rx: 7, fill: INK }),
    svgRect(22, 28, 56, 40, { rx: 2.5, fill: SKY, stroke: INK, 'stroke-width': 2 }),
    svgCircle(50, 73, 2.2, { fill: PAPER }),
    svgPath('M29 38 L41 38 M29 46 L52 46 M29 54 L46 54', { fill: 'none', stroke: PAPER, 'stroke-width': 2.8, 'stroke-linecap': 'round' }),
    svgPath('M16 32 Q10 36 12 44', { fill: 'none', stroke: ORANGE, 'stroke-width': 3, 'stroke-linecap': 'round' }),
    svgPath('M84 32 Q90 36 88 44', { fill: 'none', stroke: ORANGE, 'stroke-width': 3, 'stroke-linecap': 'round' }),
  ];
}

function propMicrophone(): SVGElement[] {
  return [
    svgCircle(50, 30, 16, { fill: GRAY, stroke: INK, 'stroke-width': S }),
    svgPath('M38 24 Q50 30 62 24 M36 32 Q50 38 64 32 M38 40 Q50 44 62 40', { fill: 'none', stroke: INK, 'stroke-width': 2.2, 'stroke-linecap': 'round' }),
    rect(45, 46, 10, 34, { rx: 4, fill: INK }),
    svgRect(50, 46, 5, 34, { fill: TEAL, opacity: 0.7 }),
    svgPath('M28 84 Q50 72 72 84', { fill: 'none', stroke: INK, 'stroke-width': 3.4, 'stroke-linecap': 'round' }),
    svgLine(50, 78, 50, 90, { stroke: INK, 'stroke-width': 3.4, 'stroke-linecap': 'round' }),
    svgPath('M20 24 Q16 30 20 36 M80 24 Q84 30 80 36', { fill: 'none', stroke: ORANGE, 'stroke-width': 2.8, 'stroke-linecap': 'round' }),
  ];
}

export function renderPropInto(kind: PropKind): SVGGElement {
  let children: SVGElement[];
  switch (kind) {
    case 'house':
      children = propHouse();
      break;
    case 'desk':
      children = propDesk();
      break;
    case 'blackboard':
      children = propBlackboard();
      break;
    case 'bus':
      children = propBus();
      break;
    case 'cup':
      children = propCup();
      break;
    case 'book':
      children = propBook();
      break;
    case 'laptop':
      children = propLaptop();
      break;
    case 'clock':
      children = propClock();
      break;
    case 'plant':
      children = propPlant();
      break;
    case 'umbrella':
      children = propUmbrella();
      break;
    case 'basketball':
      children = propBasketball();
      break;
    case 'lunchtray':
      children = propLunchtray();
      break;
    case 'locker':
      children = propLocker();
      break;
    case 'tablet':
      children = propTablet();
      break;
    case 'microphone':
      children = propMicrophone();
      break;
    case 'tree':
    default:
      children = propTree();
      break;
  }
  return svgEl('g', { class: 'prop-graphic', 'data-prop': kind }, children);
}

function starPoints(cx: number, cy: number, outer: number, inner: number, points = 5): string {
  const pts: string[] = [];
  for (let i = 0; i < points * 2; i += 1) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / points;
    pts.push(`${(cx + Math.cos(a) * r).toFixed(2)},${(cy + Math.sin(a) * r).toFixed(2)}`);
  }
  return pts.join(' ');
}

function effectSpeed(): SVGElement[] {
  return [
    svgLine(10, 26, 66, 26, { stroke: INK, 'stroke-width': 8, 'stroke-linecap': 'round' }),
    svgLine(20, 50, 88, 50, { stroke: ORANGE, 'stroke-width': 8, 'stroke-linecap': 'round' }),
    svgLine(8, 74, 58, 74, { stroke: INK, 'stroke-width': 8, 'stroke-linecap': 'round' }),
    svgPath('M74 64 L90 80 L70 84', { fill: 'none', stroke: ORANGE, 'stroke-width': 6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
  ];
}

function effectStar(): SVGElement[] {
  return [
    svgEl('polygon', {
      points: starPoints(50, 53, 42, 18),
      fill: YELLOW,
      stroke: INK,
      'stroke-width': 4.2,
      'stroke-linejoin': 'round',
    }),
    svgPath('M36 42 Q42 34 50 34', { fill: 'none', stroke: PAPER, 'stroke-width': 4, 'stroke-linecap': 'round', opacity: 0.75 }),
  ];
}

function effectQuestion(): SVGElement[] {
  return [
    svgTextEl('?', {
      x: 50,
      y: 82,
      'text-anchor': 'middle',
      'font-family': FONT_SANS_TMPL,
      'font-size': 96,
      'font-weight': 900,
      fill: TEAL,
      stroke: INK,
      'stroke-width': 3.5,
      'paint-order': 'stroke',
      'stroke-linejoin': 'round',
    }),
  ];
}

function effectExclaim(): SVGElement[] {
  return [
    svgTextEl('!', {
      x: 50,
      y: 84,
      'text-anchor': 'middle',
      'font-family': FONT_SANS_TMPL,
      'font-size': 98,
      'font-weight': 900,
      fill: ORANGE,
      stroke: INK,
      'stroke-width': 3.5,
      'paint-order': 'stroke',
      'stroke-linejoin': 'round',
    }),
  ];
}

function effectSweat(): SVGElement[] {
  return [
    shape('M50 8 C78 42 82 60 72 74 C62 90 38 90 28 74 C18 60 22 42 50 8 Z', { fill: SKY }),
    svgPath('M36 56 Q34 68 42 76', { fill: 'none', stroke: PAPER, 'stroke-width': 5, 'stroke-linecap': 'round', opacity: 0.8 }),
  ];
}

function effectHeart(): SVGElement[] {
  return [
    shape('M50 88 C22 68 10 50 14 32 C17 17 36 12 50 28 C64 12 83 17 86 32 C90 50 78 68 50 88 Z', { fill: RED }),
    svgPath('M28 32 Q31 24 39 24', { fill: 'none', stroke: PAPER, 'stroke-width': 4.4, 'stroke-linecap': 'round', opacity: 0.75 }),
  ];
}

function effectMoney(): SVGElement[] {
  return [
    svgEl('g', { transform: 'rotate(-10 50 50)' }, [
      rect(8, 30, 84, 42, { fill: LEAF, rx: 5 }),
      rect(16, 38, 68, 26, { fill: 'none', stroke: INK, 'stroke-width': 2, rx: 2 }),
      svgCircle(50, 51, 12, { fill: YELLOW, stroke: INK, 'stroke-width': 2.6 }),
      svgTextEl('₩', {
        x: 50,
        y: 57,
        'text-anchor': 'middle',
        'font-family': FONT_SANS_TMPL,
        'font-size': 18,
        'font-weight': 900,
        fill: INK,
      }),
      svgCircle(22, 51, 2.6, { fill: INK }),
      svgCircle(78, 51, 2.6, { fill: INK }),
    ]),
  ];
}

function effectRain(): SVGElement[] {
  return [
    shape('M24 54 Q8 52 10 40 Q11 28 25 28 Q29 12 48 14 Q62 14 67 27 Q84 24 88 38 Q92 52 76 54 Z', { fill: '#c9dbe6' }),
    svgPath('M28 66 L22 82 M48 66 L42 86 M68 66 L62 82', {
      fill: 'none',
      stroke: BLUE,
      'stroke-width': 5.5,
      'stroke-linecap': 'round',
    }),
  ];
}

function effectSun(): SVGElement[] {
  const rays: SVGElement[] = [];
  for (let i = 0; i < 8; i += 1) {
    const a = (i * Math.PI) / 4;
    rays.push(
      svgLine(
        50 + Math.cos(a) * 37,
        50 + Math.sin(a) * 37,
        50 + Math.cos(a) * 46,
        50 + Math.sin(a) * 46,
        { stroke: ORANGE, 'stroke-width': 6.5, 'stroke-linecap': 'round' },
      ),
    );
  }
  return [
    ...rays,
    svgCircle(50, 50, 28, { fill: YELLOW, stroke: INK, 'stroke-width': S }),
    svgCircle(41, 47, 2.4, { fill: INK }),
    svgCircle(59, 47, 2.4, { fill: INK }),
    svgPath('M41 57 Q50 65 59 57', { fill: 'none', stroke: INK, 'stroke-width': 3, 'stroke-linecap': 'round' }),
  ];
}

function effectSparkle(): SVGElement[] {
  const spark = (cx: number, cy: number, r: number, fill: string, key: string) =>
    svgPath(
      `M${cx} ${cy - r} Q${cx + r * 0.22} ${cy - r * 0.22} ${cx + r} ${cy} Q${cx + r * 0.22} ${cy + r * 0.22} ${cx} ${cy + r} Q${cx - r * 0.22} ${cy + r * 0.22} ${cx - r} ${cy} Q${cx - r * 0.22} ${cy - r * 0.22} ${cx} ${cy - r} Z`,
      { fill, stroke: INK, 'stroke-width': 3.4, 'stroke-linejoin': 'round', 'data-k': key },
    );
  return [
    spark(44, 46, 34, YELLOW, 'big'),
    spark(82, 22, 12, TEAL, 'small-1'),
    spark(14, 76, 9, ORANGE, 'small-2'),
  ];
}

export function renderEffectInto(kind: EffectKind): SVGGElement {
  let children: SVGElement[];
  switch (kind) {
    case 'speed':
      children = effectSpeed();
      break;
    case 'question':
      children = effectQuestion();
      break;
    case 'exclaim':
      children = effectExclaim();
      break;
    case 'sweat':
      children = effectSweat();
      break;
    case 'heart':
      children = effectHeart();
      break;
    case 'money':
      children = effectMoney();
      break;
    case 'rain':
      children = effectRain();
      break;
    case 'sun':
      children = effectSun();
      break;
    case 'sparkle':
      children = effectSparkle();
      break;
    case 'star':
    default:
      children = effectStar();
      break;
  }
  return svgEl('g', { class: 'effect-graphic', 'data-effect': kind }, children);
}

// ── 배경 ────────────────────────────────────────────────────────────────

export interface BackgroundRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const TONE_FILL: Record<BaseTone, string> = {
  white: '#ffffff',
  cream: '#fbf2dc',
  gray: '#e7eaec',
};

export function backgroundToneFill(tone: BaseTone): string {
  return TONE_FILL[tone] ?? '#ffffff';
}

let bgUidCounter = 0;
export function nextBgUid(): string {
  bgUidCounter += 1;
  return `bg${bgUidCounter}`;
}

function patternDef(uid: string, pattern: PatternKind): SVGElement {
  const id = `${uid}-pat`;
  if (pattern === 'dots') {
    return svgEl('pattern', { id, width: 5, height: 5, patternUnits: 'userSpaceOnUse' }, [
      svgCircle(1.3, 1.3, 0.55, { fill: '#c8bca6' }),
      svgCircle(3.8, 3.8, 0.55, { fill: '#c8bca6' }),
    ]);
  }
  if (pattern === 'hatch') {
    return svgEl('pattern', { id, width: 4.6, height: 4.6, patternUnits: 'userSpaceOnUse' }, [
      svgPath('M-1 4.6 L4.6 -1 M0.6 5.6 L5.6 0.6', {
        stroke: '#c2b7a3',
        'stroke-width': 0.55,
        fill: 'none',
      }),
    ]);
  }
  if (pattern === 'waves') {
    return svgEl('pattern', { id, width: 12, height: 6, patternUnits: 'userSpaceOnUse' }, [
      svgPath('M0 4 Q3 1.6 6 4 T12 4', {
        fill: 'none',
        stroke: '#b9cfcd',
        'stroke-width': 0.7,
        'stroke-linecap': 'round',
      }),
    ]);
  }
  if (pattern === 'spring') {
    return svgEl('pattern', { id, width: 18, height: 16, patternUnits: 'userSpaceOnUse' }, [
      svgCircle(4, 5, 1.7, { fill: '#f3b5c4' }),
      svgCircle(8.5, 3.5, 1.5, { fill: '#f6c7d2' }),
      svgCircle(12, 8, 1.5, { fill: '#f3b5c4' }),
      svgCircle(6.2, 9, 1.8, { fill: '#f3b5c4' }),
      svgCircle(6.2, 5.8, 1.2, { fill: YELLOW }),
      svgPath('M14 13 L16 10 M2 14 L3 11', { stroke: LEAF, 'stroke-width': 0.9, 'stroke-linecap': 'round' }),
    ]);
  }
  if (pattern === 'summer') {
    return svgEl('pattern', { id, width: 14, height: 10, patternUnits: 'userSpaceOnUse' }, [
      svgPath('M0 6 Q3.5 3 7 6 T14 6', {
        fill: 'none',
        stroke: '#ffffff',
        'stroke-width': 0.9,
        'stroke-linecap': 'round',
        opacity: 0.75,
      }),
    ]);
  }
  if (pattern === 'autumn') {
    return svgEl('pattern', { id, width: 16, height: 15, patternUnits: 'userSpaceOnUse' }, [
      svgPath('M4 4 Q7 2 8 5 Q5 8 4 4 Z', { fill: ORANGE, opacity: 0.8 }),
      svgPath('M12 10 Q15 8 15 12 Q11 14 12 10 Z', { fill: '#d9a03f', opacity: 0.85 }),
    ]);
  }
  return svgEl('pattern', { id, width: 13, height: 13, patternUnits: 'userSpaceOnUse' }, [
    svgCircle(2, 2, 0.8, { fill: '#b0c5d8' }),
    svgPath('M9 6 L12 6 M10.5 4.5 L10.5 7.5 M9.2 4.8 L11.8 7.2 M11.8 4.8 L9.2 7.2', {
      stroke: '#b0c5d8',
      'stroke-width': 0.6,
      'stroke-linecap': 'round',
    }),
  ]);
}

/** 패널 배경(단색·패턴·계절 환경)을 페이지 좌표 사각형 안에 그린다. */
export function renderBackgroundGraphic(
  background: PanelBackground,
  box: BackgroundRect,
  uid: string,
): SVGGElement {
  const { x, y, w, h } = box;
  const base = typeof background === 'string' ? background : background.base;
  const pattern = typeof background === 'string' ? null : background.pattern;
  const fill = pattern && (pattern === 'spring' || pattern === 'summer' || pattern === 'autumn' || pattern === 'winter')
    ? {
        spring: '#f5f8e8',
        summer: '#e8f5f8',
        autumn: '#fbf0dc',
        winter: '#eef4f9',
      }[pattern]
    : TONE_FILL[base];

  const children: SVGElement[] = [svgRect(x, y, w, h, { fill })];

  if (!pattern) {
    return svgEl('g', { class: 'panel-bg-graphic' }, children);
  }

  children.push(svgEl('defs', {}, [patternDef(uid, pattern)]));

  if (pattern === 'spring') {
    children.push(
      svgPath(`M${x} ${y + h * 0.86} Q${x + w * 0.28} ${y + h * 0.72} ${x + w * 0.52} ${y + h * 0.84} T${x + w} ${y + h * 0.8} L${x + w} ${y + h} L${x} ${y + h} Z`, {
        fill: '#cfe3b4',
      }),
      svgPath(`M${x} ${y + h * 0.93} Q${x + w * 0.35} ${y + h * 0.83} ${x + w * 0.7} ${y + h * 0.92} T${x + w} ${y + h * 0.9} L${x + w} ${y + h} L${x} ${y + h} Z`, {
        fill: '#b9d59b',
      }),
    );
  } else if (pattern === 'summer') {
    const r = Math.min(w, h) * 0.1;
    children.push(
      svgCircle(x + w * 0.82, y + h * 0.16, r, { fill: YELLOW, stroke: '#e59b25', 'stroke-width': 1 }),
      svgPath(`M${x} ${y + h * 0.78} Q${x + w * 0.2} ${y + h * 0.72} ${x + w * 0.4} ${y + h * 0.78} T${x + w * 0.8} ${y + h * 0.78} T${x + w} ${y + h * 0.76} L${x + w} ${y + h} L${x} ${y + h} Z`, {
        fill: '#b8dfe6',
        stroke: '#4d9aa3',
        'stroke-width': 1,
      }),
      svgPath(`M${x} ${y + h * 0.88} Q${x + w * 0.25} ${y + h * 0.82} ${x + w * 0.5} ${y + h * 0.88} T${x + w} ${y + h * 0.86} L${x + w} ${y + h} L${x} ${y + h} Z`, {
        fill: '#8fcbd6',
      }),
    );
  } else if (pattern === 'autumn') {
    children.push(
      svgPath(`M${x} ${y + h * 0.86} Q${x + w * 0.3} ${y + h * 0.74} ${x + w * 0.55} ${y + h * 0.85} T${x + w} ${y + h * 0.82} L${x + w} ${y + h} L${x} ${y + h} Z`, {
        fill: '#ecd3ab',
      }),
      svgPath(`M${x} ${y + h * 0.94} Q${x + w * 0.4} ${y + h * 0.86} ${x + w} ${y + h * 0.93} L${x + w} ${y + h} L${x} ${y + h} Z`, {
        fill: '#dfbd8a',
      }),
      svgPath(`M${x + w * 0.12} ${y + h * 0.24} Q${x + w * 0.2} ${y + h * 0.16} ${x + w * 0.25} ${y + h * 0.27} Q${x + w * 0.16} ${y + h * 0.32} ${x + w * 0.12} ${y + h * 0.24} Z`, {
        fill: '#d9692f',
        opacity: 0.85,
      }),
      svgPath(`M${x + w * 0.78} ${y + h * 0.36} Q${x + w * 0.86} ${y + h * 0.3} ${x + w * 0.9} ${y + h * 0.4} Q${x + w * 0.82} ${y + h * 0.45} ${x + w * 0.78} ${y + h * 0.36} Z`, {
        fill: '#d9a03f',
        opacity: 0.85,
      }),
    );
  } else if (pattern === 'winter') {
    const flakes: SVGElement[] = [];
    for (const [fx, fy, fr] of [
      [0.16, 0.18, 0.05],
      [0.78, 0.24, 0.06],
      [0.54, 0.55, 0.045],
    ] as const) {
      const cx = x + w * fx;
      const cy = y + h * fy;
      const rr = Math.min(w, h) * fr;
      for (let i = 0; i < 3; i += 1) {
        const a = (i * Math.PI) / 3;
        flakes.push(
          svgLine(cx - Math.cos(a) * rr, cy - Math.sin(a) * rr, cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, {
            stroke: '#9bb8ce',
            'stroke-width': 0.7,
            'stroke-linecap': 'round',
          }),
        );
      }
    }
    children.push(
      svgPath(`M${x} ${y + h * 0.86} Q${x + w * 0.25} ${y + h * 0.8} ${x + w * 0.5} ${y + h * 0.86} T${x + w} ${y + h * 0.84} L${x + w} ${y + h} L${x} ${y + h} Z`, {
        fill: '#dce8f2',
      }),
      svgPath(`M${x} ${y + h * 0.93} Q${x + w * 0.35} ${y + h * 0.87} ${x + w * 0.68} ${y + h * 0.93} T${x + w} ${y + h * 0.91} L${x + w} ${y + h} L${x} ${y + h} Z`, {
        fill: '#ffffff',
      }),
      ...flakes,
    );
  }

  children.push(
    svgRect(x, y, w, h, {
      fill: `url(#${uid}-pat)`,
      'pointer-events': 'none',
    }),
  );

  return svgEl('g', { class: 'panel-bg-graphic', 'aria-hidden': 'true' }, children);
}

/** 도구 트레이·속성 패널용 작은 배경 미리보기 SVG. */
export function backgroundPreviewSvg(background: PanelBackground): SVGSVGElement {
  const uid = nextBgUid();
  const clipId = `${uid}-clip`;
  const svg = svgEl(
    'svg',
    {
      viewBox: '0 0 60 44',
      class: 'bg-preview-svg',
      'aria-hidden': 'true',
      focusable: 'false',
    },
    [
      svgEl('defs', {}, [
        svgEl('clipPath', { id: clipId }, [svgRect(0, 0, 60, 44)]),
      ]),
      svgEl('g', { 'clip-path': `url(#${clipId})` }, [
        renderBackgroundGraphic(background, { x: 0, y: 0, w: 60, h: 44 }, uid),
      ]),
    ],
  );
  return svg;
}

/** 패턴용 색 상수(다른 모듈에서 참조할 수 있게 재수출). */
export const BACKGROUND_ACCENTS = {
  halftone: HALFTONE_BG,
  cream: CREAM,
  gray: GRAY,
  teal: TEAL,
} as const;
