export const TAB_LOCK_TTL_MS = 6000;
export const TAB_LOCK_HEARTBEAT_MS = 2000;
const LOCK_PREFIX = 'comic-newsroom:v1:tab-lock:';
const TAB_ID_KEY = 'comic-newsroom:v1:tab-id';

export interface LockStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface LockChannel {
  postMessage(message: unknown): void;
  addEventListener(type: 'message', listener: (event: { data: unknown }) => void): void;
  removeEventListener(type: 'message', listener: (event: { data: unknown }) => void): void;
  close?: () => void;
}

interface LockRecord {
  tabId: string;
  projectId: string;
  ts: number;
}

export type LockMessage =
  | { type: 'claim'; projectId: string; tabId: string }
  | { type: 'heartbeat'; projectId: string; tabId: string }
  | { type: 'release'; projectId: string; tabId: string };

export interface TabLockOptions {
  tabId?: string;
  storage?: LockStorage | null;
  channel?: LockChannel | null;
  now?: () => number;
  ttlMs?: number;
  heartbeatMs?: number;
  autoHeartbeat?: boolean;
  onStolen?: () => void;
}

function defaultStorage(): LockStorage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function defaultSession(): Storage | null {
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage : null;
  } catch {
    return null;
  }
}

function randomTabId(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c && typeof c.randomUUID === 'function') return `tab-${c.randomUUID()}`;
  return `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** 같은 브라우저 탭(새로고침 포함)에서는 같은 ID를 유지한다. */
export function getOrCreateTabId(session: Storage | null = defaultSession()): string {
  if (!session) return randomTabId();
  try {
    const existing = session.getItem(TAB_ID_KEY);
    if (existing) return existing;
    const created = randomTabId();
    session.setItem(TAB_ID_KEY, created);
    return created;
  } catch {
    return randomTabId();
  }
}

export function lockKey(projectId: string): string {
  return `${LOCK_PREFIX}${projectId}`;
}

export function parseLockRecord(raw: string | null): LockRecord | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<LockRecord>;
    if (
      typeof value.tabId !== 'string' ||
      typeof value.projectId !== 'string' ||
      typeof value.ts !== 'number' ||
      !Number.isFinite(value.ts)
    ) {
      return null;
    }
    return { tabId: value.tabId, projectId: value.projectId, ts: value.ts };
  } catch {
    return null;
  }
}

/** 같은 작품을 두 탭에서 편집하지 못하게 막는 탭 잠금. */
export class ProjectTabLock {
  readonly projectId: string;
  readonly tabId: string;
  private readonly storage: LockStorage | null;
  private readonly channel: LockChannel | null;
  private readonly now: () => number;
  private readonly ttlMs: number;
  private readonly heartbeatMs: number;
  private readonly autoHeartbeat: boolean;
  private readonly onStolen?: () => void;
  private timer: ReturnType<typeof setInterval> | null = null;
  private owned = false;
  private released = false;
  private readonly messageListener: (event: { data: unknown }) => void;

  constructor(projectId: string, opts: TabLockOptions = {}) {
    this.projectId = projectId;
    this.tabId = opts.tabId ?? getOrCreateTabId();
    this.storage = opts.storage === undefined ? defaultStorage() : opts.storage;
    this.channel = opts.channel === undefined ? null : opts.channel;
    this.now = opts.now ?? (() => Date.now());
    this.ttlMs = opts.ttlMs ?? TAB_LOCK_TTL_MS;
    this.heartbeatMs = opts.heartbeatMs ?? TAB_LOCK_HEARTBEAT_MS;
    this.autoHeartbeat = opts.autoHeartbeat !== false;
    this.onStolen = opts.onStolen;
    this.messageListener = (event) => this.handleMessage(event.data);
    if (this.channel) this.channel.addEventListener('message', this.messageListener);
  }

  private readRecord(): LockRecord | null {
    if (!this.storage) return null;
    try {
      return parseLockRecord(this.storage.getItem(lockKey(this.projectId)));
    } catch {
      return null;
    }
  }

  private writeOwn(): void {
    if (!this.storage) return;
    const record: LockRecord = { tabId: this.tabId, projectId: this.projectId, ts: this.now() };
    try {
      this.storage.setItem(lockKey(this.projectId), JSON.stringify(record));
    } catch {
      // 저장소를 쓸 수 없으면 잠금 없이 진행한다.
    }
  }

  private isFresh(record: LockRecord): boolean {
    return this.now() - record.ts < this.ttlMs;
  }

  /** 잠금을 얻을 수 있으면 owned, 다른 탭이 쓰고 있으면 blocked. */
  acquire(): 'owned' | 'blocked' {
    this.released = false;
    const existing = this.readRecord();
    if (existing && existing.tabId !== this.tabId && existing.projectId === this.projectId && this.isFresh(existing)) {
      this.owned = false;
      return 'blocked';
    }
    this.becomeOwner(true);
    return 'owned';
  }

  /** 다른 탭이 쓰고 있어도 이 탭이 이어서 편집한다. 다른 탭은 읽기 전용이 된다. */
  steal(): void {
    this.released = false;
    this.becomeOwner(true);
  }

  private becomeOwner(broadcast: boolean): void {
    this.owned = true;
    this.writeOwn();
    if (broadcast) this.post({ type: 'claim', projectId: this.projectId, tabId: this.tabId });
    this.startHeartbeat();
  }

  private startHeartbeat(): void {
    this.stopTimer();
    if (!this.autoHeartbeat) return;
    this.timer = setInterval(() => {
      if (!this.owned || this.released) return;
      const existing = this.readRecord();
      if (existing && existing.tabId !== this.tabId && existing.projectId === this.projectId && this.isFresh(existing)) {
        // 다른 탭이 잠금을 가져갔다.
        this.markStolen();
        return;
      }
      this.writeOwn();
      this.post({ type: 'heartbeat', projectId: this.projectId, tabId: this.tabId });
    }, this.heartbeatMs);
  }

  private stopTimer(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private post(message: LockMessage): void {
    try {
      this.channel?.postMessage(message);
    } catch {
      // 채널이 닫혔으면 무시
    }
  }

  private handleMessage(data: unknown): void {
    if (!data || typeof data !== 'object') return;
    const msg = data as Partial<LockMessage>;
    if (msg.projectId !== this.projectId || typeof msg.tabId !== 'string' || msg.tabId === this.tabId) return;
    if (msg.type === 'claim' && this.owned && !this.released) {
      // 새 탭이 잠금을 가져갔다.
      if (this.storage) {
        const existing = this.readRecord();
        if (!existing || existing.tabId === msg.tabId) this.markStolen();
      } else {
        this.markStolen();
      }
    }
  }

  private markStolen(): void {
    if (!this.owned) return;
    this.owned = false;
    this.stopTimer();
    this.onStolen?.();
  }

  isOwned(): boolean {
    return this.owned && !this.released;
  }

  release(): void {
    if (this.released) return;
    this.released = true;
    this.stopTimer();
    if (this.storage) {
      try {
        const existing = this.readRecord();
        if (existing?.tabId === this.tabId) this.storage.removeItem(lockKey(this.projectId));
      } catch {
        // 무시
      }
    }
    if (this.owned) this.post({ type: 'release', projectId: this.projectId, tabId: this.tabId });
    this.owned = false;
    if (this.channel) {
      this.channel.removeEventListener('message', this.messageListener);
      this.channel.close?.();
    }
  }
}

export function createLockChannel(name = 'comic-newsroom-tab-lock'): LockChannel | null {
  try {
    if (typeof BroadcastChannel === 'undefined') return null;
    return new BroadcastChannel(name) as unknown as LockChannel;
  } catch {
    return null;
  }
}
