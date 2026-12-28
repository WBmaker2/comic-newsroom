import { describe, expect, it } from 'vitest';
import exampleRaw from '../../src/data/example-news.json';
import {
  containsPersonalPattern,
  countSentences,
  getBuiltinPack,
  hashDate,
  pickDailyNews,
  validateNewsItem,
  validateNewsPack,
} from '../../src/domain/news';

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

describe('내장 예시 뉴스 팩', () => {
  it('14개 소식이 검증을 통과하고 모든 분야가 2개 이상 있다', () => {
    const pack = getBuiltinPack();
    expect(pack.isExample).toBe(true);
    expect(pack.items).toHaveLength(14);
    expect(pack.items.every((item) => item.isExample)).toBe(true);
    const counts = new Map<string, number>();
    for (const item of pack.items) counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
    for (const c of counts.values()) expect(c).toBeGreaterThanOrEqual(2);
    expect(pack.items.some((item) => item.check.answer === 'fact')).toBe(true);
    expect(pack.items.some((item) => item.check.answer === 'opinion')).toBe(true);
    expect(pack.items.some((item) => item.check.answer === 'inference')).toBe(true);
    expect(pack.items.filter((item) => item.pairId).length).toBeGreaterThanOrEqual(4);
    expect(pack.items.every((item) => (item.extraChecks?.length ?? 0) >= 1)).toBe(true);
  });

  it('원본 JSON도 내장 팩으로 검증된다', () => {
    expect(() => validateNewsPack(exampleRaw, { isBuiltin: true })).not.toThrow();
  });

  it('소식 ID 중복을 거부한다', () => {
    const pack = clone(exampleRaw);
    pack.items[1].id = pack.items[0].id;
    expect(() => validateNewsPack(pack)).toThrow(/중복/);
  });

  it('요약이 2줄이거나 4줄이면 거부한다', () => {
    const two = clone(exampleRaw);
    two.items[0].summary = two.items[0].summary.slice(0, 2);
    expect(() => validateNewsPack(two)).toThrow(/3줄/);

    const four = clone(exampleRaw);
    four.items[0].summary.push('요약을 네 줄로 늘려 봅니다.');
    expect(() => validateNewsPack(four)).toThrow(/3줄/);
  });

  it('제목·요약·출처 길이 초과를 거부한다', () => {
    const longTitle = clone(exampleRaw);
    longTitle.items[0].title = '가'.repeat(41);
    expect(() => validateNewsPack(longTitle)).toThrow(/제목/);

    const shortSummary = clone(exampleRaw);
    shortSummary.items[0].summary[0] = '짧아요';
    expect(() => validateNewsPack(shortSummary)).toThrow(/요약 1줄/);

    const longSummary = clone(exampleRaw);
    longSummary.items[0].summary[1] = '가'.repeat(61);
    expect(() => validateNewsPack(longSummary)).toThrow(/요약 2줄/);

    const emptySource = clone(exampleRaw);
    emptySource.items[0].sourceLabel = '   ';
    expect(() => validateNewsPack(emptySource)).toThrow(/출처/);

    const longSource = clone(exampleRaw);
    longSource.items[0].sourceLabel = '가'.repeat(31);
    expect(() => validateNewsPack(longSource)).toThrow(/출처/);
  });

  it('확인 퀴즈 정답 값과 해설 문장 수를 검사한다', () => {
    const badAnswer = clone(exampleRaw);
    badAnswer.items[0].check.answer = 'maybe';
    expect(() => validateNewsPack(badAnswer)).toThrow(/fact, opinion, inference/);

    const oneSentence = clone(exampleRaw);
    oneSentence.items[0].check.explanation = '한 문장짜리 해설은 부족해요.';
    expect(() => validateNewsPack(oneSentence)).toThrow(/2~3문장/);

    const fourSentences = clone(exampleRaw);
    fourSentences.items[0].check.explanation = '첫째 문장이에요. 둘째 문장이에요. 셋째 문장이에요. 넷째 문장이에요.';
    expect(() => validateNewsPack(fourSentences)).toThrow(/2~3문장/);

    const longStatement = clone(exampleRaw);
    longStatement.items[0].check.statement = '가'.repeat(71);
    expect(() => validateNewsPack(longStatement)).toThrow(/문장/);
  });

  it('예시 팩에 isExample:false 소식이나 팩이 있으면 거부한다', () => {
    const itemFalse = clone(exampleRaw);
    itemFalse.items[2].isExample = false;
    expect(() => validateNewsPack(itemFalse)).toThrow(/예시 소식/);

    const packFalse = clone(exampleRaw);
    packFalse.isExample = false;
    expect(() => validateNewsPack(packFalse, { isBuiltin: true })).toThrow(/예시 팩/);
  });

  it('소식은 최대 30개까지 허용한다', () => {
    const pack = clone(exampleRaw);
    const items = [] as typeof pack.items;
    for (let i = 0; i < 31; i += 1) {
      const base = clone(pack.items[i % 12]);
      base.id = `copy-${i}`;
      items.push(base);
    }
    pack.items = items;
    expect(() => validateNewsPack(pack)).toThrow(/30개/);
    pack.items = items.slice(0, 30);
    expect(validateNewsPack(pack).items).toHaveLength(30);
  });

  it('validateNewsItem은 요약을 3줄 튜플로 돌려준다', () => {
    const item = validateNewsItem(clone(exampleRaw.items[0]));
    expect(item.summary).toHaveLength(3);
    expect(item.title).toContain('급식실');
  });
});

