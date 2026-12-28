import type {
  BubbleKind,
  ComicElement,
  ComicProject,
  EffectKind,
  FigureFace,
  FigurePose,
  Masthead,
  NewsItem,
  Panel,
  PanelBackground,
  PanelStoryboard,
  PropKind,
  TailDirection,
  TemplateId,
  TruthTag,
} from './types';
import {
  BUBBLE_KINDS,
  EFFECT_ORDER,
  FACE_ORDER,
  POSE_ORDER,
  PROP_ORDER,
  TAIL_ORDER,
} from './labels';
import {
  ValidationError,
  assertNoPersonalInfoFields,
  cleanText,
  codePointLength,
  containsPersonalPattern,
  formatLocalDateLabel,
  sanitizeMultiline,
  newsItemTexts,
  validateNewsItem,
} from './news';
import { isTemplateId, slotsForTemplate } from './templates';
import {
  MAX_ELEMENTS_PER_PANEL,
  MAX_ELEMENTS_TOTAL,
  clampToPanel,
  isValidBackground,
  newId,
  normalizeRotation,
  sortElementsByZ,
} from './elements';
import {
  BUBBLE_FONT_DEFAULT,
  BUBBLE_FONT_MAX,
  BUBBLE_FONT_MIN,
  BUBBLE_MAX_CHARS,
  CAPTION_FONT_DEFAULT,
  CAPTION_FONT_MAX,
  CAPTION_FONT_MIN,
  CAPTION_MAX_CHARS,
  round2,
} from './layout';

export const DEFAULT_PAPER_NAME = '오늘의 만화 신문';
export const PROJECT_LIMITS = {
  title: { min: 1, max: 30 },
  subtitle: { max: 40 },
  paperName: { min: 1, max: 16 },
  authorAlias: { max: 12 },
  projectsMax: 10,
  evidence: { max: 60 },
  altText: { max: 500 },
  rubricLine: { max: 80, maxLines: 6 },
} as const;

const ID_RE = /^[A-Za-z0-9._:-]+$/;

export interface CreateProjectOptions {
  id?: string;
  now?: number;
  dateLabel?: string;
  paperName?: string;
  authorAlias?: string;
  title?: string;
  subtitle?: string;
}

export function createProject(
  news: NewsItem,
  templateId: TemplateId,
  checkSkipped = false,
  opts: CreateProjectOptions = {},
): ComicProject {
  const slots = slotsForTemplate(templateId);
  const now = opts.now ?? Date.now();
  const panels: Panel[] = slots.map(() => ({
    id: newId(),
    background: 'white',
    elements: [],
  }));
  const newsSnapshot = JSON.parse(JSON.stringify(validateNewsItem(news))) as NewsItem;
  const paperName = cleanText(opts.paperName ?? DEFAULT_PAPER_NAME, PROJECT_LIMITS.paperName.max);
  const authorAlias = cleanText(opts.authorAlias ?? '', PROJECT_LIMITS.authorAlias.max);
  const title = cleanText(opts.title ?? newsSnapshot.title, PROJECT_LIMITS.title.max);
  const subtitle = cleanText(opts.subtitle ?? '', PROJECT_LIMITS.subtitle.max);

  return {
    id: opts.id ?? newId(),
    title: title || cleanText(newsSnapshot.title, PROJECT_LIMITS.title.max),
    ...(subtitle ? { subtitle } : {}),
    newsItem: newsSnapshot,
    checkSkipped,
    templateId,
    panels,
    masthead: {
      paperName: paperName || DEFAULT_PAPER_NAME,
      dateLabel: opts.dateLabel ?? formatLocalDateLabel(),
      authorAlias,
    },
    createdAt: now,
    updatedAt: now,
    version: 1,
  };
}

export function findElementInProject(
  project: ComicProject,
  elementId: string,
): { panelIndex: number; panel: Panel; element: ComicElement } | null {
  for (let panelIndex = 0; panelIndex < project.panels.length; panelIndex += 1) {
    const panel = project.panels[panelIndex];
    const element = panel.elements.find((el) => el.id === elementId);
    if (element) return { panelIndex, panel, element };
  }
  return null;
}

