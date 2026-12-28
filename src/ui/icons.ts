import { SVG_NS } from '../render/svg';

type Shape = [tag: string, attrs: Record<string, string | number>];

const ICONS = {
  settings: [
    ['path', { d: 'M4 6h8 M17 6h3 M4 12h3 M12 12h8 M4 18h6 M15 18h5' }],
    ['circle', { cx: 14.5, cy: 6, r: 2.3 }],
    ['circle', { cx: 9.5, cy: 12, r: 2.3 }],
    ['circle', { cx: 12.5, cy: 18, r: 2.3 }],
  ],
  help: [
    ['circle', { cx: 12, cy: 12, r: 9 }],
    ['path', { d: 'M9.3 9.2a2.8 2.8 0 1 1 4.4 2.3c-1 .6-1.7 1.2-1.7 2.5' }],
    ['circle', { cx: 12, cy: 17.3, r: 0.9, fill: 'currentColor', stroke: 'none' }],
  ],
  history: [
    ['path', { d: 'M3.5 12a8.5 8.5 0 1 0 2.7-6.2' }],
    ['path', { d: 'M3.5 4.5V9H8' }],
    ['path', { d: 'M12 7.5V12l3.2 1.9' }],
  ],
  book: [
    ['path', { d: 'M4 5.5c2.5-1 5-1 8 .7 3-1.7 5.5-1.7 8-.7v12.8c-2.5-1-5-1-8 .7-3-1.7-5.5-1.7-8-.7z' }],
    ['path', { d: 'M12 6.2v12.8' }],
  ],
  arrowRight: [['path', { d: 'M5 12h14 M13 6l6 6-6 6' }]],
  arrowLeft: [['path', { d: 'M19 12H5 M11 6l-6 6 6 6' }]],
  arrowUp: [['path', { d: 'M12 19V5 M6 11l6-6 6 6' }]],
  arrowDown: [['path', { d: 'M12 5v14 M6 13l6 6 6-6' }]],
  plus: [['path', { d: 'M12 5v14 M5 12h14' }]],
  trash: [
    ['path', { d: 'M4 7h16 M9 7V4.5h6V7 M6.5 7l1 12.5h9l1-12.5 M10 11v5 M14 11v5' }],
  ],
  copy: [
    ['rect', { x: 8, y: 8, width: 12, height: 12, rx: 2 }],
    ['path', { d: 'M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2' }],
  ],
  close: [['path', { d: 'M6 6l12 12 M18 6L6 18' }]],
  undo: [['path', { d: 'M9 7L4 12l5 5 M4 12h9a6 6 0 0 1 6 6v1' }]],
  redo: [['path', { d: 'M15 7l5 5-5 5 M20 12h-9a6 6 0 0 0-6 6v1' }]],
  eye: [
    ['path', { d: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z' }],
    ['circle', { cx: 12, cy: 12, r: 3 }],
  ],
  download: [['path', { d: 'M12 3v12 M7 10l5 5 5-5 M4 20h16' }]],
  printer: [
    ['path', { d: 'M7 8V3.5h10V8 M7 17H4.5A1.5 1.5 0 0 1 3 15.5v-6A1.5 1.5 0 0 1 4.5 8h15A1.5 1.5 0 0 1 21 9.5v6a1.5 1.5 0 0 1-1.5 1.5H17' }],
    ['rect', { x: 7, y: 14, width: 10, height: 6.5, rx: 1 }],
  ],
  fileJson: [
    ['path', { d: 'M6 3h8l4 4v14H6z M14 3v4h4' }],
    ['path', { d: 'M10 11.5c-1 0-1 .6-1 1.3s0 1.3-1 1.3c1 0 1 .6 1 1.3s0 1.3 1 1.3 M14 11.5c1 0 1 .6 1 1.3s0 1.3 1 1.3c-1 0-1 .6-1 1.3s0 1.3-1 1.3' }],
  ],
  image: [
    ['rect', { x: 3, y: 4, width: 18, height: 16, rx: 2 }],
    ['circle', { cx: 8.5, cy: 9.5, r: 1.6 }],
    ['path', { d: 'M21 16l-5-5-8 8' }],
  ],
  check: [['path', { d: 'M4.5 12.5l5 5 10-11' }]],
  checkCircle: [
    ['circle', { cx: 12, cy: 12, r: 9 }],
    ['path', { d: 'M8 12.4l2.8 2.8 5.4-6.2' }],
  ],
  alert: [
    ['path', { d: 'M12 3.5l9.5 16.5H2.5z' }],
    ['path', { d: 'M12 9.5v4.5' }],
    ['circle', { cx: 12, cy: 17, r: 0.9, fill: 'currentColor', stroke: 'none' }],
  ],
  info: [
    ['circle', { cx: 12, cy: 12, r: 9 }],
    ['path', { d: 'M12 11v5' }],
    ['circle', { cx: 12, cy: 7.6, r: 0.9, fill: 'currentColor', stroke: 'none' }],
  ],
  refresh: [
    ['path', { d: 'M20 11a8 8 0 0 0-14.5-4.5L4 8 M4 4v4h4 M4 13a8 8 0 0 0 14.5 4.5L20 16 M20 20v-4h-4' }],
  ],
  sparkles: [
    ['path', { d: 'M11 3.5l1.8 4.7 4.7 1.8-4.7 1.8L11 16.5l-1.8-4.7L4.5 10l4.7-1.8z' }],
    ['path', { d: 'M18 14l.9 2.1L21 17l-2.1.9L18 20l-.9-2.1L15 17l2.1-.9z' }],
  ],
  figure: [
    ['circle', { cx: 12, cy: 5, r: 2.6 }],
    ['path', { d: 'M12 8v7 M7 10.5l5-1 5 1 M12 15l-4 6 M12 15l4 6' }],
  ],
  bubble: [
    ['path', { d: 'M5 5h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-6l-5 4v-4H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z' }],
  ],
  caption: [
    ['rect', { x: 3, y: 5, width: 18, height: 14, rx: 1.5 }],
    ['path', { d: 'M6.5 9.5h11 M6.5 13h7.5' }],
  ],
  prop: [
    ['path', { d: 'M12 3l8 4.5v9L12 21l-8-4.5v-9z M12 12l8-4.5 M12 12L4 7.5 M12 12v9' }],
  ],
  effect: [['path', { d: 'M13 2.5L5.5 13H11l-1 8.5L18 10.5h-5.5z' }]],
  background: [
    ['rect', { x: 3.5, y: 3.5, width: 17, height: 17, rx: 2 }],
    ['path', { d: 'M3.5 9h17 M3.5 15h17 M9 3.5v17 M15 3.5v17' }],
  ],
  masthead: [
    ['path', { d: 'M4 5h13a2 2 0 0 1 2 2v12H5.5A1.5 1.5 0 0 1 4 17.5z M19 9h1.5A1.5 1.5 0 0 1 22 10.5v7a1.5 1.5 0 0 1-1.5 1.5H19' }],
    ['path', { d: 'M7 8.5h7 M7 11.5h7 M7 14.5h4' }],
  ],
  flip: [['path', { d: 'M12 3v18 M8 7L4 12l4 5V7z M16 7l4 5-4 5V7z' }]],
  chevronDown: [['path', { d: 'M5 9l7 7 7-7' }]],
  shield: [
    ['path', { d: 'M12 3l8 3v6c0 4.5-3.3 7.6-8 9-4.7-1.4-8-4.5-8-9V6z' }],
    ['path', { d: 'M8.5 12l2.5 2.5 4.5-5' }],
  ],
  keyboard: [
    ['rect', { x: 2.5, y: 6, width: 19, height: 12, rx: 2 }],
    ['path', { d: 'M6 10h.01 M10 10h.01 M14 10h.01 M18 10h.01 M7 14h10' }],
  ],
  users: [
    ['circle', { cx: 9, cy: 8, r: 3 }],
    ['path', { d: 'M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6 M16 5.5a3 3 0 0 1 0 5.8 M17 14.5c2.3.7 4 2.8 4 5.5' }],
  ],
  external: [['path', { d: 'M14 4h6v6 M20 4l-9 9 M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4' }]],
  rotate: [['path', { d: 'M20 12a8 8 0 1 1-2.4-5.7 M20 4v4.5h-4.5' }]],
  focus: [['path', { d: 'M4 9V4h5 M20 9V4h-5 M4 15v5h5 M20 15v5h-5' }]],
  star: [['path', { d: 'M12 3l2.7 5.6 6.1.8-4.5 4.3 1.1 6-5.4-3-5.4 3 1.1-6-4.5-4.3 6.1-.8z' }]],
  lock: [
    ['rect', { x: 5, y: 10.5, width: 14, height: 10, rx: 2 }],
    ['path', { d: 'M8 10.5V8a4 4 0 0 1 8 0v2.5 M12 14.5v2.5' }],
  ],
  eyeOff: [
    ['path', { d: 'M3 3l18 18 M10.6 6.1A10.8 10.8 0 0 1 12 6c6 0 9.5 6 9.5 6a17 17 0 0 1-3 3.7 M6.2 7.6A17.4 17.4 0 0 0 2.5 12S6 18 12 18c1.4 0 2.7-.3 3.8-.8' }],
    ['path', { d: 'M9.9 9.9a3 3 0 0 0 4.2 4.2' }],
  ],
  clock: [
    ['circle', { cx: 12, cy: 12, r: 9 }],
    ['path', { d: 'M12 7v5l3.2 2' }],
  ],
  play: [['path', { d: 'M7 4.5l12 7.5-12 7.5z' }]],
  pause: [['path', { d: 'M8 5v14 M16 5v14' }]],
  presentation: [
    ['rect', { x: 3, y: 4, width: 18, height: 12.5, rx: 1.5 }],
    ['path', { d: 'M12 16.5V20 M8 20h8 M8 8l3.5 2.5L8 13 M13 13h3' }],
  ],
  zoomIn: [
    ['circle', { cx: 10.5, cy: 10.5, r: 6.5 }],
    ['path', { d: 'M15.5 15.5L21 21 M8 10.5h5 M10.5 8v5' }],
  ],
  zoomOut: [
    ['circle', { cx: 10.5, cy: 10.5, r: 6.5 }],
    ['path', { d: 'M15.5 15.5L21 21 M8 10.5h5' }],
  ],
  layers: [
    ['path', { d: 'M12 3l9 5-9 5-9-5z M3 12l9 5 9-5 M3 16l9 5 9-5' }],
  ],
} as const satisfies Record<string, Shape[]>;

export type IconName = keyof typeof ICONS;

export function icon(name: IconName, size = 20): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  const shapes = ICONS[name] as readonly Shape[];
  for (const [tag, attrs] of shapes) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
    svg.appendChild(node);
  }
  return svg;
}
