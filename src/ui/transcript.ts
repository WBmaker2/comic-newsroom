import type { ComicProject } from '../domain/types';
import { comicSummary, transcriptText } from '../render/comic-svg';
import { projectTranscriptFilename } from '../export/file-names';
import { downloadTextFile } from '../export/download';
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

export interface TranscriptModalOptions {
  descriptive?: boolean;
  onSaveAltText?: (text: string) => void;
}

/** 최종 만화의 설명문(스크린리더용 요약과 전사)을 보고, 고치고, 복사·저장하는 모달. */
export function openTranscriptModal(project: ComicProject, options: TranscriptModalOptions = {}): void {
  const summary = project.altText?.trim() || comicSummary(project);
  const transcript = transcriptText(project);
  let savedAlt = project.altText ?? '';

  const altInput = el('textarea', {
    id: 'alt-text-input',
    class: 'input textarea transcript-alt-input',
    rows: 3,
    maxlength: 500,
    value: savedAlt,
    placeholder: '예: 급식실에 새 채식 메뉴가 생겼다는 소식을 세 명의 친구가 반갑게 이야기하는 만화.',
    'data-testid': 'alt-text-input',
  }) as HTMLTextAreaElement;
  const altCounter = el('span', { class: 'counter', 'aria-hidden': 'true' }, `${Array.from(altInput.value).length}/500`);
  altInput.addEventListener('input', () => {
    altCounter.textContent = `${Array.from(altInput.value).length}/500`;
  });

  const currentExportText = (): string => {
    const custom = altInput.value.trim();
    return `${custom || summary}\n\n${transcript}`;
  };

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
      el('div', { class: 'field transcript-alt-field' }, [
        el('div', { class: 'label-row' }, [
          el('label', { class: 'field-label', for: 'alt-text-input' }, '눈으로 보기 어려운 친구를 위한 설명글 (선택)'),
          altCounter,
        ]),
        altInput,
        el('p', { class: 'helper-text' }, '비워 두면 위의 자동 요약을 써요. 저장하면 미리보기·인쇄물의 만화 설명(스크린리더 읽기)에도 적용돼요.'),
      ]),
      el('pre', { class: 'transcript-text', 'data-testid': 'transcript-text', tabindex: '0' }, transcript),
    ]),
    footer: [
      el(
        'button',
        {
          type: 'button',
          class: 'btn btn--outline',
          'data-testid': 'alt-text-save',
          disabled: !options.onSaveAltText,
          on: {
            click: () => {
              const value = altInput.value.trim();
              savedAlt = value;
              options.onSaveAltText?.(value);
              showToast(value ? '만화 설명글을 저장했어요.' : '자동 요약 설명으로 되돌렸어요.', 'success');
            },
          },
        },
        [icon('check', 18), '설명글 저장'],
      ),
      el(
        'button',
        {
          type: 'button',
          class: 'btn btn--outline',
          'data-testid': 'transcript-download',
          on: {
            click: () => {
              const filename = projectTranscriptFilename(project, { descriptive: options.descriptive !== false });
              downloadTextFile(filename, currentExportText(), 'text/plain');
              showToast(`글 설명을 저장했어요: ${filename}`, 'success');
            },
          },
        },
        [icon('download', 18), '설명 파일 저장'],
      ),
      el(
        'button',
        {
          type: 'button',
          class: 'btn btn--accent',
          'data-testid': 'transcript-copy',
          on: {
            click: async () => {
              const ok = await copyToClipboard(currentExportText());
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
  void savedAlt;
}
