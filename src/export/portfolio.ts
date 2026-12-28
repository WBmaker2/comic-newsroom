import type { ComicProject } from '../domain/types';
import { renderComicSvg } from '../render/comic-svg';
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
import { setPrintPages } from './print';

export type PortfolioLayout = 'one' | 'two' | 'four';

export interface PortfolioOptions {
  classTitle: string;
  dateLabel: string;
  layout: PortfolioLayout;
  className?: string;
}

export const PORTFOLIO_LAYOUTS: Array<{ id: PortfolioLayout; label: string; perPage: number; hint: string }> = [
  { id: 'one', label: '1편씩 크게', perPage: 1, hint: '작품마다 A4 한 장으로 크게 인쇄해요.' },
  { id: 'two', label: '2편씩 모아', perPage: 2, hint: 'A4 한 장에 작품 두 편을 위아래로 담아요.' },
  { id: 'four', label: '4편씩 모아', perPage: 4, hint: 'A4 한 장에 작품 네 편을 2×2로 담아요.' },
];

export function portfolioPerPage(layout: PortfolioLayout): number {
  return layout === 'four' ? 4 : layout === 'two' ? 2 : 1;
}

export function portfolioPageCount(projectCount: number, layout: PortfolioLayout): number {
  return 3 + Math.ceil(Math.max(0, projectCount) / portfolioPerPage(layout));
}

function formatDateLabel(dateLabel: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateLabel);
  if (!match) return dateLabel;
  return `${match[1]}년 ${Number(match[2])}월 ${Number(match[3])}일`;
}

function basePage(className: string, label: string): SVGSVGElement {
  const svg = svgEl('svg', {
    xmlns: 'http://www.w3.org/2000/svg',
    viewBox: '0 0 210 297',
    class: `portfolio-page ${className}`,
    role: 'img',
    'aria-label': label,
    preserveAspectRatio: 'xMidYMid meet',
  });
  svg.appendChild(svgRect(0, 0, 210, 297, { fill: '#ffffff' }));
  return svg;
}

function clippedTitle(title: string, max = 24): string {
  const chars = Array.from(title);
  return chars.length > max ? `${chars.slice(0, max - 1).join('')}…` : title;
}

function renderCover(projects: ComicProject[], options: PortfolioOptions): SVGSVGElement {
  const title = options.classTitle || '우리 반 만화 신문';
  const svg = basePage(
    'portfolio-cover',
    `작품집 표지: ${title}, 작품 ${projects.length}편, ${formatDateLabel(options.dateLabel)}`,
  );
  svg.appendChild(svgRect(14, 14, 182, 269, { fill: PAPER, stroke: INK, 'stroke-width': 1.6 }));
  svg.appendChild(svgRect(14, 14, 182, 10, { fill: INK }));
  svg.appendChild(svgRect(22, 34, 12, 34, { fill: ORANGE }));
  svg.appendChild(
    svgTextEl('우리 반 만화 신문', {
      x: 40,
      y: 48,
      'font-family': FONT_SANS,
      'font-size': 8,
      'font-weight': 800,
      fill: INK,
    }),
  );
  svg.appendChild(
    svgTextEl('만화로 다시 그린 오늘의 소식', {
      x: 40,
      y: 60,
      'font-family': FONT_SANS,
      'font-size': 4.4,
      'font-weight': 600,
      fill: INK_SOFT,
    }),
  );
  svg.appendChild(svgLine(40, 70, 186, 70, { stroke: INK, 'stroke-width': 1 }));

  // 표지 제목은 길면 두 줄로 나눈다.
  const chars = Array.from(title);
  const first = chars.slice(0, 12).join('');
  const rest = chars.slice(12).join('');
  svg.appendChild(
    svgTextEl(first, {
      x: 24,
      y: 126,
      'font-family': FONT_DISPLAY,
      'font-size': 20,
      'font-weight': 800,
      fill: INK,
    }),
  );
  if (rest) {
    svg.appendChild(
      svgTextEl(rest, {
        x: 24,
        y: 152,
        'font-family': FONT_DISPLAY,
        'font-size': 20,
        'font-weight': 800,
        fill: INK,
      }),
    );
  }
  svg.appendChild(svgRect(24, 168, 54, 8, { rx: 2, fill: YELLOW, stroke: INK, 'stroke-width': 0.8 }));
  svg.appendChild(
    svgTextEl(`작품 ${projects.length}편`, {
      x: 51,
      y: 173.8,
      'text-anchor': 'middle',
      'font-family': FONT_MONO,
      'font-size': 4.4,
      'font-weight': 800,
      fill: INK,
    }),
  );
  svg.appendChild(
    svgTextEl(formatDateLabel(options.dateLabel), {
      x: 24,
      y: 198,
      'font-family': FONT_SANS,
      'font-size': 5,
      'font-weight': 700,
      fill: INK,
    }),
  );

  // 아래쪽 장식: 신문 지면 느낌의 칸 상자
  const boxes = [
    [24, 218, 76, 34, ORANGE],
    [106, 218, 80, 34, TEAL],
    [24, 258, 162, 16, INK],
  ] as const;
  for (const [x, y, w, h, color] of boxes) {
    svg.appendChild(svgRect(x, y, w, h, { rx: 2, fill: 'none', stroke: color, 'stroke-width': 1.2 }));
    svg.appendChild(svgLine(x + 6, y + h / 2, x + w - 6, y + h / 2, { stroke: color, 'stroke-width': 1.2, opacity: 0.6 }));
  }
  svg.appendChild(
    svgTextEl('만화 신문 편집국 · 오프라인 수업 도구', {
      x: 105,
      y: 268.4,
      'text-anchor': 'middle',
      'font-family': FONT_SANS,
      'font-size': 4.6,
      'font-weight': 700,
      fill: PAPER,
    }),
  );
  return svg;
}

