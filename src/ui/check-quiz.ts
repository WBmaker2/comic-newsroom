import type { AppContext, MountedView } from '../app/context';
import type { CheckAnswer, NewsCheck, NewsItem } from '../domain/types';
import { findNewsItem } from '../app/data';
import { CHECK_ANSWER_HINTS, CHECK_ANSWER_LABELS } from '../domain/labels';
import { categoryBadge, exampleBadge, gradeBadge, sourceLine, summaryList } from './news-card';
import { createFlowHeader, createNotFound } from './flow-chrome';
import { clearNode, el } from './dom';
import { icon } from './icons';

const CHOICE_ICONS: Record<CheckAnswer, 'checkCircle' | 'bubble' | 'help'> = {
  fact: 'checkCircle',
  opinion: 'bubble',
  inference: 'help',
};

const CHOICES: CheckAnswer[] = ['fact', 'opinion', 'inference'];

function choiceButton(value: CheckAnswer): HTMLButtonElement {
  return el(
    'button',
    {
      type: 'button',
      class: 'choice-btn',
      'aria-pressed': 'false',
      dataset: { answer: value, testid: `choice-${value}` },
    },
    [
      el('span', { class: 'choice-icon', 'aria-hidden': 'true' }, icon(CHOICE_ICONS[value], 26)),
      el('span', { class: 'choice-text' }, [
        el('strong', {}, CHECK_ANSWER_LABELS[value]),
        el('small', {}, CHECK_ANSWER_HINTS[value]),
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
  const checks: NewsCheck[] = [item.check, ...(item.extraChecks ?? [])];

  const glossaryBlock =
    item.glossary && item.glossary.length
      ? el('section', { class: 'glossary-box', 'aria-label': '낱말 풀이' }, [
          el('h3', {}, [icon('book', 16), '낱말 풀이']),
          el(
            'dl',
            { class: 'glossary-list' },
            item.glossary.flatMap((entry) => [
              el('dt', {}, entry.term),
              el('dd', {}, entry.meaning),
            ]),
          ),
        ])
      : null;

  const sourcePanel = el('aside', { class: 'source-panel', 'aria-label': '읽는 소식' }, [
    el('p', { class: 'eyebrow' }, '읽는 소식'),
    el('div', { class: 'source-badges' }, [
      categoryBadge(item.category),
      gradeBadge(item.gradeBand),
      exampleBadge(item.isExample),
    ]),
    el('h2', { class: 'source-title' }, item.title),
    summaryList(item),
    sourceLine(item),
    glossaryBlock,
    el('a', { class: 'text-link source-back', href: '#/home' }, [icon('arrowLeft', 16), '다른 소식 보기']),
  ]);

  const feedback = el('div', {
    class: 'quiz-feedback',
    'aria-live': 'polite',
    'data-testid': 'quiz-feedback',
    hidden: true,
  });

  const buttons = new Map<CheckAnswer, HTMLButtonElement>();
  for (const value of CHOICES) buttons.set(value, choiceButton(value));
  const options = el(
    'div',
    { class: 'choice-grid choice-grid--three', role: 'group', 'aria-label': '사실, 의견, 추측 고르기' },
    CHOICES.map((value) => buttons.get(value) as HTMLButtonElement),
  );

  const eyebrow = el('p', { class: 'eyebrow' }, `확인 퀴즈 · 1/${checks.length}문항`);
  const statementText = el('p', {}, checks[0].statement);
  const statementBox = el('blockquote', { class: 'quiz-statement', 'data-testid': 'quiz-statement' }, [
    el('span', { class: 'quote-mark', 'aria-hidden': 'true' }, '“'),
    statementText,
  ]);

  const quizCard = el('section', { class: 'quiz-card', 'aria-labelledby': 'quiz-heading' }, [
    eyebrow,
    el('h1', { class: 'quiz-title', id: 'quiz-heading' }, '사실일까, 의견일까, 추측일까?'),
    el(
      'p',
      { class: 'quiz-lead' },
      '누구나 확인할 수 있는 내용은 사실, 사람마다 다르게 느끼거나 평가하는 내용은 의견이에요. 근거는 있지만 아직 확인되지 않은 짐작은 추측이에요. 점수는 매기지 않으니 편하게 골라 보세요.',
    ),
    statementBox,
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
    let checkIndex = 0;
    let answered: CheckAnswer | null = null;

    const reset = () => {
      answered = null;
      for (const btn of buttons.values()) {
        btn.disabled = false;
        btn.classList.remove('is-selected');
        btn.setAttribute('aria-pressed', 'false');
      }
      feedback.hidden = true;
      while (feedback.firstChild) feedback.removeChild(feedback.firstChild);
      buttons.get('fact')?.focus();
    };

    const showCheck = () => {
      const check = checks[checkIndex];
      eyebrow.textContent = `확인 퀴즈 · ${checkIndex + 1}/${checks.length}문항`;
      statementText.textContent = check.statement;
      reset();
      const reduce = root.closest('html')?.getAttribute('data-motion') === 'reduce';
      quizCard.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
    };

    const isLast = () => checkIndex === checks.length - 1;

    const answer = (choice: CheckAnswer) => {
      if (answered) return;
      answered = choice;
      const check = checks[checkIndex];
      const correct = choice === check.answer;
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
      const answerLabel = CHECK_ANSWER_LABELS[check.answer];
      feedback.appendChild(heading);
      feedback.appendChild(
        el('p', { class: 'feedback-answer' }, [
          correct ? '이 문장은 ' : `고른 답은 ${CHECK_ANSWER_LABELS[choice]}이지만, 이 문장은 `,
          el('strong', {}, answerLabel),
          '이에요.',
        ]),
      );
      feedback.appendChild(
        el('p', { class: 'feedback-explanation', 'data-testid': 'feedback-explanation' }, check.explanation),
      );

      const actions: HTMLElement[] = [];
      actions.push(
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
      );
      if (!isLast()) {
        actions.push(
          el(
            'button',
            {
              type: 'button',
              class: 'btn btn--accent btn-pulse',
              'data-testid': 'quiz-continue',
              on: {
                click: () => {
                  checkIndex += 1;
                  showCheck();
                },
              },
            },
            [`다음 문항 (${checkIndex + 2}/${checks.length})`, icon('arrowRight', 18)],
          ),
        );
      } else {
        actions.push(
          el(
            'a',
            {
              class: 'btn btn--accent btn-pulse',
              href: `#/template/${encodedId}`,
              'data-testid': 'quiz-next',
            },
            ['만화 그리러 가기', icon('arrowRight', 20)],
          ),
        );
      }
      feedback.appendChild(el('div', { class: 'feedback-actions' }, actions));
      feedback.hidden = false;

      const reduce = root.closest('html')?.getAttribute('data-motion') === 'reduce';
      feedback.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
      heading.focus({ preventScroll: true });
    };

    for (const value of CHOICES) {
      buttons.get(value)?.addEventListener('click', () => answer(value));
    }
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
