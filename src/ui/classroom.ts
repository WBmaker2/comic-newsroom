import type { AppContext, MountedView } from '../app/context';
import {
  WALL_LAYOUTS,
  getWallLayout,
  prepareWallBannerPrint,
  prepareWallGuidePrint,
  type WallLayoutId,
} from '../export/wall-guide';
import { prepareFeedbackCardsPrint } from '../export/feedback-cards';
import { cleanText, containsPersonalPattern } from '../domain/news';
import { clearNode, el } from './dom';
import { icon } from './icons';
import { openPromptCardsModal } from './prompt-cards';
import { openModal } from './modal';
import { createSiteFooter, createSiteHeader } from './site-header';

interface FlowStep {
  minutes: string;
  title: string;
  teacher: string;
  students: string;
}

const FLOW_STEPS: FlowStep[] = [
  {
    minutes: '5분',
    title: '소식 읽기',
    teacher: '오늘의 소식이나 내 소식을 화면에 띄우고 3줄 요약을 함께 읽어요.',
    students: '제목과 3줄 요약을 읽고, 핵심 사건을 한 문장으로 말해 봐요.',
  },
  {
    minutes: '5분',
    title: '사실·의견 확인',
    teacher: '확인 퀴즈를 각자 풀게 한 뒤 해설을 함께 확인해요. 점수는 매기지 않아요.',
    students: '문장을 사실 또는 의견으로 고르고, 왜 그렇게 생각했는지 짝과 이야기해요.',
  },
  {
    minutes: '10분',
    title: '템플릿·스케치',
    teacher: '템플릿 6종을 보여 주고, 칸마다 어떤 장면을 넣을지 종이나 메모에 먼저 스케치하게 해요.',
    students: '템플릿을 고르고 3~6칸에 들어갈 장면과 대사를 간단히 적어요.',
  },
  {
    minutes: '15분',
    title: '만화 제작',
    teacher: '스틱맨·말풍선·자막·소품으로 칸을 채우게 하고, 출처와 예시 소식 배지가 남는지 확인해요.',
    students: '만화를 완성하고 미리보기에서 말풍선 글자가 칸을 넘지 않는지 확인해요.',
  },
  {
    minutes: '5분',
    title: '전시·감상',
    teacher: 'PNG나 A4 인쇄물로 모아 벽보를 만들고, 아래 발표 질문으로 이야기를 나눠요.',
    students: '친구 만화에서 사실과 상상(과장)이 어떻게 표현됐는지 찾아 칭찬 한 가지와 질문 한 가지를 말해요.',
  },
];

const PRESENTATION_QUESTIONS = [
  '이 만화에서 가장 중요한 사실은 무엇인가요?',
  '어떤 부분을 과장하거나 상상해서 표현했나요?',
  '사실과 의견을 어떻게 구분해 말풍선과 자막에 담았나요?',
  '다른 모둠의 만화를 보고 새롭게 알게 된 점은 무엇인가요?',
  '같은 소식을 다른 사람의 시선으로 그리면 어떻게 달라질까요?',
];

const SAFETY_RULES = [
  '친구·선생님의 실명, 전화번호, 이메일, 확인되지 않은 소문은 적지 않아요.',
  '내장 예시 소식은 모두 가상의 이야기예요. 화면과 인쇄물의 “예시 소식 · 실제 기사가 아닙니다” 표시를 지우지 않아요.',
  '실제 소식을 넣을 때는 공개된 자료에서 확인한 내용만 쓰고, 출처 라벨을 꼭 남겨요.',
  '작품은 기기의 브라우저에만 저장돼요. 공용 기기에서는 수업이 끝난 뒤 설정에서 “데이터 전체 삭제”로 정리해요.',
];

const SELF_CHECK = [
  '소식의 핵심 사실과 출처가 만화 아래에 남아 있다.',
  '3~6개의 칸이 각각 다른 장면이나 생각을 보여 준다.',
  '말풍선과 자막을 읽었을 때 이야기가 자연스럽게 이어진다.',
  '과장하거나 상상한 부분과 사실을 구분할 수 있다.',
];

