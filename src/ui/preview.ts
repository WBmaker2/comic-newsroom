import type { ComicProject } from '../domain/types';
import { downloadProjectPng, downloadProjectSvg, PNG_SIZES, type PngResolution } from '../export/png';
import { projectPrivacyWarning } from '../export/file-names';
import { renderComicSvg } from '../render/comic-svg';
import { openTranscriptModal } from './transcript';
import { el } from './dom';
import { icon } from './icons';
import { openMessageDialog, openModal } from './modal';
import { showToast } from './toast';

export interface PreviewOptions {
  project: ComicProject;
  onPrint: (paper?: 'a4' | 'a3') => void;
  highContrast?: boolean;
  descriptiveFileNames?: boolean;
  rubric?: string[];
  onSaveAltText?: (text: string) => void;
}

const DEFAULT_RUBRIC = [
  '소식의 핵심 사실과 출처가 만화 아래에 남아 있다.',
  '사실·의견·상상을 구분해 표시하고 근거를 적었다.',
  '각 칸이 서로 다른 장면이나 생각을 보여 준다.',
  '말풍선과 자막을 읽으면 이야기가 자연스럽게 이어진다.',
];

function rubricStorageKey(projectId: string): string {
  return `comic-newsroom:v1:rubric:${projectId}`;
}

function loadChecks(projectId: string, count: number): boolean[] {
  try {
    const raw = localStorage.getItem(rubricStorageKey(projectId));
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        return Array.from({ length: count }, (_, i) => parsed[i] === true);
      }
    }
  } catch {
    // 무시
  }
  return Array.from({ length: count }, () => false);
}

function saveChecks(projectId: string, checks: boolean[]): void {
  try {
    localStorage.setItem(rubricStorageKey(projectId), JSON.stringify(checks));
  } catch {
    // 무시
  }
}

