import type { ComicProject, PanelStoryboard } from '../domain/types';
import { cleanText, containsPersonalPattern } from '../domain/news';
import { elementBaseLabel, elementSummary } from '../domain/elements';
import { el } from './dom';
import { icon } from './icons';
import { openModal } from './modal';

const FIELDS: Array<{ key: keyof PanelStoryboard; label: string; placeholder: string }> = [
  { key: 'who', label: '누가', placeholder: '이 칸에 누가 있나요?' },
  { key: 'where', label: '어디서', placeholder: '어디에서 벌어지나요?' },
  { key: 'what', label: '무엇을', placeholder: '무슨 일이 일어나나요?' },
  { key: 'why', label: '왜', placeholder: '왜 그런가요? 어떤 마음인가요?' },
];

export interface StoryboardSaveValue {
  panels: PanelStoryboard[];
}

/** 칸별 스토리보드 메모(누가·어디서·무엇을·왜)를 적는 모달. */
export function openStoryboardModal(
  project: ComicProject,
  onSave: (value: StoryboardSaveValue) => void,
): void {
  const inputs: Array<Record<keyof PanelStoryboard, HTMLInputElement>> = [];
  const errorBox = el('div', { class: 'form-error', role: 'alert', hidden: true });

  const panelCards = project.panels.map((panel, panelIndex) => {
    const fieldInputs = {} as Record<keyof PanelStoryboard, HTMLInputElement>;
    const fields = FIELDS.map((field) => {
      const input = el('input', {
        type: 'text',
        class: 'input',
        maxlength: 40,
        placeholder: field.placeholder,
        value: panel.storyboard?.[field.key] ?? '',
        autocomplete: 'off',
        'data-testid': `storyboard-${panelIndex}-${field.key}`,
        'aria-label': `${panelIndex + 1}컷 ${field.label}`,
      }) as HTMLInputElement;
      fieldInputs[field.key] = input;
      return el('label', { class: 'storyboard-field' }, [
        el('span', { class: 'field-label' }, field.label),
        input,
      ]);
    });
    inputs.push(fieldInputs);

    const elementTexts = panel.elements
      .slice()
      .sort((a, b) => a.z - b.z)
      .map((item) => `${elementBaseLabel(item.type)}(${elementSummary(item)})`)
      .join(' · ');
    return el('section', { class: 'storyboard-panel', 'aria-label': `${panelIndex + 1}컷 스토리보드` }, [
      el('div', { class: 'storyboard-panel-head' }, [
        el('h3', {}, `${panelIndex + 1}컷`),
        el('span', { class: 'helper-text' }, elementTexts || '아직 칸에 요소가 없어요.'),
      ]),
      el('div', { class: 'storyboard-fields' }, fields),
    ]);
  });

  const save = () => {
    errorBox.hidden = true;
    errorBox.textContent = '';
    const values: PanelStoryboard[] = inputs.map((fieldInputs) => ({
      who: cleanText(fieldInputs.who.value, 40),
      where: cleanText(fieldInputs.where.value, 40),
      what: cleanText(fieldInputs.what.value, 40),
      why: cleanText(fieldInputs.why.value, 40),
    }));
    if (values.some((value) => Object.values(value).some((text) => containsPersonalPattern(text)))) {
      errorBox.textContent = '연락처나 이름은 빼고 적어 주세요. 이메일·전화번호는 메모에 쓸 수 없어요.';
      errorBox.hidden = false;
      return;
    }
    handle.close();
    onSave({ panels: values });
  };

  const handle = openModal({
    title: '스토리보드 메모',
    size: 'xl',
    className: 'storyboard-modal',
    content: el('div', { class: 'storyboard-content' }, [
      el('p', { class: 'modal-lead' }, '만화를 그리기 전에 칸마다 누가·어디서·무엇을·왜를 한 줄씩 적어 보세요. 메모는 작품과 함께 저장되고 인쇄물에는 나오지 않아요. 편집 화면의 칸 번호 옆 노란 점으로 메모가 있는 칸을 알 수 있어요.'),
      el('div', { class: 'storyboard-list' }, panelCards),
      errorBox,
    ]),
    footer: [
      el('button', { type: 'button', class: 'btn btn--outline', on: { click: () => handle.close() } }, '취소'),
      el(
        'button',
        { type: 'button', class: 'btn btn--accent', 'data-testid': 'storyboard-save', on: { click: save } },
        [icon('check', 18), '메모 저장'],
      ),
    ],
  });
}

