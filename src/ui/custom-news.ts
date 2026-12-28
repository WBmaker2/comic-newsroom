import type { CheckAnswer, GradeBand, NewsCategory, NewsCheck, NewsItem } from '../domain/types';
import { CATEGORY_LABELS, CATEGORY_ORDER, CHECK_ANSWER_LABELS } from '../domain/labels';
import {
  NEWS_LIMITS,
  ValidationError,
  cleanText,
  containsPersonalPattern,
  validateNewsItem,
} from '../domain/news';
import {
  MAX_CUSTOM_NEWS,
  deleteCustomNews,
  deleteImportedPack,
  duplicateCustomNews,
  importLocalPack,
  loadNewsCatalog,
  saveCustomNews,
  updateCustomNews,
  updateLocalPackMeta,
} from '../app/data';
import { newLocalNewsId, parseNewsPackImport } from '../export/news-pack';
import { categoryBadge, exampleBadge, gradeBadge } from './news-card';
import { el, clearNode } from './dom';
import { icon } from './icons';
import { openConfirm, openModal } from './modal';
import { showToast } from './toast';

export interface CustomNewsModalOptions {
  /** 소식을 저장하거나 지운 뒤 홈 목록을 다시 읽게 한다. */
  onChanged: () => void | Promise<void>;
  /** 있으면 새 소식 대신 이 소식을 수정한다. */
  editItem?: NewsItem;
}

type NewsKind = 'example' | 'real';

function bindCounter(input: HTMLInputElement | HTMLTextAreaElement, max: number): HTMLElement {
  const counter = el('span', { class: 'counter', 'aria-hidden': 'true' }, `0/${max}`);
  const update = () => {
    const count = Array.from(input.value).length;
    counter.textContent = `${count}/${max}`;
    counter.classList.toggle('is-near', count >= max * 0.9);
  };
  input.addEventListener('input', update);
  update();
  return counter;
}

function fieldLabel(text: string, forId: string, required = true): HTMLLabelElement {
  return el('label', { class: 'field-label', for: forId }, [
    text,
    required
      ? el('span', { class: 'req', 'aria-hidden': 'true' }, ' *')
      : el('span', { class: 'optional' }, ' (선택)'),
  ]);
}

function friendlyValidationMessage(error: unknown): string {
  const raw =
    error instanceof ValidationError || error instanceof Error
      ? error.message
      : '입력한 내용을 다시 확인해 주세요.';
  return raw
    .replace(/소식 "[^"]+"의 /g, '')
    .replace(/소식 "[^"]+"은\(는\) /g, '소식은 ')
    .replace(/뉴스 팩 /g, '');
}

const ANSWER_VALUES: CheckAnswer[] = ['fact', 'opinion', 'inference'];

