export const LAST_BACKUP_KEY = 'comic-newsroom:v1:last-backup-at';
export const BACKUP_REMIND_DAYS = 14;
export const NEVER_BACKED_UP_REMIND_DAYS = 3;
export const STORAGE_LOW_RATIO = 0.8;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface StorageEstimateInfo {
  supported: boolean;
  usage: number;
  quota: number;
  ratio: number;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0B';
  if (bytes < 1024) return `${Math.round(bytes)}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)}GB`;
}

export function isStorageLow(usage: number, quota: number, ratio = STORAGE_LOW_RATIO): boolean {
  if (!Number.isFinite(usage) || !Number.isFinite(quota) || quota <= 0) return false;
  return usage / quota >= ratio;
}

export async function getStorageEstimate(): Promise<StorageEstimateInfo> {
  try {
    const storage = typeof navigator !== 'undefined' ? navigator.storage : undefined;
    if (!storage || typeof storage.estimate !== 'function') {
      return { supported: false, usage: 0, quota: 0, ratio: 0 };
    }
    const estimate = await storage.estimate();
    const usage = estimate.usage ?? 0;
    const quota = estimate.quota ?? 0;
    return {
      supported: true,
      usage,
      quota,
      ratio: quota > 0 ? usage / quota : 0,
    };
  } catch {
    return { supported: false, usage: 0, quota: 0, ratio: 0 };
  }
}

export type PersistStatus = 'granted' | 'denied' | 'unsupported';

export async function requestPersistentStorage(): Promise<PersistStatus> {
  try {
    const storage = typeof navigator !== 'undefined' ? navigator.storage : undefined;
    if (!storage || typeof storage.persist !== 'function') return 'unsupported';
    if (typeof storage.persisted === 'function' && (await storage.persisted())) return 'granted';
    const ok = await storage.persist();
    return ok ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}

export async function getPersistStatus(): Promise<'granted' | 'not-granted' | 'unsupported'> {
  try {
    const storage = typeof navigator !== 'undefined' ? navigator.storage : undefined;
    if (!storage || typeof storage.persisted !== 'function') return 'unsupported';
    return (await storage.persisted()) ? 'granted' : 'not-granted';
  } catch {
    return 'unsupported';
  }
}

function defaultStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function getLastBackupAt(storage: Storage | null = defaultStorage()): number | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(LAST_BACKUP_KEY);
    if (!raw) return null;
    const value = Number(raw);
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

export function markBackupDone(now = Date.now(), storage: Storage | null = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(LAST_BACKUP_KEY, String(now));
  } catch {
    // 저장 공간이 막혀 있으면 이번에는 기록하지 못한다.
  }
}

/** 백업 알림이 필요한지 판단한다. 작품이 없으면 알리지 않는다. */
export function shouldRemindBackup(input: {
  projectCount: number;
  oldestProjectCreatedAt: number | null;
  lastBackupAt: number | null;
  usageRatio: number;
  now?: number;
}): boolean {
  const now = input.now ?? Date.now();
  if (input.usageRatio >= STORAGE_LOW_RATIO) return true;
  if (input.projectCount <= 0) return false;
  if (input.lastBackupAt === null) {
    if (input.oldestProjectCreatedAt === null) return false;
    return now - input.oldestProjectCreatedAt >= NEVER_BACKED_UP_REMIND_DAYS * DAY_MS;
  }
  return now - input.lastBackupAt >= BACKUP_REMIND_DAYS * DAY_MS;
}
