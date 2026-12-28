import type { ComicProject } from '../domain/types';
import { comicSummary, transcriptText } from '../render/comic-svg';
import { el } from './dom';
import { icon } from './icons';
import { openModal } from './modal';
import { showToast } from './toast';

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // 권한이 없으면 아래 대체 방법을 쓴다.
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.className = 'clipboard-fallback';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    textarea.remove();
    return ok;
  } catch {
    return false;
  }
}

/** 최종 만화의 설명문(스크린리더용 요약과 전사)을 눈으로 보고 복사하는 모달. */
export function openTranscriptModal(project: ComicProject): void {
  const summary = comicSummary(project);
  const transcript = transcriptText(project);
  const copyText = `${summary}\n\n${transcript}`;

  const handle = openModal({
    title: '만화 글로 보기',
    size: 'lg',
    className: 'transcript-modal',
    content: el('div', { class: 'transcript-content' }, [
      el('p', { class: 'modal-lead' }, '눈으로 보기 어려운 친구에게 만화를 소개하거나, 전시할 때 설명글로 붙일 수 있어요. 말풍선과 자막의 글을 그대로 옮겼어요.'),
      el('div', { class: 'transcript-summary' }, [
        el('span', { class: 'badge badge--today' }, '만화 요약'),
        el('p', {}, summary),
      ]),
      el('pre', { class: 'transcript-text', 'data-testid': 'transcript-text', tabindex: '0' }, transcript),
    ]),
    footer: [
      el(
        'button',
        {
          type: 'button',
          class: 'btn btn--accent',
          'data-testid': 'transcript-copy',
          on: {
            click: async () => {
              const ok = await copyToClipboard(copyText);
              if (ok) showToast('만화 설명을 복사했어요.', 'success');
              else showToast('복사하지 못했어요. 글을 길게 눌러 직접 복사해 주세요.', 'error');
            },
          },
        },
        [icon('copy', 18), '설명 복사'],
      ),
      el('button', { type: 'button', class: 'btn btn--outline', on: { click: () => handle.close() } }, '닫기'),
    ],
  });
}
