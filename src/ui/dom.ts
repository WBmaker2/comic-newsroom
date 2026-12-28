export type Child = Node | string | number | null | undefined | false | Child[];

export type EventMap = Record<string, EventListenerOrEventListenerObject>;

export interface ElementAttrs {
  class?: string;
  className?: string;
  text?: string;
  on?: EventMap;
  dataset?: Record<string, string>;
  [key: string]: unknown;
}

export function appendChildren(parent: Node, children: Child[]): void {
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    if (Array.isArray(child)) {
      appendChildren(parent, child);
    } else if (child instanceof Node) {
      parent.appendChild(child);
    } else {
      parent.appendChild(document.createTextNode(String(child)));
    }
  }
}

/** 안전한 DOM 생성 도구. 문자열은 항상 텍스트 노드로 들어간다. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: ElementAttrs = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === 'on') {
      const handlers = value as EventMap | undefined;
      if (handlers) {
        for (const [eventName, handler] of Object.entries(handlers)) {
          node.addEventListener(eventName, handler);
        }
      }
      continue;
    }
    if (key === 'dataset') {
      const data = value as Record<string, string> | undefined;
      if (data) {
        for (const [dataKey, dataValue] of Object.entries(data)) node.dataset[dataKey] = dataValue;
      }
      continue;
    }
    if (key === 'text') {
      if (value !== null && value !== undefined) node.textContent = String(value);
      continue;
    }
    if (key === 'class' || key === 'className') {
      if (value) node.setAttribute('class', String(value));
      continue;
    }
    if (
      (key === 'value' || key === 'checked' || key === 'disabled' || key === 'selected' || key === 'indeterminate') &&
      key in node
    ) {
      const record = node as unknown as Record<string, unknown>;
      if (key === 'value') record[key] = value === null || value === undefined ? '' : String(value);
      else record[key] = Boolean(value);
      if (key === 'disabled' && value) node.setAttribute('disabled', '');
      continue;
    }
    if (key === 'hidden') {
      (node as HTMLElement).hidden = Boolean(value);
      continue;
    }
    if (value === false || value === null || value === undefined) continue;
    if (value === true) {
      node.setAttribute(key, '');
    } else {
      node.setAttribute(key, String(value));
    }
  }
  appendChildren(node, children);
  return node;
}

export function clearNode(node: Element): void {
  while (node.firstChild) node.removeChild(node.firstChild);
}

export function replaceChildren(parent: Element, ...children: Child[]): void {
  clearNode(parent);
  appendChildren(parent, children);
}

export function formatUpdatedAt(timestamp: number, now = Date.now()): string {
  const diff = now - timestamp;
  if (diff >= 0 && diff < 60_000) return '방금 전';
  if (diff >= 0 && diff < 3_600_000) return `${Math.floor(diff / 60_000)}분 전`;
  const date = new Date(timestamp);
  const today = new Date(now);
  const sameDay =
    date.getFullYear() === today.getFullYear() &&
    date.getMonth() === today.getMonth() &&
    date.getDate() === today.getDate();
  const time = new Intl.DateTimeFormat('ko-KR', { hour: 'numeric', minute: '2-digit' }).format(date);
  if (sameDay) return `오늘 ${time}`;
  return new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(date);
}

export function formatTime(timestamp: number): string {
  return new Intl.DateTimeFormat('ko-KR', { hour: 'numeric', minute: '2-digit' }).format(new Date(timestamp));
}

/** 화면 낭독기용 전역 알림 영역에 메시지를 보낸다. */
export function announce(message: string): void {
  const region = document.getElementById('sr-announcer');
  if (!region) return;
  region.textContent = '';
  window.setTimeout(() => {
    region.textContent = message;
  }, 30);
}

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target.closest('input, textarea, select, [contenteditable="true"]')) return true;
  return false;
}
