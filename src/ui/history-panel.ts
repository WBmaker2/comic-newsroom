import type { EditorStore } from '../app/store';
import { clearNode, el } from './dom';
import { icon } from './icons';
import { openModal } from './modal';
import { showToast } from './toast';

/** 최근 편집 라벨을 보여 주고, 항목을 누르면 그 단계만큼 되돌리는 편집 기록 모달. */
export function openHistoryModal(store: EditorStore): void {
  const body = el('div', { class: 'history-panel' });

  const render = (): void => {
    clearNode(body);
    const entries = store.getHistoryEntries();
    const redoLabels = store.getRedoLabels();

    const current = el('div', { class: 'history-current' }, [
      el('span', { class: 'badge badge--today' }, '현재 상태'),
      el('p', {}, entries.length ? `지금까지 ${entries.length}단계를 되돌릴 수 있어요.` : '아직 되돌릴 편집 기록이 없어요.'),
    ]);
    body.appendChild(current);

    if (entries.length) {
      const list = el('ol', { class: 'history-list', 'aria-label': '되돌리기 기록' });
      entries.forEach((entry) => {
        list.appendChild(
          el('li', { class: 'history-item' }, [
            el('span', { class: 'history-step' }, `되돌리기 ${entry.stepsBack}`),
            el('span', { class: 'history-label' }, entry.label),
            el(
              'button',
              {
                type: 'button',
                class: 'btn btn--outline btn--sm',
                'data-testid': `history-jump-${entry.stepsBack}`,
                on: {
                  click: () => {
                    const ok = store.jumpBack(entry.stepsBack);
                    handle.close();
                    if (ok) showToast(`${entry.stepsBack}단계 전으로 되돌렸어요. (${entry.label})`, 'success');
                  },
                },
              },
              ['여기로', icon('undo', 16)],
            ),
          ]),
        );
      });
      body.appendChild(list);
    } else {
      body.appendChild(
        el('div', { class: 'empty-elements' }, [
          icon('history', 22),
          el('p', {}, '요소를 추가하거나 글을 고치면 여기에 편집 단계가 쌓여요.'),
        ]),
      );
    }

    if (redoLabels.length) {
      body.appendChild(
        el('div', { class: 'history-redo' }, [
          el('h3', {}, `다시 실행 가능 ${redoLabels.length}단계`),
          el(
            'ul',
            { class: 'history-redo-list' },
            redoLabels.map((label) => el('li', {}, [icon('redo', 16), el('span', {}, label)])),
          ),
          el('p', { class: 'helper-text' }, '상단의 다시 실행 버튼이나 Shift+Ctrl/⌘+Z로 하나씩 되살릴 수 있어요.'),
        ]),
      );
    }
  };

  render();

  const handle = openModal({
    title: '편집 기록',
    size: 'md',
    className: 'history-modal',
    content: body,
    footer: el('button', { type: 'button', class: 'btn btn--primary', on: { click: () => handle.close() } }, '닫기'),
  });
}