export function updateElementInProject(
  project: ComicProject,
  panelId: string,
  elementId: string,
  updater: (el: ComicElement) => ComicElement,
): ComicProject {
  let changed = false;
  const panels = project.panels.map((panel) => {
    if (panel.id !== panelId) return panel;
    let panelChanged = false;
    const elements = panel.elements.map((el) => {
      if (el.id !== elementId) return el;
      const updated = clampToPanel(updater(el));
      if (updated !== el) {
        panelChanged = true;
        changed = true;
      }
      return updated;
    });
    return panelChanged ? { ...panel, elements } : panel;
  });
  return changed ? { ...project, panels } : project;
}

export function cloneProject(project: ComicProject): ComicProject {
  return JSON.parse(JSON.stringify(project)) as ComicProject;
}

export function userProjectTexts(project: ComicProject): string[] {
  const texts: string[] = [
    project.title,
    project.subtitle ?? '',
    project.masthead.paperName,
    project.masthead.authorAlias,
    project.altText ?? '',
  ];
  for (const panel of project.panels) {
    if (panel.evidence) texts.push(panel.evidence);
    if (panel.storyboard) texts.push(...Object.values(panel.storyboard));
    for (const el of panel.elements) {
      if (el.type === 'bubble' || el.type === 'caption') texts.push(el.text);
      if (el.evidence) texts.push(el.evidence);
    }
  }
  return texts;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function invalid(message: string): never {
  throw new ValidationError(`프로젝트 파일이 올바르지 않아요: ${message}`);
}

function readId(raw: unknown, label: string): string {
  if (typeof raw !== 'string') invalid(`${label}가 없어요.`);
  const id = raw.trim();
  if (!id || id.length > 80 || !ID_RE.test(id)) invalid(`${label} 형식이 올바르지 않아요.`);
  return id;
}

function readClean(
  raw: unknown,
  label: string,
  min: number,
  max: number,
  fallback?: string,
): string {
  if (raw === undefined && fallback !== undefined) return fallback;
  if (typeof raw !== 'string') invalid(`${label}은(는) 문자열이어야 해요.`);
  const fullyCleaned = cleanText(raw, 500);
  if (containsPersonalPattern(fullyCleaned)) {
    invalid(`${label}에 연락처나 이메일처럼 개인정보로 보이는 내용이 있어요.`);
  }
  const len = codePointLength(fullyCleaned);
  if (len < min || len > max) {
    invalid(`${label}은(는) ${min}~${max}자여야 해요.`);
  }
  return fullyCleaned;
}

function readElementText(raw: unknown, label: string, max: number): string {
  if (typeof raw !== 'string') invalid(`${label}은(는) 문자열이어야 해요.`);
  if (codePointLength(raw) > max) invalid(`${label}은(는) ${max}자 이하여야 해요.`);
  const cleaned = sanitizeMultiline(raw, max);
  if (codePointLength(cleaned) > max) invalid(`${label}은(는) ${max}자 이하여야 해요.`);
  if (containsPersonalPattern(cleaned)) {
    invalid(`${label}에 연락처나 이메일처럼 개인정보로 보이는 내용이 있어요.`);
  }
  return cleaned;
}

function readFontSize(raw: unknown, fallback: number, min: number, max: number): number {
  if (raw === undefined) return fallback;
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < min || raw > max) {
    invalid(`글자 크기는 ${min}~${max} 사이의 숫자여야 해요.`);
  }
  return round2(raw);
}

function readPanelBackground(raw: unknown): PanelBackground {
  if (!isValidBackground(raw)) invalid('칸 배경 형식이 올바르지 않아요.');
  return typeof raw === 'string' ? raw : { pattern: raw.pattern, base: raw.base };
}

function readEnum<T extends string>(raw: unknown, allowed: readonly T[], label: string): T {
  if (typeof raw !== 'string' || !(allowed as readonly string[]).includes(raw)) {
    invalid(`${label} 값이 올바르지 않아요.`);
  }
  return raw as T;
}

function readOptionalTruthTag(raw: unknown, label: string): TruthTag | undefined {
  if (raw === undefined || raw === null) return undefined;
  return readEnum<TruthTag>(raw, ['fact', 'opinion', 'imagination'], `${label}의 사실·의견·상상 표시`);
}

