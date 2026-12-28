import type { Settings } from '../domain/types';
import { clearAllData } from '../storage/idb';
import { DEFAULT_SETTINGS } from '../storage/local';
import { APP_VERSION } from '../domain/version';
import {
  formatBytes,
  getLastBackupAt,
  getPersistStatus,
  getStorageEstimate,
  isStorageLow,
  markBackupDone,
  requestPersistentStorage,
} from '../storage/safety';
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
import { clearNode, el } from './dom';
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
    'aria-label': '전체 백업 JSON 파일 선택',
    'data-testid': 'backup-file',
  }) as HTMLInputElement;

  const handleBackupExport = async (): Promise<void> => {
    try {
      const backup = await createBackup();
      const text = serializeBackup(backup);
      const filename = `comic-newsroom-backup_${compactDateLabel()}.json`;
      downloadTextFile(filename, text, 'application/json');
      markBackupDone();
      void updateStorageInfo();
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

  const simpleModeCheckbox = el('input', {
    type: 'checkbox',
    id: 'setting-simple-mode',
    checked: current.simpleMode,
    'data-testid': 'setting-simple-mode',
    on: {
      change: (event) => {
        const checked = (event.currentTarget as HTMLInputElement).checked;
        current = { ...ctx.getSettings(), simpleMode: checked };
        ctx.updateSettings({ simpleMode: checked });
        showToast(
          checked
            ? '수업 모드를 켰어요. 편집기에서 꼭 필요한 도구와 5단계 안내만 보여 줘요.'
            : '수업 모드를 껐어요. 모든 도구를 다시 보여 줘요.',
          'info',
        );
      },
    },
  });

  const descriptiveNamesCheckbox = el('input', {
    type: 'checkbox',
    id: 'setting-descriptive-filenames',
    checked: current.descriptiveFileNames,
    'data-testid': 'setting-descriptive-filenames',
    on: {
      change: (event) => {
        const checked = (event.currentTarget as HTMLInputElement).checked;
        current = { ...ctx.getSettings(), descriptiveFileNames: checked };
        ctx.updateSettings({ descriptiveFileNames: checked });
        showToast(
          checked
            ? '파일 이름에 작품 제목·별명·날짜를 넣어요.'
            : '파일 이름을 짧게(comic-news_날짜) 저장해요.',
          'info',
        );
      },
    },
  });

  const storageNote = el('div', { class: 'storage-info', 'data-testid': 'storage-info' }, [
    el('p', { class: 'helper-text' }, '저장 공간을 확인하는 중…'),
  ]);
  const persistBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn--outline btn--sm',
      'data-testid': 'storage-persist-button',
      on: {
        click: async () => {
          const status = await requestPersistentStorage();
          showToast(
            status === 'granted'
              ? '이 기기에서 작품이 자동으로 정리되지 않도록 저장 공간 보호를 켰어요.'
              : status === 'unsupported'
                ? '이 브라우저는 저장 공간 보호 요청을 지원하지 않아요. 전체 백업을 받아 두세요.'
                : '브라우저가 저장 공간 보호를 허락하지 않았어요. 전체 백업을 받아 두세요.',
            status === 'granted' ? 'success' : 'info',
          );
          await updateStorageInfo();
        },
      },
    },
    [icon('shield', 18), '저장 공간 보호 요청'],
  ) as HTMLButtonElement;

  async function updateStorageInfo(): Promise<void> {
    const [estimate, persist, lastBackupAt] = await Promise.all([
      getStorageEstimate(),
      getPersistStatus(),
      Promise.resolve(getLastBackupAt()),
    ]);
    clearNode(storageNote);
    if (estimate.supported) {
      const low = isStorageLow(estimate.usage, estimate.quota);
      storageNote.appendChild(
        el(
          'p',
          { class: `helper-text${low ? ' storage-info--low' : ''}` },
          low
            ? `저장 공간이 거의 찼어요. 사용 중 ${formatBytes(estimate.usage)} / 전체 ${formatBytes(estimate.quota)} (${Math.round(estimate.ratio * 100)}%). 사용하지 않는 작품을 정리하고 전체 백업을 받아 두세요.`
            : `저장 공간 사용: ${formatBytes(estimate.usage)} / ${formatBytes(estimate.quota)} (${Math.round(estimate.ratio * 100)}%)`,
        ),
      );
    } else {
      storageNote.appendChild(el('p', { class: 'helper-text' }, '이 브라우저에서는 저장 공간 사용량을 표시하지 않아요.'));
    }
    storageNote.appendChild(
      el('p', { class: 'helper-text' }, [
        persist === 'granted'
          ? '저장 공간 보호: 켜짐 (브라우저가 작품을 자동으로 정리하지 않아요)'
          : '저장 공간 보호: 꺼짐 (브라우저가 공간이 부족하면 오래된 데이터를 정리할 수 있어요)',
      ]),
    );
    storageNote.appendChild(
      el(
        'p',
        { class: 'helper-text' },
        lastBackupAt
          ? `마지막 전체 백업: ${new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(lastBackupAt))}`
          : '마지막 전체 백업: 아직 없음',
      ),
    );
    persistBtn.hidden = persist === 'granted';
  }

  const cleanupWizard = (): void => {
    let confirmed = false;
    const confirmBox = el('input', {
      type: 'checkbox',
      id: 'wizard-confirm',
      'data-testid': 'wizard-confirm',
      on: {
        change: (event) => {
          confirmed = (event.currentTarget as HTMLInputElement).checked;
          wizardDelete.disabled = !confirmed;
        },
      },
    }) as HTMLInputElement;
    const wizardDelete = el(
      'button',
      {
        type: 'button',
        class: 'btn btn--danger-outline',
        'data-testid': 'wizard-delete-all',
        disabled: true,
        on: {
          click: async () => {
            if (!confirmed) return;
            const ok = await openConfirm({
              title: '수업을 마치고 이 기기를 정리할까요?',
              message: '작품·내 소식·가져온 팩·복원 지점·설정이 모두 지워져요. 한 번 지우면 되돌릴 수 없어요.',
              confirmLabel: '모두 지우기',
              danger: true,
            });
            if (!ok) return;
            const done = await performClearAll();
            if (done) wizard.close();
          },
        },
      },
      [icon('trash', 18), '작품·소식 모두 지우기'],
    );
    const wizard = openModal({
      title: '수업 종료 정리 마법사',
      size: 'md',
      className: 'cleanup-wizard-modal',
      content: el('div', { class: 'cleanup-wizard' }, [
        el('p', { class: 'modal-lead' }, '공용 기기를 다음 수업을 위해 정리하는 순서예요. 1번 백업을 먼저 받아 두면 작품을 잃지 않아요.'),
        el('ol', { class: 'wizard-steps' }, [
          el('li', {}, [
            el('strong', {}, '① 전체 백업 받기'),
            el('p', { class: 'helper-text' }, '작품·소식 팩·설정을 파일 하나로 내려받아요.'),
            el(
              'button',
              {
                type: 'button',
                class: 'btn btn--outline btn--sm',
                'data-testid': 'wizard-backup-export',
                on: { click: () => void handleBackupExport() },
              },
              [icon('download', 16), '전체 백업 내보내기'],
            ),
          ]),
          el('li', {}, [
            el('strong', {}, '② 다른 기기로 옮길 작품 확인'),
            el('p', { class: 'helper-text' }, '작품 묶음 파일이 필요하면 홈의 ‘작품 묶음·작품집’에서 선택한 작품만 따로 내보낼 수 있어요.'),
          ]),
          el('li', {}, [
            el('strong', {}, '③ 이 기기 데이터 지우기'),
            el('label', { class: 'check-row', for: 'wizard-confirm' }, [
              confirmBox,
              el('span', {}, '백업을 받았거나 정리해도 된다는 것을 확인했어요.'),
            ]),
            wizardDelete,
          ]),
        ]),
      ]),
      footer: el('button', { type: 'button', class: 'btn btn--outline', on: { click: () => wizard.close() } }, '닫기'),
    });
  };

  async function performClearAll(): Promise<boolean> {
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
      return true;
    } catch {
      showToast('데이터를 지우지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
      return false;
    }
  }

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
          await performClearAll();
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
        el('h3', {}, '수업 모드와 파일 이름'),
        el('label', { class: 'check-row', for: 'setting-simple-mode' }, [
          simpleModeCheckbox,
          el('span', {}, [
            el('strong', {}, '수업 모드 (초보자용 화면)'),
            el('small', {}, '편집기에서 꼭 필요한 도구와 5단계 체크리스트만 보여 줘요. 언제든 끌 수 있어요.'),
          ]),
        ]),
        el('label', { class: 'check-row', for: 'setting-descriptive-filenames' }, [
          descriptiveNamesCheckbox,
          el('span', {}, [
            el('strong', {}, '파일 이름에 작품 제목 넣기'),
            el('small', {}, '예: 만화신문_우리반이야기_별명_20261229.png. 끄면 comic-news_20261229.png로 저장해요.'),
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
        storageNote,
        el('div', { class: 'backup-row' }, [
          persistBtn,
          el(
            'button',
            {
              type: 'button',
              class: 'btn btn--outline btn--sm',
              'data-testid': 'cleanup-wizard-open',
              on: { click: cleanupWizard },
            },
            [icon('checkCircle', 18), '수업 종료 정리 마법사'],
          ),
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
        el('p', { class: 'helper-text app-version', 'data-testid': 'app-version' }, `만화 신문 편집국 버전 ${APP_VERSION}`),
      ]),
    ]),
    footer: el('button', { type: 'button', class: 'btn btn--primary', on: { click: () => handle.close() } }, '닫기'),
  });
  void updateStorageInfo();
}
