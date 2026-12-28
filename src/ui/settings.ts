import type { Settings } from '../domain/types';
import { clearAllData } from '../storage/idb';
import { DEFAULT_SETTINGS } from '../storage/local';
import {
  MAX_BACKUP_BYTES,
  createBackup,
  parseBackupImport,
  restoreBackup,
  serializeBackup,
} from '../export/backup';
import { compactDateLabel, downloadTextFile } from '../export/download';
import { openHelpModal } from './help';
import { openUpdatesModal } from './updates';
import { el } from './dom';
import { icon } from './icons';
import { openConfirm, openMessageDialog, openModal } from './modal';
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
            announcePreview(option.value);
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

  const contrastCheckbox = el('input', {
    type: 'checkbox',
    id: 'setting-high-contrast',
    checked: current.highContrast,
    'data-testid': 'setting-high-contrast',
    on: {
      change: (event) => {
        const checked = (event.currentTarget as HTMLInputElement).checked;
        current = { ...ctx.getSettings(), highContrast: checked };
        ctx.updateSettings({ highContrast: checked });
        showToast(
          checked
            ? '고대비 테두리를 켰어요. 편집기와 미리보기, 인쇄에 더 굵은 선이 적용돼요.'
            : '고대비 테두리를 껐어요.',
          'info',
        );
      },
    },
  });

  // ── 전체 백업 ──────────────────────────────────────────────
  const backupFile = el('input', {
    type: 'file',
    accept: '.json,application/json',
    class: 'visually-hidden-file',
    tabindex: '-1',
    'aria-hidden': 'true',
    'data-testid': 'backup-file',
  }) as HTMLInputElement;

  const handleBackupExport = async (): Promise<void> => {
    try {
      const backup = await createBackup();
      const text = serializeBackup(backup);
      const filename = `comic-newsroom-backup_${compactDateLabel()}.json`;
      downloadTextFile(filename, text, 'application/json');
      showToast(
        `전체 백업을 저장했어요: 작품 ${backup.projects.length}개 · 뉴스 팩 ${backup.newsPacks.length}개`,
        'success',
      );
    } catch {
      await openMessageDialog({
        title: '백업을 내보내지 못했어요',
        message: '잠시 후 다시 시도해 주세요.',
      });
    }
  };

  const handleBackupFile = async (file: File): Promise<void> => {
    if (file.size > MAX_BACKUP_BYTES) {
      await openMessageDialog({
        title: '백업을 가져오지 못했어요',
        message: '백업 파일은 5MB(5,000,000바이트) 이하여야 해요.',
      });
      return;
    }
    let text: string;
    try {
      text = await file.text();
    } catch {
      await openMessageDialog({ title: '백업을 가져오지 못했어요', message: '파일을 읽지 못했어요.' });
      return;
    }
    const parsed = parseBackupImport(text);
    if (!parsed.ok) {
      await openMessageDialog({ title: '백업을 가져오지 못했어요', message: parsed.error });
      return;
    }
    const backup = parsed.backup;
    const ok = await openConfirm({
      title: '백업으로 이 기기의 데이터를 바꿀까요?',
      message: `작품 ${backup.projects.length}개, 뉴스 팩 ${backup.newsPacks.length}개, 설정으로 이 기기의 데이터를 교체해요. 지금 작품·소식·복원 지점은 사라지고 되돌릴 수 없어요.`,
      confirmLabel: '백업 복원',
      cancelLabel: '취소',
      danger: true,
    });
    if (!ok) return;
    try {
      await restoreBackup(backup);
    } catch {
      await openMessageDialog({
        title: '백업을 복원하지 못했어요',
        message: '이 기기 저장 공간이 부족할 수 있어요. 사용하지 않는 작품을 정리한 뒤 다시 시도해 주세요.',
      });
      return;
    }
    handle.close();
    ctx.updateSettings({ ...backup.settings, lastProjectId: null });
    showToast(
      `백업을 복원했어요. 작품 ${backup.projects.length}개 · 뉴스 팩 ${backup.newsPacks.length}개`,
      'success',
    );
    ctx.refreshView();
  };

  backupFile.addEventListener('change', async () => {
    const file = backupFile.files?.[0];
    backupFile.value = '';
    if (file) await handleBackupFile(file);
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
              el('p', {}, '저장된 작품, 내가 넣은 소식, 가져온 소식 팩, 복원 지점, 설정이 모두 사라져요.'),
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
        el('h3', {}, '모션 줄이기와 고대비'),
        el('label', { class: 'check-row', for: 'setting-reduced-motion' }, [
          motionCheckbox,
          el('span', {}, [
            el('strong', {}, '움직임을 줄여요'),
            el('small', {}, '요소 선택 테두리, 버튼 펄스, 창 열기 애니메이션을 최소화해요.'),
          ]),
        ]),
        el('label', { class: 'check-row', for: 'setting-high-contrast' }, [
          contrastCheckbox,
          el('span', {}, [
            el('strong', {}, '고대비 테두리를 써요'),
            el('small', {}, '버튼·입력·카드와 편집기·미리보기·인쇄 만화의 테두리를 더 굵고 진하게 보여 줘요.'),
          ]),
        ]),
      ]),
      el('section', { class: 'settings-section' }, [
        el('h3', {}, '전체 백업과 데이터 정리'),
        el('p', { class: 'helper-text' }, '작품과 소식은 서버가 아닌 이 브라우저에만 저장돼요. 기기를 바꾸기 전에는 전체 백업 JSON으로 한 번에 옮길 수 있고, 공용 기기에서는 수업이 끝난 뒤 모두 지워 주세요.'),
        el('div', { class: 'backup-row' }, [
          el(
            'button',
            {
              type: 'button',
              class: 'btn btn--outline btn--sm',
              'data-testid': 'backup-export',
              on: { click: () => void handleBackupExport() },
            },
            [icon('download', 18), '전체 백업 내보내기'],
          ),
          el(
            'button',
            {
              type: 'button',
              class: 'btn btn--outline btn--sm',
              'data-testid': 'backup-import',
              on: { click: () => backupFile.click() },
            },
            [icon('fileJson', 18), '전체 백업 가져오기'],
          ),
          backupFile,
        ]),
        el('div', { class: 'settings-danger-row' }, [deleteButton]),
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
}