export function openPreviewModal(options: PreviewOptions): void {
  const { project } = options;
  const descriptive = options.descriptiveFileNames !== false;
  let resolution: PngResolution = 150;
  let grayscale = false;
  let paper: 'a4' | 'a3' = 'a4';
  const privacyWarning = projectPrivacyWarning(project);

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

  const paperBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn--outline btn--sm preview-paper-btn',
      'aria-pressed': 'false',
      'data-testid': 'preview-paper-a3',
      title: 'A3 용지로 인쇄하기',
      on: {
        click: () => {
          paper = paper === 'a4' ? 'a3' : 'a4';
          paperBtn.setAttribute('aria-pressed', String(paper === 'a3'));
          paperBtn.classList.toggle('is-active', paper === 'a3');
          paperNote.textContent =
            paper === 'a3'
              ? '인쇄 용지: A3 세로 (벽보·게시용). 인쇄 대화상자에서 용지 크기도 A3로 맞춰 주세요.'
              : '인쇄 용지: A4 세로 (기본).';
        },
      },
    },
    [icon('printer', 18), el('span', {}, 'A3 인쇄')],
  ) as HTMLButtonElement;

  const paperNote = el('p', { class: 'helper-text preview-paper-note' }, '인쇄 용지: A4 세로 (기본).');

  const pngBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn--accent',
      'data-testid': 'preview-png',
      disabled: Boolean(privacyWarning),
      on: {
        click: async () => {
          if (pngBtn.disabled) return;
          const original = Array.from(pngBtn.childNodes);
          pngBtn.disabled = true;
          pngBtn.textContent = 'PNG 만드는 중…';
          try {
            const { filename } = await downloadProjectPng(project, { resolution, descriptive });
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
            pngBtn.disabled = Boolean(privacyWarning);
            pngBtn.textContent = '';
            for (const node of original) pngBtn.appendChild(node);
          }
        },
      },
    },
    [icon('image', 18), 'PNG 저장'],
  ) as HTMLButtonElement;

  const svgBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn--outline',
      'data-testid': 'preview-svg',
      disabled: Boolean(privacyWarning),
      on: {
        click: () => {
          try {
            const { filename } = downloadProjectSvg(project, { descriptive });
            showToast(`SVG 벡터 파일로 저장했어요: ${filename}`, 'success');
          } catch {
            showToast('SVG 파일을 저장하지 못했어요.', 'error');
          }
        },
      },
    },
    [icon('download', 18), 'SVG 저장'],
  ) as HTMLButtonElement;

  const printBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn--primary',
      'data-testid': 'preview-print',
      on: { click: () => options.onPrint(paper) },
    },
    [icon('printer', 18), '인쇄 / PDF'],
  );

  const note = project.newsItem.isExample
    ? '만화 아래 출처와 “예시 소식 · 실제 기사가 아닙니다” 배지가 그대로 들어갑니다.'
    : '만화 아래 출처가 그대로 들어갑니다. 인쇄 대화상자에서 A4 세로·여백 없음·용지 크기를 골라 주세요.';

  // ── 내보내기 전 자기 점검 ──────────────────────────────────
  const rubric = options.rubric && options.rubric.length ? options.rubric : DEFAULT_RUBRIC;
  const checks = loadChecks(project.id, rubric.length);
  const checkNote = el('p', { class: 'helper-text self-check-note', 'aria-live': 'polite' });
  const updateCheckNote = () => {
    const done = checks.filter(Boolean).length;
    checkNote.textContent =
      done === checks.length
        ? `모두 ${checks.length}개를 확인했어요. 멋진 만화 신문이 완성됐어요!`
        : `${done}/${checks.length} 확인했어요. 점수나 등급은 매기지 않아요.`;
  };
  const selfCheckList = el(
    'ul',
    { class: 'self-check-list' },
    rubric.map((line, index) => {
      const checkbox = el('input', {
        type: 'checkbox',
        id: `self-check-${index}`,
        checked: checks[index] === true,
        'data-testid': `self-check-${index}`,
        on: {
          change: (event) => {
            checks[index] = (event.currentTarget as HTMLInputElement).checked;
            saveChecks(project.id, checks);
            updateCheckNote();
          },
        },
      }) as HTMLInputElement;
      return el('li', {}, [
        el('label', { class: 'check-row check-row--compact', for: `self-check-${index}` }, [
          checkbox,
          el('span', {}, line),
        ]),
      ]);
    }),
  );
  updateCheckNote();

  const handle = openModal({
    title: '미리보기',
    size: 'xl',
    className: 'preview-modal',
    content: el('div', { class: 'preview-content' }, [
      privacyWarning
        ? el('div', { class: 'notice-bar notice-bar--warning', role: 'alert', 'data-testid': 'privacy-warning' }, [
            icon('alert', 18),
            el('p', {}, privacyWarning),
          ])
        : null,
      el('div', { class: 'preview-toolbar' }, [
        el('div', { class: 'preview-resolution', role: 'group', 'aria-label': 'PNG 해상도' }, [
          el('span', { class: 'field-label' }, 'PNG 해상도'),
          el('div', { class: 'seg preview-res-group' }, resolutionButtons),
        ]),
        el('div', { class: 'preview-secondary-tools' }, [grayscaleBtn, paperBtn]),
      ]),
      resNote,
      paperNote,
      frame,
      el('p', { class: 'preview-note' }, [icon('info', 16), el('span', {}, note)]),
      el('section', { class: 'self-check-section', 'aria-labelledby': 'self-check-heading' }, [
        el('h3', { id: 'self-check-heading' }, [icon('checkCircle', 18), '내보내기 전 자기 점검']),
        selfCheckList,
        checkNote,
      ]),
    ]),
    footer: [
      pngBtn,
      svgBtn,
      printBtn,
      el(
        'button',
        {
          type: 'button',
          class: 'btn btn--outline',
          'data-testid': 'preview-transcript',
          on: {
            click: () =>
              openTranscriptModal(project, {
                descriptive,
                onSaveAltText: options.onSaveAltText,
              }),
          },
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
