#!/usr/bin/env node
/**
 * 내장 예시 뉴스 팩 검증 스크립트.
 * 앱의 validateNewsPack과 같은 규칙을 외부 의존성 없이 검사한다.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const file = resolve(root, 'src/data/example-news.json');
const pack = JSON.parse(readFileSync(file, 'utf8'));

const CATEGORIES = ['school', 'life', 'environment', 'science', 'digital', 'culture'];
const errors = [];
const fail = (message) => errors.push(message);
const clean = (value) =>
  typeof value === 'string'
    ? value.normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').replace(/\s+/g, ' ').trim()
    : '';
const len = (value) => Array.from(value).length;
const sentences = (text) => {
  const m = text.replace(/\s+/g, ' ').trim().match(/[^.!?。！？]+[.!?。！？]+|[^.!?。！？]+$/g);
  return (m ?? []).map((s) => s.trim()).filter(Boolean).length;
};

if (pack.version !== 1) fail('version은 1이어야 합니다.');
if (pack.isExample !== true) fail('내장 팩은 isExample: true여야 합니다.');
if (clean(pack.packId).length < 1) fail('packId가 비어 있습니다.');
if (clean(pack.title).length < 1) fail('팩 제목이 비어 있습니다.');
if (!Array.isArray(pack.items)) fail('items가 배열이 아닙니다.');
else {
  if (pack.items.length !== 12) fail(`내장 예시 소식은 12개여야 하는데 ${pack.items.length}개입니다.`);
  const ids = new Set();
  const categoryCount = Object.fromEntries(CATEGORIES.map((c) => [c, 0]));

  pack.items.forEach((item, index) => {
    const label = `items[${index}] (${item?.id ?? '?'})`;
    if (!item || typeof item !== 'object') return fail(`${label}: 객체가 아닙니다.`);
    if (typeof item.id !== 'string' || !/^[A-Za-z0-9._:-]{1,60}$/.test(item.id)) fail(`${label}: id 형식 오류`);
    if (ids.has(item.id)) fail(`${label}: id 중복`);
    ids.add(item.id);
    if (!CATEGORIES.includes(item.category)) fail(`${label}: category 오류`);
    else categoryCount[item.category] += 1;
    if (len(clean(item.title)) < 4 || len(clean(item.title)) > 40) fail(`${label}: 제목은 4~40자`);
    if (!Array.isArray(item.summary) || item.summary.length !== 3) fail(`${label}: 요약은 3줄`);
    else {
      item.summary.forEach((line, i) => {
        const l = len(clean(line));
        if (l < 10 || l > 60) fail(`${label}: 요약 ${i + 1}줄 길이(${l})는 10~60자`);
      });
    }
    const srcLen = len(clean(item.sourceLabel));
    if (srcLen < 1 || srcLen > 30) fail(`${label}: 출처 라벨은 1~30자`);
    if (item.isExample !== true) fail(`${label}: 내장 소식은 isExample: true`);
    if (!item.check || typeof item.check !== 'object') return fail(`${label}: check 없음`);
    const statementLen = len(clean(item.check.statement));
    if (statementLen < 4 || statementLen > 70) fail(`${label}: 확인 문장 길이(${statementLen}) 오류`);
    if (!['fact', 'opinion'].includes(item.check.answer)) fail(`${label}: answer는 fact|opinion`);
    const expLen = len(clean(item.check.explanation));
    if (expLen < 10 || expLen > 180) fail(`${label}: 해설 길이(${expLen})는 10~180자`);
    const sc = sentences(clean(item.check.explanation));
    if (sc < 2 || sc > 3) fail(`${label}: 해설은 2~3문장 (현재 ${sc}문장)`);
  });

  for (const c of CATEGORIES) {
    if (categoryCount[c] < 1) fail(`분야 "${c}" 소식이 없습니다.`);
  }
}

if (errors.length) {
  console.error(`❌ 예시 뉴스 팩 검증 실패 (${errors.length}건)`);
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

const answerCounts = pack.items.reduce(
  (acc, item) => {
    acc[item.check.answer] += 1;
    return acc;
  },
  { fact: 0, opinion: 0 },
);
console.log(
  `✅ 예시 뉴스 팩 ${pack.items.length}개 통과 · 분야 6종 · 사실 ${answerCounts.fact} / 의견 ${answerCounts.opinion}`,
);
