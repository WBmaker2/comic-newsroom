import type { Settings } from '../domain/types';

export interface AppContext {
  getSettings(): Settings;
  updateSettings(patch: Partial<Settings>): void;
  /** 현재 화면을 정리하고 다시 그린다. */
  refreshView(): void;
  /** 인쇄 직전에 현재 화면의 인쇄 영역을 채우는 함수. null이면 해제. */
  setPrintProvider(provider: (() => void) | null): void;
}

export interface MountedView {
  cleanup?: () => void | Promise<void>;
}
