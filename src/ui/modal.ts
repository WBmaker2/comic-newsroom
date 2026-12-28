import { appendChildren, clearNode, el, isEditableTarget, type Child } from './dom';
import { icon } from './icons';

export type ModalSize = 'sm' | 'md' | 'lg' | 'xl' | 'xxl';

export interface ModalOptions {
  title: string;
  content: Child;
  footer?: Child;
  size?: ModalSize;
  className?: string;
  initialFocus?: () => HTMLElement | null;
  closeOnBackdrop?: boolean;
  onClose?: () => void;
}

export interface ModalHandle {
  close: (result?: unknown) => void;
  overlay: HTMLElement;
  modal: HTMLElement;
  body: HTMLElement;
  footer: HTMLElement;
  setTitle: (title: string) => void;
}

interface ModalEntry {
  handle: ModalHandle;
  previousFocus: HTMLElement | null;
  onClose?: () => void;
  closeOnBackdrop: boolean;
  closed: boolean;
}

const stack: ModalEntry[] = [];
let listening = false;
let titleCounter = 0;

function focusableWithin(container: HTMLElement): HTMLElement[] {
  const selector =
    'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  return Array.from(container.querySelectorAll<HTMLElement>(selector)).filter((el) => {
    if (el.hasAttribute('hidden')) return false;
    if (el.getAttribute('aria-hidden') === 'true') return false;
    const style = window.getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden';
  });
}

function onGlobalKeydown(event: KeyboardEvent): void {
  const top = stack[stack.length - 1];
  if (!top || top.closed) return;

  if (event.key === 'Escape') {
    if (stack.length > 0) {
      event.preventDefault();
      event.stopPropagation();
      top.handle.close(undefined);
    }
    return;
  }

  if (event.key === 'Tab') {
    const focusables = focusableWithin(top.handle.modal);
    if (!focusables.length) {
      event.preventDefault();
      top.handle.modal.focus();
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement as HTMLElement | null;
    if (!active || !top.handle.modal.contains(active)) {
      event.preventDefault();
      first.focus();
      return;
    }
    if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }
}

function ensureListener(): void {
  if (listening) return;
  document.addEventListener('keydown', onGlobalKeydown, true);
  listening = true;
}

export function hasOpenModal(): boolean {
  return stack.length > 0;
}

export function openModal(options: ModalOptions): ModalHandle {
  ensureListener();
  const root = document.getElementById('modal-root') ?? document.body;
  const titleId = `modal-title-${(titleCounter += 1)}`;
  const size = options.size ?? 'md';

  const titleEl = el('h2', { class: 'modal-title', id: titleId }, options.title);
  const closeBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn--ghost btn--icon modal-close',
      'aria-label': '닫기',
      on: { click: () => entry?.handle.close(undefined) },
    },
    icon('close'),
  );
  const body = el('div', { class: 'modal-body' });
  appendChildren(body, [options.content]);
  const footer = el('div', { class: 'modal-footer' });
  if (options.footer !== undefined && options.footer !== null) appendChildren(footer, [options.footer]);

  const modal = el(
    'div',
    {
      class: `modal modal--${size}${options.className ? ` ${options.className}` : ''}`,
      role: 'dialog',
      'aria-modal': 'true',
      'aria-labelledby': titleId,
      tabindex: '-1',
    },
    [
      el('div', { class: 'modal-head' }, [titleEl, closeBtn]),
      body,
      footer,
    ],
  );
  if (!footer.childNodes.length) footer.hidden = true;

  const overlay = el('div', { class: 'modal-backdrop' }, [modal]);
  overlay.addEventListener('mousedown', (event) => {
    if (event.target === overlay && entry?.closeOnBackdrop) {
      entry.handle.close(undefined);
    }
  });

  const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;

  const entry: ModalEntry = {
    handle: {
      close: () => undefined,
      overlay,
      modal,
      body,
      footer,
      setTitle: (title: string) => {
        titleEl.textContent = title;
      },
    },
    previousFocus,
    onClose: options.onClose,
    closeOnBackdrop: options.closeOnBackdrop ?? true,
    closed: false,
  };

  const close = (result?: unknown): void => {
    if (entry.closed) return;
    entry.closed = true;
    const index = stack.indexOf(entry);
    if (index >= 0) stack.splice(index, 1);
    overlay.remove();
    if (stack.length === 0) document.body.classList.remove('modal-open');
    if (previousFocus && previousFocus.isConnected) {
      try {
        previousFocus.focus({ preventScroll: true });
      } catch {
        // 초점 복귀 실패는 무시
      }
    }
    void result;
    options.onClose?.();
  };
  entry.handle.close = close;

  stack.push(entry);
  root.appendChild(overlay);
  document.body.classList.add('modal-open');

  window.setTimeout(() => {
    if (entry.closed) return;
    const target = options.initialFocus?.() ?? null;
    if (target && target.isConnected) {
      target.focus();
      return;
    }
    const focusables = focusableWithin(modal).filter((node) => node !== closeBtn);
    if (focusables.length) focusables[0].focus();
    else modal.focus();
  }, 0);

  return entry.handle;
}

/** 모든 모달을 닫는다(화면 전환 시). onClose 콜백은 실행하지 않는다. */
export function closeAllModals(): void {
  while (stack.length) {
    const entry = stack.pop();
    if (!entry) break;
    entry.closed = true;
    entry.handle.overlay.remove();
  }
  document.body.classList.remove('modal-open');
}

export function closeTopModal(): boolean {
  const top = stack[stack.length - 1];
  if (!top) return false;
  top.handle.close(undefined);
  return true;
}

export interface ConfirmOptions {
  title: string;
  message: Child;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  size?: ModalSize;
}

/** 2차 확인 대화상자. 확인을 누르면 true, 취소·Esc·바깥 클릭이면 false. */
export function openConfirm(options: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    let answered = false;
    const finish = (value: boolean) => {
      if (answered) return;
      answered = true;
      resolve(value);
    };
    const handle = openModal({
      title: options.title,
      size: options.size ?? 'sm',
      content: el('div', { class: 'confirm-message' }, options.message),
      footer: [
        el(
          'button',
          {
            type: 'button',
            class: 'btn btn--outline',
            on: {
              click: () => {
                finish(false);
                handle.close(false);
              },
            },
          },
          options.cancelLabel ?? '취소',
        ),
        el(
          'button',
          {
            type: 'button',
            class: `btn ${options.danger === false ? 'btn--primary' : 'btn--danger'}`,
            'data-testid': 'confirm-ok',
            on: {
              click: () => {
                finish(true);
                handle.close(true);
              },
            },
          },
          options.confirmLabel ?? '확인',
        ),
      ],
      onClose: () => finish(false),
    });
  });
}

export function openMessageDialog(options: {
  title: string;
  message: Child;
  confirmLabel?: string;
  size?: ModalSize;
}): Promise<void> {
  return new Promise((resolve) => {
    const handle = openModal({
      title: options.title,
      size: options.size ?? 'sm',
      content: el('div', { class: 'confirm-message' }, options.message),
      onClose: () => resolve(),
      footer: el(
        'button',
        {
          type: 'button',
          class: 'btn btn--primary',
          on: { click: () => handle.close() },
        },
        options.confirmLabel ?? '확인',
      ),
    });
  });
}

/** 폼 안에서 Enter를 눌렀을 때처럼, 현재 모달을 결과와 함께 닫는다. */
export function closeModalWith(handle: ModalHandle, result: unknown): void {
  handle.close(result);
}

export { clearNode, isEditableTarget };
