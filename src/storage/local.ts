import type { Settings } from '../domain/types';

export const SETTINGS_KEY = 'comic-newsroom:v1:settings';

export const DEFAULT_SETTINGS: Settings = {
  fontSize: 'normal',
  reducedMotion: false,
  lastProjectId: null,
  highContrast: false,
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
  return { fontSize, reducedMotion, lastProjectId, highContrast };
}

export function loadSettings(storage: Storage | null = defaultStorage()): Settings {
  if (!storage) return { ...DEFAULT_SETTINGS };
  try {
    const raw = storage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return sanitizeSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_SETTINGS };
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
  const fresh = { ...DEFAULT_SETTINGS };
  saveSettings(fresh);
  return fresh;
}
