import type { AppContext, MountedView } from '../app/context';
import type { TemplateId } from '../domain/types';
import { findNewsItem } from '../app/data';
import { navigate } from '../app/router';
import {
  BASIC_TEMPLATES,
  EXTRA_TEMPLATES,
  getTemplate,
  isTemplateId,
  type ComicTemplate,
} from '../domain/templates';
import { oldestProjectToEvict, createProject, sortProjectsByUpdatedAt } from '../domain/project';
import { deleteProject, listProjects, putProject } from '../storage/idb';
import { deleteProjectSnapshots } from '../storage/snapshots';
import { renderTemplateThumb } from '../render/thumbnails';
import { createFlowHeader, createNotFound } from './flow-chrome';
import { categoryBadge, exampleBadge } from './news-card';
import { openPromptCardsModal } from './prompt-cards';
import { clearNode, el } from './dom';
import { icon } from './icons';
import { openConfirm, openMessageDialog } from './modal';
import { showToast } from './toast';

function buildTemplateView(
  item: NonNullable<Awaited<ReturnType<typeof findNewsItem>>>['item'],
  skipped: boolean,
  ctx: AppContext,
): { header: HTMLElement; main: HTMLElement; afterMount: (root: HTMLElement) => void } {
  const encodedId = encodeURIComponent(item.id);
  const header = createFlowHeader(3, `#/check/${encodedId}`, '확인 퀴즈');

  let selectedId: TemplateId = ctx.getSettings().defaultTemplate;
  let submitting = false;
  const selectedLabel = el('p', { class: 'template-selected-label', 'aria-live': 'polite' }, '');
  const startBtn = el(
    'button',
    {
      type: 'submit',
      class: 'btn btn--accent btn--lg btn-pulse',
      form: 'template-form',
      'data-testid': 'template-start',
    },
    ['이 템플릿으로 만화 시작하기', icon('arrowRight', 20)],
  ) as HTMLButtonElement;

  const updateSelectedLabel = () => {
    const template = getTemplate(selectedId);
    selectedLabel.textContent = `선택한 템플릿: ${template.label} · ${template.count}컷`;
    startBtn.lastChild?.remove();
    startBtn.textContent = `“${template.label}”으로 만화 시작하기`;
    startBtn.appendChild(icon('arrowRight', 20));
  };

  const buildCard = (template: ComicTemplate) => {
    const input = el('input', {
      type: 'radio',
      name: 'template',
      value: template.id,
      class: 'template-input',
      checked: template.id === selectedId,
      'data-testid': `template-${template.id}`,
    }) as HTMLInputElement;

    return el(
      'label',
      { class: 'template-option', dataset: { template: template.id } },
      [
        input,
        el('span', { class: 'template-card' }, [
          el('span', { class: 'template-thumb', 'aria-hidden': 'true' }, [renderTemplateThumb(template.id)]),
          el('span', { class: 'template-body' }, [
            el('span', { class: 'template-topline' }, [
              el('span', { class: 'badge badge--template' }, `${template.count}컷`),
              template.id === 'four-grid' ? el('span', { class: 'badge badge--today' }, '기본 추천') : null,
              template.isExtra ? el('span', { class: 'badge badge--extra' }, '추가') : null,
              el('span', { class: 'template-selected-mark' }, [icon('checkCircle', 16), '선택됨']),
            ]),
            el('span', { class: 'template-label' }, template.label),
            el('span', { class: 'template-desc' }, template.description),
            el('span', { class: 'template-use' }, [el('span', { class: 'rec-label' }, '추천'), ` ${template.recommendedUse}`]),
          ]),
        ]),
      ],
    );
  };

  const cards = BASIC_TEMPLATES.map(buildCard);
  const extraCards = EXTRA_TEMPLATES.map(buildCard);
  const extraDetails = el('details', { class: 'template-more', 'data-testid': 'template-more' }, [
    el('summary', { class: 'template-more-summary' }, `추가 템플릿 보기 (${extraCards.length}종)`),
    el('div', { class: 'template-grid template-grid--extra', role: 'radiogroup', 'aria-label': '추가 템플릿 고르기' }, extraCards),
  ]);

  const form = el(
    'form',
    { id: 'template-form', class: 'template-form', novalidate: true },
    [
      el('div', { class: 'template-grid', role: 'radiogroup', 'aria-label': '템플릿 고르기' }, cards),
      extraDetails,
    ],
  );
  form.addEventListener('change', (event) => {
    const target = event.target as HTMLInputElement;
    if (target.name === 'template' && isTemplateId(target.value)) {
      selectedId = target.value;
      updateSelectedLabel();
    }
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submitting) return;
    submitting = true;
    startBtn.disabled = true;
    try {
      const fresh = sortProjectsByUpdatedAt(await listProjects());
      const oldest = oldestProjectToEvict(fresh);
      const project = createProject(item, selectedId, skipped);
      if (oldest) {
        const ok = await openConfirm({
          title: '작품이 이미 10개예요',
          message: `가장 오래된 작품 “${oldest.title}”을(를) 정리하고 새 만화를 시작할까요? 정리한 작품은 되돌릴 수 없어요.`,
          confirmLabel: '정리하고 시작하기',
          cancelLabel: '취소',
          danger: true,
        });
        if (!ok) return;
      }
      await putProject(project);
      if (oldest) {
        await deleteProject(oldest.id);
        await deleteProjectSnapshots(oldest.id).catch(() => undefined);
      }
      ctx.updateSettings({ lastProjectId: project.id });
      showToast(skipped ? '확인 퀴즈를 건너뛰고 만화를 시작해요. 출처는 만화 아래에 남아요.' : '만화를 시작해요. 1초마다 자동 저장돼요.', 'success');
      navigate(`#/editor/${encodeURIComponent(project.id)}`);
    } catch {
      await openMessageDialog({
        title: '작품을 저장하지 못했어요',
        message: '이 기기 저장 공간이 부족해요. 사용하지 않는 작품을 정리한 뒤 다시 시도해 주세요.',
      });
    } finally {
      submitting = false;
      startBtn.disabled = false;
    }
  });

  const main = el('main', { class: 'page flow-page template-page', id: 'main-content' }, [
    el('div', { class: 'flow-intro' }, [
      el('p', { class: 'eyebrow' }, '템플릿 고르기'),
      el('h1', {}, '어떤 칸으로 이야기를 담을까요?'),
      el('p', { class: 'flow-lead' }, '칸 수와 모양에 따라 만화의 리듬이 달라져요. 템플릿을 고르고 시작하면 바로 편집기가 열려요.'),
    ]),
    el('div', { class: 'template-news-bar' }, [
      el('div', { class: 'template-news-badges' }, [
        categoryBadge(item.category),
        exampleBadge(item.isExample),
        ...(item.isExample
          ? [el('span', { class: 'source-note source-note--example' }, [icon('info', 14), '실제 기사가 아닙니다'])]
          : []),
      ]),
      el('div', { class: 'template-news-text' }, [
        el('strong', {}, item.title),
        el('span', {}, `출처: ${item.sourceLabel}`),
      ]),
      el(
        'button',
        {
          type: 'button',
          class: 'btn btn--outline btn--sm',
          'data-testid': 'open-prompt-cards',
          on: { click: () => openPromptCardsModal(0) },
        },
        [icon('sparkles', 18), '이야기 카드로 관점 골라 보기'],
      ),
    ]),
    form,
    el('div', { class: 'template-actions' }, [
      el('div', { class: 'template-actions-text' }, [
        selectedLabel,
        el('p', { class: 'helper-text' }, '편집기에서 요소는 칸마다 40개, 한 만화에는 모두 100개까지 넣을 수 있어요.'),
      ]),
      startBtn,
    ]),
  ]);

  const afterMount = (root: HTMLElement) => {
    updateSelectedLabel();
    void root;
  };

  return { header, main, afterMount };
}

export async function renderTemplatePicker(
  container: HTMLElement,
  params: { newsId: string; skipped: boolean },
  ctx: AppContext,
): Promise<MountedView> {
  clearNode(container);
  document.body.dataset.view = 'template';
  const found = await findNewsItem(params.newsId);
  if (!found) {
    container.appendChild(
      el('div', { class: 'site-shell flow-shell' }, [
        createFlowHeader(3),
        createNotFound('소식을 찾을 수 없어요', '템플릿을 고르려면 먼저 소식을 골라야 해요. 홈에서 다시 시작해 주세요.'),
      ]),
    );
    return {};
  }

  const view = buildTemplateView(found.item, params.skipped, ctx);
  container.appendChild(el('div', { class: 'site-shell flow-shell' }, [view.header, view.main]));
  view.afterMount(container);
  return {};
}