export async function renderClassroom(container: HTMLElement, ctx: AppContext): Promise<MountedView> {
  clearNode(container);
  document.body.dataset.view = 'classroom';

  const flowList = el(
    'ol',
    { class: 'class-flow-list' },
    FLOW_STEPS.map((step, index) =>
      el('li', { class: 'class-flow-step' }, [
        el('div', { class: 'class-flow-time' }, [
          el('span', { class: 'class-flow-num', 'aria-hidden': 'true' }, String(index + 1)),
          el('strong', {}, step.minutes),
        ]),
        el('div', { class: 'class-flow-body' }, [
          el('h3', {}, step.title),
          el('p', {}, [el('span', { class: 'role-tag role-tag--teacher' }, '교사'), step.teacher]),
          el('p', {}, [el('span', { class: 'role-tag role-tag--student' }, '학생'), step.students]),
        ]),
      ]),
    ),
  );

  let selectedLayout: WallLayoutId = '4x2';
  let lastPrint: () => void = () => prepareWallGuidePrint(selectedLayout);
  const wallIntro = el('p');
  const wallChecklist = el('ul', { class: 'check-list' });
  const wallLayoutNote = el('p', { class: 'helper-text wall-layout-note' });
  const wallDiagram = el('div', { class: 'wall-diagram wall-diagram--cols-4' });
  const layoutButtons: HTMLButtonElement[] = [];

  const updateWallLayout = (layoutId: WallLayoutId): void => {
    selectedLayout = layoutId;
    const info = getWallLayout(layoutId);
    lastPrint = () => prepareWallGuidePrint(selectedLayout);
    layoutButtons.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.layout === layoutId));
    });
    wallIntro.textContent =
      info.rows === 1
        ? `각자 완성한 만화 신문을 A4 세로로 인쇄해 ${info.columns}장을 가로로 나란히 붙이면 ${info.sheets}편이 모인 작은 벽보가 완성돼요. 벽보 가이드에는 순서와 준비물이 한 장으로 정리되어 있어요.`
        : `각자 완성한 만화 신문을 A4 세로로 인쇄해 ${info.columns}장을 가로로, ${info.rows}줄을 세로로 붙이면 ${info.sheets}편이 모인 학급 벽보가 완성돼요. 벽보 가이드에는 순서와 준비물이 한 장으로 정리되어 있어요.`;
    clearNode(wallChecklist);
    for (const text of [
      `A4 세로 인쇄 ${info.sheets}장 · ${info.boardTitle}`,
      `완성 크기: ${info.sizeLabel} (간격 포함)`,
      '작품 순서는 자유롭게, 가운데에 학급 제목 현수막을 붙여요',
      '벽보 가이드는 A4 1장으로 나오며 화면에는 나오지 않아요',
    ]) {
      wallChecklist.appendChild(el('li', {}, text));
    }
    wallLayoutNote.textContent = `추천: ${info.recommended}`;
    wallDiagram.className = `wall-diagram wall-diagram--cols-${info.columns}`;
    wallDiagram.setAttribute(
      'aria-label',
      `${info.boardTitle} 벽보 배치도: 1번부터 ${info.sheets}번까지 A4 작품 ${info.sheets}장`,
    );
    clearNode(wallDiagram);
    for (let i = 0; i < info.sheets; i += 1) {
      wallDiagram.appendChild(
        el('div', { class: 'wall-sheet' }, [
          el('span', { class: 'wall-sheet-num', 'aria-hidden': 'true' }, String(i + 1)),
          el('span', { class: 'wall-sheet-title', 'aria-hidden': 'true' }, '작품'),
        ]),
      );
    }
  };

  const layoutPicker = el(
    'div',
    { class: 'seg wall-layout-picker', role: 'group', 'aria-label': '벽보 배치 고르기' },
    WALL_LAYOUTS.map((layout) => {
      const button = el(
        'button',
        {
          type: 'button',
          class: 'seg-btn seg-btn--stack wall-layout-btn',
          'aria-pressed': String(layout.id === selectedLayout),
          dataset: { layout: layout.id, testid: `wall-layout-${layout.id}` },
          on: { click: () => updateWallLayout(layout.id) },
        },
        [
          el('span', { class: 'seg-btn-main' }, layout.label),
          el('span', { class: 'seg-btn-sub' }, `A4 ${layout.sheets}장`),
        ],
      ) as HTMLButtonElement;
      layoutButtons.push(button);
      return button;
    }),
  );

  const openBannerModal = (): void => {
    const error = el('div', { class: 'field-error', role: 'alert', hidden: true });
    const titleInput = el('input', {
      type: 'text',
      id: 'banner-title',
      class: 'input',
      maxlength: 20,
      value: '우리 반 만화 신문',
      placeholder: '예: 5학년 2반 만화 신문',
      autocomplete: 'off',
      'data-testid': 'banner-title-input',
    }) as HTMLInputElement;
    const printBtn = el(
      'button',
      {
        type: 'button',
        class: 'btn btn--accent',
        'data-testid': 'banner-print',
        on: {
          click: () => {
            const title = cleanText(titleInput.value, 20) || '우리 반 만화 신문';
            if (containsPersonalPattern(title)) {
              error.textContent = '연락처나 이름은 빼고 적어 주세요. 현수막 제목에는 개인정보를 넣지 않아요.';
              error.hidden = false;
              return;
            }
            bannerModal.close();
            lastPrint = () => prepareWallBannerPrint(title);
            prepareWallBannerPrint(title);
            window.print();
          },
        },
      },
      [icon('printer', 18), '현수막 인쇄'],
    );
    const bannerModal = openModal({
      title: '학급 제목 현수막 인쇄',
      size: 'md',
      content: el('div', {}, [
        el('p', { class: 'modal-lead' }, '벽보 가운데나 위쪽에 붙일 학급 제목 현수막을 A4 세로 1장으로 인쇄해요. 점선을 따라 잘라 붙이면 돼요.'),
        el('div', { class: 'field' }, [
          el('label', { class: 'field-label', for: 'banner-title' }, '현수막 제목 (최대 20자)'),
          titleInput,
          el('p', { class: 'helper-text' }, '예: 5학년 2반 만화 신문, 우리 반 이야기'),
          error,
        ]),
      ]),
      footer: [
        el('button', { type: 'button', class: 'btn btn--outline', on: { click: () => bannerModal.close() } }, '취소'),
        printBtn,
      ],
      initialFocus: () => titleInput,
    });
  };

  const wallSection = el('section', { class: 'class-section wall-kit', id: 'wall-kit', 'aria-labelledby': 'wall-heading' }, [
    el('div', { class: 'section-heading' }, [
      el('div', {}, [
        el('p', { class: 'eyebrow' }, '오프라인 전시 키트'),
        el('h2', { id: 'wall-heading' }, '학급 만화 신문 벽보 만들기'),
      ]),
      el('p', { class: 'section-meta' }, '4×2 · 3×2 · 2×1 배치'),
    ]),
    el('div', { class: 'wall-kit-grid' }, [
      el('div', { class: 'wall-kit-copy' }, [
        el('div', { class: 'field wall-layout-field' }, [
          el('span', { class: 'field-label' }, '벽보 배치 고르기'),
          layoutPicker,
        ]),
        wallIntro,
        wallChecklist,
        wallLayoutNote,
        el('div', { class: 'wall-kit-actions' }, [
          el(
            'button',
            {
              type: 'button',
              class: 'btn btn--accent btn--lg btn-pulse',
              'data-testid': 'print-wall-guide',
              on: {
                click: () => {
                  prepareWallGuidePrint(selectedLayout);
                  window.print();
                },
              },
            },
            [icon('printer', 20), '벽보 가이드 인쇄'],
          ),
          el(
            'button',
            {
              type: 'button',
              class: 'btn btn--outline btn--lg',
              'data-testid': 'open-banner-modal',
              on: { click: () => openBannerModal() },
            },
            [icon('masthead', 20), '학급 제목 현수막 인쇄'],
          ),
          el(
            'button',
            {
              type: 'button',
              class: 'btn btn--outline btn--lg',
              'data-testid': 'print-feedback-cards',
              on: {
                click: () => {
                  lastPrint = prepareFeedbackCardsPrint;
                  prepareFeedbackCardsPrint();
                  window.print();
                },
              },
            },
            [icon('bubble', 20), '동료 피드백 카드 인쇄'],
          ),
          el(
            'button',
            {
              type: 'button',
              class: 'btn btn--outline btn--lg',
              on: { click: () => openPromptCardsModal(2) },
            },
            [icon('sparkles', 20), '이야기 카드 열어 보기'],
          ),
        ]),
      ]),
      wallDiagram,
    ]),
  ]);
  updateWallLayout('4x2');

  const main = el('main', { class: 'page classroom-page', id: 'main-content' }, [
    el('section', { class: 'class-hero' }, [
      el('div', { class: 'class-hero-copy' }, [
        el('p', { class: 'hero-eyebrow' }, '교사용 수업 가이드'),
        el('h1', {}, '40분, 우리 반 만화 신문 만들기'),
        el('p', { class: 'hero-lead' }, '소식을 읽고 사실과 의견을 가려낸 뒤, 3~6컷 만화로 다시 표현하는 한 차시 수업이에요. 계정도, 인터넷 연결도, 그림 실력도 필요 없어요.'),
        el('ul', { class: 'class-hero-meta', 'aria-label': '수업 요약' }, [
          el('li', {}, [icon('history', 18), '40분 · 5단계']),
          el('li', {}, [icon('printer', 18), 'A4 1장 인쇄']),
          el('li', {}, [icon('shield', 18), '계정·개인정보 없음']),
          el('li', {}, [icon('checkCircle', 18), '첫 방문 뒤 오프라인 동작']),
        ]),
        el('div', { class: 'hero-actions' }, [
          el(
            'button',
            {
              type: 'button',
              class: 'btn btn--primary btn--lg',
              on: {
                click: () => {
                  const reduce = document.documentElement.dataset.motion === 'reduce';
                  wallSection.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
                },
              },
            },
            [icon('arrowDown', 20), '벽보 인쇄 키트 보기'],
          ),
          el(
            'button',
            {
              type: 'button',
              class: 'btn btn--outline btn--lg',
              on: { click: () => openPromptCardsModal(0) },
            },
            [icon('sparkles', 20), '이야기 프롬프트 카드'],
          ),
        ]),
      ]),
      el('aside', { class: 'class-hero-card', 'aria-label': '수업 한눈에 보기' }, [
        el('p', { class: 'class-card-kicker' }, '한 차시 흐름'),
        el('ol', { class: 'class-mini-flow' }, [
          el('li', {}, [el('span', {}, '5분'), el('strong', {}, '소식 읽기')]),
          el('li', {}, [el('span', {}, '5분'), el('strong', {}, '사실·의견')]),
          el('li', {}, [el('span', {}, '10분'), el('strong', {}, '템플릿·스케치')]),
          el('li', {}, [el('span', {}, '15분'), el('strong', {}, '만화 제작')]),
          el('li', {}, [el('span', {}, '5분'), el('strong', {}, '전시·감상')]),
        ]),
        el('p', { class: 'class-card-note' }, '준비물: 태블릿·노트북·데스크톱 중 하나, (인쇄할 경우) A4 프린터'),
      ]),
    ]),

    el('section', { class: 'class-section', 'aria-labelledby': 'flow-heading' }, [
      el('div', { class: 'section-heading' }, [
        el('div', {}, [
          el('p', { class: 'eyebrow' }, '40분 수업 흐름'),
          el('h2', { id: 'flow-heading' }, '읽기에서 전시까지, 다섯 걸음'),
        ]),
        el('p', { class: 'section-meta' }, '5분 → 5분 → 10분 → 15분 → 5분'),
      ]),
      flowList,
    ]),

    el('section', { class: 'class-section', 'aria-labelledby': 'guide-heading' }, [
      el('div', { class: 'section-heading' }, [
        el('div', {}, [
          el('p', { class: 'eyebrow' }, '발표와 평가'),
          el('h2', { id: 'guide-heading' }, '함께 나누는 질문과 수칙'),
        ]),
      ]),
      el('div', { class: 'guide-grid' }, [
        el('article', { class: 'guide-card' }, [
          el('h3', {}, [icon('bubble', 20), '모둠 발표 질문']),
          el('ol', { class: 'guide-numbered' }, PRESENTATION_QUESTIONS.map((q) => el('li', {}, q))),
        ]),
        el('article', { class: 'guide-card' }, [
          el('h3', {}, [icon('shield', 20), '안전·개인정보 수칙']),
          el('ul', { class: 'check-list' }, SAFETY_RULES.map((rule) => el('li', {}, rule))),
        ]),
        el('article', { class: 'guide-card' }, [
          el('h3', {}, [icon('checkCircle', 20), '학생 자기 점검']),
          el('p', { class: 'helper-text' }, '점수나 등급 없이 스스로 확인해요. 모두 채우지 못해도 괜찮아요.'),
          el('ul', { class: 'check-list' }, SELF_CHECK.map((item) => el('li', {}, item))),
        ]),
        el('article', { class: 'guide-card' }, [
          el('h3', {}, [icon('keyboard', 20), '오프라인·인쇄 팁']),
          el(
            'ul',
            { class: 'check-list' },
            [
              '첫 방문 때 화면을 한 번 열어 두면 앱이 기기에 저장되어 인터넷 없이도 동작해요.',
              '작품은 1초마다 자동 저장돼요. 새로고침하거나 탭을 닫았다 열어도 이어서 만들 수 있어요.',
              'PNG 저장은 1240×1754 그림 파일이에요. 인쇄는 A4 세로·여백 없음·배경 그래픽 켜기를 골라요.',
              '같은 기기를 함께 쓸 때는 작품 제목에 모둠 이름을 붙이고, 수업 끝에 불필요한 작품을 정리해요.',
            ].map((text) => el('li', {}, text)),
          ),
        ]),
      ]),
    ]),

    wallSection,
  ]);

  container.appendChild(
    el('div', { class: 'site-shell' }, [createSiteHeader(ctx, 'classroom'), main, createSiteFooter()]),
  );

  ctx.setPrintProvider(() => lastPrint());

  return {
    cleanup: () => {
      ctx.setPrintProvider(null);
    },
  };
}
