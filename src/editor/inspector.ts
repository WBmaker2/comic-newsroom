import type {
  BubbleElement,
  CaptionElement,
  ComicElement,
  ComicProject,
  FigureElement,
  PanelBackground,
} from '../domain/types';
import {
  BUBBLE_KIND_LABELS,
  BUBBLE_KINDS,
  EFFECT_LABELS,
  EFFECT_ORDER,
  FACE_LABELS,
  FACE_ORDER,
  POSE_LABELS,
  POSE_ORDER,
  PROP_LABELS,
  PROP_ORDER,
  TAIL_LABELS,
  TAIL_ORDER,
} from '../domain/labels';
import { backgroundKey, elementBaseLabel, textCount } from '../domain/elements';
import {
  BUBBLE_FONT_DEFAULT,
  BUBBLE_FONT_MAX,
  BUBBLE_FONT_MIN,
  BUBBLE_MAX_CHARS,
  CAPTION_FONT_DEFAULT,
  CAPTION_FONT_MAX,
  CAPTION_FONT_MIN,
  CAPTION_MAX_CHARS,
} from '../domain/layout';
import { formatMastheadDate } from '../domain/news';
import { DEFAULT_PAPER_NAME, PROJECT_LIMITS } from '../domain/project';
import { createBackgroundPicker } from '../ui/background-picker';
import { clearNode, el as h } from '../ui/dom';
import { icon } from '../ui/icons';

export type MastheadField = 'paperName' | 'authorAlias' | 'title' | 'subtitle';
export type GeometryField = 'x' | 'y' | 'w' | 'h' | 'rot';
export type InspectorAction = 'front' | 'back' | 'duplicate' | 'delete' | 'flip';

export interface PatchOptions {
  coalesce?: boolean;
  autoSize?: boolean;
  repositionCaption?: boolean;
}

export interface TextInputResult {
  text: string;
  count: number;
  max: number;
  error?: string;
}

export interface MastheadInputResult {
  ok: boolean;
  value: string;
  max: number;
  error?: string;
}

export interface InspectorCallbacks {
  getProject(): ComicProject;
  getSelected(): ComicElement | null;
  getSelectedName(): string | null;
  getActivePanelId(): string;
  onTextInput(id: string, text: string): TextInputResult;
  onPatchElement(id: string, patch: Record<string, unknown>, opts?: PatchOptions): void;
  onGeometry(field: GeometryField, value: number): void;
  onAction(action: InspectorAction): void;
  onBackground(background: PanelBackground): void;
  onMastheadInput(field: MastheadField, value: string): MastheadInputResult;
  onOpenPrompts(): void;
}

interface GeometryInputs {
  x: HTMLInputElement;
  y: HTMLInputElement;
  w: HTMLInputElement;
  h: HTMLInputElement;
  rot: HTMLInputElement;
}

function formatNumber(value: number): string {
  return String(Math.round(value * 10) / 10);
}

function setCounter(counter: HTMLElement, count: number, max: number): void {
  counter.textContent = `${count}/${max}`;
  counter.classList.toggle('is-near', count >= max * 0.9);
}

function fieldHeader(label: string, forId?: string, counter?: HTMLElement, required = false): HTMLElement {
  return h('div', { class: 'label-row' }, [
    forId
      ? h('label', { class: 'field-label', for: forId }, [
          label,
          required ? h('span', { class: 'req', 'aria-hidden': 'true' }, ' *') : null,
        ])
      : h('span', { class: 'field-label' }, label),
    counter ?? null,
  ]);
}

/** 오른쪽 속성 패널. 선택 요소 유형에 맞는 입력과 접근성 조작을 제공한다. */
export class Inspector {
  private geometryInputs: GeometryInputs | null = null;

  constructor(
    private readonly root: HTMLElement,
    private readonly cbs: InspectorCallbacks,
  ) {}

  render(): void {
    const project = this.cbs.getProject();
    const selected = this.cbs.getSelected();
    this.geometryInputs = null;
    clearNode(this.root);

    if (selected) this.buildElementInspector(project, selected);
    else this.buildGeneralInspector(project);
  }