function readOptionalEvidence(raw: unknown, label: string): string | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== 'string') invalid(`${label}의 근거 메모는 문자열이어야 해요.`);
  const cleaned = cleanText(raw, PROJECT_LIMITS.evidence.max + 1);
  if (codePointLength(cleaned) > PROJECT_LIMITS.evidence.max) {
    invalid(`${label}의 근거 메모는 ${PROJECT_LIMITS.evidence.max}자 이하여야 해요.`);
  }
  if (!cleaned) return undefined;
  if (containsPersonalPattern(cleaned)) {
    invalid(`${label}의 근거 메모에 연락처나 이메일처럼 개인정보로 보이는 내용이 있어요.`);
  }
  return cleaned;
}

function readStoryboard(raw: unknown, label: string): PanelStoryboard | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (!isRecord(raw)) invalid(`${label}의 스토리보드 메모 형식이 올바르지 않아요.`);
  const fields: Array<keyof PanelStoryboard> = ['who', 'where', 'what', 'why'];
  const result: PanelStoryboard = { who: '', where: '', what: '', why: '' };
  let hasAny = false;
  for (const field of fields) {
    const value = raw[field];
    if (value !== undefined && value !== null && typeof value !== 'string') {
      invalid(`${label}의 스토리보드 메모는 문자열이어야 해요.`);
    }
    const cleaned = cleanText(typeof value === 'string' ? value : '', 40);
    if (codePointLength(cleanText(typeof value === 'string' ? value : '', 500)) > 40) {
      invalid(`${label}의 스토리보드 메모는 항목마다 40자 이하여야 해요.`);
    }
    if (containsPersonalPattern(cleaned)) {
      invalid(`${label}의 스토리보드 메모에 연락처나 이메일처럼 개인정보로 보이는 내용이 있어요.`);
    }
    result[field] = cleaned;
    if (cleaned) hasAny = true;
  }
  return hasAny ? result : undefined;
}