describe('containsPersonalPattern', () => {
  it('이메일·휴대전화·주민등록번호 형태를 검출한다', () => {
    expect(containsPersonalPattern('문의는 student@example.com')).toBe(true);
    expect(containsPersonalPattern('010-1234-5678로 연락')).toBe(true);
    expect(containsPersonalPattern('01012345678')).toBe(true);
    expect(containsPersonalPattern('011-987-6543')).toBe(true);
    expect(containsPersonalPattern('주민번호 900101-1234567')).toBe(true);
    expect(containsPersonalPattern('9001011234567')).toBe(true);
  });

  it('일반 문장·날짜·보통 숫자는 오탐하지 않는다', () => {
    expect(containsPersonalPattern('2026-12-28에 도서관 앞에서 만나요.')).toBe(false);
    expect(containsPersonalPattern('잔반 무게가 10킬로그램 줄었어요.')).toBe(false);
    expect(containsPersonalPattern('마을 버스 2번 노선, 15분 간격')).toBe(false);
    expect(containsPersonalPattern('책 60권을 한 사람당 두 권씩 빌려요.')).toBe(false);
    expect(containsPersonalPattern('12345')).toBe(false);
    expect(containsPersonalPattern('')).toBe(false);
  });
});

describe('pickDailyNews', () => {
  const items = getBuiltinPack().items;

  it('같은 날짜에는 같은 소식을 고른다', () => {
    const first = pickDailyNews(items, '2026-12-28');
    const second = pickDailyNews(items, '2026-12-28');
    expect(first.id).toBe(second.id);
    expect(hashDate('2026-12-28')).toBe(hashDate('2026-12-28'));
  });

  it('날짜가 바뀌면 인덱스가 달라지는 날이 있다', () => {
    const ids = new Set(
      ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01'].map(
        (date) => pickDailyNews(items, date).id,
      ),
    );
    expect(ids.size).toBeGreaterThan(1);
  });

  it('소식이 1개면 항상 그 소식을 고르고, 비면 오류를 낸다', () => {
    expect(pickDailyNews([items[0]], '2026-12-28').id).toBe(items[0].id);
    expect(() => pickDailyNews([], '2026-12-28')).toThrow();
  });
});

describe('countSentences', () => {
  it('마침표·물음표·느낌표로 문장을 센다', () => {
    expect(countSentences('첫째예요. 둘째예요! 셋째예요?')).toBe(3);
    expect(countSentences('마침표가 없는 한 문장')).toBe(1);
    expect(countSentences('   ')).toBe(0);
  });
});