export function openCustomNewsModal(options: CustomNewsModalOptions): void {
  const editing = options.editItem ?? null;
  let kind: NewsKind = editing ? (editing.isExample ? 'example' : 'real') : 'example';
  let answer: '' | CheckAnswer = editing?.check.answer ?? '';
  let grade: '' | GradeBand = editing?.gradeBand ?? '';

  const formError = el('div', { class: 'form-error', role: 'alert', hidden: true });
  const showError = (message: string) => {
    formError.textContent = message;
    formError.hidden = false;
    formError.scrollIntoView({ block: 'nearest' });
  };
  const clearError = () => {
    formError.hidden = true;
    formError.textContent = '';
  };

  // ── 소식 종류 ──────────────────────────────────────────────
  const confirmText = el('span', {});
  const confirmCheckbox = el('input', { type: 'checkbox', id: 'cn-confirm', checked: editing !== null });
  const sourceInput = el('input', {
    type: 'text',
    id: 'cn-source',
    class: 'input',
    maxlength: 30,
    value: editing?.sourceLabel ?? '교내 예시 자료',
    placeholder: '예: 교내 예시 자료, 학급 게시판',
    autocomplete: 'off',
  });

  const kindRadios: HTMLInputElement[] = [];
  const kindOption = (value: NewsKind, label: string, description: string) => {
    const input = el('input', {
      type: 'radio',
      name: 'cn-kind',
      value,
      checked: value === kind,
      on: {
        change: () => {
          if (!input.checked) return;
          kind = value;
          const isExample = kind === 'example';
          confirmText.textContent = isExample
            ? '허구 또는 예시 소식임을 확인했어요 (필수)'
            : '공개된 자료에서 확인한 내용만 적었어요 (필수)';
          const defaults = ['교내 예시 자료', '직접 입력', ''];
          if (defaults.includes(sourceInput.value.trim())) {
            sourceInput.value = isExample ? '교내 예시 자료' : '직접 입력';
            sourceInput.dispatchEvent(new Event('input', { bubbles: true }));
          }
        },
      },
    });
    kindRadios.push(input);
    return el('label', { class: 'radio-card' }, [
      input,
      el('span', { class: 'radio-card-body' }, [
        el('strong', {}, label),
        el('small', {}, description),
      ]),
    ]);
  };
  confirmText.textContent =
    kind === 'example'
      ? '허구 또는 예시 소식임을 확인했어요 (필수)'
      : '공개된 자료에서 확인한 내용만 적었어요 (필수)';

  // ── 기본 입력 ──────────────────────────────────────────────
  const categorySelect = el(
    'select',
    { id: 'cn-category', class: 'input' },
    CATEGORY_ORDER.map((cat) =>
      el('option', { value: cat, selected: editing?.category === cat }, CATEGORY_LABELS[cat]),
    ),
  ) as HTMLSelectElement;

  const gradeSelect = el(
    'select',
    { id: 'cn-grade', class: 'input' },
    [
      el('option', { value: '' }, '정하지 않음'),
      el('option', { value: 'lower' }, '3~4학년 (쉬운 소식)'),
      el('option', { value: 'upper' }, '5~6학년 (깊이 있는 소식)'),
    ],
  ) as HTMLSelectElement;
  gradeSelect.value = grade;

  const titleInput = el('input', {
    type: 'text',
    id: 'cn-title',
    class: 'input',
    maxlength: NEWS_LIMITS.title.max,
    value: editing?.title ?? '',
    placeholder: '예: 우리 반 텃밭에 새싹이 났어요',
    autocomplete: 'off',
  }) as HTMLInputElement;

  const summaryInputs = [0, 1, 2].map(
    (index) =>
      el('input', {
        type: 'text',
        id: `cn-summary-${index + 1}`,
        class: 'input',
        maxlength: NEWS_LIMITS.summary.max,
        value: editing?.summary[index] ?? '',
        placeholder: [
          '① 누가, 언제, 무엇을 했는지 핵심 사실',
          '② 왜 그렇게 했는지, 어떻게 알게 됐는지',
          '③ 사람들의 반응이나 앞으로의 계획',
        ][index],
        autocomplete: 'off',
      }) as HTMLInputElement,
  );

  const statementInput = el('input', {
    type: 'text',
    id: 'cn-statement',
    class: 'input',
    maxlength: NEWS_LIMITS.statement.max,
    value: editing?.check.statement ?? '',
    placeholder: '소식 속 문장 하나를 그대로 적어 보세요',
    autocomplete: 'off',
  }) as HTMLInputElement;

  const explanationInput = el('textarea', {
    id: 'cn-explanation',
    class: 'input textarea',
    maxlength: NEWS_LIMITS.explanation.max,
    rows: 3,
    value: editing?.check.explanation ?? '',
    placeholder: '왜 사실·의견·추측인지 2~3문장으로 설명해 주세요.',
  }) as HTMLTextAreaElement;

  const answerRadios: HTMLInputElement[] = [];
  const answerOption = (value: CheckAnswer, label: string, hint: string) => {
    const input = el('input', {
      type: 'radio',
      name: 'cn-answer',
      value,
      checked: editing?.check.answer === value,
      on: {
        change: () => {
          if (input.checked) answer = value;
        },
      },
    });
    answerRadios.push(input);
    return el('label', { class: 'seg-radio' }, [
      input,
      el('span', { class: 'seg-radio-face' }, [el('strong', {}, label), el('small', {}, hint)]),
    ]);
  };

  const copyButtons = summaryInputs.map((summaryInput, index) =>
    el(
      'button',
      {
        type: 'button',
        class: 'btn btn--ghost btn--sm copy-chip',
        'aria-label': `요약 ${index + 1}줄을 확인 문장으로 가져오기`,
        on: {
          click: () => {
            statementInput.value = summaryInput.value;
            statementInput.dispatchEvent(new Event('input', { bubbles: true }));
            statementInput.focus();
          },
        },
      },
      `${index + 1}줄`,
    ),
  );

  // ── 추가 확인 문항(최대 2개) ────────────────────────────────
  interface ExtraBlock {
    root: HTMLElement;
    statement: HTMLInputElement;
    answer: HTMLSelectElement;
    explanation: HTMLTextAreaElement;
  }
  const extraBlocks: ExtraBlock[] = [];
  const extraHost = el('div', { class: 'extra-checks-host' });
  const addExtraBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn--outline btn--sm',
      'data-testid': 'cn-add-extra-check',
      on: { click: () => addExtraBlock() },
    },
    [icon('plus', 16), '확인 문항 추가'],
  ) as HTMLButtonElement;
  const syncExtraButton = () => {
    addExtraBtn.hidden = extraBlocks.length >= NEWS_LIMITS.extraChecksMax;
  };
  function addExtraBlock(initial?: Partial<NewsCheck>): void {
    if (extraBlocks.length >= NEWS_LIMITS.extraChecksMax) return;
    const index = extraBlocks.length + 1;
    const statement = el('input', {
      type: 'text',
      class: 'input',
      maxlength: NEWS_LIMITS.statement.max,
      value: initial?.statement ?? '',
      placeholder: '추가로 확인할 문장',
      autocomplete: 'off',
      'aria-label': `추가 확인 문항 ${index} 문장`,
    }) as HTMLInputElement;
    const answerSelect = el(
      'select',
      { class: 'input', 'aria-label': `추가 확인 문항 ${index} 정답` },
      [
        el('option', { value: '' }, '정답 고르기'),
        ...ANSWER_VALUES.map((value) =>
          el('option', { value, selected: initial?.answer === value }, CHECK_ANSWER_LABELS[value]),
        ),
      ],
    ) as HTMLSelectElement;
    const explanation = el('textarea', {
      class: 'input textarea',
      rows: 2,
      maxlength: NEWS_LIMITS.explanation.max,
      value: initial?.explanation ?? '',
      placeholder: '왜 그런지 2~3문장으로 설명해 주세요.',
      'aria-label': `추가 확인 문항 ${index} 해설`,
    }) as HTMLTextAreaElement;
    const root = el('div', { class: 'extra-check-item' }, [
      el('div', { class: 'label-row' }, [
        el('span', { class: 'field-label' }, `추가 문항 ${index}`),
        el(
          'button',
          {
            type: 'button',
            class: 'btn btn--ghost btn--sm',
            'aria-label': `추가 확인 문항 ${index} 빼기`,
            on: {
              click: () => {
                const at = extraBlocks.findIndex((block) => block.root === root);
                if (at >= 0) extraBlocks.splice(at, 1);
                root.remove();
                syncExtraButton();
              },
            },
          },
          [icon('trash', 16), '빼기'],
        ),
      ]),
      statement,
      el('div', { class: 'extra-check-row' }, [answerSelect]),
      explanation,
    ]);
    extraBlocks.push({ root, statement, answer: answerSelect, explanation });
    extraHost.appendChild(root);
    syncExtraButton();
  }
  for (const extra of editing?.extraChecks ?? []) addExtraBlock(extra);
  if (!editing?.extraChecks?.length) syncExtraButton();

  const extraSection = el('div', { class: 'field extra-checks-field' }, [
    el('div', { class: 'label-row' }, [
      el('span', { class: 'field-label' }, '추가 확인 문항 (선택)'),
      addExtraBtn,
    ]),
    el('p', { class: 'helper-text' }, '같은 소식으로 사실·의견·추측을 한 번 더 확인해요. 최대 2개까지 넣을 수 있어요.'),
    extraHost,
  ]);

  // ── 폼 조립 ────────────────────────────────────────────────
  const dateHelperId = 'cn-explanation-help';
  explanationInput.setAttribute('aria-describedby', dateHelperId);

  const form = el(
    'form',
    { class: 'custom-news-form', novalidate: true, id: 'custom-news-form' },
    [
      el('div', { class: 'form-callout' }, [
        icon('shield', 18),
        el('p', {}, [
          '입력한 소식은 이 기기에만 저장되고 외부로 전송되지 않아요. ',
          el('strong', {}, '친구나 선생님의 실명, 연락처, 확인되지 않은 소문은 적지 않아요.'),
        ]),
      ]),
      el('fieldset', { class: 'choice-fieldset' }, [
        el('legend', { class: 'field-label' }, [
          '어떤 소식인가요?',
          el('span', { class: 'req', 'aria-hidden': 'true' }, ' *'),
        ]),
        el('div', { class: 'radio-card-grid' }, [
          kindOption('example', '허구·예시 소식', '직접 지어낸 이야기예요. 화면과 인쇄물에 “예시 소식” 배지가 붙어요.'),
          kindOption('real', '공개 자료의 실제 소식', '공개된 자료에서 확인한 내용만 적어요. 출처 라벨을 꼭 남겨요.'),
        ]),
      ]),
      el('div', { class: 'form-grid form-grid--three' }, [
        el('div', { class: 'field' }, [fieldLabel('분야', 'cn-category'), categorySelect]),
        el('div', { class: 'field' }, [
          fieldLabel('학년 구분', 'cn-grade', false),
          gradeSelect,
        ]),
        el('div', { class: 'field' }, [
          el('div', { class: 'label-row' }, [
            fieldLabel('출처 라벨', 'cn-source'),
            bindCounter(sourceInput as HTMLInputElement, NEWS_LIMITS.sourceLabel.max),
          ]),
          sourceInput,
        ]),
      ]),
      el('div', { class: 'field' }, [
        el('div', { class: 'label-row' }, [fieldLabel('제목', 'cn-title'), bindCounter(titleInput, NEWS_LIMITS.title.max)]),
        titleInput,
      ]),
      el('div', { class: 'field' }, [
        el('div', { class: 'label-row' }, [fieldLabel('3줄 요약', 'cn-summary-1')]),
        el(
          'div',
          { class: 'summary-inputs' },
          summaryInputs.map((input, index) =>
            el('div', { class: 'summary-input-row' }, [
              el('span', { class: 'summary-index', 'aria-hidden': 'true' }, String(index + 1)),
              input,
              bindCounter(input, NEWS_LIMITS.summary.max),
            ]),
          ),
        ),
      ]),
      el('div', { class: 'field' }, [
        el('div', { class: 'label-row' }, [
          fieldLabel('확인 문장', 'cn-statement'),
          bindCounter(statementInput, NEWS_LIMITS.statement.max),
        ]),
        el('div', { class: 'statement-row' }, [
          statementInput,
          el('div', { class: 'copy-chips', role: 'group', 'aria-label': '요약에서 확인 문장 가져오기' }, copyButtons),
        ]),
        el('p', { class: 'helper-text' }, '소식 속 문장 하나를 그대로 옮겨 적고, 사실·의견·추측 중 무엇인지 골라요.'),
      ]),
      el('fieldset', { class: 'choice-fieldset' }, [
        el('legend', { class: 'field-label' }, [
          '확인 문장의 정답',
          el('span', { class: 'req', 'aria-hidden': 'true' }, ' *'),
        ]),
        el('div', { class: 'seg seg--three' }, [
          answerOption('fact', '사실', '확인할 수 있는 일·수치·날짜'),
          answerOption('opinion', '의견', '가치 판단·느낌·전망'),
          answerOption('inference', '추측', '근거는 있지만 확인되지 않은 짐작'),
        ]),
      ]),
      el('div', { class: 'field' }, [
        el('div', { class: 'label-row' }, [
          fieldLabel('퀴즈 해설', 'cn-explanation'),
          bindCounter(explanationInput, NEWS_LIMITS.explanation.max),
        ]),
        explanationInput,
        el('p', { class: 'helper-text', id: dateHelperId }, '2~3문장으로 이유를 설명해 주세요.'),
      ]),
      extraSection,
      el('label', { class: 'check-row', for: 'cn-confirm' }, [confirmCheckbox, el('span', {}, confirmText)]),
      formError,
      el('div', { class: 'form-actions' }, [
        el('button', { type: 'button', class: 'btn btn--outline', on: { click: () => handle.close() } }, '취소'),
        el(
          'button',
          { type: 'submit', class: 'btn btn--accent', 'data-testid': 'save-custom-news' },
          editing ? [icon('check', 18), '수정 저장하기'] : [icon('plus', 18), '소식 저장하기'],
        ),
      ]),
    ],
  );

  // ── 관리 목록 ──────────────────────────────────────────────
  const manageSummary = el('summary', { class: 'manage-summary' }, '내 소식·가져온 팩 관리');
  const manageBody = el('div', { class: 'manage-body' });
  const manageDetails = el('details', { class: 'manage-details' }, [manageSummary, manageBody]);
  const localPackFile = el('input', {
    type: 'file',
    accept: '.json,application/json',
    class: 'visually-hidden-file',
    tabindex: '-1',
    'aria-hidden': 'true',
    'aria-label': '내 소식 팩 JSON 파일 선택',
    'data-testid': 'local-pack-file',
  }) as HTMLInputElement;

  const openImportModeDialog = (pack: Parameters<typeof importLocalPack>[0]): void => {
    const closeChoice = () => choiceModal.close();
    const run = async (mode: 'merge' | 'replace') => {
      try {
        const result = await importLocalPack(pack, mode);
        closeChoice();
        showToast(
          mode === 'merge'
            ? `내 소식에 ${result.added}개를 합쳤어요.${result.skipped ? ` 겹치는 제목 ${result.skipped}개는 건너뛰었어요.` : ''}`
            : `내 소식을 “${result.pack.title}” 내용으로 바꿨어요. (${result.pack.items.length}개)`,
          'success',
        );
        await refreshManage();
        await options.onChanged();
      } catch (error) {
        showToast(error instanceof Error ? error.message : '소식 팩을 가져오지 못했어요.', 'error');
      }
    };
    const choiceModal = openModal({
      title: '내 소식 팩을 어떻게 가져올까요?',
      size: 'md',
      content: el('div', {}, [
        el('p', { class: 'modal-lead' }, `“${pack.title}” 소식 ${pack.items.length}개를 내 소식에 가져와요.`),
        el('ul', { class: 'check-list' }, [
          el('li', {}, [el('strong', {}, '합치기: '), '지금 내 소식을 두고 새 소식만 더해요. 제목이 같으면 건너뛰고, 최대 20개를 넘으면 안내해요.']),
          el('li', {}, [el('strong', {}, '바꾸기: '), '지금 내 소식을 지우고 이 팩의 소식으로 바꿔요.']),
        ]),
      ]),
      footer: [
        el('button', { type: 'button', class: 'btn btn--outline', on: { click: closeChoice } }, '취소'),
        el(
          'button',
          { type: 'button', class: 'btn btn--outline', 'data-testid': 'local-pack-replace', on: { click: () => void run('replace') } },
          '이 팩으로 바꾸기',
        ),
        el(
          'button',
          { type: 'button', class: 'btn btn--accent', 'data-testid': 'local-pack-merge', on: { click: () => void run('merge') } },
          '기존 내 소식에 합치기',
        ),
      ],
    });
  };

  localPackFile.addEventListener('change', async () => {
    const file = localPackFile.files?.[0];
    localPackFile.value = '';
    if (!file) return;
    if (file.size > 1_000_000) {
      showToast('내 소식 팩 JSON은 1MB 이하여야 해요.', 'error');
      return;
    }
    let text = '';
    try {
      text = await file.text();
    } catch {
      showToast('파일을 읽지 못했어요.', 'error');
      return;
    }
    const parsed = parseNewsPackImport(text);
    if (!parsed.ok) {
      showToast(parsed.error, 'error');
      return;
    }
    openImportModeDialog(parsed.pack);
  });

  const refreshManage = async (): Promise<void> => {
    const catalog = await loadNewsCatalog();
    manageSummary.textContent = `내 소식·가져온 팩 관리 (내 소식 ${catalog.local.length}/${MAX_CUSTOM_NEWS})`;
    clearNode(manageBody);

    const renameError = el('div', { class: 'field-error', role: 'alert', hidden: true });
    const pack = catalog.localPack;
    const packTitleInput = el('input', {
      type: 'text',
      class: 'input',
      id: 'pack-title-input',
      maxlength: 60,
      value: pack.title,
      placeholder: '예: 5학년 2반 소식 팩',
      autocomplete: 'off',
      'aria-label': '내 소식 팩 이름',
      'data-testid': 'pack-title-input',
    }) as HTMLInputElement;
    const packDescInput = el('input', {
      type: 'text',
      class: 'input',
      id: 'pack-description-input',
      maxlength: 120,
      value: pack.description ?? '',
      placeholder: '예: 5학년 2학기 학교·생활 소식 모음',
      autocomplete: 'off',
      'data-testid': 'pack-description-input',
    }) as HTMLInputElement;
    const packAuthorInput = el('input', {
      type: 'text',
      class: 'input',
      id: 'pack-author-input',
      maxlength: 30,
      value: pack.author ?? '',
      placeholder: '예: 5학년 담당 선생님',
      autocomplete: 'off',
      'data-testid': 'pack-author-input',
    }) as HTMLInputElement;
    const packDateInput = el('input', {
      type: 'date',
      class: 'input',
      id: 'pack-created-input',
      value: pack.createdAt ?? '',
      'data-testid': 'pack-created-input',
    }) as HTMLInputElement;
    const renameButton = el(
      'button',
      { type: 'submit', class: 'btn btn--outline btn--sm', 'data-testid': 'pack-title-save' },
      '팩 정보 저장',
    ) as HTMLButtonElement;
    if (!catalog.local.length) {
      packTitleInput.disabled = true;
      packDescInput.disabled = true;
      packAuthorInput.disabled = true;
      packDateInput.disabled = true;
      renameButton.disabled = true;
    }
    const renameForm = el(
      'form',
      { class: 'manage-group manage-pack-rename' },
      [
        el('h4', {}, '내 소식 팩 정보'),
        el('p', { class: 'helper-text' }, '팩 이름·설명·만든 사람·날짜는 ‘내 소식 팩 내보내기’와 ‘수업 팩’ JSON에 함께 담겨요.'),
        el('div', { class: 'pack-rename-row' }, [packTitleInput, renameButton]),
        el('div', { class: 'pack-meta-grid' }, [
          el('div', { class: 'field' }, [fieldLabel('설명', 'pack-description-input', false), packDescInput]),
          el('div', { class: 'field' }, [fieldLabel('만든 사람', 'pack-author-input', false), packAuthorInput]),
          el('div', { class: 'field' }, [fieldLabel('만든 날짜', 'pack-created-input', false), packDateInput]),
        ]),
        renameError,
      ],
    );
    renameForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      renameError.hidden = true;
      renameError.textContent = '';
      try {
        const updated = await updateLocalPackMeta({
          title: packTitleInput.value,
          description: packDescInput.value,
          author: packAuthorInput.value,
          createdAt: packDateInput.value,
        });
        showToast(`소식 팩 정보를 저장했어요: “${updated.title}”`, 'success');
        await refreshManage();
        await options.onChanged();
      } catch (error) {
        renameError.textContent = error instanceof Error ? error.message : '팩 정보를 저장하지 못했어요.';
        renameError.hidden = false;
      }
    });
    manageBody.appendChild(renameForm);

    const importGroup = el('div', { class: 'manage-group' }, [
      el('h4', {}, '내 소식 팩 파일 가져오기'),
      el('p', { class: 'helper-text' }, '다른 기기에서 내보낸 내 소식 팩 JSON을 합치거나 바꿔 넣을 수 있어요.'),
      el('div', { class: 'pack-rename-row' }, [
        el(
          'button',
          {
            type: 'button',
            class: 'btn btn--outline btn--sm',
            'data-testid': 'local-pack-import',
            on: { click: () => localPackFile.click() },
          },
          [icon('fileJson', 16), '내 소식 팩 가져오기 (합치기/바꾸기)'],
        ),
        localPackFile,
      ]),
    ]);
    manageBody.appendChild(importGroup);

    const localList = el('div', { class: 'manage-group' }, [
      el('h4', {}, `내가 직접 넣은 소식 ${catalog.local.length}개`),
    ]);
    if (!catalog.local.length) {
      localList.appendChild(el('p', { class: 'helper-text' }, '아직 직접 넣은 소식이 없어요.'));
    } else {
      const ul = el('ul', { class: 'manage-list' });
      for (const item of catalog.local) {
        ul.appendChild(
          el('li', { class: 'manage-item' }, [
            el('div', { class: 'manage-item-info' }, [
              el('div', { class: 'manage-item-badges' }, [
                categoryBadge(item.category),
                gradeBadge(item.gradeBand),
                exampleBadge(item.isExample),
                item.isExample
                  ? el('span', { class: 'source-note source-note--example' }, '실제 기사가 아닙니다')
                  : null,
              ]),
              el('span', { class: 'manage-item-title' }, item.title),
            ]),
            el('div', { class: 'manage-item-actions' }, [
              el(
                'button',
                {
                  type: 'button',
                  class: 'btn btn--ghost btn--icon',
                  'aria-label': `${item.title} 소식 수정`,
                  title: '수정',
                  'data-testid': `manage-edit-${item.id}`,
                  on: {
                    click: () => {
                      handle.close();
                      openCustomNewsModal({ ...options, editItem: item });
                    },
                  },
                },
                icon('settings', 18),
              ),
              el(
                'button',
                {
                  type: 'button',
                  class: 'btn btn--ghost btn--icon',
                  'aria-label': `${item.title} 소식 복제`,
                  title: '복제',
                  'data-testid': `manage-duplicate-${item.id}`,
                  on: {
                    click: async () => {
                      try {
                        const copy = await duplicateCustomNews(item.id);
                        showToast(`“${copy.title}” 소식을 만들었어요.`, 'success');
                        await refreshManage();
                        await options.onChanged();
                      } catch (error) {
                        showToast(error instanceof Error ? error.message : '복제하지 못했어요.', 'error');
                      }
                    },
                  },
                },
                icon('copy', 18),
              ),
              el(
                'button',
                {
                  type: 'button',
                  class: 'btn btn--ghost btn--icon',
                  'aria-label': `${item.title} 소식 삭제`,
                  title: '삭제',
                  on: {
                    click: async () => {
                      const ok = await openConfirm({
                        title: '이 소식을 삭제할까요?',
                        message: `"${item.title}" 소식을 이 기기에서 지워요. 이미 만든 작품 안의 소식은 그대로 남아요.`,
                        confirmLabel: '삭제',
                      });
                      if (!ok) return;
                      await deleteCustomNews(item.id);
                      await refreshManage();
                      await options.onChanged();
                      showToast('소식을 삭제했어요.', 'success');
                    },
                  },
                },
                icon('trash', 18),
              ),
            ]),
          ]),
        );
      }
      localList.appendChild(ul);
    }
    manageBody.appendChild(localList);

    const importedList = el('div', { class: 'manage-group' }, [
      el('h4', {}, `가져온 소식 팩 ${catalog.imported.length}개`),
    ]);
    if (!catalog.imported.length) {
      importedList.appendChild(el('p', { class: 'helper-text' }, '가져온 소식 팩이 없어요.'));
    } else {
      const ul = el('ul', { class: 'manage-list' });
      for (const imported of catalog.imported) {
        ul.appendChild(
          el('li', { class: 'manage-item' }, [
            el('div', { class: 'manage-item-info' }, [
              el('span', { class: 'manage-item-title' }, imported.title),
              el('span', { class: 'helper-text' }, `소식 ${imported.items.length}개${imported.isExample ? ' · 예시 팩' : ''}`),
            ]),
            el(
              'button',
              {
                type: 'button',
                class: 'btn btn--ghost btn--icon',
                'aria-label': `${imported.title} 팩 삭제`,
                on: {
                  click: async () => {
                    const ok = await openConfirm({
                      title: '가져온 소식 팩을 삭제할까요?',
                      message: `"${imported.title}" 팩과 그 안의 소식 ${imported.items.length}개를 이 기기에서 지워요. 이미 만든 작품은 그대로 남아요.`,
                      confirmLabel: '팩 삭제',
                    });
                    if (!ok) return;
                    await deleteImportedPack(imported.packId);
                    await refreshManage();
                    await options.onChanged();
                    showToast('가져온 소식 팩을 삭제했어요.', 'success');
                  },
                },
              },
              icon('trash', 18),
            ),
          ]),
        );
      }
      importedList.appendChild(ul);
    }
    manageBody.appendChild(importedList);
  };

  let submitting = false;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submitting) return;
    clearError();

    const category = categorySelect.value as NewsCategory;
    const title = titleInput.value.trim();
    const summaries = summaryInputs.map((input) => input.value.trim());
    const sourceLabel = sourceInput.value.trim();
    const statement = statementInput.value.trim();
    const explanation = explanationInput.value.trim();
    grade = (gradeSelect.value || '') as '' | GradeBand;

    if (!confirmCheckbox.checked) {
      showError(
        kind === 'example'
          ? '허구 또는 예시 소식임을 확인하는 체크박스를 눌러 주세요.'
          : '공개된 자료에서 확인한 내용만 적었다는 확인 체크박스를 눌러 주세요.',
      );
      confirmCheckbox.focus();
      return;
    }
    if (!answer) {
      showError('확인 문장이 사실·의견·추측 중 무엇인지 골라 주세요.');
      answerRadios[0]?.focus();
      return;
    }
    const extraChecks: NewsCheck[] = [];
    for (let i = 0; i < extraBlocks.length; i += 1) {
      const block = extraBlocks[i];
      const s = block.statement.value.trim();
      const a = block.answer.value;
      const ex = block.explanation.value.trim();
      if (!s && !a && !ex) continue;
      if (!s || !a || !ex) {
        showError(`추가 확인 문항 ${i + 1}의 문장·정답·해설을 모두 채워 주세요.`);
        block.statement.focus();
        return;
      }
      extraChecks.push({
        statement: cleanText(s, 200),
        answer: a as CheckAnswer,
        explanation: ex.replace(/\s+/g, ' ').trim(),
      });
    }
    const rawTexts = [
      title,
      ...summaries,
      sourceLabel,
      statement,
      explanation,
      ...extraChecks.flatMap((c) => [c.statement, c.explanation]),
    ];
    if (rawTexts.some((text) => containsPersonalPattern(text))) {
      showError('연락처나 이름은 빼고 적어 주세요. 이메일·전화번호처럼 개인정보로 보이는 내용은 저장할 수 없어요.');
      return;
    }

    const raw: NewsItem = {
      id: editing ? editing.id : newLocalNewsId(),
      category,
      title: cleanText(title, 200),
      summary: summaries as [string, string, string],
      sourceLabel: cleanText(sourceLabel, 100),
      isExample: kind === 'example',
      check: {
        statement: cleanText(statement, 200),
        answer: answer as CheckAnswer,
        explanation: explanation.replace(/\s+/g, ' ').trim(),
      },
      ...(extraChecks.length ? { extraChecks } : {}),
      ...(grade ? { gradeBand: grade } : {}),
      ...(editing?.glossary ? { glossary: editing.glossary } : {}),
    };

    submitting = true;
    try {
      const validated = validateNewsItem(raw);
      if (editing) await updateCustomNews(validated);
      else await saveCustomNews(validated);
      handle.close();
      showToast(editing ? '소식을 수정했어요.' : '소식을 저장했어요. 목록에서 확인해 보세요.', 'success');
      await options.onChanged();
    } catch (error) {
      showError(friendlyValidationMessage(error));
    } finally {
      submitting = false;
    }
  });

  const handle = openModal({
    title: editing ? '내 소식 수정' : '내 소식 직접 넣기',
    size: 'xl',
    className: 'custom-news-modal',
    content: el('div', { class: 'custom-news-content' }, [
      el(
        'p',
        { class: 'modal-lead' },
        editing
          ? '내가 넣은 소식을 고쳐요. 수정해도 이미 만든 작품 안의 소식은 그대로 남아요.'
          : '교사나 학생이 직접 짧은 소식을 넣어 만화의 재료로 써요. 내 소식은 최대 20개까지 이 기기에 저장돼요.',
      ),
      form,
      manageDetails,
    ]),
    initialFocus: () => titleInput,
  });

  void refreshManage();
}