  /** 캔버스 드래그·자동 크기 변경 뒤 숫자 입력 값을 실제 값과 맞춘다. */
  syncGeometry(element?: ComicElement | null, force = false): void {
    if (!this.geometryInputs) return;
    const target = element === undefined ? this.cbs.getSelected() : element;
    if (!target) return;
    const inputs = this.geometryInputs;
    (Object.keys(inputs) as GeometryField[]).forEach((field) => {
      const input = inputs[field];
      if (!force && document.activeElement === input) return;
      input.value = formatNumber(target[field]);
    });
  }

  /** "속성 편집으로" 버튼이 호출한다. 첫 입력 컨트롤이나 패널 자체로 초점을 옮긴다. */
  focusFirst(): void {
    const target = this.root.querySelector<HTMLElement>(
      'textarea:not([disabled]), select:not([disabled]), input:not([disabled]), button:not([disabled])',
    );
    if (target) target.focus();
    else this.root.focus();
  }

  focusTitle(): void {
    const title = this.root.querySelector<HTMLElement>('#inspector-title');
    (title ?? this.root).focus();
  }

  // ── 선택 요소 속성 ────────────────────────────────────────
  private buildElementInspector(project: ComicProject, selected: ComicElement): void {
    const panelIndex = project.panels.findIndex((panel) =>
      panel.elements.some((element) => element.id === selected.id),
    );
    const name = this.cbs.getSelectedName() ?? elementBaseLabel(selected.type);
    this.root.appendChild(
      h('div', { class: 'inspector-head' }, [
        h('p', { class: 'eyebrow' }, `속성 · ${panelIndex + 1}번째 칸`),
        h('h2', { class: 'inspector-title', id: 'inspector-title', tabindex: '-1' }, name),
      ]),
    );

    if (selected.type === 'figure') this.buildFigureFields(selected);
    else if (selected.type === 'bubble') this.buildBubbleFields(selected);
    else if (selected.type === 'caption') this.buildCaptionFields(selected);
    else if (selected.type === 'prop') this.buildPropFields(selected);
    else this.buildEffectFields(selected);

    this.buildGeometrySection(selected);
    this.buildActionSection(selected);
  }

  private selectField(
    id: string,
    label: string,
    options: Array<{ value: string; label: string }>,
    value: string,
    onChange: (value: string) => void,
  ): HTMLElement {
    const select = h(
      'select',
      {
        id,
        class: 'input',
        'data-testid': id,
        on: { change: (event) => onChange((event.currentTarget as HTMLSelectElement).value) },
      },
      options.map((option) =>
        h('option', { value: option.value, selected: option.value === value }, option.label),
      ),
    );
    return h('div', { class: 'field' }, [fieldHeader(label, id), select]);
  }

  private buildFigureFields(el: FigureElement): void {
    const section = h('section', { class: 'inspector-section' }, [
      h('h3', { class: 'inspector-section-title' }, '스틱맨'),
      this.selectField(
        'insp-pose',
        '포즈',
        POSE_ORDER.map((pose) => ({ value: pose, label: POSE_LABELS[pose] })),
        el.pose,
        (value) => this.cbs.onPatchElement(el.id, { pose: value }),
      ),
      this.selectField(
        'insp-face',
        '표정',
        FACE_ORDER.map((face) => ({ value: face, label: FACE_LABELS[face] })),
        el.face,
        (value) => this.cbs.onPatchElement(el.id, { face: value }),
      ),
    ]);
    const flipBtn = h(
      'button',
      {
        type: 'button',
        class: 'btn btn--outline btn--block',
        'aria-pressed': String(el.flipX === true),
        'data-testid': 'figure-flip',
        on: { click: () => this.cbs.onAction('flip') },
      },
      [icon('flip', 18), h('span', {}, el.flipX ? '좌우 반전 켜짐' : '좌우 반전')],
    );
    section.appendChild(flipBtn);
    this.root.appendChild(section);
  }