function readElement(raw: unknown, label: string): ComicElement {
  if (!isRecord(raw)) invalid(`${label} 형식이 올바르지 않아요.`);
  const id = readId(raw.id, `${label} ID`);
  const type = raw.type;
  if (
    type !== 'figure' &&
    type !== 'bubble' &&
    type !== 'caption' &&
    type !== 'prop' &&
    type !== 'effect'
  ) {
    invalid(`${label}의 종류가 올바르지 않아요.`);
  }

  const nums: Record<'x' | 'y' | 'w' | 'h' | 'rot' | 'z', number> = {
    x: 0,
    y: 0,
    w: 0,
    h: 0,
    rot: 0,
    z: 0,
  };
  for (const key of ['x', 'y', 'w', 'h'] as const) {
    const value = raw[key];
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 100) {
      invalid(`${label}의 ${key.toUpperCase()} 좌표는 0~100 사이여야 해요.`);
    }
    nums[key] = value;
  }
  if (nums.w < 1 || nums.h < 1) invalid(`${label}의 크기가 너무 작아요.`);
  if (nums.x + nums.w > 100.01 || nums.y + nums.h > 100.01) {
    invalid(`${label}가 칸 밖으로 벗어났어요.`);
  }
  if (typeof raw.rot !== 'number' || !Number.isFinite(raw.rot) || raw.rot < -180 || raw.rot > 180) {
    invalid(`${label}의 회전 값은 -180~180 사이여야 해요.`);
  }
  nums.rot = normalizeRotation(raw.rot);
  if (typeof raw.z !== 'number' || !Number.isInteger(raw.z) || raw.z < 0) {
    invalid(`${label}의 순서 값이 올바르지 않아요.`);
  }
  nums.z = raw.z;

  const truthTag = readOptionalTruthTag(raw.truthTag, label);
  const evidence = readOptionalEvidence(raw.evidence, label);
  for (const flag of ['locked', 'hidden'] as const) {
    if (raw[flag] !== undefined && typeof raw[flag] !== 'boolean') {
      invalid(`${label}의 ${flag === 'locked' ? '잠금' : '숨김'} 값이 올바르지 않아요.`);
    }
  }
  const base = {
    id,
    x: nums.x,
    y: nums.y,
    w: nums.w,
    h: nums.h,
    rot: nums.rot,
    z: nums.z,
    ...(raw.flipX === true ? { flipX: true } : {}),
    ...(truthTag ? { truthTag } : {}),
    ...(evidence ? { evidence } : {}),
    ...(raw.locked === true ? { locked: true } : {}),
    ...(raw.hidden === true ? { hidden: true } : {}),
  };

  if (type === 'figure') {
    const pose = readEnum<FigurePose>(raw.pose, POSE_ORDER, `${label}의 포즈`);
    const face = readEnum<FigureFace>(raw.face, FACE_ORDER, `${label}의 표정`);
    return { ...base, type, pose, face };
  }
  if (type === 'bubble') {
    const kind = readEnum<BubbleKind>(raw.kind, BUBBLE_KINDS, `${label}의 말풍선 종류`);
    const tail = readEnum<TailDirection>(raw.tail, TAIL_ORDER, `${label}의 꼬리 방향`);
    const text = readElementText(raw.text, `${label}의 글`, BUBBLE_MAX_CHARS);
    const fontSize = readFontSize(raw.fontSize, BUBBLE_FONT_DEFAULT, BUBBLE_FONT_MIN, BUBBLE_FONT_MAX);
    if (raw.vertical !== undefined && typeof raw.vertical !== 'boolean') {
      invalid(`${label}의 세로쓰기 값이 올바르지 않아요.`);
    }
    if (raw.autoTail !== undefined && typeof raw.autoTail !== 'boolean') {
      invalid(`${label}의 꼬리 자동 맞춤 값이 올바르지 않아요.`);
    }
    return {
      ...base,
      type,
      kind,
      tail,
      text,
      fontSize,
      ...(raw.vertical === true ? { vertical: true } : {}),
      ...(raw.autoTail === true ? { autoTail: true } : {}),
    };
  }
  if (type === 'caption') {
    if (raw.position !== 'top' && raw.position !== 'bottom') {
      invalid(`${label}의 자막 위치가 올바르지 않아요.`);
    }
    const text = readElementText(raw.text, `${label}의 글`, CAPTION_MAX_CHARS);
    const fontSize = readFontSize(raw.fontSize, CAPTION_FONT_DEFAULT, CAPTION_FONT_MIN, CAPTION_FONT_MAX);
    if (raw.vertical !== undefined && typeof raw.vertical !== 'boolean') {
      invalid(`${label}의 세로쓰기 값이 올바르지 않아요.`);
    }
    return {
      ...base,
      type,
      position: raw.position,
      text,
      fontSize,
      ...(raw.vertical === true ? { vertical: true } : {}),
    };
  }
  if (type === 'prop') {
    const kind = readEnum<PropKind>(raw.kind, PROP_ORDER, `${label}의 소품`);
    return { ...base, type, kind };
  }
  const kind = readEnum<EffectKind>(raw.kind, EFFECT_ORDER, `${label}의 효과`);
  return { ...base, type, kind };
}

/** 칸 하나(배경·요소·사실/상상 표시·스토리보드)를 검증한다. 컷 카드 가져오기에서도 쓴다. */
export function validatePanelData(
  rawPanel: unknown,
  panelIndex = 0,
  seenElementIds?: Set<string>,
): Panel {
  if (!isRecord(rawPanel)) invalid(`${panelIndex + 1}번째 칸이 올바르지 않아요.`);
  const panelId = readId(rawPanel.id, `${panelIndex + 1}번째 칸 ID`);
  const background = readPanelBackground(rawPanel.background);
  if (!Array.isArray(rawPanel.elements)) invalid(`${panelIndex + 1}번째 칸의 요소 목록이 없어요.`);
  if (rawPanel.elements.length > MAX_ELEMENTS_PER_PANEL) {
    invalid(`한 칸에는 요소를 ${MAX_ELEMENTS_PER_PANEL}개까지 넣을 수 있어요.`);
  }
  const localIds = new Set<string>();
  const elements = rawPanel.elements.map((rawEl, elIndex) => {
    const element = readElement(rawEl, `${panelIndex + 1}번째 칸 ${elIndex + 1}번째 요소`);
    if (localIds.has(element.id)) invalid(`요소 ID가 중복되었어요: ${element.id}`);
    localIds.add(element.id);
    if (seenElementIds) {
      if (seenElementIds.has(element.id)) invalid(`요소 ID가 중복되었어요: ${element.id}`);
      seenElementIds.add(element.id);
    }
    return element;
  });
  const normalized = sortElementsByZ(elements).map((el, index) => ({ ...el, z: index }));
  const truthTag = readOptionalTruthTag(rawPanel.truthTag, `${panelIndex + 1}번째 칸`);
  const evidence = readOptionalEvidence(rawPanel.evidence, `${panelIndex + 1}번째 칸`);
  const storyboard = readStoryboard(rawPanel.storyboard, `${panelIndex + 1}번째 칸`);
  return {
    id: panelId,
    background,
    elements: normalized,
    ...(truthTag ? { truthTag } : {}),
    ...(evidence ? { evidence } : {}),
    ...(storyboard ? { storyboard } : {}),
  };
}

