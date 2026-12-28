import { describe, expect, it } from 'vitest';
import {
  MAX_ELEMENTS_PER_PANEL,
  MAX_ELEMENTS_TOTAL,
  backgroundKey,
  buildElementNames,
  clampToPanel,
  createElement,
  duplicateElement,
  moveElement,
  parseBackgroundKey,
  reorderZ,
  resizeElementBox,
  snapBoxPosition,
} from '../../src/domain/elements';
import { BACKGROUND_OPTIONS } from '../../src/domain/labels';
import { USABLE_BOX } from '../../src/domain/layout';
import { createProject } from '../../src/domain/project';
import { getBuiltinPack } from '../../src/domain/news';
import { slotsForTemplate } from '../../src/domain/templates';
import type { ComicElement, Panel } from '../../src/domain/types';

function makePanel(elements: ComicElement[]): Panel {
  return { id: 'panel-1', background: 'white', elements };
}

describe('createElement', () => {
  const slot = slotsForTemplate('four-grid')[0];

  it('스틱맨은 페이지 단위 16×26을 칸에 맞춰 정규화하고 가운데에 둔다', () => {
    const figure = createElement('figure', {}, slot);
    expect(figure.type).toBe('figure');
    if (figure.type !== 'figure') return;
    expect(figure.pose).toBe('stand');
    expect(figure.face).toBe('neutral');
    expect(figure.w).toBeCloseTo((16 / slot.w) * 100, 1);
    expect(figure.h).toBeCloseTo((26 / slot.h) * 100, 1);
    expect(figure.x + figure.w / 2).toBeCloseTo(50, 1);
    expect(figure.rot).toBe(0);
    expect(figure.id).toMatch(/[A-Za-z0-9-]{8,}/);
  });

  it('호출할 때마다 새 ID를 만든다', () => {
    const a = createElement('figure', {}, slot);
    const b = createElement('figure', {}, slot);
    expect(a.id).not.toBe(b.id);
  });

  it('말풍선 기본값과 부분 지정값을 합친다', () => {
    const bubble = createElement('bubble', { kind: 'thought', text: '음…' }, slot);
    if (bubble.type !== 'bubble') throw new Error('bubble 타입이 아님');
    expect(bubble.kind).toBe('thought');
    expect(bubble.tail).toBe('bl');
    expect(bubble.text).toBe('음…');
    expect(bubble.w).toBeCloseTo((26 / slot.w) * 100, 1);
    expect(bubble.h).toBeCloseTo((14 / slot.h) * 100, 1);
  });

  it('자막은 위/아래 위치에 따라 y가 달라진다', () => {
    const top = createElement('caption', { position: 'top' }, slot);
    const bottom = createElement('caption', { position: 'bottom' }, slot);
    expect(bottom.y).toBeGreaterThan(top.y);
    expect(top.y).toBe(4);
    expect(bottom.y + bottom.h).toBeLessThanOrEqual(100);
  });

  it('소품과 효과 기본 종류를 만든다', () => {
    const prop = createElement('prop', { kind: 'bus' }, slot);
    const effect = createElement('effect', { kind: 'heart' }, slot);
    expect(prop.type === 'prop' && prop.kind).toBe('bus');
    expect(effect.type === 'effect' && effect.kind).toBe('heart');
  });

  it('최대 40개/칸, 전체 100개 상수를 유지한다', () => {
    expect(MAX_ELEMENTS_PER_PANEL).toBe(40);
    expect(MAX_ELEMENTS_TOTAL).toBe(100);
  });

  it('글자 수 상한을 넘는 텍스트는 잘라 저장한다', () => {
    const longBubble = createElement('bubble', { text: '가'.repeat(120) }, slot);
    const longCaption = createElement('caption', { text: '나'.repeat(150) }, slot);
    if (longBubble.type !== 'bubble' || longCaption.type !== 'caption') throw new Error('타입 오류');
    expect(Array.from(longBubble.text)).toHaveLength(80);
    expect(Array.from(longCaption.text)).toHaveLength(100);
  });
});