  private buildTextArea(el: BubbleElement | CaptionElement, max: number, testId: string): HTMLElement {
    const errorId = `insp-${testId}-error`;
    const error = h('div', { class: 'field-error', id: errorId, role: 'alert', hidden: true });
    const count = textCount(el.text);
    const counter = h('span', { class: 'counter', 'aria-hidden': 'true' }, `${count}/${max}`);
    setCounter(counter, count, max);
    const textarea = h('textarea', {
      id: `insp-${el.type}-text`,
      class: 'input textarea',
      rows: 4,
      maxlength: max,
      'aria-describedby': errorId,
      'data-testid': testId,
      value: el.text,
    }) as HTMLTextAreaElement;

    textarea.addEventListener('input', () => {
      const result = this.cbs.onTextInput(el.id, textarea.value);
      setCounter(counter, result.count, result.max);
      if (result.error) {
        error.textContent = result.error;
        error.hidden = false;
        textarea.setAttribute('aria-invalid', 'true');
      } else {
        error.textContent = '';
        error.hidden = true;
        textarea.removeAttribute('aria-invalid');
      }
    });
    textarea.addEventListener('blur', () => {
      const current = this.cbs.getSelected();
      if (current && (current.type === 'bubble' || current.type === 'caption')) {
        textarea.value = current.text;
        const currentCount = textCount(current.text);
        setCounter(counter, currentCount, max);
      }
      error.textContent = '';
      error.hidden = true;
      textarea.removeAttribute('aria-invalid');
    });

    return h('div', { class: 'field' }, [
      fieldHeader('글 내용', `insp-${el.type}-text`, counter),
      textarea,
      error,
    ]);
  }

  private buildFontAndVertical(el: BubbleElement | CaptionElement, isBubble: boolean): HTMLElement {
    const min = isBubble ? BUBBLE_FONT_MIN : CAPTION_FONT_MIN;
    const max = isBubble ? BUBBLE_FONT_MAX : CAPTION_FONT_MAX;
    const fallback = isBubble ? BUBBLE_FONT_DEFAULT : CAPTION_FONT_DEFAULT;
    const value = Math.min(max, Math.max(min, el.fontSize ?? fallback));
    const output = h('output', { class: 'range-output', for: 'insp-font-size' }, value.toFixed(1));
    const range = h('input', {
      type: 'range',
      id: 'insp-font-size',
      class: 'range',
      min,
      max,
      step: 0.2,
      value,
      'data-testid': 'font-size-range',
      on: {
        input: (event) => {
          const next = Number((event.currentTarget as HTMLInputElement).value);
          output.textContent = next.toFixed(1);
          this.cbs.onPatchElement(el.id, { fontSize: next }, { coalesce: true, autoSize: true });
        },
      },
    });
    const verticalId = 'insp-vertical';
    const vertical = h('input', {
      type: 'checkbox',
      id: verticalId,
      checked: el.vertical === true,
      'data-testid': 'vertical-toggle',
      on: {
        change: (event) => {
          const checked = (event.currentTarget as HTMLInputElement).checked;
          this.cbs.onPatchElement(el.id, { vertical: checked }, { coalesce: false, autoSize: true });
        },
      },
    });
    return h('div', { class: 'inspector-subsection' }, [
      h('div', { class: 'field' }, [
        fieldHeader('글자 크기', 'insp-font-size', output),
        range,
      ]),
      h('label', { class: 'check-row check-row--compact', for: verticalId }, [
        vertical,
        h('span', {}, '세로쓰기 (글자를 위에서 아래로)'),
      ]),
    ]);
  }

  private buildBubbleFields(el: BubbleElement): void {
    const tailButtons = TAIL_ORDER.map((tail) =>
      h(
        'button',
        {
          type: 'button',
          class: 'seg-btn seg-btn--tail',
          'aria-pressed': String(el.tail === tail),
          'aria-label': `꼬리 방향: ${TAIL_LABELS[tail]}`,
          dataset: { tail, testid: `tail-${tail}` },
          on: { click: () => this.cbs.onPatchElement(el.id, { tail }) },
        },
        [
          h('span', { class: `tail-arrow tail-arrow--${tail}`, 'aria-hidden': 'true' }, icon('arrowDown', 16)),
          h('span', {}, TAIL_LABELS[tail]),
        ],
      ),
    );
    const section = h('section', { class: 'inspector-section' }, [
      h('h3', { class: 'inspector-section-title' }, '말풍선'),
      this.selectField(
        'insp-bubble-kind',
        '종류',
        BUBBLE_KINDS.map((kind) => ({ value: kind, label: BUBBLE_KIND_LABELS[kind] })),
        el.kind,
        (value) => this.cbs.onPatchElement(el.id, { kind: value }),
      ),
      h('div', { class: 'field' }, [
        h('span', { class: 'field-label' }, '꼬리 방향'),
        h('div', { class: 'seg seg--two seg--tails', role: 'group', 'aria-label': '말풍선 꼬리 방향' }, tailButtons),
      ]),
      this.buildTextArea(el, BUBBLE_MAX_CHARS, 'bubble-text'),
      this.buildFontAndVertical(el, true),
    ]);
    this.root.appendChild(section);
  }

