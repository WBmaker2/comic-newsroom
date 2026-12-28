import { el } from './dom';
import { icon, type IconName } from './icons';

export type ToastTone = 'info' | 'success' | 'error';

let toastSeq = 0;

export function showToast(message: string, tone: ToastTone = 'info', duration = 3400): void {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const id = `toast-${(toastSeq += 1)}`;
  const iconName: IconName = tone === 'success' ? 'checkCircle' : tone === 'error' ? 'alert' : 'info';
  const node = el(
    'div',
    {
      class: `toast toast--${tone}`,
      id,
      role: tone === 'error' ? 'alert' : 'status',
      'aria-live': tone === 'error' ? 'assertive' : 'polite',
    },
    [icon(iconName, 18), el('span', { class: 'toast-text' }, message)],
  );
  root.appendChild(node);
  while (root.children.length > 3) root.firstElementChild?.remove();
  window.setTimeout(() => {
    node.classList.add('toast--leaving');
    window.setTimeout(() => node.remove(), 240);
  }, duration);
}
