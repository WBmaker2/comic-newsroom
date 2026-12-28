import type { ComicProject } from '../domain/types';
import { downloadProjectPng, PNG_SIZES, type PngResolution } from '../export/png';
import { renderComicSvg } from '../render/comic-svg';
import { openTranscriptModal } from './transcript';
import { el } from './dom';
import { icon } from './icons';
import { openMessageDialog, openModal } from './modal';
import { showToast } from './toast';

export interface PreviewOptions {
  project: ComicProject;
  onPrint: () => void;
  highContrast?: boolean;
}

export function openPreviewModal(options: PreviewOptions): void {
  const { project } = options;
  let resolution: PngResolution = 150;
  let grayscale = false;

  const svg = renderComicSvg(project, {
    mode: 'final',
    idPrefix: `preview-${Date.now()}`,
    highContrast: options.highContrast === true,
  }) as SVGSVGElement;

  const frame = el('div', { class: 'preview-frame', 'data-testid': 'preview-frame' }, [svg]);

  const resolutionButtons = ([150, 300] as PngResolution[]).map((value) => {
    const size = PNG_SIZES[value];
    return el(
      'button',
      {
        type: 'button',
        class: 'seg-btn preview-res-btn',
        'aria-pressed': String(resolution === value),
        'data-testid': `png-res-${value}`,
        on: {
          click: () => {
            resolution = value;
            resolutionButtons.forEach((btn, index) => {
              btn.setAttribute('aria-pressed', String(([150, 300] as PngResolution[])[index] === value));
            });
            resNote.textContent = `PNG 크기: ${size.width}×${size.height} (${value === 300 ? '300dpi에 가까운 고해상도' : '150dpi에 가까운 기본'})`;
          },
        },
      },
      [el('strong', {}, `${value}dpi`), el('small', {}, `${size.width}×${size.height}`)],
    );
  });

  const resNote = el(
    'p',
    { class: 'helper-text preview-res-note' },
    `PNG 크기: ${PNG_SIZES[150].width}×${PNG_SIZES[150].height} (150dpi에 가까운 기본)`,
  );

  const grayscaleBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn--outline btn--sm preview-gray-btn',
      'aria-pressed': 'false',
      'data-testid': 'preview-grayscale',
      on: {
        click: () => {
          grayscale = !grayscale;
          grayscaleBtn.setAttribute('aria-pressed', String(grayscale));
          frame.classList.toggle('is-grayscale', grayscale);
        },
      },
    },
    [icon('eye', 18), el('span', {}, '흑백으로 보기')],
  ) as HTMLButtonElement;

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
            const { filename } = await downloadProjectPng(project, { resolution });
            const size = PNG_SIZES[resolution];
            showToast(`PNG로 저장했어요: ${filename} (${size.width}×${size.height})`, 'success');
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
      el('div', { class: 'preview-toolbar' }, [
        el('div', { class: 'preview-resolution', role: 'group', 'aria-label': 'PNG 해상도' }, [
          el('span', { class: 'field-label' }, 'PNG 해상도'),
          el('div', { class: 'seg preview-res-group' }, resolutionButtons),
        ]),
        grayscaleBtn,
      ]),
      resNote,
      frame,
      el('p', { class: 'preview-note' }, [icon('info', 16), el('span', {}, note)]),
    ]),
    footer: [
      pngBtn,
      printBtn,
      el(
        'button',
        {
          type: 'button',
          class: 'btn btn--outline',
          'data-testid': 'preview-transcript',
          on: { click: () => openTranscriptModal(project) },
        },
        [icon('caption', 18), '글로 보기'],
      ),
      el(
        'button',
        { type: 'button', class: 'btn btn--outline', 'data-testid': 'preview-close', on: { click: () => handle.close() } },
        '닫기',
      ),
    ],
  });
}
