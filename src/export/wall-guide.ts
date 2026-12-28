import { cleanText } from '../domain/news';
import { fitFontSize } from '../domain/layout';
import { FONT_DISPLAY, FONT_MONO, FONT_SANS } from '../render/text-wrap';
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
  svgRect,
  svgTextEl,
} from '../render/svg';
import { setPrintSvg } from './print';

export type WallLayoutId = '4x2' | '3x2' | '2x1';

export interface WallLayout {
  id: WallLayoutId;
  label: string;
  boardTitle: string;
  columns: number;
  rows: number;
  sheets: number;
  widthCm: number;
  heightCm: number;
  sizeLabel: string;
  recommended: string;
}

export const WALL_LAYOUTS: WallLayout[] = [
  {
    id: '4x2',
    label: '4×2',
    boardTitle: '4열 × 2행',
    columns: 4,
    rows: 2,
    sheets: 8,
    widthCm: 84,
    heightCm: 59,
    sizeLabel: '약 84cm × 59cm',
    recommended: '8편을 크게 전시하는 기본 벽보',
  },
  {
    id: '3x2',
    label: '3×2',
    boardTitle: '3열 × 2행',
    columns: 3,
    rows: 2,
    sheets: 6,
    widthCm: 63,
    heightCm: 59,
    sizeLabel: '약 63cm × 59cm',
    recommended: '6모둠·6편을 전시할 때',
  },
  {
    id: '2x1',
    label: '2×1',
    boardTitle: '2열 × 1행',
    columns: 2,
    rows: 1,
    sheets: 2,
    widthCm: 42,
    heightCm: 30,
    sizeLabel: '약 42cm × 30cm',
    recommended: '짝 활동·작은 전시 공간',
  },
];

export function getWallLayout(id: WallLayoutId): WallLayout {
  return WALL_LAYOUTS.find((layout) => layout.id === id) ?? WALL_LAYOUTS[0];
}

