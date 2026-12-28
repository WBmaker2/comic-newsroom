import type { ComicElement, ComicProject } from '../domain/types';
import {
  MAX_ELEMENTS_TOTAL,
  buildElementNames,
  elementSummary,
} from '../domain/elements';
import { clearNode, el } from './dom';
import { icon, type IconName } from './icons';

export interface ElementListCallbacks {
  onSelect(id: string, panelId: string, additive: boolean): void;
  onFocusInspector(): void;
  onReorder?(dragId: string, targetId: string, panelId: string): void;
}

const TYPE_ICON: Record<ComicElement['type'], IconName> = {
  figure: 'figure',
  bubble: 'bubble',
  caption: 'caption',
  prop: 'prop',
  effect: 'effect',
};

export function renderElementList(
  container: HTMLElement,
  project: ComicProject,
  selectedIds: string[],
  cbs: ElementListCallbacks,
): void {
  clearNode(container);
  const names = buildElementNames(project);
  const total = project.panels.reduce((sum, panel) => sum + panel.elements.length, 0);

  const focusButton = el(
    'button',
    {
      type: 'button',
      class: 'btn btn--outline btn--sm focus-inspector-btn',
      'data-testid': 'focus-inspector',
      on: { click: () => cbs.onFocusInspector() },
    },
    [icon('settings', 16), '속성 편집으로'],
  );

  container.appendChild(
    el('div', { class: 'rail-head elements-head' }, [
      el('div', { class: 'rail-head-left' }, [
        el('h2', { class: 'rail-title' }, '요소 목록'),
        el('span', { class: 'rail-count', 'aria-label': `전체 ${MAX_ELEMENTS_TOTAL}개 중 ${total}개` }, `${total}/${MAX_ELEMENTS_TOTAL}`),
      ]),
      focusButton,
    ]),
  );

  if (total === 0) {
    container.appendChild(
      el('div', { class: 'empty-elements' }, [
        icon('sparkles', 22),
        el('p', {}, '아직 요소가 없어요. 위 도구에서 첫 장면을 채워 보세요.'),
      ]),
    );
    return;
  }

  container.appendChild(
    el('p', { class: 'helper-text element-multi-hint' }, 'Shift·Ctrl(⌘)을 누르고 누르면 함께 고르고, 요소를 끌어 순서를 바꿀 수 있어요.'),
  );

  const groups = el('div', { class: 'element-groups' });

  project.panels.forEach((panel, panelIndex) => {
    const group = el('div', { class: 'element-group' });
    group.appendChild(
      el('h3', { class: 'element-group-title' }, `${panelIndex + 1}컷 · ${panel.elements.length}개`),
    );

    if (!panel.elements.length) {
      group.appendChild(el('p', { class: 'helper-text element-group-empty' }, '아직 비어 있어요'));
      groups.appendChild(group);
      return;
    }

    const listbox = el('div', {
      class: 'element-list',
      role: 'listbox',
      'aria-label': `${panelIndex + 1}번째 칸 요소 목록`,
      dataset: { panelId: panel.id },
    });

    const sorted = [...panel.elements].sort((a, b) => b.z - a.z);
    if (cbs.onReorder) {
      listbox.addEventListener('dragover', (event) => {
        if (event.dataTransfer?.types.includes('text/plain')) event.preventDefault();
      });
    }
    for (const element of sorted) {
      const name = names.get(element.id) ?? '요소';
      const summary = elementSummary(element);
      const selected = selectedIds.includes(element.id);
      const option = el(
        'button',
        {
          type: 'button',
          role: 'option',
          class: `element-option${element.hidden === true ? ' is-hidden-element' : ''}${element.locked === true ? ' is-locked-element' : ''}`,
          'aria-selected': String(selected),
          'data-element-id': element.id,
          'data-testid': `element-option-${element.id}`,
          title: 'Shift·Ctrl(⌘)+클릭으로 함께 선택 · 끌어서 순서 바꾸기',
          draggable: cbs.onReorder ? 'true' : undefined,
          on: {
            click: (event) => {
              event.stopPropagation();
              const mouse = event as MouseEvent;
              cbs.onSelect(element.id, panel.id, mouse.shiftKey || mouse.metaKey || mouse.ctrlKey);
            },
            ...(cbs.onReorder
              ? {
                  dragstart: (event) => {
                    const drag = event as DragEvent;
                    drag.dataTransfer?.setData('text/plain', element.id);
                    if (drag.dataTransfer) drag.dataTransfer.effectAllowed = 'move';
                  },
                  dragover: (event) => {
                    const drag = event as DragEvent;
                    if (drag.dataTransfer?.types.includes('text/plain')) {
                      drag.preventDefault();
                      option.classList.add('is-drop-target');
                    }
                  },
                  dragleave: () => option.classList.remove('is-drop-target'),
                  drop: (event) => {
                    const drag = event as DragEvent;
                    drag.preventDefault();
                    drag.stopPropagation();
                    option.classList.remove('is-drop-target');
                    const dragId = drag.dataTransfer?.getData('text/plain');
                    if (dragId && dragId !== element.id) cbs.onReorder?.(dragId, element.id, panel.id);
                  },
                }
              : {}),
          },
        },
        [
          el('span', { class: `element-type-icon element-type-icon--${element.type}`, 'aria-hidden': 'true' }, [
            icon(TYPE_ICON[element.type], 16),
          ]),
          el('span', { class: 'element-option-text' }, [
            el('span', { class: 'element-option-name' }, name),
            el('span', { class: 'element-option-summary' }, summary),
          ]),
          el('span', { class: 'element-option-flags', 'aria-hidden': 'true' }, [
            element.locked === true ? icon('lock', 14) : null,
            element.hidden === true ? icon('eyeOff', 14) : null,
            selected ? el('span', { class: 'element-option-check' }, icon('check', 16)) : null,
          ]),
        ],
      );
      listbox.appendChild(option);
    }

    listbox.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Home' && event.key !== 'End') {
        return;
      }
      const options = Array.from(listbox.querySelectorAll<HTMLButtonElement>('[role="option"]'));
      const index = options.indexOf(document.activeElement as HTMLButtonElement);
      if (index === -1) return;
      event.preventDefault();
      event.stopPropagation();
      let next = index;
      if (event.key === 'ArrowDown') next = (index + 1) % options.length;
      else if (event.key === 'ArrowUp') next = (index - 1 + options.length) % options.length;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = options.length - 1;
      options[next]?.focus();
    });

    group.appendChild(listbox);
    groups.appendChild(group);
  });

  container.appendChild(groups);
}
