import type { ComicProject } from '../domain/types';
import { downloadProjectPng } from '../export/png';
import { renderComicSvg } from '../render/comic-svg';
import { el } from './dom';
import { icon } from './icons';
import { openMessageDialog, openModal } from './modal';
import { showToast } from './toast';

export interface PreviewOptions {
  project: ComicProject;
  onPrint: () => void;
}

export function openPreviewModal(options: PreviewOptions): void {
  const { project } = options;
  const svg = renderComicSvg(project, {
    mode: 'final',
    idPrefix: `preview-${Date.now()}`,
  }) as SVGSVGElement;

  const pngBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn--accent',
      'data-testid': 'preview-png',
      on: {
        click: async () => {
          if (pngBtn.disabled) return;
          const original = Array.from(pngBtn.childNodes);
          pngBtn.disabled = true;
          pngBtn.textContent = 'PNG 만드는 중…';
          try {
            const { filename } = await downloadProjectPng(project);
            showToast(`PNG로 저장했어요: ${filename}`, 'success');
          } catch (error) {
            await openMessageDialog({
              title: 'PNG를 저장하지 못했어요',
              message:
                error instanceof Error
                  ? `${error.message} 잠시 후 다시 시도해 주세요.`
                  : '잠시 후 다시 시도해 주세요.',
            });
          } finally {
            pngBtn.disabled = false;
            pngBtn.textContent = '';
            for (const node of original) pngBtn.appendChild(node);
          }
        },
      },
    },
    [icon('image', 18), 'PNG 저장'],
  ) as HTMLButtonElement;

  const printBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn--primary',
      'data-testid': 'preview-print',
      on: { click: () => options.onPrint() },
    },
    [icon('printer', 18), '인쇄 / PDF'],
  );

  const note = project.newsItem.isExample
    ? '만화 아래 출처와 “예시 소식 · 실제 기사가 아닙니다” 배지가 그대로 들어갑니다.'
    : '만화 아래 출처가 그대로 들어갑니다. 인쇄 대화상자에서 A4 세로·여백 없음을 골라 주세요.';

  const handle = openModal({
    title: '미리보기',
    size: 'xl',
    className: 'preview-modal',
    content: el('div', { class: 'preview-content' }, [
      el('div', { class: 'preview-frame', 'data-testid': 'preview-frame' }, [svg]),
      el('p', { class: 'preview-note' }, [icon('info', 16), el('span', {}, note)]),
    ]),
    footer: [
      pngBtn,
      printBtn,
      el(
        'button',
        { type: 'button', class: 'btn btn--outline', 'data-testid': 'preview-close', on: { click: () => handle.close() } },
        '닫기',
      ),
    ],
  });
}