describe('clampToPanel · moveElement · resize', () => {
  it('칸 밖으로 나간 요소를 경계 안으로 넣고 최소 크기를 지킨다', () => {
    const base = createElement('figure', {}, USABLE_BOX);
    const clamped = clampToPanel({ ...base, x: -50, y: 200, w: 2, h: 500, rot: 270 });
    expect(clamped.x).toBeGreaterThanOrEqual(0);
    expect(clamped.y).toBeGreaterThanOrEqual(0);
    expect(clamped.x + clamped.w).toBeLessThanOrEqual(100);
    expect(clamped.y + clamped.h).toBeLessThanOrEqual(100);
    expect(clamped.w).toBeGreaterThanOrEqual(6);
    expect(clamped.rot).toBe(-90);
  });

  it('moveElement는 이동 후 경계에서 멈춘다', () => {
    const base = createElement('prop', {}, USABLE_BOX);
    const moved = moveElement({ ...base, x: 5, y: 5 }, -100, -100);
    expect(moved.x).toBe(0);
    expect(moved.y).toBe(0);
    const movedFar = moveElement(base, 300, 300);
    expect(movedFar.x + movedFar.w).toBeCloseTo(100, 5);
    expect(movedFar.y + movedFar.h).toBeCloseTo(100, 5);
  });

  it('resizeElementBox는 반대쪽 모서리를 고정한다', () => {
    const start = { x: 20, y: 20, w: 30, h: 30 };
    expect(resizeElementBox(start, 'se', 5, 5)).toEqual({ x: 20, y: 20, w: 35, h: 35 });
    expect(resizeElementBox(start, 'nw', 5, 5)).toEqual({ x: 25, y: 25, w: 25, h: 25 });
    expect(resizeElementBox(start, 'sw', -10, 5)).toEqual({ x: 10, y: 20, w: 40, h: 35 });
    expect(resizeElementBox(start, 'ne', 10, -10)).toEqual({ x: 20, y: 10, w: 40, h: 40 });
  });

  it('resizeElementBox는 최소 크기와 0~100 경계를 지킨다', () => {
    const start = { x: 20, y: 20, w: 30, h: 30 };
    const big = resizeElementBox(start, 'se', 500, 500, 6, 6);
    expect(big).toEqual({ x: 20, y: 20, w: 80, h: 80 });

    const small = resizeElementBox(start, 'nw', 500, 500, 6, 6);
    expect(small.w).toBe(6);
    expect(small.h).toBe(6);
    expect(small.x + small.w).toBeCloseTo(50, 5);
    expect(small.y + small.h).toBeCloseTo(50, 5);

    const out = resizeElementBox(start, 'nw', -500, -500, 6, 6);
    expect(out).toEqual({ x: 0, y: 0, w: 50, h: 50 });

    const sw = resizeElementBox(start, 'sw', -500, -500, 6, 6);
    expect(sw.x).toBe(0);
    expect(sw.w).toBe(50);
    expect(sw.h).toBe(6);
    expect(sw.y).toBe(20);
    expect(sw.y + sw.h).toBeCloseTo(26, 5);
  });
});

