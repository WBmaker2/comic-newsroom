import { describe, expect, it } from 'vitest';
import { createElement } from '../../src/domain/elements';
import {
  autoSizeElement,
  BUBBLE_MAX_CHARS,
  CAPTION_MAX_CHARS,
  bubbleRequiredHeight,
  bubbleRequiredWidth,
  captionRequiredHeight,
  layoutBubbleText,
  layoutCaptionText,
  resolveBubbleTail,
  wrapBubbleText,
  wrapTextToWidth,
} from '../../src/domain/layout';
import { slotsForTemplate } from '../../src/domain/templates';
import {
  BUBBLE_FONT_DEFAULT,
  BUBBLE_PAD_X,
  BUBBLE_PAD_Y,
  BUBBLE_LINE_FACTOR,
} from '../../src/render/text-wrap';
import type { BubbleElement, CaptionElement } from '../../src/domain/types';

describe('wrapBubbleText', () => {
  it('빈 문자열과 공백은 빈 배열을 돌려준다', () => {
    expect(wrapBubbleText('', 10)).toEqual([]);
    expect(wrapBubbleText('   \n  ', 10)).toEqual([]);
  });

  it('한글은 글자 단위로 줄바꿈한다', () => {
    expect(wrapBubbleText('가나다라마바사', 4)).toEqual(['가나다라', '마바사']);
  });

  it('영문은 단어 단위로 줄바꿈한다', () => {
    const lines = wrapBubbleText('hello wonderful world', 9);
    expect(lines).toEqual(['hello', 'wonderful', 'world']);
    expect(lines.every((line) => line.length <= 9)).toBe(true);
  });

  it('한글과 영문이 섞여도 단어를 자르지 않는다', () => {
    const lines = wrapBubbleText('안녕 hello world', 7);
    expect(lines).toEqual(['안녕', 'hello', 'world']);
  });

  it('maxWidth보다 긴 영문 단어는 글자 단위로 나눈다', () => {
    const lines = wrapBubbleText('abcdefghij', 4);
    expect(lines).toEqual(['abcd', 'efgh', 'ij']);
  });

  it('줄바꿈 문자를 존중하고 구두점을 줄 첫머리로 보내지 않는다', () => {
    expect(wrapBubbleText('첫 줄\n둘째 줄', 10)).toEqual(['첫 줄', '둘째 줄']);
    const lines = wrapBubbleText('가나다라마.', 4);
    expect(lines[0]).toBe('가나다라');
    expect(lines.join('')).toBe('가나다라마.');
  });

  it('기본 80자 제한을 지킨다', () => {
    const long = '가나다라마바사아자차카타파하'.repeat(8); // 112자
    const lines = wrapBubbleText(long, 8);
    const total = Array.from(lines.join('').replace(/\s/g, '')).length;
    expect(total).toBeLessThanOrEqual(BUBBLE_MAX_CHARS);
    expect(total).toBe(80);
    expect(lines.length).toBeGreaterThan(1);
  });

  it('자막용으로 100자까지 허용할 수 있다', () => {
    const long = '가나다라마바사아자차카타파하'.repeat(8);
    const lines = wrapBubbleText(long, 8, CAPTION_MAX_CHARS);
    expect(Array.from(lines.join('')).length).toBe(100);
  });
});

describe('wrapTextToWidth', () => {
  it('폰트 크기가 커지면 한 줄에 들어가는 글자가 줄어든다', () => {
    const text = '오늘의 소식을 만화로 다시 써 봐요';
    const small = wrapTextToWidth(text, 80, 4);
    const large = wrapTextToWidth(text, 80, 8);
    expect(large.length).toBeGreaterThanOrEqual(small.length);
    expect(small[0]).toContain('오늘의');
  });

  it('빈 문자열은 빈 배열이다', () => {
    expect(wrapTextToWidth('', 50, 4)).toEqual([]);
    expect(wrapTextToWidth('  ', 50, 4)).toEqual([]);
  });
});

