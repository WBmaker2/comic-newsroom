import type { Settings } from '../domain/types';
import { isTemplateId } from '../domain/templates';

export const SETTINGS_KEY = 'comic-newsroom:v1:settings';

export const DEFAULT_RUBRIC: string[] = [
  '소식의 핵심 사실과 출처가 만화 아래에 남아 있다.',
  '사실·의견·상상을 구분해 표시하고 근거를 적었다.',
  '각 칸이 서로 다른 장면이나 생각을 보여 준다.',
  '말풍선과 자막을 읽으면 이야기가 자연스럽게 이어진다.',
];

export const DEFAULT_SETTINGS: Settings = {
  fontSize: 'normal',
  reducedMotion: false,
  lastProjectId: null,
  highContrast: false,
  simpleMode: false,
  descriptiveFileNames: true,
  classTitle: '우리 반 만화 신문',
  defaultTemplate: 'four-grid',
  lessonRubric: DEFAULT_RUBRIC,
};

function defaultStorage(): Storage | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

export function sanitizeSettings(raw: unknown): Settings {
  if (typeof raw !== 'object' || raw === null) return { ...DEFAULT_SETTINGS };
  const r = raw as Record<string, unknown>;
  const fontSize =
    r.fontSize === 'large' || r.fontSize === 'xlarge' || r.fontSize === 'normal'
      ? r.fontSize
      : 'normal';
  const reducedMotion = r.reducedMotion === true;
  const highContrast = r.highContrast === true;
  const lastProjectId =
    typeof r.lastProjectId === 'string' && r.lastProjectId.length > 0 && r.lastProjectId.length <= 100
      ? r.lastProjectId
      : null;
  const simpleMode = r.simpleMode === true;
  const descriptiveFileNames = r.descriptiveFileNames !== false;
  const classTitle =
    typeof r.classTitle === 'string' && r.classTitle.trim().length > 0 && r.classTitle.length <= 20
      ? r.classTitle.trim()
      : DEFAULT_SETTINGS.classTitle;
  const defaultTemplate = isTemplateId(r.defaultTemplate) ? r.defaultTemplate : 'four-grid';
  let lessonRubric = [...DEFAULT_RUBRIC];
  if (Array.isArray(r.lessonRubric)) {
    const cleaned = r.lessonRubric
      .filter((line): line is string => typeof line === 'string')
      .map((line) => line.trim().slice(0, 80))
      .filter((line) => line.length >= 2)
      .slice(0, 6);
    if (cleaned.length) lessonRubric = cleaned;
  }
  return {
    fontSize,
    reducedMotion,
    lastProjectId,
    highContrast,
    simpleMode,
    descriptiveFileNames,
    classTitle,
    defaultTemplate,
    lessonRubric,
  };
}

export function loadSettings(storage: Storage | null = defaultStorage()): Settings {
  if (!storage) return { ...DEFAULT_SETTINGS, lessonRubric: [...DEFAULT_RUBRIC] };
  try {
    const raw = storage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS, lessonRubric: [...DEFAULT_RUBRIC] };
    return sanitizeSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_SETTINGS, lessonRubric: [...DEFAULT_RUBRIC] };
  }
}

export function saveSettings(
  settings: Settings,
  storage: Storage | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(SETTINGS_KEY, JSON.stringify(sanitizeSettings(settings)));
  } catch {
    // 저장 공간이 막혀 있으면 설정은 이번 세션에만 적용한다.
  }
}

/** 설정을 문서 데이터 속성에 반영한다. CSS가 글자 크기·모션을 바꾼다. */
export function applySettingsToDocument(settings: Settings, root: HTMLElement | null = null): void {
  const target = root ?? (typeof document !== 'undefined' ? document.documentElement : null);
  if (!target) return;
  target.dataset.fontSize = settings.fontSize;
  target.dataset.motion = settings.reducedMotion ? 'reduce' : 'full';
  target.dataset.contrast = settings.highContrast ? 'high' : 'normal';
}

export function resetSettings(): Settings {
  const fresh = { ...DEFAULT_SETTINGS, lessonRubric: [...DEFAULT_RUBRIC] };
  saveSettings(fresh);
  return fresh;
}
