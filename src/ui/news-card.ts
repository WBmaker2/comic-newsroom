import type { GradeBand, NewsItem } from '../domain/types';
import type { NewsOrigin } from '../app/data';
import { CATEGORY_LABELS, GRADE_BAND_LABELS } from '../domain/labels';
import { el } from './dom';
import { icon } from './icons';

export function categoryBadge(category: NewsItem['category']): HTMLElement {
  return el(
    'span',
    { class: 'badge badge--category', dataset: { category } },
    CATEGORY_LABELS[category],
  );
}

export function gradeBadge(grade?: GradeBand): HTMLElement | null {
  if (!grade) return null;
  return el('span', { class: 'badge badge--grade' }, GRADE_BAND_LABELS[grade]);
}

/** 예시 소식 배지. 예시가 아니면 직접 입력 배지를 보여 준다. */
export function exampleBadge(isExample: boolean): HTMLElement {
  return isExample
    ? el('span', { class: 'badge badge--example' }, '예시 소식')
    : el('span', { class: 'badge badge--custom' }, '직접 입력');
}

export function summaryList(item: NewsItem, className = 'news-summaries'): HTMLOListElement {
  return el(
    'ol',
    { class: className },
    item.summary.map((line, index) =>
      el('li', {}, [
        el('span', { class: 'summary-num', 'aria-hidden': 'true' }, String(index + 1)),
        el('span', { class: 'summary-text' }, line),
      ]),
    ),
  );
}

/** 출처와 예시/실제 구분 문구. 예시 소식에는 항상 "실제 기사가 아닙니다"를 붙인다. */
export function sourceLine(item: NewsItem, extra?: string): HTMLElement {
  return el('div', { class: 'source-line' }, [
    el('span', { class: 'source-label' }, `출처: ${item.sourceLabel}`),
    item.isExample
      ? el('span', { class: 'source-note source-note--example' }, [
          icon('info', 14),
          '실제 기사가 아닙니다',
        ])
      : el('span', { class: 'source-note' }, '공개 자료에서 확인한 내용'),
    extra ? el('span', { class: 'source-extra' }, extra) : null,
  ]);
}

export interface NewsCardOptions {
  origin: NewsOrigin;
  packTitle?: string;
  onDelete?: () => void;
  onEdit?: () => void;
  onDuplicate?: () => void;
}

/** 소식 목록 카드. 버튼은 모두 실제 링크/버튼이라 키보드로 쓸 수 있다. */
export function createNewsCard(item: NewsItem, options: NewsCardOptions): HTMLElement {
  const checkCount = 1 + (item.extraChecks?.length ?? 0);
  const badges = el('div', { class: 'news-card-badges' }, [
    categoryBadge(item.category),
    gradeBadge(item.gradeBand),
    exampleBadge(item.isExample),
    item.pairId ? el('span', { class: 'badge badge--pair' }, '두 시선 짝 기사') : null,
    options.origin === 'imported'
      ? el('span', { class: 'badge badge--pack' }, '가져온 팩')
      : options.origin === 'local'
        ? el('span', { class: 'badge badge--pack' }, '내 소식')
        : null,
    el('span', { class: 'badge badge--checks' }, `확인 ${checkCount}문항`),
    options.onDelete
      ? el(
          'button',
          {
            type: 'button',
            class: 'btn btn--ghost btn--icon news-card-delete',
            'aria-label': `${item.title} 소식 삭제`,
            title: '소식 삭제',
            dataset: { testid: `delete-custom-news-${item.id}` },
            on: {
              click: (event) => {
                event.stopPropagation();
                options.onDelete?.();
              },
            },
          },
          icon('trash', 18),
        )
      : null,
  ]);

  const metaParts: string[] = [];
  if (item.perspectiveLabel) metaParts.push(`시선: ${item.perspectiveLabel}`);
  if (options.origin === 'imported' && options.packTitle) metaParts.push(`가져온 팩: ${options.packTitle}`);
  if (item.glossary?.length) metaParts.push(`낱말 풀이 ${item.glossary.length}개`);

  return el(
    'article',
    { class: 'news-card', dataset: { newsId: item.id, origin: options.origin, category: item.category } },
    [
      badges,
      el('h3', { class: 'news-card-title' }, item.title),
      summaryList(item),
      sourceLine(item, metaParts.length ? metaParts.join(' · ') : undefined),
      el('div', { class: 'news-card-actions' }, [
        el(
          'a',
          {
            class: 'btn btn--primary btn--sm news-card-cta',
            href: `#/check/${encodeURIComponent(item.id)}`,
            'aria-label': `${item.title} 소식으로 만화 만들기`,
            dataset: { testid: `news-cta-${item.id}` },
          },
          ['이 소식으로 만들기', icon('arrowRight', 18)],
        ),
        options.onEdit
          ? el(
              'button',
              {
                type: 'button',
                class: 'btn btn--outline btn--sm',
                'aria-label': `${item.title} 소식 수정`,
                'data-testid': `edit-custom-news-${item.id}`,
                on: {
                  click: (event) => {
                    event.stopPropagation();
                    options.onEdit?.();
                  },
                },
              },
              [icon('settings', 16), '수정'],
            )
          : null,
        options.onDuplicate
          ? el(
              'button',
              {
                type: 'button',
                class: 'btn btn--outline btn--sm',
                'aria-label': `${item.title} 소식 복제`,
                'data-testid': `duplicate-custom-news-${item.id}`,
                on: {
                  click: (event) => {
                    event.stopPropagation();
                    options.onDuplicate?.();
                  },
                },
              },
              [icon('copy', 16), '복제'],
            )
          : null,
      ]),
    ],
  );
}