  private buildCaptionFields(el: CaptionElement): void {
    const section = h('section', { class: 'inspector-section' }, [
      h('h3', { class: 'inspector-section-title' }, '자막 상자'),
      this.selectField(
        'insp-caption-position',
        '자막 위치',
        [
          { value: 'top', label: '위 (노란 상자)' },
          { value: 'bottom', label: '아래 (흰 상자)' },
        ],
        el.position,
        (value) =>
          this.cbs.onPatchElement(
            el.id,
            { position: value },
            { coalesce: false, autoSize: true, repositionCaption: true },
          ),
      ),
      this.buildTextArea(el, CAPTION_MAX_CHARS, 'caption-text'),
      this.buildFontAndVertical(el, false),
    ]);
    this.root.appendChild(section);
  }

  private buildPropFields(el: Extract<ComicElement, { type: 'prop' }>): void {
    const section = h('section', { class: 'inspector-section' }, [
      h('h3', { class: 'inspector-section-title' }, '소품'),
      this.selectField(
        'insp-prop-kind',
        '소품 고르기',
        PROP_ORDER.map((kind) => ({ value: kind, label: PROP_LABELS[kind] })),
        el.kind,
        (value) => this.cbs.onPatchElement(el.id, { kind: value }),
      ),
    ]);
    this.root.appendChild(section);
  }

  private buildEffectFields(el: Extract<ComicElement, { type: 'effect' }>): void {
    const section = h('section', { class: 'inspector-section' }, [
      h('h3', { class: 'inspector-section-title' }, '효과'),
      this.selectField(
        'insp-effect-kind',
        '효과 고르기',
        EFFECT_ORDER.map((kind) => ({ value: kind, label: EFFECT_LABELS[kind] })),
        el.kind,
        (value) => this.cbs.onPatchElement(el.id, { kind: value }),
      ),
    ]);
    this.root.appendChild(section);
  }

  private buildGeometrySection(selected: ComicElement): void {
    const defs: Array<{ field: GeometryField; label: string; min: number; max: number; step: number; aria: string }> = [
      { field: 'x', label: 'X (%)', min: 0, max: 100, step: 1, aria: '가로 위치 X' },
      { field: 'y', label: 'Y (%)', min: 0, max: 100, step: 1, aria: '세로 위치 Y' },
      { field: 'w', label: '너비 W (%)', min: 4, max: 100, step: 1, aria: '너비 W' },
      { field: 'h', label: '높이 H (%)', min: 4, max: 100, step: 1, aria: '높이 H' },
      { field: 'rot', label: '회전 (°)', min: -180, max: 180, step: 15, aria: '회전 각도' },
    ];
    const inputs = {} as GeometryInputs;
    const grid = h('div', { class: 'geometry-grid' });
    for (const def of defs) {
      const input = h('input', {
        type: 'number',
        id: `insp-${def.field}`,
        class: 'input input--num',
        min: def.min,
        max: def.max,
        step: def.step,
        value: formatNumber(selected[def.field]),
        inputmode: 'decimal',
        'aria-label': def.aria,
        'data-testid': `geometry-${def.field}`,
      }) as HTMLInputElement;
      input.addEventListener('input', () => {
        const raw = input.value.trim();
        if (raw === '' || raw === '-' || raw === '.' || raw === '-.') return;
        const value = Number(raw);
        if (Number.isFinite(value)) this.cbs.onGeometry(def.field, value);
      });
      input.addEventListener('change', () => {
        if (input.value.trim() === '') {
          this.syncGeometry(this.cbs.getSelected(), true);
          return;
        }
        const value = Number(input.value);
        if (Number.isFinite(value)) this.cbs.onGeometry(def.field, value);
        this.syncGeometry(this.cbs.getSelected(), true);
      });
      inputs[def.field] = input;
      grid.appendChild(
        h('div', { class: `field field--geo${def.field === 'rot' ? ' field--wide' : ''}` }, [
          h('label', { class: 'field-label', for: `insp-${def.field}` }, def.label),
          input,
        ]),
      );
    }
    this.geometryInputs = inputs;
    this.root.appendChild(
      h('section', { class: 'inspector-section' }, [
        h('h3', { class: 'inspector-section-title' }, '위치 · 크기 · 회전'),
        grid,
        h('p', { class: 'helper-text' }, '숫자를 바꾸거나 캔버스에서 요소를 선택한 뒤 방향키로도 움직일 수 있어요. (Shift+방향키 10칸)'),
      ]),
    );
  }

