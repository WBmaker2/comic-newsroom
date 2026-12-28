import type { ComicProject, TemplateId } from '../domain/types';
import { TEMPLATES, getTemplate, isTemplateId } from '../domain/templates';
import { changeTemplateWithElements } from '../domain/project';
import { renderTemplateThumb } from '../render/thumbnails';
import { ValidationError } from '../domain/news';
import { el } from './dom';
import { icon } from './icons';
import { openModal } from './modal';

export interface TemplateChangeOutcome {
  project: ComicProject;
  message: string;
}

/** 작성 중인 작품의 템플릿을 바꾼다. 기존 요소는 최대한 유지하고, 줄어든 칸의 요소는 마지막 칸에 모은다. */
export function openTemplateChangeModal(
  project: ComicProject,
  onApply: (outcome: TemplateChangeOutcome) => void,
): void {
  let selectedId: TemplateId = project.templateId;
  const errorBox = el('div', { class: 'form-error', role: 'alert', hidden: true });
  const summary = el('p', { class: 'template-change-summary', 'aria-live': 'polite' });
  const applyBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn--accent',
      'data-testid': 'template-change-apply',
      on: { click: () => apply() },
    },
    [icon('check', 18), '이 템플릿으로 바꾸기'],
  ) as HTMLButtonElement;

  const updateSummary = () => {
    const targetCount = getTemplate(selectedId).count;
    const oldCount = project.panels.length;
    errorBox.hidden = true;
    errorBox.textContent = '';
    applyBtn.disabled = false;
    if (selectedId === project.templateId) {
      summary.textContent = `지금 템플릿(${getTemplate(selectedId).label})을 쓰고 있어요.`;
      applyBtn.disabled = true;
      return;
    }
    if (targetCount > oldCount) {
      summary.textContent = `빈 칸 ${targetCount - oldCount}개가 뒤에 추가되고, 기존 ${oldCount}칸의 요소는 그대로 남아요.`;
    } else if (targetCount === oldCount) {
      summary.textContent = '칸 수는 그대로이고 배치만 바뀌어요. 기존 요소는 그대로 남아요.';
    } else {
      const moved = project.panels.slice(targetCount).reduce((sum, panel) => sum + panel.elements.length, 0);
      summary.textContent =
        moved > 0
          ? `칸이 ${oldCount - targetCount}개 줄어들어요. 뒤쪽 칸의 요소 ${moved}개가 마지막 칸으로 모여요.`
          : `칸이 ${oldCount - targetCount}개 줄어들어요. 뒤쪽 칸에 요소가 없어 그대로 정리돼요.`;
    }
  };

  const apply = () => {
    try {
      const next = changeTemplateWithElements(project, selectedId);
      if (next === project) return;
      const removed = Math.max(0, project.panels.length - next.panels.length);
      const message =
        removed > 0
          ? `템플릿을 “${getTemplate(selectedId).label}”으로 바꿨어요. 남는 요소는 마지막 칸에 모았어요.`
          : `템플릿을 “${getTemplate(selectedId).label}”으로 바꿨어요.`;
      handle.close();
      onApply({ project: next, message });
    } catch (error) {
      errorBox.textContent =
        error instanceof ValidationError || error instanceof Error
          ? error.message
          : '템플릿을 바꾸지 못했어요.';
      errorBox.hidden = false;
      applyBtn.disabled = false;
    }
  };

  const cards = TEMPLATES.map((template) => {
    const input = el('input', {
      type: 'radio',
      name: 'change-template',
      value: template.id,
      class: 'template-input',
      checked: template.id === selectedId,
      'data-testid': `template-change-${template.id}`,
      on: {
        change: () => {
          if (isTemplateId(input.value)) {
            selectedId = input.value;
            updateSummary();
          }
        },
      },
    }) as HTMLInputElement;
    return el('label', { class: 'template-option' }, [
      input,
      el('span', { class: 'template-card template-card--compact' }, [
        el('span', { class: 'template-thumb', 'aria-hidden': 'true' }, [renderTemplateThumb(template.id)]),
        el('span', { class: 'template-body' }, [
          el('span', { class: 'template-topline' }, [
            el('span', { class: 'badge badge--template' }, `${template.count}컷`),
            template.isExtra ? el('span', { class: 'badge badge--extra' }, '추가') : null,
            el('span', { class: 'template-selected-mark' }, [icon('checkCircle', 16), '선택됨']),
          ]),
          el('span', { class: 'template-label' }, template.label),
          el('span', { class: 'template-desc' }, template.description),
        ]),
      ]),
    ]);
  });

  const handle = openModal({
    title: '템플릿 바꾸기',
    size: 'xl',
    className: 'template-change-modal',
    content: el('div', { class: 'template-change-content' }, [
      el('p', { class: 'modal-lead' }, [
        `지금은 ${getTemplate(project.templateId).label} 템플릿이에요. 칸 수가 바뀌어도 기존 요소는 최대한 그대로 옮겨요. 바꾼 뒤에도 Ctrl/⌘+Z로 되돌릴 수 있어요.`,
      ]),
      el('div', { class: 'template-grid template-grid--modal', role: 'radiogroup', 'aria-label': '새 템플릿 고르기' }, cards),
      summary,
      errorBox,
    ]),
    footer: [
      el('button', { type: 'button', class: 'btn btn--outline', on: { click: () => handle.close() } }, '취소'),
      applyBtn,
    ],
  });
  updateSummary();
}
