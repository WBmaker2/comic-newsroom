import type { Settings } from '../domain/types';
import { clearAllData } from '../storage/idb';
import { DEFAULT_SETTINGS } from '../storage/local';
import { openHelpModal } from './help';
import { openUpdatesModal } from './updates';
import { el } from './dom';
import { icon } from './icons';
import { openConfirm, openModal } from './modal';
import { showToast } from './toast';

export interface SettingsContext {
  getSettings(): Settings;
  updateSettings(patch: Partial<Settings>): void;
  refreshView(): void;
}

const FONT_SIZES: Array<{ value: Settings['fontSize']; label: string; sample: string }> = [
  { value: 'normal', label: '보통', sample: '16px' },
  { value: 'large', label: '크게', sample: '18px' },
  { value: 'xlarge', label: '아주 크게', sample: '20px' },
];

export function openSettingsModal(ctx: SettingsContext): void {
  let current = ctx.getSettings();

  const fontButtons = FONT_SIZES.map((option) => {
    const button = el(
      'button',
      {
        type: 'button',
        class: 'seg-btn seg-btn--stack',
        'aria-pressed': String(current.fontSize === option.value),
        dataset: { fontSize: option.value },
        on: {
          click: () => {
            current = { ...ctx.getSettings(), fontSize: option.value };
            ctx.updateSettings({ fontSize: option.value });
            for (const btn of fontButtons) {
              btn.setAttribute('aria-pressed', String(btn.dataset.fontSize === option.value));
            }
            announcePreview(String(option.value));
          },
        },
      },
      [el('span', { class: 'seg-btn-main' }, option.label), el('span', { class: 'seg-btn-sub' }, option.sample)],
    );
    return button;
  });

  const preview = el(
    'p',
    { class: 'font-preview', 'aria-live': 'polite' },
    '오늘의 소식을 만화 한 장으로 다시 써 봐요.',
  );
  const announcePreview = (value: string) => {
    const option = FONT_SIZES.find((o) => o.value === value);
    preview.textContent = `글자 크기: ${option?.label ?? '보통'} — 오늘의 소식을 만화 한 장으로 다시 써 봐요.`;
  };

  const motionCheckbox = el('input', {
    type: 'checkbox',
    id: 'setting-reduced-motion',
    checked: current.reducedMotion,
    on: {
      change: (event) => {
        const checked = (event.currentTarget as HTMLInputElement).checked;
        current = { ...ctx.getSettings(), reducedMotion: checked };
        ctx.updateSettings({ reducedMotion: checked });
      },
    },
  });

  const deleteButton = el(
    'button',
    {
      type: 'button',
      class: 'btn btn--danger-outline',
      on: {
        click: async () => {
          const ok = await openConfirm({
            title: '이 기기의 데이터를 모두 삭제할까요?',
            message: el('div', {}, [
              el('p', {}, '저장된 작품, 내가 넣은 소식, 가져온 소식 팩, 설정이 모두 사라져요.'),
              el('p', { class: 'confirm-strong' }, '한 번 지우면 되돌릴 수 없어요.'),
            ]),
            confirmLabel: '모두 삭제',
            cancelLabel: '취소',
            danger: true,
          });
          if (!ok) return;
          try {
            await clearAllData();
            try {
              localStorage.removeItem('comic-newsroom:v1:settings');
            } catch {
              // 무시
            }
            ctx.updateSettings({ ...DEFAULT_SETTINGS, lastProjectId: null });
            handle.close();
            showToast('이 기기의 데이터를 모두 지웠어요.', 'success');
            ctx.refreshView();
          } catch {
            showToast('데이터를 지우지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
          }
        },
      },
    },
    [icon('trash', 18), '데이터 전체 삭제'],
  );

  const handle = openModal({
    title: '설정',
    size: 'md',
    content: el('div', { class: 'settings-modal' }, [
      el('section', { class: 'settings-section' }, [
        el('h3', {}, '글자 크기'),
        el('div', { class: 'seg seg--three', role: 'group', 'aria-label': '글자 크기' }, fontButtons),
        preview,
      ]),
      el('section', { class: 'settings-section' }, [
        el('h3', {}, '모션 줄이기'),
        el('label', { class: 'check-row', for: 'setting-reduced-motion' }, [
          motionCheckbox,
          el('span', {}, [
            el('strong', {}, '움직임을 줄여요'),
            el('small', {}, '요소 선택 테두리, 버튼 펄스, 창 열기 애니메이션을 최소화해요.'),
          ]),
        ]),
      ]),
      el('section', { class: 'settings-section' }, [
        el('h3', {}, '이 기기에 저장된 데이터'),
        el('p', { class: 'helper-text' }, '작품과 소식은 서버가 아닌 이 브라우저에만 저장돼요. 공용 기기에서는 수업이 끝난 뒤 지워 주세요.'),
        deleteButton,
      ]),
      el('section', { class: 'settings-section' }, [
        el('h3', {}, '도움말 · 라이선스'),
        el('p', { class: 'helper-text' }, '만화 신문 편집국은 외부 폰트·이미지·뉴스 API·분석 도구 없이 동작하는 교육용 정적 웹 앱이에요. 앱의 모든 그림과 예시 소식은 이 앱을 위해 직접 만들었으며, 수업과 학습 목적으로 자유롭게 활용할 수 있어요.'),
        el('div', { class: 'link-row' }, [
          el('button', { type: 'button', class: 'btn btn--outline btn--sm', on: { click: () => openHelpModal() } }, [icon('help', 18), '도움말']),
          el('a', { class: 'btn btn--outline btn--sm', href: '#/classroom', on: { click: () => handle.close() } }, [icon('book', 18), '수업 가이드']),
          el('button', { type: 'button', class: 'btn btn--outline btn--sm', on: { click: () => openUpdatesModal() } }, [icon('history', 18), '업데이트 내역']),
        ]),
      ]),
    ]),
    footer: el('button', { type: 'button', class: 'btn btn--primary', on: { click: () => handle.close() } }, '닫기'),
  });
  void motionCheckbox;
}