/** 저장·가져오기용 프로젝트 전체 검증. 하나라도 잘못되면 ValidationError를 던진다. */
export function validateComicProject(raw: unknown): ComicProject {
  if (!isRecord(raw)) invalid('최상위 형식이 객체가 아니에요.');
  if (raw.version !== 1) invalid('버전은 1이어야 해요.');
  const id = readId(raw.id, '프로젝트 ID');
  if (typeof raw.checkSkipped !== 'boolean') invalid('확인 퀴즈 건너뛰기 값이 올바르지 않아요.');
  if (!isTemplateId(raw.templateId)) invalid('템플릿 종류가 올바르지 않아요.');
  const templateId = raw.templateId;

  const title = readClean(raw.title, '작품 제목', PROJECT_LIMITS.title.min, PROJECT_LIMITS.title.max);

  let subtitle: string | undefined;
  if (raw.subtitle !== undefined && raw.subtitle !== null) {
    if (typeof raw.subtitle !== 'string') invalid('부제는 문자열이어야 해요.');
    if (codePointLength(cleanText(raw.subtitle, 41)) > PROJECT_LIMITS.subtitle.max) {
      invalid('부제는 40자 이하여야 해요.');
    }
    const cleanedSubtitle = cleanText(raw.subtitle, PROJECT_LIMITS.subtitle.max);
    if (containsPersonalPattern(cleanedSubtitle)) {
      invalid('부제에 연락처나 이메일처럼 개인정보로 보이는 내용이 있어요.');
    }
    subtitle = cleanedSubtitle || undefined;
  }

  if (!isRecord(raw.masthead)) invalid('머리말 정보가 없어요.');
  const paperName = readClean(
    raw.masthead.paperName,
    '제호',
    PROJECT_LIMITS.paperName.min,
    PROJECT_LIMITS.paperName.max,
  );
  const authorAlias = readClean(
    raw.masthead.authorAlias ?? '',
    '작가 별명',
    0,
    PROJECT_LIMITS.authorAlias.max,
  );
  if (typeof raw.masthead.dateLabel !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw.masthead.dateLabel)) {
    invalid('날짜는 YYYY-MM-DD 형식이어야 해요.');
  }
  const dateLabel = raw.masthead.dateLabel;
  const dateCheck = new Date(`${dateLabel}T00:00:00`);
  if (Number.isNaN(dateCheck.getTime())) invalid('날짜가 올바르지 않아요.');

  let newsItem: NewsItem;
  try {
    newsItem = validateNewsItem(raw.newsItem);
  } catch (error) {
    invalid(error instanceof Error ? error.message : '소식 정보가 올바르지 않아요.');
  }
  assertNoPersonalInfoFields(newsItemTexts(newsItem));

  if (!Array.isArray(raw.panels)) invalid('칸 목록이 없어요.');
  const slots = slotsForTemplate(templateId);
  if (raw.panels.length !== slots.length) {
    invalid(`이 템플릿은 ${slots.length}칸인데 ${raw.panels.length}칸이 들어 있어요.`);
  }

  const panelIds = new Set<string>();
  const elementIds = new Set<string>();
  let totalElements = 0;
  const panels: Panel[] = raw.panels.map((rawPanel, panelIndex) => {
    const panel = validatePanelData(rawPanel, panelIndex, elementIds);
    if (panelIds.has(panel.id)) invalid(`칸 ID가 중복되었어요: ${panel.id}`);
    panelIds.add(panel.id);
    totalElements += panel.elements.length;
    if (totalElements > MAX_ELEMENTS_TOTAL) {
      invalid(`한 만화에는 요소를 모두 ${MAX_ELEMENTS_TOTAL}개까지 넣을 수 있어요.`);
    }
    return panel;
  });

  if (typeof raw.createdAt !== 'number' || !Number.isFinite(raw.createdAt) || raw.createdAt <= 0) {
    invalid('만든 시각이 올바르지 않아요.');
  }
  if (typeof raw.updatedAt !== 'number' || !Number.isFinite(raw.updatedAt) || raw.updatedAt <= 0) {
    invalid('수정한 시각이 올바르지 않아요.');
  }

  const masthead: Masthead = { paperName, dateLabel, authorAlias };

  let altText: string | undefined;
  if (raw.altText !== undefined && raw.altText !== null) {
    if (typeof raw.altText !== 'string') invalid('만화 글 설명은 문자열이어야 해요.');
    const cleanedAlt = sanitizeMultiline(raw.altText, PROJECT_LIMITS.altText.max + 1);
    if (codePointLength(cleanedAlt) > PROJECT_LIMITS.altText.max) {
      invalid(`만화 글 설명은 ${PROJECT_LIMITS.altText.max}자 이하여야 해요.`);
    }
    if (containsPersonalPattern(cleanedAlt)) {
      invalid('만화 글 설명에 연락처나 이메일처럼 개인정보로 보이는 내용이 있어요.');
    }
    altText = cleanedAlt || undefined;
  }

  return {
    id,
    title,
    ...(subtitle ? { subtitle } : {}),
    newsItem,
    checkSkipped: raw.checkSkipped,
    templateId,
    panels,
    masthead,
    ...(altText ? { altText } : {}),
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    version: 1,
  };
}