/** 벽보 배치 안내서( A4 세로 1장). 배치(열·행)에 따라 칸 수와 크기가 달라진다. */
export function renderWallGuideSvg(layoutId: WallLayoutId = '4x2'): SVGSVGElement {
  const layout = getWallLayout(layoutId);
  const svg = svgEl('svg', {
    xmlns: 'http://www.w3.org/2000/svg',
    viewBox: '0 0 210 297',
    class: 'wall-guide-svg',
    role: 'img',
    'aria-label': `학급 만화 신문 벽보 인쇄 키트: ${layout.boardTitle} A4 ${layout.sheets}장 배치 안내`,
  });
  svg.appendChild(svgRect(0, 0, 210, 297, { fill: PAPER }));

  // 머리말
  svg.appendChild(svgRect(14, 14, 7, 13, { fill: ORANGE, rx: 1 }));
  svg.appendChild(
    svgTextEl('학급 만화 신문 벽보', {
      x: 26,
      y: 25.5,
      'font-family': FONT_DISPLAY,
      'font-size': 12.5,
      'font-weight': 800,
      fill: INK,
    }),
  );
  svg.appendChild(
    svgTextEl(`${layout.boardTitle} · A4 ${layout.sheets}장을 모아 붙이는 수업용 인쇄 키트`, {
      x: 14,
      y: 38,
      'font-family': FONT_SANS,
      'font-size': 5.2,
      'font-weight': 700,
      fill: INK_SOFT,
    }),
  );
  svg.appendChild(svgLine(14, 43, 196, 43, { stroke: INK, 'stroke-width': 1.1 }));
  svg.appendChild(svgLine(14, 44.8, 196, 44.8, { stroke: INK, 'stroke-width': 0.3 }));
  svg.appendChild(
    svgTextEl(`각자 완성한 만화 신문을 A4 세로로 인쇄해 아래 순서대로 붙이면 ${layout.sheets}편이 모인 벽보가 완성돼요.`, {
      x: 14,
      y: 54,
      'font-family': FONT_SANS,
      'font-size': 4.6,
      'font-weight': 600,
      fill: INK,
    }),
  );

  // 순서 상자
  svg.appendChild(svgRect(14, 61, 182, 47, { rx: 3, fill: YELLOW, stroke: INK, 'stroke-width': 1 }));
  const arrangeStep =
    layout.rows === 1
      ? `아래 배치도처럼 ${layout.columns}장을 가로로 나란히 놓아요.`
      : `아래 배치도처럼 ${layout.columns}장을 가로로, ${layout.rows}줄을 세로로 놓아요.`;
  const steps = [
    '각자 만화 신문을 A4 세로, 여백 없이 인쇄해요. (한 사람당 1장)',
    arrangeStep,
    '종이 가장자리를 살짝 겹쳐 테이프로 고정해요.',
    '가운데 빈 곳이나 위쪽에 우리 반 제목과 날짜를 붙여요.',
  ];
  steps.forEach((text, index) => {
    const cy = 70.4 + index * 10;
    svg.appendChild(svgCircle(23.5, cy - 1.4, 4, { fill: PAPER, stroke: INK, 'stroke-width': 0.8 }));
    svg.appendChild(
      svgTextEl(String(index + 1), {
        x: 23.5,
        y: cy + 0.1,
        'text-anchor': 'middle',
        'font-family': FONT_MONO,
        'font-size': 4.6,
        'font-weight': 800,
        fill: INK,
      }),
    );
    svg.appendChild(
      svgTextEl(text, {
        x: 31,
        y: cy,
        'font-family': FONT_SANS,
        'font-size': 4.6,
        'font-weight': 600,
        fill: INK,
      }),
    );
  });

  // 배치도
  svg.appendChild(
    svgTextEl(`벽보 배치도 (${layout.boardTitle})`, {
      x: 14,
      y: 121,
      'font-family': FONT_SANS,
      'font-size': 6.2,
      'font-weight': 800,
      fill: INK,
    }),
  );

  const areaX = 25;
  const areaY = 132;
  const areaW = 165;
  const areaH = 101;
  const gap = 4;
  const cellW = Math.min(
    (areaW - gap * (layout.columns - 1)) / layout.columns,
    ((areaH - gap * (layout.rows - 1)) / layout.rows) * (21 / 29.7),
  );
  const cellH = cellW * (29.7 / 21);
  const gridW = layout.columns * cellW + gap * (layout.columns - 1);
  const gridH = layout.rows * cellH + gap * (layout.rows - 1);
  const gridX = areaX + (areaW - gridW) / 2;
  const gridY = areaY;

  svg.appendChild(
    svgTextEl(`${layout.columns}장 가로 · 약 ${layout.widthCm}cm (A4 가로 21cm × ${layout.columns})`, {
      x: gridX + gridW / 2,
      y: 128.4,
      'text-anchor': 'middle',
      'font-family': FONT_MONO,
      'font-size': 3.8,
      'font-weight': 700,
      fill: '#0f5e59',
    }),
  );
  svg.appendChild(
    svgTextEl(`${layout.rows}줄 세로 · 약 ${layout.heightCm}cm`, {
      x: 17.2,
      y: gridY + gridH / 2,
      'text-anchor': 'middle',
      transform: `rotate(-90 17.2 ${gridY + gridH / 2})`,
      'font-family': FONT_MONO,
      'font-size': 3.8,
      'font-weight': 700,
      fill: '#0f5e59',
    }),
  );

  let index = 0;
  for (let row = 0; row < layout.rows; row += 1) {
    for (let col = 0; col < layout.columns; col += 1) {
      const x = gridX + col * (cellW + gap);
      const y = gridY + row * (cellH + gap);
      svg.appendChild(
        svgRect(x, y, cellW, cellH, {
          rx: 1.6,
          fill: index % 2 === 0 ? '#ffffff' : '#fbf2dc',
          stroke: INK,
          'stroke-width': 1,
          'stroke-dasharray': index === 0 ? 'none' : '2.4 1.4',
        }),
      );
      svg.appendChild(svgRect(x + 3, y + 4, cellW * 0.42, 2.4, { rx: 0.6, fill: INK }));
      svg.appendChild(svgRect(x + cellW - 11, y + 4.4, 8, 1.6, { rx: 0.5, fill: INK, opacity: 0.45 }));
      svg.appendChild(svgLine(x + 3, y + 8.2, x + cellW - 3, y + 8.2, { stroke: INK, 'stroke-width': 0.45 }));
      svg.appendChild(
        svgRect(x + 4.5, y + 12, cellW - 9, cellH - 22, {
          rx: 1.2,
          fill: 'none',
          stroke: INK,
          'stroke-width': 0.5,
          'stroke-dasharray': '1.6 1.2',
          opacity: 0.45,
        }),
      );
      svg.appendChild(
        svgTextEl(`${index + 1}번 작품`, {
          x: x + cellW / 2,
          y: y + cellH - 5.5,
          'text-anchor': 'middle',
          'font-family': FONT_SANS,
          'font-size': 3.9,
          'font-weight': 800,
          fill: INK,
        }),
      );
      svg.appendChild(svgRect(x + 2, y + 2, 8.5, 5, { rx: 1, fill: index === 0 ? ORANGE : TEAL }));
      svg.appendChild(
        svgTextEl(String(index + 1), {
          x: x + 6.25,
          y: y + 5.7,
          'text-anchor': 'middle',
          'font-family': FONT_MONO,
          'font-size': 3.4,
          'font-weight': 800,
          fill: PAPER,
        }),
      );
      index += 1;
    }
  }

  // 준비물·팁
  svg.appendChild(
    svgRect(14, 240, 182, 38, { rx: 3, fill: '#eef5ef', stroke: INK, 'stroke-width': 0.8 }),
  );
  svg.appendChild(
    svgTextEl('준비물', { x: 20, y: 247.8, 'font-family': FONT_SANS, 'font-size': 4.8, 'font-weight': 800, fill: INK }),
  );
  svg.appendChild(
    svgTextEl(`A4 인쇄물 ${layout.sheets}장, 테이프, 가위, 색지나 마커, 학급 제목 현수막`, {
      x: 36,
      y: 247.8,
      'font-family': FONT_SANS,
      'font-size': 4.3,
      'font-weight': 600,
      fill: INK,
    }),
  );
  svg.appendChild(
    svgTextEl('팁', { x: 20, y: 256.5, 'font-family': FONT_SANS, 'font-size': 4.8, 'font-weight': 800, fill: INK }),
  );
  svg.appendChild(
    svgTextEl('작품 순서는 자유롭게 바꿔도 좋아요. 가운데에 학급 이름을 붙이면 더 잘 보여요.', {
      x: 36,
      y: 256.5,
      'font-family': FONT_SANS,
      'font-size': 4.1,
      'font-weight': 600,
      fill: INK,
    }),
  );
  svg.appendChild(
    svgTextEl('전시 후에는 친구들의 만화를 돌아가며 읽고, 어떤 사실을 어떻게 표현했는지 이야기해 보세요.', {
      x: 20,
      y: 265.5,
      'font-family': FONT_SANS,
      'font-size': 3.9,
      'font-weight': 500,
      fill: INK_SOFT,
    }),
  );

  svg.appendChild(svgLine(14, 283, 196, 283, { stroke: INK, 'stroke-width': 0.5 }));
  svg.appendChild(
    svgTextEl('만화 신문 편집국 · 수업용 벽보 인쇄 키트 · 외부 이미지·폰트 없이 동작합니다', {
      x: 14,
      y: 289,
      'font-family': FONT_SANS,
      'font-size': 3.5,
      'font-weight': 600,
      fill: INK_SOFT,
    }),
  );
  svg.appendChild(
    svgTextEl('A4 · 1/1', {
      x: 196,
      y: 289,
      'text-anchor': 'end',
      'font-family': FONT_MONO,
      'font-size': 3.5,
      'font-weight': 700,
      fill: INK_SOFT,
    }),
  );

  return svg;
}

