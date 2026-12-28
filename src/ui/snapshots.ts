import type { ComicProject, ProjectSnapshot } from '../domain/types';
import { validateComicProject } from '../domain/project';
import { getTemplate } from '../domain/templates';
import { getProjectSnapshots } from '../storage/snapshots';
import { renderComicSvg } from '../render/comic-svg';
import { clearNode, el } from './dom';
import { icon } from './icons';
import { openConfirm, openModal } from './modal';
import { showToast } from './toast';

export interface SnapshotsModalOptions {
  project: ComicProject;
  /** 지금 상태를 수동 복원 지점으로 저장한다. */
  onSaveNow: () => Promise<void>;
  /** 검증된 스냅샷 프로젝트를 현재 작품에 적용한다. */
  onRestore: (snapshotProject: ComicProject) => void;
  highContrast?: boolean;
}

function formatSnapshotTime(timestamp: number): string {
  return new Intl.DateTimeFormat('ko-KR', {
    month: 'long',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(timestamp));
}

/** 최근 복원 지점 3개를 보여 주고, 저장·복원을 처리하는 모달. */
export function openSnapshotsModal(options: SnapshotsModalOptions): void {
  const { project } = options;
  const listHost = el('div', { class: 'snapshots-list', 'aria-live': 'polite' }, [
    el('p', { class: 'helper-text' }, '복원 지점을 불러오는 중…'),
  ]);
  const saveNowBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn--outline',
      'data-testid': 'snapshot-save-now',
      on: {
        click: async () => {
          if (saveNowBtn.disabled) return;
          saveNowBtn.disabled = true;
          try {
            await options.onSaveNow();
            await renderList();
            showToast('지금 상태를 복원 지점으로 저장했어요.', 'success');
          } catch {
            showToast('복원 지점을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
          } finally {
            saveNowBtn.disabled = false;
          }
        },
      },
    },
    [icon('checkCircle', 18), '지금 복원 지점 저장'],
  );

  const restore = async (snapshot: ProjectSnapshot): Promise<void> => {
    let valid: ComicProject;
    try {
      valid = validateComicProject(snapshot.project);
    } catch {
      showToast('이 복원 지점은 지금 버전에서 읽을 수 없어요.', 'error');
      return;
    }
    const ok = await openConfirm({
      title: '이 복원 지점으로 되돌릴까요?',
      message: `${formatSnapshotTime(snapshot.createdAt)}의 “${valid.title}” 상태로 작품을 되돌려요. 지금 상태는 편집 기록에 남아 Ctrl/⌘+Z로 되돌릴 수 있어요.`,
      confirmLabel: '이 시점으로 복원',
      cancelLabel: '취소',
      danger: false,
    });
    if (!ok) return;
    handle.close();
    options.onRestore(valid);
    showToast('복원 지점으로 되돌렸어요.', 'success');
  };

  const renderList = async (): Promise<void> => {
    let snapshots: ProjectSnapshot[] = [];
    try {
      snapshots = await getProjectSnapshots(project.id);
    } catch {
      snapshots = [];
    }
    clearNode(listHost);
    if (!snapshots.length) {
      listHost.appendChild(
        el('div', { class: 'empty-elements' }, [
          icon('history', 22),
          el('p', {}, '아직 복원 지점이 없어요. 편집하고 1초 뒤 자동 저장되면 첫 복원 지점이 생겨요. ‘지금 복원 지점 저장’으로 바로 만들 수도 있어요.'),
        ]),
      );
      return;
    }
    snapshots.forEach((snapshot, index) => {
      let title = '작품';
      let meta = '';
      let elements = 0;
      try {
        const valid = validateComicProject(snapshot.project);
        title = valid.title;
        elements = valid.panels.reduce((sum, panel) => sum + panel.elements.length, 0);
        meta = `${getTemplate(valid.templateId).label} · 요소 ${elements}개`;
      } catch {
        meta = '읽을 수 없는 복원 지점';
      }
      const timeText =
        snapshot.updatedAt > snapshot.createdAt + 1000
          ? `${formatSnapshotTime(snapshot.createdAt)} 저장 · ${formatSnapshotTime(snapshot.updatedAt)} 갱신`
          : formatSnapshotTime(snapshot.createdAt);
      let thumbSvg: SVGSVGElement | null = null;
      try {
        thumbSvg = renderComicSvg(validateComicProject(snapshot.project), {
          mode: 'final',
          idPrefix: `snap-${snapshot.id}-${index}`,
          highContrast: options.highContrast === true,
        }) as SVGSVGElement;
      } catch {
        thumbSvg = null;
      }
      listHost.appendChild(
        el('article', { class: 'snapshot-item' }, [
          thumbSvg
            ? el('div', { class: 'snapshot-thumb', 'aria-hidden': 'true' }, [thumbSvg])
            : null,
          el('div', { class: 'snapshot-item-body' }, [
          el('div', { class: 'snapshot-item-head' }, [
            el('span', { class: 'snapshot-badge' }, index === 0 ? '가장 최근' : `이전 ${index}`),
            el('time', { datetime: new Date(snapshot.createdAt).toISOString() }, timeText),
          ]),
          el('h3', { class: 'snapshot-title' }, title),
          el('p', { class: 'snapshot-meta' }, meta),
          el(
            'button',
            {
              type: 'button',
              class: 'btn btn--primary btn--sm',
              'data-testid': `snapshot-restore-${index}`,
              disabled: meta === '읽을 수 없는 복원 지점',
              on: { click: () => void restore(snapshot) },
            },
            [icon('rotate', 16), '이 시점으로 복원'],
          ),
          ]),
        ]),
      );
    });
  };

  const handle = openModal({
    title: '복원 지점',
    size: 'lg',
    className: 'snapshots-modal',
    content: el('div', { class: 'snapshots-content' }, [
      el('p', { class: 'modal-lead' }, '자동 저장될 때 15초 간격으로 최근 3개의 복원 지점을 이 기기에 남겨요. 중요한 순간은 ‘지금 복원 지점 저장’으로 따로 남길 수 있어요.'),
      el('div', { class: 'snapshots-toolbar' }, [saveNowBtn]),
      listHost,
    ]),
    footer: el('button', { type: 'button', class: 'btn btn--outline', on: { click: () => handle.close() } }, '닫기'),
  });

  void renderList();
}
