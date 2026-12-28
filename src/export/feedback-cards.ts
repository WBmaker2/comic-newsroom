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

/** 동료 피드백 카드 4장을 A4 세로 1장에 담아 인쇄한다. */
export function renderFeedbackCardsSvg(): SVGSVGElement {
  const svg = svgEl('svg', {
    xmlns: 'http://www.w3.org/2000/svg',
    viewBox: '0 0 210 297',
    class: 'feedback-cards-svg',
    role: 'img',
    'aria-label': '동료 피드백 카드 네 장: 칭찬 한 가지와 질문 한 가지를 적어 친구 만화에 붙이는 카드',
  });
  svg.appendChild(svgRect(0, 0, 210, 297, { fill: PAPER }));
  svg.appendChild(
    svgTextEl('동료 피드백 카드', {
      x: 12,
      y: 18.5,
      'font-family': FONT_DISPLAY,
      'font-size': 10.5,
      'font-weight': 800,
      fill: INK,
    }),
  );
  svg.appendChild(
    svgTextEl('칭찬 한 가지와 질문 한 가지를 적어 친구 만화 옆에 붙여 주세요.', {
      x: 12,
      y: 27,
      'font-family': FONT_SANS,
      'font-size': 4.4,
      'font-weight': 600,
      fill: INK_SOFT,
    }),
  );
  svg.appendChild(svgLine(12, 31.5, 198, 31.5, { stroke: INK, 'stroke-width': 0.8 }));

  const cardW = 90;
  const cardH = 121.5;
  const positions: Array<[number, number]> = [
    [12, 37],
    [108, 37],
    [12, 164.5],
    [108, 164.5],
  ];
  const accents = [ORANGE, TEAL, '#b57a16', '#7b4fa0'];

  positions.forEach(([x, y], index) => {
    const accent = accents[index % accents.length];
    svg.appendChild(
      svgRect(x, y, cardW, cardH, {
        rx: 3.2,
        fill: index % 2 === 0 ? '#fffdf7' : '#fbf4e4',
        stroke: INK,
        'stroke-width': 1.2,
        'stroke-dasharray': '2.6 1.8',
      }),
    );
    svg.appendChild(svgRect(x + 4, y + 4, 18, 5, { rx: 1.2, fill: accent }));
    svg.appendChild(
      svgTextEl('피드백 카드', {
        x: x + 13,
        y: y + 7.5,
        'text-anchor': 'middle',
        'font-family': FONT_MONO,
        'font-size': 3.05,
        'font-weight': 800,
        fill: '#ffffff',
      }),
    );

    const label = (text: string, ly: number, lineStart: number, lineEnd: number) => {
      svg.appendChild(
        svgTextEl(text, {
          x: x + 5,
          y: ly,
          'font-family': FONT_SANS,
          'font-size': 3.9,
          'font-weight': 800,
          fill: INK,
        }),
      );
      svg.appendChild(
        svgLine(x + lineStart, ly + 0.9, x + lineEnd, ly + 0.9, {
          stroke: INK_SOFT,
          'stroke-width': 0.35,
        }),
      );
    };
    label('작품 제목', y + 16.5, 21, cardW - 5);
    label('감상한 사람', y + 24.5, 25, cardW - 5);

    // 칭찬 한 가지
    svgCircle(x + 9, y + 35.5, 3.7, { fill: accent, stroke: INK, 'stroke-width': 0.6 });
    svg.appendChild(
      svgTextEl('칭찬 한 가지', {
        x: x + 15,
        y: y + 37.1,
        'font-family': FONT_SANS,
        'font-size': 4.8,
        'font-weight': 800,
        fill: INK,
      }),
    );
    for (const dy of [46, 55, 64]) {
      svg.appendChild(svgLine(x + 6, y + dy, x + cardW - 6, y + dy, { stroke: '#9d917f', 'stroke-width': 0.35 }));
    }

    // 질문 한 가지
    svgCircle(x + 9, y + 78.5, 3.7, { fill: YELLOW, stroke: INK, 'stroke-width': 0.6 });
    svg.appendChild(
      svgTextEl('질문 한 가지', {
        x: x + 15,
        y: y + 80.1,
        'font-family': FONT_SANS,
        'font-size': 4.8,
        'font-weight': 800,
        fill: INK,
      }),
    );
    for (const dy of [89, 98, 107]) {
      svg.appendChild(svgLine(x + 6, y + dy, x + cardW - 6, y + dy, { stroke: '#9d917f', 'stroke-width': 0.35 }));
    }

    svg.appendChild(
      svgTextEl('칭찬은 구체적으로, 질문은 다정하게!', {
        x: x + cardW / 2,
        y: y + cardH - 5,
        'text-anchor': 'middle',
        'font-family': FONT_SANS,
        'font-size': 3.2,
        'font-weight': 700,
        fill: INK_SOFT,
      }),
    );
  });

  svg.appendChild(
    svgTextEl('만화 신문 편집국 · 동료 피드백 카드 (A4 1장에 4장)', {
      x: 105,
      y: 293,
      'text-anchor': 'middle',
      'font-family': FONT_SANS,
      'font-size': 3.3,
      'font-weight': 600,
      fill: INK_SOFT,
    }),
  );
  return svg;
}

export function prepareFeedbackCardsPrint(): void {
  const svg = renderFeedbackCardsSvg();
  svg.setAttribute('width', '100%');
  svg.setAttribute('height', '100%');
  setPrintSvg('feedback-cards', svg);
}

export function printFeedbackCards(): void {
  prepareFeedbackCardsPrint();
  window.print();
}