/** 학급 제목 현수막(A4 세로 1장). 벽보 가운데나 위쪽에 잘라 붙인다. */
export function renderWallBannerSvg(rawTitle: string): SVGSVGElement {
  const title = cleanText(rawTitle, 20) || '우리 반 만화 신문';
  const svg = svgEl('svg', {
    xmlns: 'http://www.w3.org/2000/svg',
    viewBox: '0 0 210 297',
    class: 'wall-banner-svg',
    role: 'img',
    'aria-label': `학급 제목 현수막: ${title}`,
  });
  svg.appendChild(svgRect(0, 0, 210, 297, { fill: PAPER }));
  svg.appendChild(
    svgTextEl('가위로 점선을 따라 잘라 벽보 가운데나 위쪽에 붙이세요.', {
      x: 105,
      y: 22,
      'text-anchor': 'middle',
      'font-family': FONT_SANS,
      'font-size': 4.8,
      'font-weight': 700,
      fill: INK_SOFT,
    }),
  );

  // 잘라 붙일 현수막 영역
  const bx = 9;
  const by = 46;
  const bw = 192;
  const bh = 196;
  svg.appendChild(
    svgRect(bx, by, bw, bh, {
      rx: 7,
      fill: '#fff7dd',
      stroke: INK,
      'stroke-width': 1.2,
      'stroke-dasharray': '3 2.2',
    }),
  );
  svg.appendChild(
    svgRect(bx + 8, by + 8, bw - 16, bh - 16, {
      rx: 5,
      fill: YELLOW,
      stroke: INK,
      'stroke-width': 2.4,
    }),
  );
  // 모서리 장식
  for (const [cx, cy] of [
    [bx + 19, by + 19],
    [bx + bw - 19, by + 19],
    [bx + 19, by + bh - 19],
    [bx + bw - 19, by + bh - 19],
  ] as const) {
    svg.appendChild(svgCircle(cx, cy, 5.2, { fill: ORANGE, stroke: INK, 'stroke-width': 1.2 }));
  }
  svg.appendChild(
    svgTextEl('우리 반 만화 신문', {
      x: 105,
      y: by + 38,
      'text-anchor': 'middle',
      'font-family': FONT_MONO,
      'font-size': 6.4,
      'font-weight': 700,
      fill: INK,
    }),
  );

  // 제목을 1~2줄로 나눠 크게
  const chars = Array.from(title);
  const lines: string[] = [];
  if (chars.length <= 9) {
    lines.push(title);
  } else {
    const mid = Math.ceil(chars.length / 2);
    const breakAt = Math.min(
      chars.length - 1,
      Math.max(1, chars[mid] === ' ' ? mid : mid),
    );
    lines.push(chars.slice(0, breakAt).join('').trim());
    lines.push(chars.slice(breakAt).join('').trim());
  }
  const baseSize = lines.length === 1 ? 31 : 24;
  const lineHeight = baseSize * 1.18;
  const firstY = by + bh / 2 + (lines.length === 1 ? 4 : 10) - ((lines.length - 1) * lineHeight) / 2 + baseSize * 0.35;
  lines.forEach((line, index) => {
    const size = fitFontSize(line, 156, baseSize, 12);
    svg.appendChild(
      svgTextEl(line, {
        x: 105,
        y: firstY + index * lineHeight,
        'text-anchor': 'middle',
        'font-family': FONT_DISPLAY,
        'font-size': size,
        'font-weight': 800,
        fill: INK,
        stroke: PAPER,
        'stroke-width': Math.max(0.5, size * 0.045),
        'paint-order': 'stroke',
        'stroke-linejoin': 'round',
      }),
    );
  });

  // 학급·날짜 적는 칸
  svg.appendChild(
    svgTextEl('학급', {
      x: 26,
      y: by + bh - 31,
      'font-family': FONT_SANS,
      'font-size': 5.4,
      'font-weight': 800,
      fill: INK,
    }),
  );
  svg.appendChild(svgLine(40, by + bh - 29, 108, by + bh - 29, { stroke: INK, 'stroke-width': 0.8 }));
  svg.appendChild(
    svgTextEl('날짜', {
      x: 118,
      y: by + bh - 31,
      'font-family': FONT_SANS,
      'font-size': 5.4,
      'font-weight': 800,
      fill: INK,
    }),
  );
  svg.appendChild(svgLine(132, by + bh - 29, 184, by + bh - 29, { stroke: INK, 'stroke-width': 0.8 }));

  svg.appendChild(
    svgTextEl('만화 신문 편집국 · 학급 제목 현수막', {
      x: 105,
      y: 272,
      'text-anchor': 'middle',
      'font-family': FONT_SANS,
      'font-size': 4.4,
      'font-weight': 600,
      fill: INK_SOFT,
    }),
  );
  return svg;
}

export function prepareWallGuidePrint(layoutId: WallLayoutId = '4x2'): void {
  const svg = renderWallGuideSvg(layoutId);
  svg.setAttribute('width', '100%');
  svg.setAttribute('height', '100%');
  setPrintSvg('wall-guide', svg);
}

export function prepareWallBannerPrint(title: string): void {
  const svg = renderWallBannerSvg(title);
  svg.setAttribute('width', '100%');
  svg.setAttribute('height', '100%');
  setPrintSvg('wall-banner', svg);
}

export function printWallGuide(layoutId: WallLayoutId = '4x2'): void {
  prepareWallGuidePrint(layoutId);
  window.print();
}

export function printWallBanner(title: string): void {
  prepareWallBannerPrint(title);
  window.print();
}
