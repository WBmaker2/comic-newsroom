import type { ComicProject } from '../domain/types';
import { renderComicSvg } from '../render/comic-svg';
import { clearNode, el } from './dom';
import { icon } from './icons';

export interface PresentationOptions {
  projects: ComicProject[];
  initialIndex?: number;
  highContrast?: boolean;
  classTitle?: string;
  onClose?: () => void;
}

export const PRESENTATION_SECONDS = 60;

const BASE_QUESTIONS = [
  '이 만화에서 가장 중요한 사실은 무엇인가요?',
  '상상하거나 과장해서 표현한 부분은 어디인가요?',
  '사실과 의견, 추측을 어떻게 구분해 담았나요?',
  '다른 작품과 비교했을 때 새롭게 알게 된 점은 무엇인가요?',
];

const PAIR_QUESTIONS = [
  '같은 사건을 두 작품은 어떤 시선으로 다르게 표현했나요?',
  '제목과 말풍선에서 어떤 단어가 다르게 쓰였나요?',
  '어떤 사람의 이야기가 빠져 있나요?',
];

export function comparisonPrompts(projects: ComicProject[]): string[] {
  const pairIds = projects.map((project) => project.newsItem.pairId).filter(Boolean);
  const hasSharedPair = pairIds.some((id, index) => pairIds.indexOf(id) !== index);
  return hasSharedPair ? [...PAIR_QUESTIONS, BASE_QUESTIONS[3]] : BASE_QUESTIONS;
}