function workStartPage(index: number, layout: PortfolioLayout): number {
  const per = portfolioPerPage(layout);
  return 3 + Math.floor(index / per);
}

function renderToc(projects: ComicProject[], options: PortfolioOptions): SVGSVGElement {
  const svg = basePage(
    'portfolio-toc',
    `작품집 차례: 작품 ${projects.length}편`,
  );
  svg.appendChild(svgRect(0, 0, 210, 16, { fill: INK }));
  svg.appendChild(
    svgTextEl('차례', {
      x: 14,
      y: 11,
      'font-family': FONT_DISPLAY,
      'font-size': 8.5,
      'font-weight': 800,
      fill: PAPER,
    }),
  );
  svg.appendChild(
    svgTextEl(`${options.classTitle || '우리 반 만화 신문'} · ${projects.length}편`, {
      x: 196,
      y: 10.5,
      'text-anchor': 'end',
      'font-family': FONT_SANS,
      'font-size': 4.2,
      'font-weight': 600,
      fill: PAPER,
    }),
  );
  const startY = 30;
  const rowH = projects.length > 7 ? 9 : 11;
  projects.forEach((project, index) => {
    const y = startY + index * rowH;
    svg.appendChild(
      svgTextEl(String(index + 1), {
        x: 16,
        y,
        'font-family': FONT_MONO,
        'font-size': 5,
        'font-weight': 800,
        fill: ORANGE,
      }),
    );
    svg.appendChild(
      svgTextEl(clippedTitle(project.title, 26), {
        x: 27,
        y,
        'font-family': FONT_SANS,
        'font-size': 5.2,
        'font-weight': 700,
        fill: INK,
      }),
    );
    const alias = project.masthead.authorAlias;
    if (alias) {
      svg.appendChild(
        svgTextEl(`별명 ${alias}`, {
          x: 27,
          y: y + 4.5,
          'font-family': FONT_SANS,
          'font-size': 3.2,
          'font-weight': 500,
          fill: INK_SOFT,
        }),
      );
    }
    if (project.newsItem.isExample) {
      svg.appendChild(
        svgTextEl('예시 소식', {
          x: 168,
          y: y - 0.4,
          'text-anchor': 'end',
          'font-family': FONT_SANS,
          'font-size': 3.1,
          'font-weight': 700,
          fill: INK_SOFT,
        }),
      );
    }
    svg.appendChild(
      svgTextEl(`${workStartPage(index, options.layout)}쪽`, {
        x: 196,
        y,
        'text-anchor': 'end',
        'font-family': FONT_MONO,
        'font-size': 4.6,
        'font-weight': 800,
        fill: INK,
      }),
    );
    svg.appendChild(svgLine(27, y + 3.2, 196, y + 3.2, { stroke: INK, 'stroke-width': 0.25, opacity: 0.35 }));
  });
  return svg;
}