describe('말풍선·자막 높이와 자동 크기', () => {
  it('줄 수가 많아질수록 말풍선 높이가 커진다', () => {
    const short = bubbleRequiredHeight('안녕!', 26);
    const long = bubbleRequiredHeight('오늘 급식실에 새로운 채식 메뉴가 두 가지나 늘어났대요!', 26);
    expect(long).toBeGreaterThan(short);
    expect(short).toBeGreaterThanOrEqual(BUBBLE_PAD_Y * 2 + BUBBLE_FONT_DEFAULT * BUBBLE_LINE_FACTOR);
  });

  it('말풍선이 좁아지면 필요한 높이가 커진다', () => {
    const text = '급식실에 채식 메뉴가 늘어난대요';
    expect(bubbleRequiredHeight(text, 20)).toBeGreaterThanOrEqual(bubbleRequiredHeight(text, 40));
  });

  it('세로쓰기는 글자가 길수록 필요한 폭이 커진다', () => {
    const short = bubbleRequiredWidth('안녕', 14);
    const long = bubbleRequiredWidth('급식실에 채식 메뉴가 늘어난대요', 14);
    expect(long).toBeGreaterThan(short);
    const layout = layoutBubbleText('세로로 써요', 26, 40, {
      vertical: true,
      fontSize: 4,
    });
    expect(layout.columns.length).toBeGreaterThan(0);
    expect(layout.columns.flat().join('')).toBe('세로로 써요');
  });

  it('자막 높이는 100자까지 계산한다', () => {
    const long = '가나다라마바사아자차카타파하'.repeat(8);
    const lines = wrapBubbleText(long, 14, CAPTION_MAX_CHARS);
    expect(Array.from(lines.join('')).length).toBe(100);
    expect(captionRequiredHeight(long, 40)).toBeGreaterThan(captionRequiredHeight('짧은 자막', 40));
    const layout = layoutCaptionText('자막은 왼쪽부터 읽어요', 40, 20);
    expect(layout.lines.join(' ')).toContain('자막은');
    expect(layout.fontSize).toBeGreaterThan(0);
  });

  it('autoSizeElement는 말풍선 높이를 키우고 칸 밖으로 나가지 않는다', () => {
    const slot = slotsForTemplate('four-grid')[0];
    const bubble = createElement('bubble', { y: 90 }, slot) as BubbleElement;
    const updated = autoSizeElement(bubble, slot);
    expect(updated.h).toBeGreaterThanOrEqual(bubble.h);
    expect(updated.y + updated.h).toBeLessThanOrEqual(100.01);
    expect(updated.x).toBeGreaterThanOrEqual(0);
    expect(updated.x + updated.w).toBeLessThanOrEqual(100.01);
  });

  it('autoSizeElement는 긴 글에서 말풍선을 더 크게 만든다', () => {
    const slot = slotsForTemplate('four-grid')[0];
    const bubble = createElement('bubble', { y: 4 }, slot);
    const short = autoSizeElement({ ...bubble, text: '짧아요' }, slot, { shrink: true });
    const long = autoSizeElement(
      { ...bubble, text: '오늘 급식실에 새로운 채식 메뉴가 두 가지나 늘어났대요! 친구들과 함께 먹어 봐요.' },
      slot,
      { shrink: true },
    );
    expect(long.h).toBeGreaterThan(short.h);
    expect(long.y + long.h).toBeLessThanOrEqual(100.01);
  });

  it('autoSizeElement는 자막을 키우고 아래쪽 자막의 위치를 보정한다', () => {
    const slot = slotsForTemplate('four-grid')[0];
    const caption = createElement('caption', { position: 'bottom', y: 92 }, slot) as CaptionElement;
    const updated = autoSizeElement(
      { ...caption, text: '아래쪽 자막이 길어지면 상자도 함께 커져요. 칸 밖으로 나가지 않아요.' },
      slot,
      { shrink: true },
    );
    expect(updated.h).toBeGreaterThan(caption.h);
    expect(updated.y + updated.h).toBeLessThanOrEqual(100.01);
  });

  it('세로쓰기 말풍선은 글자가 길면 폭을 키운다', () => {
    const slot = slotsForTemplate('four-grid')[0];
    const bubble = createElement('bubble', { vertical: true, y: 4 }, slot);
    const updated = autoSizeElement(
      { ...bubble, text: '세로쓰기로 긴 이야기를 적으면 말풍선이 옆으로 넓어져요.' },
      slot,
      { shrink: true },
    );
    expect(updated.w).toBeGreaterThanOrEqual(bubble.w);
    expect(updated.x + updated.w).toBeLessThanOrEqual(100.01);
  });

  it('내부 여백 계산이 렌더러 기본값과 맞는다', () => {
    const height = bubbleRequiredHeight('한 줄', 40);
    expect(height).toBeCloseTo(BUBBLE_PAD_Y * 2 + BUBBLE_FONT_DEFAULT * BUBBLE_LINE_FACTOR, 3);
    expect(BUBBLE_PAD_X).toBeGreaterThan(0);
  });
});