describe('snapBoxPosition', () => {
  it('중앙 가이드에 가까우면 가운데로 맞추고 표시를 돌려준다', () => {
    const result = snapBoxPosition({ x: 41.5, y: 38.2, w: 18, h: 24 }, USABLE_BOX, { x: 3, y: 3 });
    expect(result.x).toBe(41);
    expect(result.y).toBe(38);
    expect(result.centerX).toBe(true);
    expect(result.centerY).toBe(true);
  });

  it('10단위 격자에 스냅한다', () => {
    const result = snapBoxPosition({ x: 20.6, y: 59.4, w: 20, h: 20 }, USABLE_BOX, { x: 1, y: 1 });
    expect(result.x).toBe(20);
    expect(result.y).toBe(60);
    expect(result.centerX).toBe(false);
    expect(result.centerY).toBe(false);
  });

  it('가장자리에도 스냅한다', () => {
    const result = snapBoxPosition({ x: 3, y: 97, w: 20, h: 20 }, USABLE_BOX, { x: 4, y: 4 });
    expect(result.x).toBe(0);
    expect(result.y).toBe(80);
    expect(result.centerY).toBe(false);
  });

  it('임계값이 0이면 스냅하지 않고 경계만 보정한다', () => {
    const result = snapBoxPosition({ x: 20.6, y: -5, w: 20, h: 20 }, USABLE_BOX, { x: 0, y: 0 });
    expect(result.x).toBe(20.6);
    expect(result.y).toBe(0);
    expect(result.centerX || result.centerY).toBe(false);
  });
});

describe('z-order · 복제 · 이름', () => {
  const a = { ...createElement('figure', {}, USABLE_BOX), id: 'a', z: 0 };
  const b = { ...createElement('bubble', {}, USABLE_BOX), id: 'b', z: 1 };
  const c = { ...createElement('prop', {}, USABLE_BOX), id: 'c', z: 2 };
  const panel = makePanel([a, b, c]);

  it('front는 맨 앞, back은 맨 뒤로 보내고 z를 0부터 다시 매긴다', () => {
    const front = reorderZ(panel, 'a', 'front');
    expect(front.elements.map((el) => el.id)).toEqual(['b', 'c', 'a']);
    expect(front.elements.map((el) => el.z)).toEqual([0, 1, 2]);

    const back = reorderZ(panel, 'c', 'back');
    expect(back.elements.map((el) => el.id)).toEqual(['c', 'a', 'b']);
    expect(back.elements.map((el) => el.z)).toEqual([0, 1, 2]);
  });

  it('없는 ID는 패널을 바꾸지 않는다', () => {
    expect(reorderZ(panel, 'missing', 'front')).toBe(panel);
  });

  it('복제는 새 ID를 붙이고 z를 맨 위로 올리며 살짝 옮긴다', () => {
    const result = duplicateElement(panel, 'b', USABLE_BOX);
    expect(result).not.toBeNull();
    if (!result) return;
    const clone = result.element;
    expect(clone.id).not.toBe('b');
    expect(clone.id).not.toBe(a.id);
    expect(clone.z).toBe(3);
    expect(clone.x).toBeGreaterThan(b.x);
    expect(result.panel.elements).toHaveLength(4);
    expect(result.panel.elements.filter((el) => el.id === 'b')).toHaveLength(1);
  });

  it('없는 요소 복제는 null이다', () => {
    expect(duplicateElement(panel, 'missing')).toBeNull();
  });

  it('요소 이름은 종류별로 1부터 번호를 붙인다', () => {
    const news = getBuiltinPack().items[0];
    const project = createProject(news, 'four-grid', false, { id: 'p1', now: 1 });
    project.panels[0].elements = [a, b, { ...createElement('bubble', {}, USABLE_BOX), id: 'b2', z: 2 }];
    project.panels[1].elements = [{ ...createElement('figure', {}, USABLE_BOX), id: 'f2', z: 0 }];
    const names = buildElementNames(project);
    expect(names.get('a')).toBe('스틱맨 1');
    expect(names.get('f2')).toBe('스틱맨 2');
    expect(names.get('b')).toBe('말풍선 1');
    expect(names.get('b2')).toBe('말풍선 2');
  });
});

describe('배경 키', () => {
  it('모든 배경 옵션은 키 왕복이 된다', () => {
    for (const option of BACKGROUND_OPTIONS) {
      expect(backgroundKey(option.value)).toBe(option.key);
      expect(parseBackgroundKey(option.key)).toEqual(option.value);
    }
    expect(parseBackgroundKey('unknown')).toBe('white');
  });
});
