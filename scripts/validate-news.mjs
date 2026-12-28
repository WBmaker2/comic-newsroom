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
const ANSWERS = ['fact', 'opinion', 'inference'];
const GRADES = ['lower', 'upper'];
const PERSONAL = /@|01[0-9]-?\d{3,4}-?\d{4}|\d{6}-?[1-4]\d{6}/;
const checkText = (value) => typeof value === 'string' && !PERSONAL.test(value);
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
const pairs = new Map();
if (!Array.isArray(pack.items)) fail('items가 배열이 아닙니다.');
else {
  if (pack.items.length !== 14) fail(`내장 예시 소식은 14개여야 하는데 ${pack.items.length}개입니다.`);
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
    const validateCheck = (check, checkLabel) => {
      if (!check || typeof check !== 'object') return fail(`${checkLabel}: 확인 문항 없음`);
      const statementLen = len(clean(check.statement));
      if (statementLen < 4 || statementLen > 70) fail(`${checkLabel}: 확인 문장 길이(${statementLen}) 오류`);
      if (!ANSWERS.includes(check.answer)) fail(`${checkLabel}: answer는 fact|opinion|inference`);
      if (!checkText(check.statement) || !checkText(check.explanation)) fail(`${checkLabel}: 개인정보 패턴 의심`);
      const expLen = len(clean(check.explanation));
      if (expLen < 10 || expLen > 180) fail(`${checkLabel}: 해설 길이(${expLen})는 10~180자`);
      const sc = sentences(clean(check.explanation));
      if (sc < 2 || sc > 3) fail(`${checkLabel}: 해설은 2~3문장 (현재 ${sc}문장)`);
    };
    validateCheck(item.check, label);
    if (!Array.isArray(item.extraChecks) || item.extraChecks.length < 1 || item.extraChecks.length > 2) {
      fail(`${label}: 추가 확인 문항은 1~2개여야 함`);
    } else {
      item.extraChecks.forEach((extra, i) => validateCheck(extra, `${label} 추가 문항 ${i + 1}`));
    }
    if (!GRADES.includes(item.gradeBand)) fail(`${label}: gradeBand는 lower|upper`);
    if (item.glossary !== undefined && (!Array.isArray(item.glossary) || item.glossary.length > 6)) {
      fail(`${label}: glossary는 최대 6개`);
    }
    if (Array.isArray(item.glossary)) {
      item.glossary.forEach((g, i) => {
        if (!g || typeof g !== 'object') return fail(`${label}: 낱말 풀이 ${i + 1} 형식 오류`);
        const t = len(clean(g.term));
        const m = len(clean(g.meaning));
        if (t < 1 || t > 20) fail(`${label}: 낱말 ${i + 1} 길이 오류`);
        if (m < 4 || m > 60) fail(`${label}: 낱말 풀이 ${i + 1} 길이 오류`);
        if (!checkText(g.term) || !checkText(g.meaning)) fail(`${label}: 낱말 풀이 개인정보 의심`);
      });
    }
    if (item.pairId !== undefined) {
      if (typeof item.pairId !== 'string' || !/^[A-Za-z0-9._:-]{1,60}$/.test(item.pairId)) fail(`${label}: pairId 형식 오류`);
      const p = len(clean(item.perspectiveLabel));
      if (p < 1 || p > 24) fail(`${label}: 짝 기사에는 시선 이름(1~24자)이 필요`);
      if (!pairs.has(item.pairId)) pairs.set(item.pairId, []);
      pairs.get(item.pairId).push(item.id);
    }
  });

  for (const [pairId, members] of pairs) {
    if (members.length !== 2) fail(`짝 기사 "${pairId}"는 정확히 2개여야 하는데 ${members.length}개임`);
  }
  if (pairs.size < 2) fail('같은 사건 두 시선 짝 기사가 2쌍 이상 필요합니다.');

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
    for (const check of [item.check, ...(item.extraChecks ?? [])]) acc[check.answer] += 1;
    return acc;
  },
  { fact: 0, opinion: 0, inference: 0 },
);
for (const answer of ANSWERS) {
  if (answerCounts[answer] < 1) fail(`정답 "${answer}" 유형이 하나도 없습니다.`);
}
if (errors.length) {
  console.error(`❌ 예시 뉴스 팩 검증 실패 (${errors.length}건)`);
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}
const extraCount = pack.items.reduce((sum, item) => sum + (item.extraChecks?.length ?? 0), 0);
console.log(
  `✅ 예시 뉴스 팩 ${pack.items.length}개 통과 · 분야 6종 · 확인 문항 ${pack.items.length + extraCount}개 · 사실 ${answerCounts.fact} / 의견 ${answerCounts.opinion} / 추측 ${answerCounts.inference} · 짝 기사 ${pairs.size}쌍`,
);
