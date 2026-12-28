import type { AppContext, MountedView } from '../app/context';
import {
  WALL_LAYOUTS,
  getWallLayout,
  prepareWallBannerPrint,
  prepareWallGuidePrint,
  type WallLayoutId,
} from '../export/wall-guide';
import { prepareFeedbackCardsPrint } from '../export/feedback-cards';
import { prepareRoleCardsPrint } from '../export/role-cards';
import { prepareLessonPlanPrint } from '../export/lesson-plan';
import { LESSON_PLANS, getLessonPlan, type LessonPlan } from '../domain/lesson-plans';
import {
  MAX_LESSON_PACK_BYTES,
  buildLessonPack,
  parseLessonPackImport,
  serializeLessonPack,
} from '../export/lesson-pack';
import { compactDateLabel, downloadTextFile } from '../export/download';
import { cleanText, containsPersonalPattern } from '../domain/news';
import { getLocalPack, importLocalPack } from '../app/data';
import { clearNode, el } from './dom';
import { icon } from './icons';
import { openPromptCardsModal } from './prompt-cards';
import { openConfirm, openMessageDialog, openModal } from './modal';
import { showToast } from './toast';
import { createSiteFooter, createSiteHeader } from './site-header';

const SAFETY_RULES = [
  '친구·선생님의 실명, 전화번호, 이메일, 확인되지 않은 소문은 적지 않아요.',
  '내장 예시 소식은 모두 가상의 이야기예요. 화면과 인쇄물의 “예시 소식 · 실제 기사가 아닙니다” 표시를 지우지 않아요.',
  '실제 소식을 넣을 때는 공개된 자료에서 확인한 내용만 쓰고, 출처 라벨을 꼭 남겨요.',
  '작품은 기기의 브라우저에만 저장돼요. 공용 기기에서는 수업이 끝난 뒤 설정의 ‘수업 종료 정리 마법사’로 정리해요.',
];

const OFFLINE_TIPS = [
  '첫 방문 때 화면을 한 번 열어 두면 앱이 기기에 저장되어 인터넷 없이도 동작해요.',
  '작품은 1초마다 자동 저장돼요. 새로고침하거나 탭을 닫았다 열어도 이어서 만들 수 있어요.',
  'PNG 저장은 미리보기에서 150dpi(1240×1754)와 300dpi(2480×3508) 중 골라요. 인쇄는 A4 세로·여백 없음·배경 그래픽 켜기를 골라요.',
  '같은 기기를 함께 쓸 때는 작품 제목에 모둠 이름을 붙이고, 수업 끝에 불필요한 작품을 정리해요.',
];

