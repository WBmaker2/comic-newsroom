import {
  PROMPT_PERSPECTIVES,
  STORY_SAFETY_REMINDER,
  type PromptPerspective,
} from '../domain/prompt-cards';
import { clearNode, el } from './dom';
import { icon } from './icons';
import { openModal } from './modal';

export function openPromptCardsModal(initialIndex = 0): void {
  let index = ((initialIndex % PROMPT_PERSPECTIVES.length) + PROMPT_PERSPECTIVES.length) % PROMPT_PERSPECTIVES.length;

  const cardHost = el('div', {
    class: 'prompt-card',
    'aria-live': 'polite',
    'data-testid': 'prompt-card',
  });
  const tabButtons: HTMLButtonElement[] = [];

  const renderCard = () => {
    const perspective = PROMPT_PERSPECTIVES[index];
    clearNode(cardHost);
    cardHost.appendChild(
      el('div', { class: 'prompt-card-head' }, [
        el('span', { class: 'prompt-index' }, `관점 ${index + 1} / ${PROMPT_PERSPECTIVES.length}`),
        el('span', { class: 'badge badge--category', dataset: { category: 'culture' } }, perspective.label),
      ]),
    );
    cardHost.appendChild(el('p', { class: 'prompt-tagline' }, perspective.tagline));
    cardHost.appendChild(
      el('blockquote', { class: 'prompt-question' }, [
        el('span', { class: 'quote-mark', 'aria-hidden': 'true' }, '“'),
        el('p', {}, perspective.question),
      ]),
    );
    cardHost.appendChild(
      el('div', { class: 'prompt-helpers' }, [
        el('h3', {}, '이렇게 생각해 보세요'),
        el(
          'ul',
          {},
          perspective.helpers.map((helper) =>
            el('li', {}, [icon('arrowRight', 16), el('span', {}, helper)]),
          ),
        ),
      ]),
    );
    cardHost.appendChild(
      el('p', { class: 'prompt-reminder' }, [icon('shield', 16), el('span', {}, STORY_SAFETY_REMINDER)]),
    );
    cardHost.appendChild(
      el('div', { class: 'prompt-card-actions' }, [
        el(
          'button',
          {
            type: 'button',
            class: 'btn btn--outline',
            on: { click: () => select(index - 1) },
          },
          [icon('arrowLeft', 18), '이전 관점'],
        ),
        el(
          'button',
          {
            type: 'button',
            class: 'btn btn--primary',
            on: { click: () => select(index + 1) },
          },
          ['다음 관점', icon('arrowRight', 18)],
        ),
      ]),
    );

    tabButtons.forEach((btn, i) => {
      btn.setAttribute('aria-pressed', String(i === index));
    });
  };

  const select = (next: number) => {
    index = ((next % PROMPT_PERSPECTIVES.length) + PROMPT_PERSPECTIVES.length) % PROMPT_PERSPECTIVES.length;
    renderCard();
  };

  const tabs = el(
    'div',
    { class: 'prompt-tabs', role: 'group', 'aria-label': '관점 고르기' },
    PROMPT_PERSPECTIVES.map((perspective: PromptPerspective, i) => {
      const btn = el(
        'button',
        {
          type: 'button',
          class: 'prompt-tab',
          'aria-pressed': String(i === index),
          on: { click: () => select(i) },
        },
        [
          el('span', { class: 'prompt-tab-num', 'aria-hidden': 'true' }, String(i + 1)),
          el('span', { class: 'prompt-tab-text' }, [
            el('strong', {}, perspective.label),
            el('small', {}, perspective.tagline),
          ]),
        ],
      ) as HTMLButtonElement;
      tabButtons.push(btn);
      return btn;
    }),
  );

  renderCard();

  const handle = openModal({
    title: '이야기 프롬프트 카드',
    size: 'lg',
    className: 'prompt-modal',
    content: el('div', { class: 'prompt-content' }, [
      el('p', { class: 'modal-lead' }, '같은 소식도 누구의 시선으로 그리느냐에 따라 전혀 다른 만화가 돼요. 관점 하나를 골라 첫 컷을 상상해 보세요.'),
      el('div', { class: 'prompt-layout' }, [tabs, cardHost]),
    ]),
    footer: el(
      'button',
      { type: 'button', class: 'btn btn--primary', on: { click: () => handle.close() } },
      '닫기',
    ),
  });
}