  private buildActionSection(selected: ComicElement): void {
    const actionButton = (
      label: string,
      iconName: 'arrowUp' | 'arrowDown' | 'copy' | 'trash',
      testId: string,
      action: InspectorAction,
      extraClass = '',
      title = '',
    ) =>
      h(
        'button',
        {
          type: 'button',
          class: `btn btn--outline btn--sm action-btn ${extraClass}`.trim(),
          'data-testid': testId,
          title,
          on: { click: () => this.cbs.onAction(action) },
        },
        [icon(iconName, 18), label],
      );

    this.root.appendChild(
      h('section', { class: 'inspector-section' }, [
        h('h3', { class: 'inspector-section-title' }, '순서와 편집'),
        h('div', { class: 'action-grid' }, [
          actionButton('앞으로', 'arrowUp', 'layer-front', 'front', '', '맨 앞으로 가져오기'),
          actionButton('뒤로', 'arrowDown', 'layer-back', 'back', '', '맨 뒤로 보내기'),
          actionButton('복제', 'copy', 'element-duplicate', 'duplicate', '', '선택한 요소 복제 (Ctrl/⌘+D)'),
          actionButton('삭제', 'trash', 'element-delete', 'delete', 'btn--danger-outline', '선택한 요소 삭제 (Delete)'),
        ]),
      ]),
    );
    void selected;
  }