export async function renderClassroom(container: HTMLElement, ctx: AppContext): Promise<MountedView> {
  clearNode(container);
  document.body.dataset.view = 'classroom';

  let selectedPlan: LessonPlan = getLessonPlan('standard');
  let selectedLayout: WallLayoutId = '4x2';
  let lastPrint: () => void = () => prepareWallGuidePrint(selectedLayout);

  // ── 수업안 선택·인쇄 ────────────────────────────────────────
  const heroTitle = el('h1', {}, selectedPlan.title);
  const heroLead = el('p', { class: 'hero-lead' }, selectedPlan.summary);
  const miniFlow = el('ol', { class: 'class-mini-flow' });
  const flowEyebrow = el('p', { class: 'eyebrow' }, `${selectedPlan.duration} 수업 흐름`);
  const flowHeading = el('h2', { id: 'flow-heading' }, '읽기에서 전시까지, 다섯 걸음');
  const flowMeta = el('p', { class: 'section-meta' });
  const flowList = el('ol', { class: 'class-flow-list' });
  const questionsList = el('ol', { class: 'guide-numbered' });
  const standardsList = el('ul', { class: 'check-list' });
  const rubricList = el('ul', { class: 'check-list' });
  const rubricSource = el('p', { class: 'helper-text' });
  const planSummary = el('p', { class: 'helper-text plan-print-note' });

  const renderPlan = () => {
    heroTitle.textContent = selectedPlan.title;
    heroLead.textContent = selectedPlan.summary;
    flowEyebrow.textContent = `${selectedPlan.duration} 수업 흐름`;
    flowMeta.textContent = selectedPlan.steps.map((s) => s.minutes).join(' → ');
    clearNode(miniFlow);
    for (const step of selectedPlan.steps) {
      miniFlow.appendChild(el('li', {}, [el('span', {}, step.minutes), el('strong', {}, step.title)]));
    }
    clearNode(flowList);
    selectedPlan.steps.forEach((step, index) => {
      flowList.appendChild(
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
      );
    });
    clearNode(questionsList);
    for (const q of selectedPlan.questions) questionsList.appendChild(el('li', {}, q));
    clearNode(standardsList);
    for (const standard of selectedPlan.standards) standardsList.appendChild(el('li', {}, standard));
    const rubric = ctx.getSettings().lessonRubric;
    clearNode(rubricList);
    for (const line of rubric) rubricList.appendChild(el('li', {}, line));
    rubricSource.textContent = '수업 팩을 가져오면 이 평가 기준도 함께 바뀌어요.';
    planSummary.textContent = `수업안 인쇄: ${selectedPlan.title} (${selectedPlan.duration})`;
  };

  const planButtons: HTMLButtonElement[] = [];
  const planPicker = el(
    'div',
    { class: 'seg lesson-plan-picker', role: 'group', 'aria-label': '수업안 고르기' },
    LESSON_PLANS.map((plan) => {
      const button = el(
        'button',
        {
          type: 'button',
          class: 'seg-btn seg-btn--stack',
          'aria-pressed': String(plan.id === selectedPlan.id),
          'data-testid': `lesson-plan-${plan.id}`,
          on: {
            click: () => {
              selectedPlan = plan;
              planButtons.forEach((btn) => {
                btn.setAttribute('aria-pressed', String(btn.dataset.planId === plan.id));
              });
              renderPlan();
            },
          },
        },
        [el('span', { class: 'seg-btn-main' }, plan.label), el('span', { class: 'seg-btn-sub' }, plan.id === 'lower' ? '3컷 중심' : 'A4 1장')],
      ) as HTMLButtonElement;
      button.dataset.planId = plan.id;
      planButtons.push(button);
      return button;
    }),
  );

  const lessonPlanSection = el('section', { class: 'class-section', 'aria-labelledby': 'plan-heading' }, [
    el('div', { class: 'section-heading' }, [
      el('div', {}, [
        el('p', { class: 'eyebrow' }, '수업안 고르기'),
        el('h2', { id: 'plan-heading' }, '우리 반에 맞는 수업안을 골라 인쇄해요'),
      ]),
      el('p', { class: 'section-meta' }, '40분 · 80분 · 모둠 1기기 · 저학년'),
    ]),
    planPicker,
    planSummary,
    el('div', { class: 'wall-kit-actions' }, [
      el(
        'button',
        {
          type: 'button',
          class: 'btn btn--primary btn-pulse',
          'data-testid': 'print-lesson-plan',
          on: {
            click: () => {
              lastPrint = () => prepareLessonPlanPrint(selectedPlan);
              prepareLessonPlanPrint(selectedPlan);
              window.print();
            },
          },
        },
        [icon('printer', 18), '이 수업안 A4로 인쇄'],
      ),
    ]),
  ]);

  // ── 벽보 키트 ──────────────────────────────────────────────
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
  updateWallLayout('4x2');

  const openBannerModal = (): void => {
    const error = el('div', { class: 'field-error', role: 'alert', hidden: true });
    const titleInput = el('input', {
      type: 'text',
      id: 'banner-title',
      class: 'input',
      maxlength: 20,
      value: ctx.getSettings().classTitle || '우리 반 만화 신문',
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
            ctx.updateSettings({ classTitle: title });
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
          el('p', { class: 'helper-text' }, '예: 5학년 2반 만화 신문, 우리 반 이야기. 여기서 정한 제목은 작품집 표지 기본 제목으로도 쓰여요.'),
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
                  lastPrint = () => prepareWallGuidePrint(selectedLayout);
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
              'data-testid': 'print-role-cards',
              on: {
                click: () => {
                  lastPrint = prepareRoleCardsPrint;
                  prepareRoleCardsPrint();
                  window.print();
                },
              },
            },
            [icon('users', 20), '모둠 역할 카드 인쇄'],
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

  // ── 수업 팩 내보내기·가져오기 ──────────────────────────────
  const lessonPackFile = el('input', {
    type: 'file',
    accept: '.json,application/json',
    class: 'visually-hidden-file',
    tabindex: '-1',
    'aria-hidden': 'true',
    'aria-label': '수업 팩 JSON 파일 선택',
    'data-testid': 'lesson-pack-file',
  }) as HTMLInputElement;

  const handleLessonPackExport = async (): Promise<void> => {
    try {
      const localPack = await getLocalPack();
      const settings = ctx.getSettings();
      const lesson = buildLessonPack({
        title: localPack.title,
        newsPack: localPack.items.length ? localPack : null,
        defaultTemplate: settings.defaultTemplate,
        bannerTitle: settings.classTitle || '우리 반 만화 신문',
        rubric: settings.lessonRubric,
      });
      const text = serializeLessonPack(lesson);
      const filename = `만화수업팩_${compactDateLabel()}.json`;
      downloadTextFile(filename, text, 'application/json');
      showToast(
        `수업 팩을 저장했어요: 내 소식 ${localPack.items.length}개 · 기본 템플릿 · 평가 기준 ${lesson.rubric.length}줄`,
        'success',
      );
    } catch (error) {
      await openMessageDialog({
        title: '수업 팩을 내보내지 못했어요',
        message: error instanceof Error ? error.message : '잠시 후 다시 시도해 주세요.',
      });
    }
  };

  const handleLessonPackFile = async (file: File): Promise<void> => {
    if (file.size > MAX_LESSON_PACK_BYTES) {
      await openMessageDialog({
        title: '수업 팩을 가져오지 못했어요',
        message: '수업 팩 파일은 1MB(1,000,000바이트) 이하여야 해요.',
      });
      return;
    }
    let text = '';
    try {
      text = await file.text();
    } catch {
      await openMessageDialog({ title: '수업 팩을 가져오지 못했어요', message: '파일을 읽지 못했어요.' });
      return;
    }
    const parsed = parseLessonPackImport(text);
    if (!parsed.ok) {
      await openMessageDialog({ title: '수업 팩을 가져오지 못했어요', message: parsed.error });
      return;
    }
    const lesson = parsed.lesson;
    const ok = await openConfirm({
      title: '이 수업 팩으로 수업을 준비할까요?',
      message: `기본 템플릿·현수막 제목·평가 기준을 이 수업 팩 내용으로 바꾸고, 내 소식 ${lesson.newsPack?.items.length ?? 0}개는 기존 내 소식에 합쳐요(제목이 같으면 건너뜀).`,
      confirmLabel: '수업 팩 적용',
      cancelLabel: '취소',
      danger: false,
    });
    if (!ok) return;
    try {
      let newsMessage = '';
      if (lesson.newsPack) {
        const result = await importLocalPack(lesson.newsPack, 'merge');
        newsMessage = ` · 내 소식 ${result.added}개 합침`;
      }
      ctx.updateSettings({
        defaultTemplate: lesson.defaultTemplate,
        classTitle: lesson.bannerTitle,
        lessonRubric: lesson.rubric,
      });
      showToast(`수업 팩 “${lesson.title}”을 적용했어요${newsMessage}`, 'success');
      ctx.refreshView();
    } catch (error) {
      await openMessageDialog({
        title: '수업 팩을 적용하지 못했어요',
        message: error instanceof Error ? error.message : '잠시 후 다시 시도해 주세요.',
      });
    }
  };

  lessonPackFile.addEventListener('change', async () => {
    const file = lessonPackFile.files?.[0];
    lessonPackFile.value = '';
    if (file) await handleLessonPackFile(file);
  });

  const lessonPackSection = el('section', { class: 'class-section lesson-pack-section', id: 'lesson-pack', 'aria-labelledby': 'lesson-pack-heading' }, [
    el('div', { class: 'section-heading' }, [
      el('div', {}, [
        el('p', { class: 'eyebrow' }, '교사 준비 도구'),
        el('h2', { id: 'lesson-pack-heading' }, '수업 팩 하나로 소식·템플릿·평가 기준을 나눠요'),
      ]),
      el('p', { class: 'section-meta' }, '.json · 최대 1MB'),
    ]),
    el('div', { class: 'lesson-pack-grid' }, [
      el('article', { class: 'guide-card' }, [
        el('h3', {}, [icon('fileJson', 20), '수업 팩에 담기는 것']),
        el('ul', { class: 'check-list' }, [
          '내 소식 팩(제목·설명·소식·확인 문항)',
          '기본 템플릿(템플릿 고르기 화면에서 먼저 선택됨)',
          '학급 제목 현수막 제목(작품집 표지 기본 제목)',
          '이 수업의 평가 기준(아래 자기 점검 목록)',
        ]),
        el('div', { class: 'backup-row' }, [
          el(
            'button',
            {
              type: 'button',
              class: 'btn btn--outline',
              'data-testid': 'lesson-pack-export',
              on: { click: () => void handleLessonPackExport() },
            },
            [icon('download', 18), '수업 팩 내보내기'],
          ),
          el(
            'button',
            {
              type: 'button',
              class: 'btn btn--accent',
              'data-testid': 'lesson-pack-import',
              on: { click: () => lessonPackFile.click() },
            },
            [icon('fileJson', 18), '수업 팩 가져오기'],
          ),
          lessonPackFile,
        ]),
        el('p', { class: 'helper-text' }, '수업 팩은 내 소식을 합쳐요. 다른 기기로 소식을 보낼 때는 홈의 ‘내 소식 팩 내보내기’를 쓰면 그대로 옮길 수 있어요.'),
      ]),
      el('article', { class: 'guide-card' }, [
        el('h3', {}, [icon('checkCircle', 20), '이 수업의 평가 기준']),
        rubricSource,
        rubricList,
        el('p', { class: 'helper-text' }, '점수나 등급 없이 학생이 스스로 확인하는 목록이에요.'),
      ]),
    ]),
  ]);

  const main = el('main', { class: 'page classroom-page', id: 'main-content' }, [
    el('section', { class: 'class-hero' }, [
      el('div', { class: 'class-hero-copy' }, [
        el('p', { class: 'hero-eyebrow' }, '교사용 수업 가이드'),
        heroTitle,
        heroLead,
        el('ul', { class: 'class-hero-meta', 'aria-label': '수업 요약' }, [
          el('li', {}, [icon('history', 18), '40분·80분·모둠·저학년 수업안']),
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
        miniFlow,
        el('p', { class: 'class-card-note' }, '준비물: 태블릿·노트북·데스크톱 중 하나, (인쇄할 경우) A4 프린터'),
      ]),
    ]),
    lessonPlanSection,
    el('section', { class: 'class-section', 'aria-labelledby': 'flow-heading' }, [
      el('div', { class: 'section-heading' }, [
        el('div', {}, [flowEyebrow, flowHeading]),
        flowMeta,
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
          questionsList,
        ]),
        el('article', { class: 'guide-card' }, [
          el('h3', {}, [icon('shield', 20), '안전·개인정보 수칙']),
          el('ul', { class: 'check-list' }, SAFETY_RULES.map((rule) => el('li', {}, rule))),
        ]),
        el('article', { class: 'guide-card' }, [
          el('h3', {}, [icon('book', 20), '교육과정 성취기준 연결']),
          standardsList,
          el('p', { class: 'helper-text' }, '2022 개정 교육과정의 국어·도덕·사회·실과 성취기준을 바탕으로 재구성한 참고 목록이에요.'),
        ]),
        el('article', { class: 'guide-card' }, [
          el('h3', {}, [icon('keyboard', 20), '오프라인·인쇄 팁']),
          el('ul', { class: 'check-list' }, OFFLINE_TIPS.map((text) => el('li', {}, text))),
        ]),
      ]),
    ]),
    wallSection,
    lessonPackSection,
  ]);

  container.appendChild(
    el('div', { class: 'site-shell' }, [createSiteHeader(ctx, 'classroom'), main, createSiteFooter()]),
  );

  renderPlan();
  ctx.setPrintProvider(() => lastPrint());

  return {
    cleanup: () => {
      ctx.setPrintProvider(null);
    },
  };
}
