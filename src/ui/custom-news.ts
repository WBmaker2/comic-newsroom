import type { NewsCategory, NewsItem } from '../domain/types';
import { CATEGORY_LABELS, CATEGORY_ORDER } from '../domain/labels';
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
  loadNewsCatalog,
  renameLocalPack,
  saveCustomNews,
} from '../app/data';
import { newLocalNewsId } from '../export/news-pack';
import { categoryBadge, exampleBadge } from './news-card';
import { clearNode, el } from './dom';
import { icon } from './icons';
import { openConfirm, openModal } from './modal';
import { showToast } from './toast';

export interface CustomNewsModalOptions {
  /** 소식을 저장하거나 지운 뒤 홈 목록을 다시 읽게 한다. */
  onChanged: () => void | Promise<void>;
}

type NewsKind = 'example' | 'real';

function bindCounter(
  input: HTMLInputElement | HTMLTextAreaElement,
  max: number,
): HTMLElement {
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

export function openCustomNewsModal(options: CustomNewsModalOptions): void {
  let kind: NewsKind = 'example';
  let answer: '' | 'fact' | 'opinion' = '';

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
  const confirmCheckbox = el('input', { type: 'checkbox', id: 'cn-confirm' });
  const sourceInput = el('input', {
    type: 'text',
    id: 'cn-source',
    class: 'input',
    maxlength: 30,
    value: '교내 예시 자료',
    placeholder: '예: 교내 예시 자료, 학급 게시판',
    autocomplete: 'off',
  });

  const kindRadios: HTMLInputElement[] = [];
  const kindOption = (value: NewsKind, label: string, description: string) => {
    const input = el('input', {
      type: 'radio',
      name: 'cn-kind',
      value,
      checked: value === 'example',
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
  confirmText.textContent = '허구 또는 예시 소식임을 확인했어요 (필수)';

  // ── 기본 입력 ──────────────────────────────────────────────
  const categorySelect = el(
    'select',
    { id: 'cn-category', class: 'input' },
    CATEGORY_ORDER.map((cat) => el('option', { value: cat }, CATEGORY_LABELS[cat])),
  ) as HTMLSelectElement;

  const titleInput = el('input', {
    type: 'text',
    id: 'cn-title',
    class: 'input',
    maxlength: NEWS_LIMITS.title.max,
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
    placeholder: '소식 속 문장 하나를 그대로 적어 보세요',
    autocomplete: 'off',
  }) as HTMLInputElement;

  const explanationInput = el('textarea', {
    id: 'cn-explanation',
    class: 'input textarea',
    maxlength: NEWS_LIMITS.explanation.max,
    rows: 3,
    placeholder: '왜 사실인지, 왜 의견인지 2~3문장으로 설명해 주세요.',
  }) as HTMLTextAreaElement;

  const answerRadios: HTMLInputElement[] = [];
  const answerOption = (value: 'fact' | 'opinion', label: string, hint: string) => {
    const input = el('input', {
      type: 'radio',
      name: 'cn-answer',
      value,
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
        el('legend', { class: 'field-label' }, [ '어떤 소식인가요?', el('span', { class: 'req', 'aria-hidden': 'true' }, ' *') ]),
        el('div', { class: 'radio-card-grid' }, [
          kindOption('example', '허구·예시 소식', '직접 지어낸 이야기예요. 화면과 인쇄물에 “예시 소식” 배지가 붙어요.'),
          kindOption('real', '공개 자료의 실제 소식', '공개된 자료에서 확인한 내용만 적어요. 출처 라벨을 꼭 남겨요.'),
        ]),
      ]),
      el('div', { class: 'form-grid' }, [
        el('div', { class: 'field' }, [
          fieldLabel('분야', 'cn-category'),
          categorySelect,
        ]),
        el('div', { class: 'field' }, [
          el('div', { class: 'label-row' }, [
            fieldLabel('출처 라벨', 'cn-source'),
            bindCounter(sourceInput as HTMLInputElement, NEWS_LIMITS.sourceLabel.max),
          ]),
          sourceInput,
          el('p', { class: 'helper-text' }, '예: 교내 예시 자료, 학급 게시판'),
        ]),
      ]),
      el('div', { class: 'field' }, [
        el('div', { class: 'label-row' }, [
          fieldLabel('제목', 'cn-title'),
          bindCounter(titleInput, NEWS_LIMITS.title.max),
        ]),
        titleInput,
      ]),
      el('div', { class: 'field' }, [
        el('div', { class: 'label-row' }, [
          fieldLabel('3줄 요약', 'cn-summary-1'),
        ]),
        el('div', { class: 'summary-inputs' }, summaryInputs.map((input, index) =>
          el('div', { class: 'summary-input-row' }, [
            el('span', { class: 'summary-index', 'aria-hidden': 'true' }, String(index + 1)),
            input,
            bindCounter(input, NEWS_LIMITS.summary.max),
          ]),
        )),
      ]),
      el('div', { class: 'field' }, [
        el('div', { class: 'label-row' }, [
          fieldLabel('사실/의견 확인 문장', 'cn-statement'),
          bindCounter(statementInput, NEWS_LIMITS.statement.max),
        ]),
        el('div', { class: 'statement-row' }, [
          statementInput,
          el('div', { class: 'copy-chips', role: 'group', 'aria-label': '요약에서 확인 문장 가져오기' }, copyButtons),
        ]),
        el('p', { class: 'helper-text' }, '소식 속 문장 하나를 그대로 옮겨 적고, 사실인지 의견인지 골라요.'),
      ]),
      el('fieldset', { class: 'choice-fieldset' }, [
        el('legend', { class: 'field-label' }, ['확인 문장의 정답', el('span', { class: 'req', 'aria-hidden': 'true' }, ' *')]),
        el('div', { class: 'seg seg--two' }, [
          answerOption('fact', '사실', '확인할 수 있는 일·수치·날짜'),
          answerOption('opinion', '의견', '가치 판단·느낌·전망'),
        ]),
      ]),
      el('div', { class: 'field' }, [
        el('div', { class: 'label-row' }, [
          fieldLabel('퀴즈 해설', 'cn-explanation'),
          bindCounter(explanationInput, NEWS_LIMITS.explanation.max),
        ]),
        explanationInput,
        el('p', { class: 'helper-text', id: dateHelperId }, '2~3문장으로 이유를 설명해 주세요. 예: “의견이에요. ‘좋은 변화’는 사람마다 다르게 느낄 수 있어요.”'),
      ]),
      el('label', { class: 'check-row', for: 'cn-confirm' }, [
        confirmCheckbox,
        el('span', {}, confirmText),
      ]),
      formError,
      el('div', { class: 'form-actions' }, [
        el(
          'button',
          { type: 'button', class: 'btn btn--outline', on: { click: () => handle.close() } },
          '취소',
        ),
        el(
          'button',
          { type: 'submit', class: 'btn btn--accent', 'data-testid': 'save-custom-news' },
          [icon('plus', 18), '소식 저장하기'],
        ),
      ]),
    ],
  );

  // ── 관리 목록 ──────────────────────────────────────────────
  const manageSummary = el('summary', { class: 'manage-summary' }, '내 소식·가져온 팩 관리');
  const manageBody = el('div', { class: 'manage-body' });
  const manageDetails = el('details', { class: 'manage-details' }, [manageSummary, manageBody]);

  const refreshManage = async (): Promise<void> => {
    const catalog = await loadNewsCatalog();
    manageSummary.textContent = `내 소식·가져온 팩 관리 (내 소식 ${catalog.local.length}/${MAX_CUSTOM_NEWS})`;
    clearNode(manageBody);

    const renameError = el('div', { class: 'field-error', role: 'alert', hidden: true });
    const packTitleInput = el('input', {
      type: 'text',
      class: 'input',
      id: 'pack-title-input',
      maxlength: 60,
      value: catalog.localPack.title,
      placeholder: '예: 5학년 2반 소식 팩',
      autocomplete: 'off',
      'aria-label': '내 소식 팩 이름',
      'data-testid': 'pack-title-input',
    }) as HTMLInputElement;
    const renameHint = el(
      'p',
      { class: 'helper-text' },
      '팩 이름은 ‘내 소식 팩 내보내기’ JSON 파일의 제목으로 쓰여요. 학급·학년 이름을 붙여 보세요.',
    );
    const renameButton = el(
      'button',
      { type: 'submit', class: 'btn btn--outline btn--sm', 'data-testid': 'pack-title-save' },
      '이름 저장',
    ) as HTMLButtonElement;
    if (!catalog.local.length) {
      packTitleInput.disabled = true;
      renameButton.disabled = true;
      renameHint.textContent = '소식을 먼저 하나 넣으면 팩 이름을 바꿀 수 있어요.';
    }
    const renameForm = el(
      'form',
      { class: 'manage-group manage-pack-rename' },
      [
        el('h4', {}, '내 소식 팩 이름'),
        renameHint,
        el('div', { class: 'pack-rename-row' }, [packTitleInput, renameButton]),
        renameError,
      ],
    );
    renameForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      renameError.hidden = true;
      renameError.textContent = '';
      try {
        const renamed = await renameLocalPack(packTitleInput.value);
        showToast(`소식 팩 이름을 “${renamed.title}”으로 저장했어요.`, 'success');
        await refreshManage();
        await options.onChanged();
      } catch (error) {
        renameError.textContent = error instanceof Error ? error.message : '이름을 저장하지 못했어요.';
        renameError.hidden = false;
      }
    });
    manageBody.appendChild(renameForm);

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
                exampleBadge(item.isExample),
                item.isExample
                  ? el('span', { class: 'source-note source-note--example' }, '실제 기사가 아닙니다')
                  : null,
              ]),
              el('span', { class: 'manage-item-title' }, item.title),
            ]),
            el(
              'button',
              {
                type: 'button',
                class: 'btn btn--ghost btn--icon',
                'aria-label': `${item.title} 소식 삭제`,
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
      for (const pack of catalog.imported) {
        ul.appendChild(
          el('li', { class: 'manage-item' }, [
            el('div', { class: 'manage-item-info' }, [
              el('span', { class: 'manage-item-title' }, pack.title),
              el('span', { class: 'helper-text' }, `소식 ${pack.items.length}개${pack.isExample ? ' · 예시 팩' : ''}`),
            ]),
            el(
              'button',
              {
                type: 'button',
                class: 'btn btn--ghost btn--icon',
                'aria-label': `${pack.title} 팩 삭제`,
                on: {
                  click: async () => {
                    const ok = await openConfirm({
                      title: '가져온 소식 팩을 삭제할까요?',
                      message: `"${pack.title}" 팩과 그 안의 소식 ${pack.items.length}개를 이 기기에서 지워요. 이미 만든 작품은 그대로 남아요.`,
                      confirmLabel: '팩 삭제',
                    });
                    if (!ok) return;
                    await deleteImportedPack(pack.packId);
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
      showError('확인 문장이 사실인지 의견인지 골라 주세요.');
      answerRadios[0]?.focus();
      return;
    }
    const rawTexts = [title, ...summaries, sourceLabel, statement, explanation];
    if (rawTexts.some((text) => containsPersonalPattern(text))) {
      showError('연락처나 이름은 빼고 적어 주세요. 이메일·전화번호처럼 개인정보로 보이는 내용은 저장할 수 없어요.');
      return;
    }

    const raw: NewsItem = {
      id: newLocalNewsId(),
      category,
      title: cleanText(title, 200),
      summary: summaries as [string, string, string],
      sourceLabel: cleanText(sourceLabel, 100),
      isExample: kind === 'example',
      check: {
        statement: cleanText(statement, 200),
        answer,
        explanation: explanation.replace(/\s+/g, ' ').trim(),
      },
    };

    submitting = true;
    try {
      const validated = validateNewsItem(raw);
      await saveCustomNews(validated);
      handle.close();
      showToast('소식을 저장했어요. 목록에서 확인해 보세요.', 'success');
      await options.onChanged();
    } catch (error) {
      showError(friendlyValidationMessage(error));
    } finally {
      submitting = false;
    }
  });

  const handle = openModal({
    title: '내 소식 직접 넣기',
    size: 'xl',
    className: 'custom-news-modal',
    content: el('div', { class: 'custom-news-content' }, [
      el('p', { class: 'modal-lead' }, '교사나 학생이 직접 짧은 소식을 넣어 만화의 재료로 써요. 내 소식은 최대 20개까지 이 기기에 저장돼요.'),
      form,
      manageDetails,
    ]),
    initialFocus: () => titleInput,
  });

  void refreshManage();
}