  // ── 선택 없음: 칸 배경 + 머리말 ──────────────────────────
  private buildGeneralInspector(project: ComicProject): void {
    const panel =
      project.panels.find((item) => item.id === this.cbs.getActivePanelId()) ?? project.panels[0];
    const panelIndex = panel ? project.panels.indexOf(panel) : 0;

    this.root.appendChild(
      h('div', { class: 'inspector-head' }, [
        h('p', { class: 'eyebrow' }, '속성 · 선택 없음'),
        h('h2', { class: 'inspector-title', id: 'inspector-title', tabindex: '-1' }, '칸 배경과 머리말'),
      ]),
    );

    let picker: HTMLElement | null = null;
    if (panel) {
      picker = createBackgroundPicker(panel.background, (background) => {
        this.cbs.onBackground(background);
        const key = backgroundKey(background);
        picker?.querySelectorAll<HTMLButtonElement>('.bg-option').forEach((button) => {
          button.setAttribute('aria-pressed', String(button.dataset.bgKey === key));
        });
      }, `${panelIndex + 1}번째 칸 배경 고르기`);
      this.root.appendChild(
        h('section', { class: 'inspector-section' }, [
          h('h3', { class: 'inspector-section-title' }, `${panelIndex + 1}번째 칸 배경`),
          h('p', { class: 'helper-text' }, '캔버스에서 다른 칸을 누르면 그 칸의 배경을 바꿀 수 있어요.'),
          picker,
        ]),
      );
    }

    const mastheadFields: HTMLElement[] = [
      this.buildMastheadField('paperName', '제호', DEFAULT_PAPER_NAME, project.masthead.paperName, PROJECT_LIMITS.paperName.max, undefined, '(비우면 기본 제호로 돌아가요)'),
      this.buildMastheadField('title', '작품 제목', '예: 우리 급식실 이야기', project.title, PROJECT_LIMITS.title.max, undefined, '작품 목록과 JSON 파일 이름을 구분할 때 보여요.'),
      this.buildMastheadField('subtitle', '부제', '예: 수요일 점심의 작은 변화', project.subtitle ?? '', PROJECT_LIMITS.subtitle.max, true, '인쇄물 머리말에 작은 줄로 들어가요.'),
      this.buildMastheadField('authorAlias', '작가 별명', '예: 만화반', project.masthead.authorAlias, PROJECT_LIMITS.authorAlias.max, true, '비워 두어도 돼요. 실명 대신 별명을 쓰고 연락처는 넣지 않아요.'),
    ];

    const dateValue = formatMastheadDate(project.masthead.dateLabel);
    this.root.appendChild(
      h('section', { class: 'inspector-section' }, [
        h('h3', { class: 'inspector-section-title' }, '만화 신문 머리말'),
        h('div', { class: 'masthead-fields' }, [
          ...mastheadFields,
          h('div', { class: 'field' }, [
            fieldHeader('날짜', undefined),
            h('div', { class: 'readonly-value', 'aria-label': `날짜 ${dateValue}` }, [icon('history', 16), dateValue]),
            h('p', { class: 'helper-text' }, '오늘 날짜가 자동으로 들어가요.'),
          ]),
        ]),
      ]),
    );

    this.root.appendChild(
      h('section', { class: 'inspector-section' }, [
        h('h3', { class: 'inspector-section-title' }, '이야기가 막힐 때'),
        h(
          'button',
          {
            type: 'button',
            class: 'btn btn--outline btn--block',
            'data-testid': 'inspector-prompts',
            on: { click: () => this.cbs.onOpenPrompts() },
          },
          [icon('sparkles', 18), '이야기 프롬프트 카드 열기'],
        ),
        h('p', { class: 'helper-text' }, '관점을 바꾸면 같은 소식도 새로운 첫 컷이 보여요.'),
      ]),
    );
  }

  private buildMastheadField(
    field: MastheadField,
    label: string,
    placeholder: string,
    value: string,
    max: number,
    optional = false,
    helper?: string,
  ): HTMLElement {
    const inputId = `insp-${field}`;
    const errorId = `insp-${field}-error`;
    const error = h('div', { class: 'field-error', id: errorId, role: 'alert', hidden: true });
    const counter = h('span', { class: 'counter', 'aria-hidden': 'true' });
    setCounter(counter, textCount(value), max);
    const input = h('input', {
      type: 'text',
      id: inputId,
      class: 'input',
      maxlength: max,
      placeholder,
      value,
      autocomplete: 'off',
      spellcheck: 'false',
      'aria-describedby': errorId,
      'data-testid': `masthead-${field}`,
    }) as HTMLInputElement;

    const clearError = () => {
      error.textContent = '';
      error.hidden = true;
      input.removeAttribute('aria-invalid');
    };
    const showError = (message: string) => {
      error.textContent = message;
      error.hidden = false;
      input.setAttribute('aria-invalid', 'true');
    };

    input.addEventListener('input', () => {
      const result = this.cbs.onMastheadInput(field, input.value);
      if (result.ok) {
        clearError();
        setCounter(counter, textCount(input.value), result.max);
      } else {
        showError(result.error ?? '입력한 내용을 다시 확인해 주세요.');
        setCounter(counter, textCount(input.value), result.max);
      }
    });
    input.addEventListener('blur', () => {
      const fresh = this.cbs.getProject();
      const actual =
        field === 'title'
          ? fresh.title
          : field === 'subtitle'
            ? fresh.subtitle ?? ''
            : fresh.masthead[field];
      input.value = actual;
      setCounter(counter, textCount(actual), max);
      clearError();
    });

    return h('div', { class: 'field' }, [
      fieldHeader(label, inputId, counter, !optional),
      input,
      helper ? h('p', { class: 'helper-text' }, helper) : null,
      error,
    ]);
  }
}

