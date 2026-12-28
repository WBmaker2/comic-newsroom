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

/** 학급 만화 신문 벽보 인쇄 키트: A4 세로 1장 안내서 + 4×2 배치도. */
export function renderWallGuideSvg(): SVGSVGElement {
  const svg = svgEl('svg', {
    xmlns: 'http://www.w3.org/2000/svg',
    viewBox: '0 0 210 297',
    class: 'wall-guide-svg',
    role: 'img',
    'aria-label': '학급 만화 신문 벽보 인쇄 키트: 4열 2행 배치 안내',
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
    svgTextEl('4열 × 2행 · A4 8장을 모아 붙이는 수업용 인쇄 키트', {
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
    svgTextEl('각자 완성한 만화 신문을 A4 세로로 인쇄해 아래 순서대로 붙이면 우리 반 벽보가 완성돼요.', {
      x: 14,
      y: 54,
      'font-family': FONT_SANS,
      'font-size': 4.6,
      'font-weight': 600,
      fill: INK,
    }),
  );

  // 순서 상자
  svg.appendChild(
    svgRect(14, 61, 182, 47, { rx: 3, fill: YELLOW, stroke: INK, 'stroke-width': 1 }),
  );
  const steps = [
    '각자 만화 신문을 A4 세로, 여백 없이 인쇄해요. (한 사람당 1장)',
    '아래 배치도처럼 4장을 가로로, 2줄을 세로로 놓아요.',
    '종이 가장자리를 살짝 겹쳐 테이프로 고정해요.',
    '가운데 빈 곳에 우리 반 제목과 날짜를 크게 써요.',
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
    svgTextEl('벽보 배치도 (4열 × 2행)', {
      x: 14,
      y: 121,
      'font-family': FONT_SANS,
      'font-size': 6.2,
      'font-weight': 800,
      fill: INK,
    }),
  );

  const gridX = 25;
  const gridY = 132;
  const gridW = 165;
  const gridH = 101;
  const gap = 4;
  const colW = (gridW - gap * 3) / 4;
  const rowH = (gridH - gap) / 2;

  // 가로 치수 표시
  svg.appendChild(
    svgTextEl('4장 가로 · 약 84cm (A4 가로 21cm × 4)', {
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
    svgTextEl('2줄 세로 · 약 59cm', {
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

  for (let row = 0; row < 2; row += 1) {
    for (let col = 0; col < 4; col += 1) {
      const index = row * 4 + col;
      const x = gridX + col * (colW + gap);
      const y = gridY + row * (rowH + gap);
      svg.appendChild(
        svgRect(x, y, colW, rowH, {
          rx: 1.6,
          fill: index % 2 === 0 ? '#ffffff' : '#fbf2dc',
          stroke: INK,
          'stroke-width': 1,
          'stroke-dasharray': index === 0 ? 'none' : '2.4 1.4',
        }),
      );
      // 작은 지면 머리말 모양
      svg.appendChild(svgRect(x + 3, y + 4, colW * 0.42, 2.4, { rx: 0.6, fill: INK }));
      svg.appendChild(svgRect(x + colW - 11, y + 4.4, 8, 1.6, { rx: 0.5, fill: INK, opacity: 0.45 }));
      svg.appendChild(svgLine(x + 3, y + 8.2, x + colW - 3, y + 8.2, { stroke: INK, 'stroke-width': 0.45 }));
      svg.appendChild(
        svgRect(x + 4.5, y + 12, colW - 9, rowH - 22, {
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
          x: x + colW / 2,
          y: y + rowH - 5.5,
          'text-anchor': 'middle',
          'font-family': FONT_SANS,
          'font-size': 3.9,
          'font-weight': 800,
          fill: INK,
        }),
      );
      svg.appendChild(
        svgRect(x + 2, y + 2, 8.5, 5, { rx: 1, fill: index === 0 ? ORANGE : TEAL }),
      );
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
    }
  }

  // 준비물·팁
  svg.appendChild(
    svgRect(14, 240, 182, 38, { rx: 3, fill: '#eef5ef', stroke: INK, 'stroke-width': 0.8 }),
  );
  svg.appendChild(
    svgTextEl('준비물', {
      x: 20,
      y: 247.8,
      'font-family': FONT_SANS,
      'font-size': 4.8,
      'font-weight': 800,
      fill: INK,
    }),
  );
  svg.appendChild(
    svgTextEl('A4 인쇄물 8장, 테이프, 가위, 색지나 마커', {
      x: 36,
      y: 247.8,
      'font-family': FONT_SANS,
      'font-size': 4.5,
      'font-weight': 600,
      fill: INK,
    }),
  );
  svg.appendChild(
    svgTextEl('팁', {
      x: 20,
      y: 256.5,
      'font-family': FONT_SANS,
      'font-size': 4.8,
      'font-weight': 800,
      fill: INK,
    }),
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

export function prepareWallGuidePrint(): void {
  const svg = renderWallGuideSvg();
  svg.setAttribute('width', '100%');
  svg.setAttribute('height', '100%');
  setPrintSvg('wall-guide', svg);
}

export function printWallGuide(): void {
  prepareWallGuidePrint();
  window.print();
}