function renderBack(projects: ComicProject[], options: PortfolioOptions): SVGSVGElement {
  const svg = basePage('portfolio-back', '작품집 뒤표지: 함께 읽고 따져 보고 만화로 그렸어요');
  svg.appendChild(svgRect(14, 14, 182, 269, { fill: PAPER, stroke: INK, 'stroke-width': 1.6 }));
  svg.appendChild(svgCircle(105, 78, 26, { fill: YELLOW, stroke: INK, 'stroke-width': 1.4 }));
  svg.appendChild(
    svgTextEl('만화', {
      x: 105,
      y: 80,
      'text-anchor': 'middle',
      'font-family': FONT_DISPLAY,
      'font-size': 11,
      'font-weight': 800,
      fill: INK,
    }),
  );
  svg.appendChild(
    svgTextEl('함께 읽고, 따져 보고,', {
      x: 105,
      y: 132,
      'text-anchor': 'middle',
      'font-family': FONT_DISPLAY,
      'font-size': 9.5,
      'font-weight': 800,
      fill: INK,
    }),
  );
  svg.appendChild(
    svgTextEl('만화로 그렸어요.', {
      x: 105,
      y: 147,
      'text-anchor': 'middle',
      'font-family': FONT_DISPLAY,
      'font-size': 9.5,
      'font-weight': 800,
      fill: INK,
    }),
  );
  svg.appendChild(
    svgTextEl(`${options.classTitle || '우리 반 만화 신문'} · 작품 ${projects.length}편 · ${formatDateLabel(options.dateLabel)}`, {
      x: 105,
      y: 168,
      'text-anchor': 'middle',
      'font-family': FONT_SANS,
      'font-size': 4.4,
      'font-weight': 600,
      fill: INK_SOFT,
    }),
  );
  if (projects.some((project) => project.newsItem.isExample)) {
    svg.appendChild(
      svgTextEl('이 작품집에 쓰인 예시 소식은 모두 가상의 이야기이며 실제 기사가 아닙니다.', {
        x: 105,
        y: 178,
        'text-anchor': 'middle',
        'font-family': FONT_SANS,
        'font-size': 3.4,
        'font-weight': 600,
        fill: INK_SOFT,
      }),
    );
  }
  svg.appendChild(svgLine(40, 256, 170, 256, { stroke: INK, 'stroke-width': 0.6 }));
  svg.appendChild(
    svgTextEl('만화 신문 편집국', {
      x: 105,
      y: 265,
      'text-anchor': 'middle',
      'font-family': FONT_SANS,
      'font-size': 4,
      'font-weight': 700,
      fill: INK_SOFT,
    }),
  );
  return svg;
}

function renderCompositePage(
  projects: ComicProject[],
  layout: 'two' | 'four',
  pageIndex: number,
  options: PortfolioOptions,
): SVGSVGElement {
  const svg = basePage(
    `portfolio-works portfolio-works--${layout}`,
    `${options.classTitle || '우리 반 만화 신문'} ${workStartPage(pageIndex, layout)}쪽: 작품 ${projects.length}편`,
  );
  const margin = 10;
  const gap = 6;
  const cellW = layout === 'two' ? 190 : 92;
  const rows = layout === 'two' ? 2 : 2;
  const cellH = (297 - margin * 2 - gap * (rows - 1)) / rows;
  projects.forEach((project, index) => {
    const col = layout === 'two' ? 0 : index % 2;
    const row = layout === 'two' ? index : Math.floor(index / 2);
    const x = margin + col * (cellW + gap);
    const y = margin + row * (cellH + gap);
    const work = renderComicSvg(project, {
      mode: 'final',
      idPrefix: `pf-${pageIndex}-${index}`,
    }) as SVGSVGElement;
    const nested = svgEl('svg', {
      x,
      y,
      width: cellW,
      height: cellH,
      viewBox: '0 0 210 297',
      preserveAspectRatio: 'xMidYMid meet',
    });
    while (work.firstChild) nested.appendChild(work.firstChild);
    // 작품 자체의 접근성 설명은 바깥 페이지 라벨과 함께 유지한다.
    svg.appendChild(nested);
    svg.appendChild(
      svgRect(x, y, cellW, cellH, {
        fill: 'none',
        stroke: INK,
        'stroke-width': 0.5,
        'pointer-events': 'none',
      }),
    );
  });
  svg.appendChild(
    svgTextEl(`${workStartPage(pageIndex, layout)}쪽`, {
      x: 200,
      y: 293,
      'text-anchor': 'end',
      'font-family': FONT_MONO,
      'font-size': 3.2,
      'font-weight': 700,
      fill: INK_SOFT,
    }),
  );
  return svg;
}

/** 우리 반 만화 신문/작품집 인쇄 페이지 목록(표지·차례·작품·뒤표지). */
export function renderPortfolioPages(
  projects: ComicProject[],
  options: PortfolioOptions,
): SVGSVGElement[] {
  if (!projects.length) return [];
  const pages: SVGSVGElement[] = [renderCover(projects, options), renderToc(projects, options)];
  const per = portfolioPerPage(options.layout);
  const idPrefixBase = `portfolio-${Date.now()}`;
  void idPrefixBase;
  for (let start = 0; start < projects.length; start += per) {
    const group = projects.slice(start, start + per);
    if (options.layout === 'one') {
      pages.push(renderComicSvg(group[0], { mode: 'final', idPrefix: `pf-one-${start}` }) as SVGSVGElement);
    } else {
      pages.push(renderCompositePage(group, options.layout, start, options));
    }
  }
  pages.push(renderBack(projects, options));
  return pages;
}

export function preparePortfolioPrint(projects: ComicProject[], options: PortfolioOptions): void {
  const pages = renderPortfolioPages(projects, options);
  setPrintPages('portfolio', pages);
}

export function printPortfolio(projects: ComicProject[], options: PortfolioOptions): void {
  preparePortfolioPrint(projects, options);
  window.print();
}