function formatClock(total: number): string {
  const safe = Math.max(0, Math.min(PRESENTATION_SECONDS, Math.round(total)));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * 발표·전시 모드: 작품을 전체 화면으로 한 장씩 보여 주고 1분 타이머와 비교 질문을 제공한다.
 * 순위·좋아요·점수는 기록하지 않는다.
 */
export function openPresentationOverlay(options: PresentationOptions): { close: () => void } {
  const { projects } = options;
  if (!projects.length) return { close: () => undefined };
  let index = Math.max(0, Math.min(projects.length - 1, options.initialIndex ?? 0));
  let remaining = PRESENTATION_SECONDS;
  let running = false;
  let timerId: ReturnType<typeof setInterval> | null = null;

  const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  clearNode;
  const timerText = el('span', { class: 'presentation-timer-text', 'data-testid': 'presentation-timer', 'aria-live': 'off' }, formatClock(remaining));
  const timerNote = el('span', { class: 'presentation-timer-note', 'aria-live': 'polite' }, '1분 타이머');
  const counter = el('span', { class: 'presentation-counter', 'data-testid': 'presentation-counter' }, `${index + 1} / ${projects.length}`);
  const canvas = el('div', { class: 'presentation-canvas', 'data-testid': 'presentation-canvas' });
  const caption = el('div', { class: 'presentation-caption' });
  const questionsList = el('ol', { class: 'presentation-questions' });
  const pairBadgeHost = el('div', { class: 'presentation-pair-badge' });

  const stopTimer = () => {
    if (timerId !== null) {
      clearInterval(timerId);
      timerId = null;
    }
    running = false;
  };

  const updateTimerUi = () => {
    timerText.textContent = formatClock(remaining);
    timerNote.textContent = running ? '진행 중' : remaining <= 0 ? '시간 종료' : '1분 타이머';
    timerToggle.setAttribute('aria-label', running ? '타이머 멈춤' : '타이머 시작');
    timerToggle.title = running ? '타이머 멈춤' : '타이머 시작';
    clearNode(timerToggle);
    timerToggle.appendChild(icon(running ? 'pause' : 'play', 20));
  };

  const tick = () => {
    if (remaining <= 0) {
      stopTimer();
      updateTimerUi();
      return;
    }
    remaining -= 1;
    updateTimerUi();
  };

  const resetTimer = () => {
    stopTimer();
    remaining = PRESENTATION_SECONDS;
    updateTimerUi();
  };

  const timerToggle = el(
    'button',
    {
      type: 'button',
      class: 'btn btn--accent btn--icon presentation-timer-toggle',
      'data-testid': 'presentation-timer-toggle',
      on: {
        click: () => {
          if (running) {
            stopTimer();
            updateTimerUi();
            return;
          }
          if (remaining <= 0) remaining = PRESENTATION_SECONDS;
          running = true;
          timerId = setInterval(tick, 1000);
          updateTimerUi();
        },
      },
    },
    icon('play', 20),
  ) as HTMLButtonElement;

  const timerReset = el(
    'button',
    {
      type: 'button',
      class: 'btn btn--outline btn--sm presentation-timer-reset',
      'data-testid': 'presentation-timer-reset',
      on: { click: resetTimer },
    },
    '초기화',
  );

  const prevBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn--outline',
      'data-testid': 'presentation-prev',
      on: { click: () => show(index - 1) },
    },
    [icon('arrowLeft', 18), '이전'],
  ) as HTMLButtonElement;
  const nextBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn--accent',
      'data-testid': 'presentation-next',
      on: { click: () => show(index + 1) },
    },
    ['다음', icon('arrowRight', 18)],
  ) as HTMLButtonElement;

  const overlay = el('div', {
    class: 'presentation-overlay',
    role: 'dialog',
    'aria-modal': 'true',
    'aria-label': '발표·전시 모드',
    'data-testid': 'presentation-overlay',
    tabindex: '-1',
  });

  const closeBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn--outline btn--sm',
      'data-testid': 'presentation-close',
      on: { click: () => close() },
    },
    [icon('close', 18), '발표 모드 닫기'],
  );

  function show(nextIndex: number): void {
    if (!projects.length) return;
    index = (nextIndex + projects.length) % projects.length;
    const project = projects[index];
    counter.textContent = `${index + 1} / ${projects.length}`;
    prevBtn.disabled = projects.length < 2;
    nextBtn.disabled = projects.length < 2;

    clearNode(canvas);
    canvas.appendChild(
      renderComicSvg(project, {
        mode: 'final',
        idPrefix: `presentation-${index}`,
        highContrast: options.highContrast === true,
      }) as SVGSVGElement,
    );
    clearNode(caption);
    caption.append(
      el('strong', { class: 'presentation-work-title' }, project.title),
      el('span', { class: 'presentation-work-meta' }, [
        project.newsItem.isExample ? '예시 소식 · 실제 기사가 아닙니다' : `출처: ${project.newsItem.sourceLabel}`,
        project.masthead.authorAlias ? ` · 별명 ${project.masthead.authorAlias}` : '',
      ].join('')),
    );
    clearNode(pairBadgeHost);
    const pairPeers = projects.filter(
      (other) => other.newsItem.pairId && other.newsItem.pairId === project.newsItem.pairId && other.id !== project.id,
    );
    if (pairPeers.length) {
      pairBadgeHost.appendChild(
        el('span', { class: 'badge badge--pair' }, [
          '같은 사건 두 시선 · ',
          project.newsItem.perspectiveLabel ?? '이 작품의 시선',
        ]),
      );
    }
    resetTimer();
  }

  const close = () => {
    stopTimer();
    document.removeEventListener('keydown', onKeydown, true);
    overlay.remove();
    document.body.classList.remove('presentation-open');
    if (document.fullscreenElement === overlay) {
      void document.exitFullscreen?.().catch(() => undefined);
    }
    previousFocus?.focus?.();
    options.onClose?.();
  };

  const onKeydown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === 'ArrowRight' || event.key === 'PageDown') {
      event.preventDefault();
      show(index + 1);
    } else if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
      event.preventDefault();
      show(index - 1);
    }
  };

  overlay.append(
    el('header', { class: 'presentation-head' }, [
      el('div', { class: 'presentation-head-title' }, [
        el('span', { class: 'eyebrow' }, '발표·전시 모드'),
        el('strong', {}, options.classTitle || '우리 반 만화 신문'),
      ]),
      el('div', { class: 'presentation-tools' }, [
        counter,
        el('div', { class: 'presentation-timer', role: 'group', 'aria-label': '발표 타이머' }, [
          timerText,
          timerNote,
          timerToggle,
          timerReset,
        ]),
        closeBtn,
      ]),
    ]),
    el('div', { class: 'presentation-body' }, [
      el('section', { class: 'presentation-stage' }, [
        canvas,
        caption,
        el('div', { class: 'presentation-nav' }, [prevBtn, nextBtn]),
      ]),
      el('aside', { class: 'presentation-side' }, [
        pairBadgeHost,
        el('h2', {}, [icon('bubble', 18), '함께 나누는 질문']),
        questionsList,
        el('p', { class: 'helper-text' }, '질문을 누르면 펼쳐요. 타이머는 점수나 순위를 매기지 않아요.'),
      ]),
    ]),
  );
  const questions = comparisonPrompts(projects);
  questionsList.append(
    ...questions.map((question) =>
      el('li', {}, [
        el('button', { type: 'button', class: 'presentation-question', on: { click: (e) => {
          const btn = e.currentTarget as HTMLButtonElement;
          btn.classList.toggle('is-open');
        } } }, question),
      ]),
    ),
  );

  document.body.appendChild(overlay);
  document.body.classList.add('presentation-open');
  document.addEventListener('keydown', onKeydown, true);
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) close();
  });
  show(index);
  updateTimerUi();
  closeBtn.focus();
  try {
    void overlay.requestFullscreen?.().catch(() => undefined);
  } catch {
    // 전체 화면을 지원하지 않으면 고정 오버레이로 보여 준다.
  }
  return { close };
}
