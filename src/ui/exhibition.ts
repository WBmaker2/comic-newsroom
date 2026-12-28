import type { ComicProject } from '../domain/types';
import { sortProjectsByUpdatedAt } from '../domain/project';
import { getTemplate } from '../domain/templates';
import { loadSettings } from '../storage/local';
import { listProjects } from '../storage/idb';
import { renderComicSvg } from '../render/comic-svg';
import { categoryBadge, exampleBadge, gradeBadge } from './news-card';
import { openPresentationOverlay, comparisonPrompts } from './presentation';
import { clearNode, el } from './dom';
import { icon } from './icons';
import { openModal } from './modal';

const COMPARE_QUESTIONS = [
  '두 만화에서 똑같이 전한 사실은 무엇인가요?',
  '어떤 장면을 과장하거나 상상해서 표현했나요?',
  '같은 소식을 다른 시선으로 그리면 무엇이 달라지나요?',
];

/** 저장된 작품 두 개를 골라 나란히 비교하는 관점 비교 전시 모달. */
export async function openExhibitionModal(initialAId?: string): Promise<void> {
  let projects: ComicProject[] = [];
  try {
    projects = sortProjectsByUpdatedAt(await listProjects());
  } catch {
    projects = [];
  }
  const highContrast = loadSettings().highContrast;

  if (projects.length < 2) {
    const handle = openModal({
      title: '관점 비교 전시',
      size: 'lg',
      className: 'exhibition-modal',
      content: el('div', { class: 'empty-state' }, [
        el('span', { class: 'empty-icon', 'aria-hidden': 'true' }, icon('masthead', 28)),
        el('div', {}, [
          el('h3', {}, '비교할 작품이 2개 이상 필요해요'),
          el('p', {}, '같은 소식이나 다른 소식으로 만화를 두 편 이상 만들면, 두 작품을 나란히 놓고 사실과 관점이 어떻게 다른지 비교할 수 있어요.'),
        ]),
      ]),
      footer: el('button', { type: 'button', class: 'btn btn--primary', on: { click: () => handle.close() } }, '닫기'),
    });
    return;
  }

  let aId = initialAId && projects.some((p) => p.id === initialAId) ? initialAId : projects[0].id;
  let bId = (projects.find((p) => p.id !== aId) ?? projects[1]).id;

  const previewGrid = el('div', { class: 'exhibition-grid' });
  const promptList = el('ol');
  const selectA = el('select', { class: 'input', id: 'exhibition-a', 'data-testid': 'exhibition-a' }) as HTMLSelectElement;
  const selectB = el('select', { class: 'input', id: 'exhibition-b', 'data-testid': 'exhibition-b' }) as HTMLSelectElement;
  for (const project of projects) {
    const option = `${getTemplate(project.templateId).label} · ${project.title}`;
    selectA.appendChild(el('option', { value: project.id }, option));
    selectB.appendChild(el('option', { value: project.id }, option));
  }

  const findProject = (id: string): ComicProject => projects.find((p) => p.id === id) ?? projects[0];

  const renderCard = (slot: 'A' | 'B', project: ComicProject): HTMLElement => {
    const svg = renderComicSvg(project, {
      mode: 'final',
      idPrefix: `exhibition-${slot}-${Date.now()}`,
      highContrast,
    }) as SVGSVGElement;
    return el('article', { class: 'exhibition-card', dataset: { side: slot } }, [
      el('div', { class: 'exhibition-card-head' }, [
        el('span', { class: 'exhibition-side' }, slot),
        el('div', { class: 'exhibition-card-title' }, [
          el('h3', {}, project.title),
          el('p', { class: 'helper-text' }, `${getTemplate(project.templateId).label} · 출처: ${project.newsItem.sourceLabel}`),
        ]),
      ]),
      el('div', { class: 'exhibition-canvas' }, [svg]),
      el('div', { class: 'exhibition-card-foot' }, [
        categoryBadge(project.newsItem.category),
        gradeBadge(project.newsItem.gradeBand),
        exampleBadge(project.newsItem.isExample),
        project.newsItem.perspectiveLabel
          ? el('span', { class: 'badge badge--pair' }, project.newsItem.perspectiveLabel)
          : null,
        project.newsItem.isExample
          ? el('span', { class: 'source-note source-note--example' }, '실제 기사가 아닙니다')
          : null,
        el('span', { class: 'exhibition-news-title' }, project.newsItem.title),
      ]),
    ]);
  };

  const renderPreviews = (): void => {
    selectA.value = aId;
    selectB.value = bId;
    const projectA = findProject(aId);
    const projectB = findProject(bId);
    clearNode(previewGrid);
    previewGrid.appendChild(renderCard('A', projectA));
    previewGrid.appendChild(renderCard('B', projectB));
    const sharedPair =
      projectA.newsItem.pairId && projectA.newsItem.pairId === projectB.newsItem.pairId;
    const questions = sharedPair
      ? [...comparisonPrompts([projectA, projectB]), ...COMPARE_QUESTIONS.slice(0, 2)]
      : COMPARE_QUESTIONS;
    clearNode(promptList);
    for (const question of questions) promptList.appendChild(el('li', {}, question));
  };

  selectA.addEventListener('change', () => {
    const previousA = aId;
    aId = selectA.value;
    if (aId === bId) bId = previousA;
    renderPreviews();
  });
  selectB.addEventListener('change', () => {
    const previousB = bId;
    bId = selectB.value;
    if (bId === aId) aId = previousB;
    renderPreviews();
  });

  const handle = openModal({
    title: '관점 비교 전시',
    size: 'xxl',
    className: 'exhibition-modal',
    content: el('div', { class: 'exhibition-content' }, [
      el('p', { class: 'modal-lead' }, '작품 두 개를 골라 나란히 놓고, 같은 사실을 어떻게 다르게 표현했는지 이야기해 보세요.'),
      el('div', { class: 'exhibition-controls' }, [
        el('div', { class: 'exhibition-select' }, [el('label', { class: 'field-label', for: 'exhibition-a' }, 'A 작품'), selectA]),
        el(
          'button',
          {
            type: 'button',
            class: 'btn btn--outline btn--icon',
            'aria-label': 'A와 B 맞바꾸기',
            title: '맞바꾸기',
            'data-testid': 'exhibition-swap',
            on: {
              click: () => {
                const oldA = aId;
                aId = bId;
                bId = oldA;
                renderPreviews();
              },
            },
          },
          icon('refresh', 20),
        ),
        el('div', { class: 'exhibition-select' }, [el('label', { class: 'field-label', for: 'exhibition-b' }, 'B 작품'), selectB]),
      ]),
      previewGrid,
      el('div', { class: 'exhibition-prompt' }, [
        el('h3', {}, [icon('sparkles', 20), '이렇게 이야기해 보세요']),
        promptList,
      ]),
    ]),
    footer: [
      el(
        'button',
        {
          type: 'button',
          class: 'btn btn--outline',
          'data-testid': 'exhibition-present',
          on: {
            click: () => {
              openPresentationOverlay({
                projects: [findProject(aId), findProject(bId)],
                highContrast,
                classTitle: loadSettings().classTitle,
              });
            },
          },
        },
        [icon('presentation', 18), '발표 모드로 크게 보기'],
      ),
      el('button', { type: 'button', class: 'btn btn--primary', on: { click: () => handle.close() } }, '닫기'),
    ],
  });

  renderPreviews();
}
