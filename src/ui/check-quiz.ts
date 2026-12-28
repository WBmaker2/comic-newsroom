import type { AppContext, MountedView } from '../app/context';
import type { CheckAnswer, NewsItem } from '../domain/types';
import { findNewsItem } from '../app/data';
import { CHECK_ANSWER_LABELS } from '../domain/labels';
import { categoryBadge, exampleBadge, sourceLine, summaryList } from './news-card';
import { createFlowHeader, createNotFound } from './flow-chrome';
import { clearNode, el } from './dom';
import { icon } from './icons';

function choiceButton(
  value: CheckAnswer,
  label: string,
  hint: string,
  iconName: 'checkCircle' | 'bubble',
): HTMLButtonElement {
  return el(
    'button',
    {
      type: 'button',
      class: 'choice-btn',
      'aria-pressed': 'false',
      dataset: { answer: value, testid: `choice-${value}` },
    },
    [
      el('span', { class: 'choice-icon', 'aria-hidden': 'true' }, icon(iconName, 26)),
      el('span', { class: 'choice-text' }, [
        el('strong', {}, label),
        el('small', {}, hint),
      ]),
    ],
  ) as HTMLButtonElement;
}

function buildQuizView(item: NewsItem): {
  header: HTMLElement;
  main: HTMLElement;
  afterMount: (root: HTMLElement) => void;
} {
  const encodedId = encodeURIComponent(item.id);
  const header = createFlowHeader(2);

  const sourcePanel = el('aside', { class: 'source-panel', 'aria-label': '읽는 소식' }, [
    el('p', { class: 'eyebrow' }, '읽는 소식'),
    el('div', { class: 'source-badges' }, [categoryBadge(item.category), exampleBadge(item.isExample)]),
    el('h2', { class: 'source-title' }, item.title),
    summaryList(item),
    sourceLine(item),
    el('a', { class: 'text-link source-back', href: '#/home' }, [icon('arrowLeft', 16), '다른 소식 보기']),
  ]);

  const feedback = el('div', {
    class: 'quiz-feedback',
    'aria-live': 'polite',
    'data-testid': 'quiz-feedback',
    hidden: true,
  });

  const factBtn = choiceButton('fact', '사실', '확인할 수 있는 일·수치·날짜', 'checkCircle');
  const opinionBtn = choiceButton('opinion', '의견', '가치 판단·느낌·전망', 'bubble');
  const options = el('div', { class: 'choice-grid', role: 'group', 'aria-label': '사실 또는 의견 고르기' }, [factBtn, opinionBtn]);

  const quizCard = el('section', { class: 'quiz-card', 'aria-labelledby': 'quiz-heading' }, [
    el('p', { class: 'eyebrow' }, '확인 퀴즈 · 1문항'),
    el('h1', { class: 'quiz-title', id: 'quiz-heading' }, '사실일까, 의견일까?'),
    el('p', { class: 'quiz-lead' }, '누구나 확인할 수 있는 내용은 사실, 사람마다 다르게 느끼거나 평가하는 내용은 의견이에요. 점수는 매기지 않으니 편하게 골라 보세요.'),
    el('blockquote', { class: 'quiz-statement', 'data-testid': 'quiz-statement' }, [
      el('span', { class: 'quote-mark', 'aria-hidden': 'true' }, '“'),
      el('p', {}, item.check.statement),
    ]),
    options,
    feedback,
    el('div', { class: 'quiz-skip' }, [
      el(
        'a',
        {
          class: 'btn btn--outline',
          href: `#/template/${encodedId}?skipped=1`,
          'data-testid': 'skip-quiz',
        },
        [icon('arrowRight', 18), '건너뛰고 만화 그리기'],
      ),
      el('p', { class: 'helper-text' }, '건너뛰어도 만화 아래 출처와 예시 소식 배지는 그대로 남아요.'),
    ]),
  ]);

  const main = el('main', { class: 'page flow-page', id: 'main-content' }, [
    el('div', { class: 'quiz-layout' }, [sourcePanel, quizCard]),
  ]);

  const afterMount = (root: HTMLElement) => {
    const buttons: Array<[CheckAnswer, HTMLButtonElement]> = [
      ['fact', factBtn],
      ['opinion', opinionBtn],
    ];
    let answered: CheckAnswer | null = null;

    const reset = () => {
      answered = null;
      for (const [, btn] of buttons) {
        btn.disabled = false;
        btn.classList.remove('is-selected');
        btn.setAttribute('aria-pressed', 'false');
      }
      feedback.hidden = true;
      while (feedback.firstChild) feedback.removeChild(feedback.firstChild);
      factBtn.focus();
    };

    const answer = (choice: CheckAnswer) => {
      if (answered) return;
      answered = choice;
      const correct = choice === item.check.answer;
      for (const [value, btn] of buttons) {
        btn.disabled = true;
        const selected = value === choice;
        btn.classList.toggle('is-selected', selected);
        btn.setAttribute('aria-pressed', String(selected));
      }

      while (feedback.firstChild) feedback.removeChild(feedback.firstChild);
      feedback.className = `quiz-feedback ${correct ? 'quiz-feedback--correct' : 'quiz-feedback--rethink'}`;
      const heading = el(
        'h2',
        { class: 'feedback-heading', tabindex: '-1', 'data-testid': 'feedback-heading' },
        [
          correct ? icon('checkCircle', 24) : icon('refresh', 24),
          el('span', {}, correct ? '정답이에요!' : '한 번 더 생각해 볼까요?'),
        ],
      );
      const answerLabel = CHECK_ANSWER_LABELS[item.check.answer];
      feedback.appendChild(heading);
      feedback.appendChild(
        el('p', { class: 'feedback-answer' }, [
          correct ? '이 문장은 ' : `고른 답은 ${CHECK_ANSWER_LABELS[choice]}이지만, 이 문장은 `,
          el('strong', {}, answerLabel),
          correct ? '이에요.' : '이에요.',
        ]),
      );
      feedback.appendChild(
        el('p', { class: 'feedback-explanation', 'data-testid': 'feedback-explanation' }, item.check.explanation),
      );
      feedback.appendChild(
        el('div', { class: 'feedback-actions' }, [
          el(
            'button',
            {
              type: 'button',
              class: 'btn btn--outline',
              'data-testid': 'quiz-retry',
              on: { click: reset },
            },
            [icon('refresh', 18), '다시 생각해 보기'],
          ),
          el(
            'a',
            {
              class: 'btn btn--accent btn-pulse',
              href: `#/template/${encodedId}`,
              'data-testid': 'quiz-next',
            },
            ['만화 그리러 가기', icon('arrowRight', 20)],
          ),
        ]),
      );
      feedback.hidden = false;

      const reduce = root.closest('html')?.getAttribute('data-motion') === 'reduce';
      feedback.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
      heading.focus({ preventScroll: true });
    };

    factBtn.addEventListener('click', () => answer('fact'));
    opinionBtn.addEventListener('click', () => answer('opinion'));
  };

  return { header, main, afterMount };
}

export async function renderCheckQuiz(
  container: HTMLElement,
  params: { newsId: string },
  _ctx: AppContext,
): Promise<MountedView> {
  clearNode(container);
  const found = await findNewsItem(params.newsId);
  document.body.dataset.view = 'check';

  if (!found) {
    const header = createFlowHeader(2);
    const layout = el('div', { class: 'site-shell' }, [
      header,
      createNotFound(
        '소식을 찾을 수 없어요',
        '내 소식이었다면 삭제되었을 수 있어요. 홈에서 다른 소식을 골라 주세요.',
      ),
    ]);
    container.appendChild(layout);
    return {};
  }

  const view = buildQuizView(found.item);
  container.appendChild(el('div', { class: 'site-shell flow-shell' }, [view.header, view.main]));
  view.afterMount(container);
  return {};
}
