import { el } from './dom';
import { icon } from './icons';

const FLOW_STEPS = ['소식 읽기', '사실·의견', '템플릿', '만화 그리기'];

/** 확인 퀴즈·템플릿 화면 상단의 뒤로가기와 4단계 표시. */
export function createFlowHeader(currentStep: 1 | 2 | 3 | 4, backHref = '#/home', backLabel = '홈'): HTMLElement {
  const steps = el(
    'ol',
    { class: 'flow-steps', 'aria-label': '만화 신문 만드는 단계' },
    FLOW_STEPS.map((label, index) => {
      const step = index + 1;
      const state = step === currentStep ? 'current' : step < currentStep ? 'done' : 'todo';
      return el(
        'li',
        {
          class: `flow-step flow-step--${state}`,
          'aria-current': step === currentStep ? 'step' : undefined,
        },
        [
          el('span', { class: 'flow-step-dot', 'aria-hidden': 'true' }, [
            state === 'done' ? icon('check', 14) : el('span', {}, String(step)),
          ]),
          el('span', { class: 'flow-step-label' }, label),
        ],
      );
    }),
  );

  return el('header', { class: 'flow-header' }, [
    el('div', { class: 'flow-header-inner' }, [
      el(
        'a',
        { class: 'btn btn--ghost flow-back', href: backHref, 'aria-label': `${backLabel}(으)로 돌아가기` },
        [icon('arrowLeft', 18), el('span', {}, '만화 신문 편집국')],
      ),
      steps,
    ]),
  ]);
}

export function createNotFound(
  title: string,
  message: string,
  primaryLabel = '홈으로 돌아가기',
): HTMLElement {
  return el('main', { class: 'page flow-page' }, [
    el('div', { class: 'not-found-card' }, [
      el('span', { class: 'empty-icon', 'aria-hidden': 'true' }, icon('info', 30)),
      el('h1', {}, title),
      el('p', {}, message),
      el('a', { class: 'btn btn--primary btn--lg', href: '#/home' }, [icon('arrowLeft', 18), primaryLabel]),
    ]),
  ]);
}
