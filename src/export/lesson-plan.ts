import type { LessonPlan } from '../domain/lesson-plans';
import { FONT_DISPLAY, FONT_MONO, FONT_SANS } from '../render/text-wrap';
import { INK, INK_SOFT, ORANGE, PAPER, TEAL, YELLOW, svgEl, svgLine, svgRect, svgTextEl } from '../render/svg';
import { setPrintSvg } from './print';

function wrapText(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/g).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const pieces = Array.from(word);
    if (pieces.length > maxChars) {
      if (line) {
        lines.push(line);
        line = '';
      }
      for (let i = 0; i < pieces.length; i += maxChars) {
        lines.push(pieces.slice(i, i + maxChars).join(''));
      }
      continue;
    }
    const next = line ? `${line} ${word}` : word;
    if (Array.from(next).length > maxChars) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** 수업안(40분·80분·모둠 1기기·저학년)을 A4 세로 1장으로 그린다. */
export function renderLessonPlanSvg(plan: LessonPlan): SVGSVGElement {
  const svg = svgEl('svg', {
    xmlns: 'http://www.w3.org/2000/svg',
    viewBox: '0 0 210 297',
    class: 'lesson-plan-svg',
    role: 'img',
    'aria-label': `수업안: ${plan.title}, ${plan.duration}`,
    preserveAspectRatio: 'xMidYMid meet',
  });
  svg.appendChild(svgRect(0, 0, 210, 297, { fill: '#ffffff' }));
  svg.appendChild(svgRect(0, 0, 210, 26, { fill: INK }));
  svg.appendChild(svgRect(10, 6, 5, 14, { fill: ORANGE }));
  svg.appendChild(
    svgTextEl('만화 신문 편집국 수업안', {
      x: 19,
      y: 10.5,
      'font-family': FONT_MONO,
      'font-size': 3.4,
      'font-weight': 800,
      fill: YELLOW,
    }),
  );
  svg.appendChild(
    svgTextEl(plan.title, {
      x: 19,
      y: 19.5,
      'font-family': FONT_DISPLAY,
      'font-size': 7.2,
      'font-weight': 800,
      fill: PAPER,
    }),
  );
  svg.appendChild(
    svgTextEl(plan.duration, {
      x: 202,
      y: 19.5,
      'text-anchor': 'end',
      'font-family': FONT_MONO,
      'font-size': 4,
      'font-weight': 800,
      fill: PAPER,
    }),
  );

  let y = 34;
  let lineNo = 0;
  const line = (text: string, opts: { size?: number; weight?: number; color?: string; x?: number; font?: string; gap?: number } = {}) => {
    const size = opts.size ?? 3.5;
    svg.appendChild(
      svgTextEl(text, {
        x: opts.x ?? 12,
        y,
        'font-family': opts.font ?? FONT_SANS,
        'font-size': size,
        'font-weight': opts.weight ?? 500,
        fill: opts.color ?? INK,
      }),
    );
    y += opts.gap ?? size * 1.45;
    lineNo += 1;
  };
  const heading = (text: string) => {
    y += 1.4;
    svg.appendChild(svgRect(12, y - 4, 3, 4.4, { fill: TEAL }));
    svg.appendChild(
      svgTextEl(text, {
        x: 17,
        y,
        'font-family': FONT_MONO,
        'font-size': 3.7,
        'font-weight': 800,
        fill: TEAL,
      }),
    );
    y += 5.4;
  };

  for (const l of wrapText(plan.summary, 56)) line(l, { size: 3.7, weight: 600, gap: 5 });
  y += 1;
  heading('수업 흐름');
  for (let i = 0; i < plan.steps.length; i += 1) {
    const step = plan.steps[i];
    if (y > 248) break;
    svg.appendChild(
      svgTextEl(`${i + 1}. ${step.title}`, {
        x: 12,
        y,
        'font-family': FONT_SANS,
        'font-size': 4,
        'font-weight': 800,
        fill: INK,
      }),
    );
    svg.appendChild(
      svgTextEl(step.minutes, {
        x: 51,
        y,
        'font-family': FONT_MONO,
        'font-size': 3.3,
        'font-weight': 800,
        fill: ORANGE,
      }),
    );
    y += 4.6;
    const teacherLines = wrapText(`교사: ${step.teacher}`, 56);
    for (const l of teacherLines) line(l, { x: 16, size: 3.1, color: INK_SOFT, gap: 4.1 });
    const studentLines = wrapText(`학생: ${step.students}`, 56);
    for (const l of studentLines) line(l, { x: 16, size: 3.1, gap: 4.3 });
    y += 0.8;
  }

  if (y < 262) {
    heading('함께 나누는 질문');
    for (const q of plan.questions) {
      if (y > 272) break;
      for (const l of wrapText(`· ${q}`, 58)) line(l, { x: 14, size: 3.1, gap: 4.1 });
    }
  }

  // 하단 고정 상자: 성취기준과 팁
  const footerTop = 273;
  svg.appendChild(svgLine(12, footerTop - 4, 198, footerTop - 4, { stroke: INK, 'stroke-width': 0.5 }));
  let fy = footerTop + 1;
  for (const standard of plan.standards.slice(0, 3)) {
    for (const l of wrapText(`· ${standard}`, 84).slice(0, 1)) {
      svg.appendChild(
        svgTextEl(l, { x: 12, y: fy, 'font-family': FONT_SANS, 'font-size': 2.7, 'font-weight': 500, fill: INK_SOFT }),
      );
      fy += 3.8;
    }
  }
  svg.appendChild(
    svgTextEl(`교사 팁: ${plan.tip}`, {
      x: 12,
      y: 290.5,
      'font-family': FONT_SANS,
      'font-size': 2.9,
      'font-weight': 700,
      fill: INK,
    }),
  );
  void lineNo;
  return svg;
}

export function prepareLessonPlanPrint(plan: LessonPlan): void {
  const svg = renderLessonPlanSvg(plan);
  svg.setAttribute('width', '100%');
  svg.setAttribute('height', '100%');
  setPrintSvg('lesson-plan', svg);
}

export function printLessonPlan(plan: LessonPlan): void {
  prepareLessonPlanPrint(plan);
  window.print();
}