describe('말풍선 균형 확장과 꼬리 자동 맞춤', () => {
  const slot = slotsForTemplate('four-grid')[0];

  it('balance 옵션은 긴 글에서 말풍선 폭을 넓혀 줄 수를 3줄 이하로 맞춘다', () => {
    const bubble = createElement('bubble', { x: 40, y: 8 }, slot);
    const longText = '오늘 급식실에 새로운 채식 메뉴가 두 가지나 늘어났대요! 친구들과 함께 먹어 보고 어떤 점이 좋은지 이야기해 봐요.';
    const narrow = autoSizeElement({ ...bubble, text: longText }, slot, { shrink: true });
    const balanced = autoSizeElement({ ...bubble, text: longText }, slot, {
      shrink: true,
      balance: true,
      maxLines: 3,
    });
    expect(balanced.w).toBeGreaterThan(narrow.w);
    expect(balanced.x + balanced.w).toBeLessThanOrEqual(100.01);
    expect(balanced.w).toBeLessThanOrEqual(90.01);
    const layout = layoutBubbleText(balanced.text, (balanced.w / 100) * slot.w, (balanced.h / 100) * slot.h, {
      fontSize: balanced.fontSize,
    });
    expect(layout.lines.length).toBeLessThanOrEqual(3);
  });

  it('짧은 글에서는 balance 옵션이 폭을 불필요하게 넓히지 않는다', () => {
    const bubble = createElement('bubble', { x: 30, y: 8 }, slot);
    const normal = autoSizeElement({ ...bubble, text: '안녕!' }, slot, { shrink: true });
    const balanced = autoSizeElement({ ...bubble, text: '안녕!' }, slot, { shrink: true, balance: true });
    expect(balanced.w).toBe(normal.w);
  });

  it('autoTail이 켜지면 가까운 스틱맨 방향으로 꼬리를 정한다', () => {
    const figureLeft = createElement('figure', { x: 5, y: 55 }, slot);
    const figureRight = createElement('figure', { x: 72, y: 55 }, slot);
    const panel = { id: 'p', background: 'white' as const, elements: [figureLeft, figureRight] };
    const bubble = createElement('bubble', { x: 18, y: 8 }, slot);
    if (bubble.type !== 'bubble') throw new Error('bubble 타입이 아님');
    expect(resolveBubbleTail(bubble, panel, slot)).toBe('bl');
    expect(resolveBubbleTail({ ...bubble, autoTail: true }, panel, slot)).toBe('bl');
    // 오른쪽 스틱맨을 더 가까이 두면 br
    const nearRight = { ...panel, elements: [createElement('figure', { x: 5, y: 80 }, slot), createElement('figure', { x: 78, y: 40 }, slot)] };
    expect(resolveBubbleTail({ ...bubble, autoTail: true, x: 55 }, nearRight, slot)).toBe('br');
    // 스틱맨이 없으면 칸 중앙 아래쪽을 향한다(왼쪽 위 풍선 → 오른쪽 아래)
    expect(resolveBubbleTail({ ...bubble, autoTail: true }, { id: 'p', background: 'white', elements: [] }, slot)).toBe('br');
    // autoTail이 꺼져 있으면 저장된 꼬리를 유지한다
    expect(resolveBubbleTail({ ...bubble, tail: 'tr' }, nearRight, slot)).toBe('tr');
  });
});
