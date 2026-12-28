export const SVG_NS = 'http://www.w3.org/2000/svg';
export const INK = '#191713';
export const PAPER = '#fffdf7';
export const PAPER_DEEP = '#f3e8d2';
export const INK_SOFT = '#5a5146';
export const ORANGE = '#e4572e';
export const ORANGE_DARK = '#b23a16';
export const TEAL = '#1b7f7a';
export const YELLOW = '#f4c84a';
export const GREEN = '#4d8a5b';
export const LEAF = '#79a868';
export const BLUE = '#3f74a8';
export const SKY = '#a9d6e5';
export const RED = '#c9453a';
export const BROWN = '#b87a45';
export const CREAM = '#fbf2dc';
export const GRAY = '#e7eaec';
export const HALFTONE_BG = '#d8cdb8';

export type SvgAttrValue = string | number | boolean | null | undefined;

export function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, SvgAttrValue> = {},
  children: Array<Node | string | null | undefined> = [],
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) continue;
    if (value === true) {
      node.setAttribute(key, '');
    } else {
      node.setAttribute(key, String(value));
    }
  }
  for (const child of children) {
    if (child === null || child === undefined) continue;
    node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

export function svgPath(d: string, attrs: Record<string, SvgAttrValue> = {}): SVGPathElement {
  return svgEl('path', { d, ...attrs });
}

export function svgLine(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  attrs: Record<string, SvgAttrValue> = {},
): SVGLineElement {
  return svgEl('line', { x1, y1, x2, y2, ...attrs });
}

export function svgCircle(
  cx: number,
  cy: number,
  r: number,
  attrs: Record<string, SvgAttrValue> = {},
): SVGCircleElement {
  return svgEl('circle', { cx, cy, r, ...attrs });
}

export function svgRect(
  x: number,
  y: number,
  width: number,
  height: number,
  attrs: Record<string, SvgAttrValue> = {},
): SVGRectElement {
  return svgEl('rect', { x, y, width, height, ...attrs });
}

export function svgTextEl(
  text: string,
  attrs: Record<string, SvgAttrValue> = {},
): SVGTextElement {
  return svgEl('text', attrs, [text]);
}
