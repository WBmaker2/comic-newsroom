import { describe, expect, it } from 'vitest';
import {
  GUTTER,
  USABLE_BOX,
  USABLE_HEIGHT,
  USABLE_WIDTH,
  USABLE_Y,
  PAGE_MARGIN,
  FOOTER_Y,
} from '../../src/domain/layout';
import {
  TEMPLATES,
  getTemplate,
  isTemplateId,
  slotsForTemplate,
} from '../../src/domain/templates';
import type { TemplateId } from '../../src/domain/types';

const expectedCounts: Record<TemplateId, number> = {
  'three-row': 3,
  'four-grid': 4,
  'six-grid': 6,
  'hero-two': 2,
  'four-col': 4,
  poster: 1,
  'four-row': 4,
  'two-col': 2,
  'title-two': 3,
};

function overlapArea(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
): number {
  const dx = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const dy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return dx > 0.0001 && dy > 0.0001 ? dx * dy : 0;
}

describe('템플릿 9종', () => {
  it('페이지 상수는 A4 비율과 머리말·출처 띠를 지킨다', () => {
    expect(USABLE_BOX).toEqual({ x: 10, y: 44, w: 190, h: 231 });
    expect(USABLE_Y).toBe(44);
    expect(USABLE_WIDTH).toBe(190);
    expect(USABLE_HEIGHT).toBe(231);
    expect(PAGE_MARGIN).toBe(10);
    expect(FOOTER_Y).toBe(275);
  });

  it('템플릿은 9개이고 ID가 유일하다', () => {
    expect(TEMPLATES).toHaveLength(9);
    expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(9);
    expect(isTemplateId('four-grid')).toBe(true);
    expect(isTemplateId('blank')).toBe(false);
    expect(() => getTemplate('blank' as TemplateId)).toThrow();
  });

  it.each(Object.entries(expectedCounts))('%s 템플릿의 칸 수가 맞다', (id, count) => {
    expect(slotsForTemplate(id as TemplateId)).toHaveLength(count);
    expect(getTemplate(id as TemplateId).count).toBe(count);
  });

  it.each(TEMPLATES.map((t) => [t.id, t] as const))(
    '%s: 모든 칸이 사용 가능 영역 안에 있고 서로 겹치지 않는다',
    (_id, template) => {
      let minX = Infinity;
      let minY = Infinity;
      let maxRight = -Infinity;
      let maxBottom = -Infinity;
      let areaSum = 0;

      for (const slot of template.slots) {
        expect(slot.x).toBeGreaterThanOrEqual(USABLE_BOX.x - 1e-6);
        expect(slot.y).toBeGreaterThanOrEqual(USABLE_BOX.y - 1e-6);
        expect(slot.x + slot.w).toBeLessThanOrEqual(USABLE_BOX.x + USABLE_BOX.w + 1e-6);
        expect(slot.y + slot.h).toBeLessThanOrEqual(USABLE_BOX.y + USABLE_BOX.h + 1e-6);
        expect(slot.w).toBeGreaterThan(10);
        expect(slot.h).toBeGreaterThan(10);
        minX = Math.min(minX, slot.x);
        minY = Math.min(minY, slot.y);
        maxRight = Math.max(maxRight, slot.x + slot.w);
        maxBottom = Math.max(maxBottom, slot.y + slot.h);
        areaSum += slot.w * slot.h;
      }

      expect(minX).toBeCloseTo(USABLE_BOX.x, 4);
      expect(minY).toBeCloseTo(USABLE_BOX.y, 4);
      expect(maxRight).toBeCloseTo(USABLE_BOX.x + USABLE_BOX.w, 4);
      expect(maxBottom).toBeCloseTo(USABLE_BOX.y + USABLE_BOX.h, 4);
      if (template.slots.length > 1) {
        expect(areaSum).toBeLessThan(USABLE_WIDTH * USABLE_HEIGHT);
      } else {
        expect(areaSum).toBeCloseTo(USABLE_WIDTH * USABLE_HEIGHT, 4);
      }
      expect(areaSum).toBeGreaterThan(USABLE_WIDTH * USABLE_HEIGHT * 0.9);

      for (let i = 0; i < template.slots.length; i += 1) {
        for (let j = i + 1; j < template.slots.length; j += 1) {
          expect(overlapArea(template.slots[i], template.slots[j])).toBe(0);
        }
      }
    },
  );

  it('이웃한 칸 사이의 간격은 4단위다', () => {
    const four = slotsForTemplate('four-grid');
    // 위쪽 두 칸 사이
    expect(four[1].x - (four[0].x + four[0].w)).toBeCloseTo(GUTTER, 5);
    // 왼쪽 두 칸 사이
    expect(four[2].y - (four[0].y + four[0].h)).toBeCloseTo(GUTTER, 5);

    const three = slotsForTemplate('three-row');
    expect(three[1].y - (three[0].y + three[0].h)).toBeCloseTo(GUTTER, 5);
    expect(three[2].y - (three[1].y + three[1].h)).toBeCloseTo(GUTTER, 5);

    const six = slotsForTemplate('six-grid');
    expect(six[1].x - (six[0].x + six[0].w)).toBeCloseTo(GUTTER, 5);
    expect(six[2].y - (six[0].y + six[0].h)).toBeCloseTo(GUTTER, 5);

    const hero = slotsForTemplate('hero-two');
    expect(hero[1].y - (hero[0].y + hero[0].h)).toBeCloseTo(GUTTER, 5);

    const col = slotsForTemplate('four-col');
    for (let i = 1; i < col.length; i += 1) {
      expect(col[i].x - (col[i - 1].x + col[i - 1].w)).toBeCloseTo(GUTTER, 5);
    }
  });

  it('slotsForTemplate은 복사본을 돌려줘 원본을 바꾸지 않는다', () => {
    const first = slotsForTemplate('poster');
    first[0].x = 999;
    expect(slotsForTemplate('poster')[0].x).toBe(10);
  });
});
