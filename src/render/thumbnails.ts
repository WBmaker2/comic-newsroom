import type { TemplateId } from '../domain/types';
import { slotsForTemplate } from '../domain/templates';
import { FONT_MONO, FONT_SANS } from './text-wrap';
import { INK, ORANGE, PAPER, svgEl, svgLine, svgRect, svgTextEl } from './svg';

/** 템플릿 선택 카드용 축소판(210×297 viewBox). */
export function renderTemplateThumb(templateId: TemplateId): SVGSVGElement {
  const slots = slotsForTemplate(templateId);
  const root = svgEl('svg', {
    viewBox: '0 0 210 297',
    class: 'template-thumb-svg',
    'aria-hidden': 'true',
    focusable: 'false',
  });
  root.appendChild(svgRect(0, 0, 210, 297, { fill: PAPER }));
  // 머리말 축약
  root.appendChild(svgRect(10, 12, 5, 8, { fill: ORANGE, rx: 0.8 }));
  root.appendChild(svgRect(18, 13, 82, 6.5, { fill: INK, rx: 1.2 }));
  root.appendChild(svgRect(160, 13.5, 40, 3.2, { fill: INK, opacity: 0.55, rx: 1 }));
  root.appendChild(svgLine(10, 23.5, 200, 23.5, { stroke: INK, 'stroke-width': 1 }));
  root.appendChild(svgRect(10, 28.5, 148, 6.2, { fill: INK, rx: 1.2 }));
  root.appendChild(svgRect(10, 37.5, 105, 2.8, { fill: INK, opacity: 0.35, rx: 1 }));

  slots.forEach((slot, index) => {
    const fill = index % 2 === 0 ? '#fffdf7' : '#fbf2dc';
    root.appendChild(
      svgRect(slot.x, slot.y, slot.w, slot.h, {
        rx: 1.8,
        fill,
        stroke: INK,
        'stroke-width': 2.2,
      }),
    );
    // 말풍선·컷 번호 힌트
    const cx = slot.x + slot.w / 2;
    root.appendChild(
      svgEl('ellipse', {
        cx: Math.min(slot.x + slot.w - 14, cx + slot.w * 0.12),
        cy: slot.y + slot.h * 0.3,
        rx: Math.min(slot.w * 0.25, 16),
        ry: Math.min(slot.h * 0.12, 8),
        fill: '#ffffff',
        stroke: INK,
        'stroke-width': 1.4,
      }),
    );
    // 스틱맨 실루엣
    const fx = slot.x + slot.w * 0.34;
    const fy = slot.y + slot.h * 0.62;
    root.appendChild(
      svgEl('circle', {
        cx: fx,
        cy: fy - 8,
        r: Math.min(slot.w * 0.09, 5.5),
        fill: PAPER,
        stroke: INK,
        'stroke-width': 1.8,
      }),
    );
    root.appendChild(
      svgLine(fx, fy - 3, fx, fy + 7, { stroke: INK, 'stroke-width': 2, 'stroke-linecap': 'round' }),
    );
    root.appendChild(
      svgLine(fx, fy + 1, fx - 4.5, fy + 5, { stroke: INK, 'stroke-width': 1.8, 'stroke-linecap': 'round' }),
    );
    root.appendChild(
      svgLine(fx, fy + 1, fx + 4.5, fy + 5, { stroke: INK, 'stroke-width': 1.8, 'stroke-linecap': 'round' }),
    );
    root.appendChild(
      svgLine(fx, fy + 7, fx - 3.5, fy + 14, { stroke: INK, 'stroke-width': 1.8, 'stroke-linecap': 'round' }),
    );
    root.appendChild(
      svgLine(fx, fy + 7, fx + 3.5, fy + 14, { stroke: INK, 'stroke-width': 1.8, 'stroke-linecap': 'round' }),
    );
    // 컷 번호
    root.appendChild(
      svgRect(slot.x + 3.2, slot.y + 3.2, 16, 9, {
        rx: 1.6,
        fill: index === 0 ? ORANGE : PAPER,
        stroke: INK,
        'stroke-width': 1.2,
      }),
    );
    root.appendChild(
      svgTextEl(String(index + 1), {
        x: slot.x + 11.2,
        y: slot.y + 10.1,
        'text-anchor': 'middle',
        'font-family': FONT_MONO,
        'font-size': 7,
        'font-weight': 800,
        fill: index === 0 ? PAPER : INK,
      }),
    );
  });

  // 출처 띠 축약
  root.appendChild(svgRect(10, 279, 60, 3, { fill: INK, opacity: 0.6, rx: 1 }));
  root.appendChild(svgRect(148, 277.5, 52, 7, { fill: INK, rx: 1.6 }));
  root.appendChild(
    svgTextEl('예시', {
      x: 174,
      y: 282.7,
      'text-anchor': 'middle',
      'font-family': FONT_SANS,
      'font-size': 5,
      'font-weight': 700,
      fill: PAPER,
    }),
  );
  return root;
}