/** 최근 수정한 작품이 앞에 오도록 정렬한다(원본 배열은 바꾸지 않음). */
export function sortProjectsByUpdatedAt(projects: ComicProject[]): ComicProject[] {
  return [...projects].sort((a, b) => b.updatedAt - a.updatedAt || a.id.localeCompare(b.id));
}

/**
 * 작품이 상한(기본 10개)에 도달했을 때 정리해야 할 가장 오래된 작품을 돌려준다.
 * 아직 여유가 있으면 null.
 */
export function oldestProjectToEvict(
  projects: ComicProject[],
  max = PROJECT_LIMITS.projectsMax,
): ComicProject | null {
  if (projects.length < max) return null;
  const sorted = sortProjectsByUpdatedAt(projects);
  return sorted[sorted.length - 1] ?? null;
}

/**
 * 템플릿을 바꾸면서 기존 칸·요소를 최대한 유지한다.
 * 칸이 줄면 남는 칸의 요소를 마지막 칸 뒤에 모으고(40개 초과 시 오류), 늘면 빈 칸을 추가한다.
 */
export function changeTemplateWithElements(
  project: ComicProject,
  templateId: TemplateId,
): ComicProject {
  if (!isTemplateId(templateId)) {
    throw new ValidationError('프로젝트 파일이 올바르지 않아요: 템플릿 종류가 올바르지 않아요.');
  }
  if (project.templateId === templateId) return project;
  const targetSlots = slotsForTemplate(templateId);
  const targetCount = targetSlots.length;
  const oldCount = project.panels.length;

  if (targetCount >= oldCount) {
    const added: Panel[] = [];
    for (let i = oldCount; i < targetCount; i += 1) {
      added.push({ id: newId(), background: 'white', elements: [] });
    }
    return { ...project, templateId, panels: [...project.panels, ...added] };
  }

  const kept = project.panels.slice(0, targetCount).map((panel) => ({
    ...panel,
    elements: [...panel.elements],
  }));
  const overflow = project.panels.slice(targetCount).flatMap((panel) => panel.elements);
  if (overflow.length) {
    const last = kept[targetCount - 1];
    if (last.elements.length + overflow.length > MAX_ELEMENTS_PER_PANEL) {
      throw new ValidationError(
        `템플릿을 바꾸면 마지막 칸에 요소가 ${MAX_ELEMENTS_PER_PANEL}개를 넘어요. 마지막 칸의 요소를 줄이거나 다른 템플릿을 골라 주세요.`,
      );
    }
    const combined = [...last.elements, ...overflow];
    kept[targetCount - 1] = {
      ...last,
      elements: combined
        .sort((a, b) => a.z - b.z)
        .map((element, index) => clampToPanel({ ...element, z: index })),
    };
  }
  return { ...project, templateId, panels: kept };
}


export { newId };
