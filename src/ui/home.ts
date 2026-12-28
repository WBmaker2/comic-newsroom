import type { AppContext, MountedView } from '../app/context';
import type { ComicProject, NewsCategory, NewsItem, NewsPack } from '../domain/types';
import {
  flattenCatalog,
  deleteCustomNews,
  duplicateCustomNews,
  getLocalPack,
  loadNewsCatalog,
  MAX_CUSTOM_NEWS,
  saveImportedPack,
  type NewsCatalog,
} from '../app/data';
import { navigate } from '../app/router';
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
} from '../domain/labels';
import {
  formatKoreanDate,
  formatLocalDateLabel,
  getBuiltinPack,
  pickDailyNews,
} from '../domain/news';
import { oldestProjectToEvict, sortProjectsByUpdatedAt } from '../domain/project';
import { getTemplate } from '../domain/templates';
import {
  MAX_PROJECT_JSON_BYTES,
  parseProjectImport,
  prepareImportedProject,
} from '../export/project-json';
import {
  MAX_NEWS_PACK_JSON_BYTES,
  parseNewsPackImport,
  serializeNewsPack,
} from '../export/news-pack';
import { compactDateLabel, downloadTextFile } from '../export/download';
import { buildSampleProject } from '../data/sample-project';
import {
  deleteProject,
  listProjects,
  putProject,
} from '../storage/idb';
import { deleteProjectSnapshots } from '../storage/snapshots';
import { renderComicSvg } from '../render/comic-svg';
import { openCustomNewsModal } from './custom-news';
import { openExhibitionModal } from './exhibition';
import { openCollectionModal } from './collection';
import { openPresentationOverlay } from './presentation';
import { openSettingsModal } from './settings';
import {
  getLastBackupAt,
  getStorageEstimate,
  requestPersistentStorage,
  shouldRemindBackup,
} from '../storage/safety';
import { categoryBadge, createNewsCard, exampleBadge, sourceLine, summaryList } from './news-card';
import { createSiteFooter, createSiteHeader } from './site-header';
import { clearNode, el, formatUpdatedAt } from './dom';
import { icon } from './icons';
import { openConfirm, openMessageDialog } from './modal';
import { showToast } from './toast';

type Filter = 'all' | NewsCategory | 'mine';

interface Row {
  item: NewsItem;
  origin: 'builtin' | 'local' | 'imported';
  packTitle?: string;
}

async function safeLoadCatalog(): Promise<NewsCatalog> {
  try {
    return await loadNewsCatalog();
  } catch {
    return {
      builtin: getBuiltinPack().items,
      local: [],
      imported: [],
      localPack: { version: 1, packId: 'local-pack', title: '내가 넣은 소식', isExample: false, items: [] },
    };
  }
}

async function safeLoadProjects(): Promise<ComicProject[]> {
  try {
    return sortProjectsByUpdatedAt(await listProjects());
  } catch {
    return [];
  }
}

function rowsForFilter(catalog: NewsCatalog, todayId: string, filter: Filter): Row[] {
  let rows = flattenCatalog(catalog).filter((row) => row.item.id !== todayId);
  if (filter === 'mine') rows = rows.filter((row) => row.origin !== 'builtin');
  else if (filter !== 'all') rows = rows.filter((row) => row.item.category === filter);
  return rows;
}

export async function renderHome(container: HTMLElement, ctx: AppContext): Promise<MountedView> {
  let catalog = await safeLoadCatalog();
  let projects = await safeLoadProjects();
  let filter: Filter = 'all';

  const todayLabel = formatLocalDateLabel();
  const today = pickDailyNews(getBuiltinPack().items, todayLabel);
  const sample = buildSampleProject();

  // ── 히어로 ────────────────────────────────────────────────
  const heroArt = el('div', { class: 'hero-art', 'aria-hidden': 'true' }, [
    el('span', { class: 'hero-halftone hero-halftone--one' }),
    el('span', { class: 'hero-halftone hero-halftone--two' }),
    el('div', { class: 'hero-sheet-wrap' }, [
      el('span', { class: 'tape tape--one' }),
      el('span', { class: 'tape tape--two' }),
      el('div', { class: 'hero-sheet' }, [
        renderComicSvg(sample, {
          mode: 'final',
          idPrefix: 'hero-sample',
          highContrast: ctx.getSettings().highContrast,
        }) as SVGSVGElement,
      ]),
      el('span', { class: 'hero-sheet-label' }, '견본 만화 신문 · 4컷'),
    ]),
    el('span', { class: 'hero-burst' }, ['팩트는 지키고', el('br'), '표현은 자유롭게!']),
  ]);

  const hero = el('section', { class: 'hero', 'aria-labelledby': 'hero-title' }, [
    el('div', { class: 'hero-copy' }, [
      el('p', { class: 'hero-eyebrow' }, '오늘의 소식을 만화 한 장으로'),
      el('h1', { class: 'hero-title', id: 'hero-title' }, [
        '읽고, 따져 보고,',
        el('br'),
        el('span', { class: 'hero-highlight' }, '만화로 다시 그리기.'),
      ]),
      el('p', { class: 'hero-lead' }, '짧은 소식을 읽고 사실과 의견을 가려낸 뒤, 스틱맨과 말풍선으로 3~6컷 만화를 완성해요. 그림을 잘 못 그려도 괜찮아요. 오늘의 만화 신문 한 장이면 충분하니까요.'),
      el('div', { class: 'hero-actions' }, [
        el(
          'a',
          {
            class: 'btn btn--primary btn--lg',
            href: `#/check/${encodeURIComponent(today.id)}`,
            'data-testid': 'hero-cta',
          },
          ['오늘의 소식으로 시작하기', icon('arrowRight', 20)],
        ),
        el('a', { class: 'btn btn--outline btn--lg', href: '#/classroom' }, [
          icon('book', 20),
          '40분 수업 가이드',
        ]),
      ]),
      el('ol', { class: 'hero-steps', 'aria-label': '만화 신문 만드는 순서' }, [
        el('li', {}, [el('span', { class: 'step-num' }, '01'), el('span', {}, '소식 읽기')]),
        el('li', {}, [el('span', { class: 'step-num' }, '02'), el('span', {}, '사실·의견 확인')]),
        el('li', {}, [el('span', { class: 'step-num' }, '03'), el('span', {}, '만화로 완성')]),
      ]),
    ]),
    heroArt,
  ]);

  // ── 오늘의 소식 ────────────────────────────────────────────
  const todaySection = el('section', { class: 'today-section', id: 'today-news', 'aria-labelledby': 'today-heading' }, [
    el('div', { class: 'section-heading' }, [
      el('div', {}, [
        el('p', { class: 'eyebrow' }, `오늘의 소식 · ${formatKoreanDate(todayLabel)}`),
        el('h2', { id: 'today-heading' }, '오늘은 이 소식으로 만화를 만들어 볼까요?'),
      ]),
      el('p', { class: 'section-meta' }, '날짜에 따라 내장 예시 소식 중 하나를 골라요.'),
    ]),
    el('article', { class: 'today-card', 'aria-labelledby': 'today-title' }, [
      el('div', { class: 'today-card-top' }, [
        el('div', { class: 'today-badges' }, [
          categoryBadge(today.category),
          exampleBadge(today.isExample),
          el('span', { class: 'badge badge--today' }, '오늘의 소식'),
        ]),
        el('span', { class: 'today-stamp', 'aria-hidden': 'true' }, 'TODAY'),
      ]),
      el('h3', { class: 'today-title', id: 'today-title' }, today.title),
      summaryList(today, 'news-summaries news-summaries--today'),
      sourceLine(today),
      el('div', { class: 'today-actions' }, [
        el('p', { class: 'today-hint' }, [
          icon('sparkles', 18),
          '3줄 요약을 읽고 사실·의견을 확인한 뒤, 바로 만화를 그려요.',
        ]),
        el(
          'a',
          {
            class: 'btn btn--accent btn--lg btn-pulse',
            href: `#/check/${encodeURIComponent(today.id)}`,
            'data-testid': 'today-cta',
          },
          ['이 소식으로 만화 만들기', icon('arrowRight', 20)],
        ),
      ]),
    ]),
  ]);

  // ── 소식 목록 ──────────────────────────────────────────────
  const newsCount = el('p', { class: 'section-meta', 'data-testid': 'news-count' });
  const filterBar = el('div', { class: 'filter-bar', role: 'group', 'aria-label': '소식 분야 고르기' });
  const newsGrid = el('div', { class: 'news-grid', 'data-testid': 'news-grid' });
  const newsEmpty = el('div', { class: 'news-empty', hidden: true });

  const newsPackFile = el('input', {
    type: 'file',
    accept: '.json,application/json',
    class: 'visually-hidden-file',
    tabindex: '-1',
    'aria-hidden': 'true',
    'aria-label': '소식 팩 JSON 파일 선택',
    'data-testid': 'news-pack-file',
  }) as HTMLInputElement;
  const projectFile = el('input', {
    type: 'file',
    accept: '.json,application/json',
    class: 'visually-hidden-file',
    tabindex: '-1',
    'aria-hidden': 'true',
    'aria-label': '프로젝트 JSON 파일 선택',
    'data-testid': 'project-file',
  }) as HTMLInputElement;

  const openCustomModal = (editItem?: NewsItem) => {
    openCustomNewsModal({ onChanged: () => refreshData(), editItem });
  };

  const handleDuplicateCustom = async (item: NewsItem) => {
    try {
      const copy = await duplicateCustomNews(item.id);
      await refreshData();
      showToast(`“${copy.title}” 소식을 만들었어요.`, 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : '소식을 복제하지 못했어요.', 'error');
    }
  };

  const openCollection = () => {
    openCollectionModal({
      projects,
      classTitle: ctx.getSettings().classTitle,
      onChanged: () => refreshData(),
    });
  };

  const openPresentation = () => {
    if (!projects.length) {
      showToast('발표할 작품이 아직 없어요. 만화를 먼저 완성해 주세요.', 'info');
      return;
    }
    openPresentationOverlay({
      projects,
      classTitle: ctx.getSettings().classTitle,
      highContrast: ctx.getSettings().highContrast,
    });
  };

  const handleExportNewsPack = async () => {
    try {
      const localPack: NewsPack = await getLocalPack();
      if (!localPack.items.length) {
        showToast('내보낼 내 소식이 없어요. 먼저 소식을 넣어 주세요.', 'info');
        return;
      }
      const text = serializeNewsPack(localPack);
      downloadTextFile(`comic-newsroom-news-pack_${compactDateLabel()}.json`, text, 'application/json');
      showToast(`내 소식 ${localPack.items.length}개를 JSON 파일로 저장했어요.`, 'success');
    } catch (error) {
      await openMessageDialog({
        title: '소식 팩을 내보내지 못했어요',
        message: error instanceof Error ? error.message : '잠시 후 다시 시도해 주세요.',
      });
    }
  };

  const handleNewsPackFile = async (file: File) => {
    if (file.size > MAX_NEWS_PACK_JSON_BYTES) {
      await openMessageDialog({
        title: '소식 팩을 가져오지 못했어요',
        message: '뉴스 팩 JSON은 1MB(1,000,000바이트) 이하여야 해요. 파일을 나누어 다시 만들어 주세요.',
      });
      return;
    }
    let text: string;
    try {
      text = await file.text();
    } catch {
      await openMessageDialog({ title: '소식 팩을 가져오지 못했어요', message: '파일을 읽지 못했어요.' });
      return;
    }
    const parsed = parseNewsPackImport(text);
    if (!parsed.ok) {
      await openMessageDialog({ title: '소식 팩을 가져오지 못했어요', message: parsed.error });
      return;
    }
    try {
      const saved = await saveImportedPack(parsed.pack);
      showToast(`소식 팩 “${saved.title}”을(를) 가져왔어요. (소식 ${saved.items.length}개)`, 'success');
      await refreshData();
    } catch (error) {
      await openMessageDialog({
        title: '소식 팩을 저장하지 못했어요',
        message:
          error instanceof Error
            ? error.message
            : '이 기기 저장 공간이 부족할 수 있어요. 사용하지 않는 소식을 정리해 주세요.',
      });
    }
  };

  const handleProjectFile = async (file: File) => {
    if (file.size > MAX_PROJECT_JSON_BYTES) {
      await openMessageDialog({
        title: '작품을 가져오지 못했어요',
        message: '프로젝트 JSON은 1MB(1,000,000바이트) 이하여야 해요.',
      });
      return;
    }
    let text: string;
    try {
      text = await file.text();
    } catch {
      await openMessageDialog({ title: '작품을 가져오지 못했어요', message: '파일을 읽지 못했어요.' });
      return;
    }
    const parsed = parseProjectImport(text);
    if (!parsed.ok) {
      await openMessageDialog({ title: '작품을 가져오지 못했어요', message: parsed.error });
      return;
    }
    const imported = prepareImportedProject(parsed.project);
    let fresh: ComicProject[] = [];
    try {
      fresh = sortProjectsByUpdatedAt(await listProjects());
    } catch {
      await openMessageDialog({ title: '작품을 가져오지 못했어요', message: '이 브라우저에서는 저장소를 사용할 수 없어요.' });
      return;
    }
    const oldest = oldestProjectToEvict(fresh);
    if (oldest) {
      const ok = await openConfirm({
        title: '작품이 이미 10개예요',
        message: `가장 오래된 작품 “${oldest.title}”을(를) 정리하고 가져온 작품을 열까요? 정리한 작품은 되돌릴 수 없어요.`,
        confirmLabel: '정리하고 가져오기',
        danger: true,
      });
      if (!ok) return;
    }
    try {
      await putProject(imported);
      if (oldest) {
        await deleteProject(oldest.id);
        await deleteProjectSnapshots(oldest.id).catch(() => undefined);
      }
      ctx.updateSettings({ lastProjectId: imported.id });
      showToast(`작품 “${imported.title}”을(를) 가져왔어요.`, 'success');
      navigate(`#/editor/${encodeURIComponent(imported.id)}`);
    } catch {
      await openMessageDialog({
        title: '작품을 저장하지 못했어요',
        message: '이 기기 저장 공간이 부족해요. 사용하지 않는 작품을 정리해 주세요.',
      });
    }
  };

  newsPackFile.addEventListener('change', async () => {
    const file = newsPackFile.files?.[0];
    newsPackFile.value = '';
    if (file) await handleNewsPackFile(file);
  });
  projectFile.addEventListener('change', async () => {
    const file = projectFile.files?.[0];
    projectFile.value = '';
    if (file) await handleProjectFile(file);
  });

  const newsSection = el('section', { class: 'news-section', 'aria-labelledby': 'news-heading' }, [
    el('div', { class: 'section-heading' }, [
      el('div', {}, [
        el('p', { class: 'eyebrow' }, '다른 소식 둘러보기'),
        el('h2', { id: 'news-heading' }, '분야별 소식을 골라 만화로 만들어요'),
      ]),
      newsCount,
    ]),
    el('div', { class: 'news-toolbar' }, [
      el(
        'button',
        {
          type: 'button',
          class: 'btn btn--accent',
          'data-testid': 'open-custom-news',
          on: { click: () => openCustomModal() },
        },
        [icon('plus', 18), '내 소식 직접 넣기'],
      ),
      el('div', { class: 'news-toolbar-secondary' }, [
        el(
          'button',
          {
            type: 'button',
            class: 'btn btn--outline',
            'data-testid': 'import-news-pack-button',
            on: { click: () => newsPackFile.click() },
          },
          [icon('download', 18), '소식 팩 가져오기'],
        ),
        el(
          'button',
          {
            type: 'button',
            class: 'btn btn--outline',
            'data-testid': 'export-news-pack-button',
            on: { click: handleExportNewsPack },
          },
          [icon('fileJson', 18), '내 소식 팩 내보내기'],
        ),
      ]),
    ]),
    el('div', { class: 'notice-bar' }, [
      icon('info', 18),
      el('p', {}, [
        `내장된 ${getBuiltinPack().items.length}개 소식은 모두 가상의 예시이며 `,
        el('strong', {}, '실제 기사가 아닙니다'),
        '. 내 소식과 가져온 팩은 이 기기에만 저장돼요.',
      ]),
    ]),
    filterBar,
    newsGrid,
    newsEmpty,
    newsPackFile,
    el('p', { class: 'helper-text news-limit-note' }, `내 소식은 최대 ${MAX_CUSTOM_NEWS}개까지 저장할 수 있어요.`),
  ]);

  // ── 최근 작품 ──────────────────────────────────────────────
  const recentMeta = el('p', { class: 'section-meta', 'data-testid': 'recent-count' });
  const recentGrid = el('div', { class: 'recent-grid', 'data-testid': 'recent-grid' });

  const recentSection = el('section', { class: 'recent-section', id: 'recent-works', 'aria-labelledby': 'recent-heading' }, [
    el('div', { class: 'section-heading' }, [
      el('div', {}, [
        el('p', { class: 'eyebrow' }, '이 기기에 저장된 작품'),
        el('h2', { id: 'recent-heading' }, '최근 작품'),
      ]),
      el('div', { class: 'recent-head' }, [
        recentMeta,
        el(
          'button',
          {
            type: 'button',
            class: 'btn btn--outline',
            'data-testid': 'open-presentation',
            on: { click: openPresentation },
          },
          [icon('presentation', 18), '발표 모드'],
        ),
        el(
          'button',
          {
            type: 'button',
            class: 'btn btn--outline',
            'data-testid': 'open-collection',
            on: { click: openCollection },
          },
          [icon('layers', 18), '작품 묶음·작품집'],
        ),
        el(
          'button',
          {
            type: 'button',
            class: 'btn btn--outline',
            'data-testid': 'open-exhibition',
            on: { click: () => void openExhibitionModal() },
          },
          [icon('masthead', 18), '관점 비교 전시'],
        ),
        el(
          'button',
          {
            type: 'button',
            class: 'btn btn--outline',
            'data-testid': 'import-project-button',
            on: { click: () => projectFile.click() },
          },
          [icon('download', 18), '작품 JSON 가져오기'],
        ),
      ]),
    ]),
    recentGrid,
    projectFile,
  ]);

  // ── 렌더 함수 ──────────────────────────────────────────────
  const renderFilters = () => {
    clearNode(filterBar);
    const allBase = rowsForFilter(catalog, today.id, 'all');
    const chips: Array<{ id: Filter; label: string; count: number }> = [
      { id: 'all', label: '전체', count: allBase.length },
      ...CATEGORY_ORDER.map((cat) => ({
        id: cat as Filter,
        label: CATEGORY_LABELS[cat],
        count: allBase.filter((row) => row.item.category === cat).length,
      })),
      {
        id: 'mine',
        label: '내 소식·팩',
        count: allBase.filter((row) => row.origin !== 'builtin').length,
      },
    ];
    for (const chip of chips) {
      filterBar.appendChild(
        el(
          'button',
          {
            type: 'button',
            class: 'chip',
            'aria-pressed': String(filter === chip.id),
            dataset: { filter: chip.id, testid: `filter-${chip.id}` },
            on: {
              click: () => {
                filter = chip.id;
                renderFilters();
                renderNewsGrid();
              },
            },
          },
          [
            el('span', {}, chip.label),
            el('span', { class: 'chip-count', 'aria-hidden': 'true' }, String(chip.count)),
          ],
        ),
      );
    }
  };

  const confirmDeleteCustom = async (item: NewsItem) => {
    const ok = await openConfirm({
      title: '이 소식을 삭제할까요?',
      message: `“${item.title}” 소식을 이 기기에서 지워요. 이미 만든 작품 안의 소식은 그대로 남아요.`,
      confirmLabel: '삭제',
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteCustomNews(item.id);
      await refreshData();
      showToast('소식을 삭제했어요.', 'success');
    } catch {
      showToast('소식을 삭제하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
    }
  };

  const renderNewsGrid = () => {
    clearNode(newsGrid);
    clearNode(newsEmpty);
    const rows = rowsForFilter(catalog, today.id, filter);
    const totalBuiltin = catalog.builtin.length;
    const localCount = catalog.local.length;
    const importedCount = catalog.imported.reduce((sum, pack) => sum + pack.items.length, 0);
    newsCount.textContent = `내장 예시 ${totalBuiltin}개 · 내 소식 ${localCount}개${importedCount ? ` · 가져온 소식 ${importedCount}개` : ''}`;
    newsGrid.hidden = rows.length === 0;
    newsEmpty.hidden = rows.length !== 0;

    if (!rows.length) {
      const isMine = filter === 'mine';
      newsEmpty.appendChild(
        el('div', { class: 'empty-state empty-state--small' }, [
          el('span', { class: 'empty-icon', 'aria-hidden': 'true' }, icon(isMine ? 'plus' : 'info', 28)),
          el('h3', {}, isMine ? '아직 내 소식이 없어요' : '이 분야의 소식이 아직 없어요'),
          el('p', {}, isMine ? '“내 소식 직접 넣기”로 우리 반 소식을 첫 번째로 넣어 보세요.' : '다른 분야를 골라 보거나 내 소식을 직접 넣어 보세요.'),
          isMine
            ? el(
                'button',
                {
                  type: 'button',
                  class: 'btn btn--primary',
                  on: { click: () => openCustomModal() },
                },
                [icon('plus', 18), '내 소식 직접 넣기'],
              )
            : null,
        ]),
      );
      return;
    }

    for (const row of rows) {
      newsGrid.appendChild(
        createNewsCard(row.item, {
          origin: row.origin,
          packTitle: row.packTitle,
          onDelete: row.origin === 'local' ? () => void confirmDeleteCustom(row.item) : undefined,
          onEdit: row.origin === 'local' ? () => openCustomModal(row.item) : undefined,
          onDuplicate: row.origin === 'local' ? () => void handleDuplicateCustom(row.item) : undefined,
        }),
      );
    }
  };

  const confirmDeleteProject = async (project: ComicProject) => {
    const ok = await openConfirm({
      title: '이 작품을 삭제할까요?',
      message: `“${project.title}” 작품을 이 기기에서 지워요. 한 번 지우면 되돌릴 수 없어요.`,
      confirmLabel: '작품 삭제',
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteProject(project.id);
      await deleteProjectSnapshots(project.id).catch(() => undefined);
      if (ctx.getSettings().lastProjectId === project.id) {
        ctx.updateSettings({ lastProjectId: null });
      }
      await refreshData();
      showToast('작품을 삭제했어요.', 'success');
    } catch {
      showToast('작품을 삭제하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
    }
  };

  const renderRecent = () => {
    clearNode(recentGrid);
    recentMeta.textContent = `최대 10개 · 지금 ${projects.length}개`;
    if (!projects.length) {
      recentGrid.appendChild(
        el('div', { class: 'empty-state recent-empty' }, [
          el('span', { class: 'empty-icon', 'aria-hidden': 'true' }, icon('masthead', 30)),
          el('div', {}, [
            el('h3', {}, '아직 만든 작품이 없어요'),
            el('p', {}, '오늘의 소식으로 첫 만화 신문을 만들어 보세요. 만드는 동안 1초마다 이 기기에 자동 저장돼요.'),
          ]),
          el('a', { class: 'btn btn--primary', href: `#/check/${encodeURIComponent(today.id)}` }, [
            '오늘의 소식으로 시작하기',
            icon('arrowRight', 18),
          ]),
        ]),
      );
      return;
    }

    projects.forEach((project, index) => {
      const thumb = el(
        'div',
        { class: 'project-thumb', 'aria-hidden': 'true' },
        [
          renderComicSvg(project, {
            mode: 'final',
            idPrefix: `thumb${index}`,
            highContrast: ctx.getSettings().highContrast,
          }) as SVGSVGElement,
        ],
      );
      const templateLabel = getTemplate(project.templateId).label;
      recentGrid.appendChild(
        el(
          'article',
          { class: 'project-card', dataset: { projectId: project.id } },
          [
            el('a', { class: 'project-thumb-link', href: `#/editor/${encodeURIComponent(project.id)}`, 'aria-label': `${project.title} 작품 이어서 만들기` }, [thumb]),
            el('div', { class: 'project-meta' }, [
              el('div', { class: 'project-badges' }, [
                el('span', { class: 'badge badge--template' }, templateLabel),
                exampleBadge(project.newsItem.isExample),
                project.newsItem.isExample
                  ? el('span', { class: 'source-note source-note--example' }, '실제 기사가 아닙니다')
                  : null,
              ]),
              el('h3', { class: 'project-title' }, project.title),
              el('p', { class: 'project-time' }, [
                icon('history', 14),
                `수정 ${formatUpdatedAt(project.updatedAt)}`,
              ]),
              el('div', { class: 'project-actions' }, [
                el(
                  'a',
                  {
                    class: 'btn btn--primary btn--sm project-open',
                    href: `#/editor/${encodeURIComponent(project.id)}`,
                    'data-testid': `open-project-${project.id}`,
                  },
                  ['이어서 만들기', icon('arrowRight', 18)],
                ),
                el(
                  'button',
                  {
                    type: 'button',
                    class: 'btn btn--ghost btn--icon',
                    'aria-label': `${project.title} 작품 삭제`,
                    title: '작품 삭제',
                    'data-testid': `delete-project-${project.id}`,
                    on: { click: () => void confirmDeleteProject(project) },
                  },
                  icon('trash', 18),
                ),
              ]),
            ]),
          ],
        ),
      );
    });
  };

  const refreshData = async () => {
    const [nextCatalog, nextProjects] = await Promise.all([safeLoadCatalog(), safeLoadProjects()]);
    catalog = nextCatalog;
    projects = nextProjects;
    if (filter === 'mine' && rowsForFilter(catalog, today.id, 'all').every((row) => row.origin === 'builtin')) {
      filter = 'all';
    }
    renderFilters();
    renderNewsGrid();
    renderRecent();
  };

  const backupBannerHost = el('div', { class: 'backup-reminder-host' });
  const refreshBackupReminder = async () => {
    clearNode(backupBannerHost);
    try {
      const [estimate, lastBackupAt] = await Promise.all([getStorageEstimate(), Promise.resolve(getLastBackupAt())]);
      const oldest = projects.length
        ? Math.min(...projects.map((project) => project.createdAt))
        : null;
      if (!shouldRemindBackup({
        projectCount: projects.length,
        oldestProjectCreatedAt: oldest,
        lastBackupAt,
        usageRatio: estimate.ratio,
      })) return;
      backupBannerHost.appendChild(
        el('div', { class: 'notice-bar backup-reminder', role: 'status', 'data-testid': 'backup-reminder' }, [
          icon('shield', 18),
          el('p', {}, estimate.ratio >= 0.8
            ? '저장 공간이 거의 찼어요. 사용하지 않는 작품을 정리하고 전체 백업을 받아 두세요.'
            : '작품을 안전하게 보관할 때가 됐어요. 전체 백업 JSON을 한 번 받아 두면 기기를 바꿔도 이어서 만들 수 있어요.'),
          el(
            'button',
            {
              type: 'button',
              class: 'btn btn--outline btn--sm',
              'data-testid': 'backup-reminder-open',
              on: {
                click: () => openSettingsModal({
                  getSettings: () => ctx.getSettings(),
                  updateSettings: (patch) => ctx.updateSettings(patch),
                  refreshView: () => ctx.refreshView(),
                }),
              },
            },
            '설정에서 백업하기',
          ),
        ]),
      );
    } catch {
      // 저장 공간 정보를 읽지 못하면 알림을 띄우지 않는다.
    }
  };
  void requestPersistentStorage();
  void refreshBackupReminder();

  const main = el('main', { class: 'page home-page', id: 'main-content' }, [
    hero,
    backupBannerHost,
    todaySection,
    newsSection,
    recentSection,
  ]);

  const layout = el('div', { class: 'site-shell' }, [
    createSiteHeader(ctx, 'home'),
    main,
    createSiteFooter(),
  ]);

  clearNode(container);
  container.appendChild(layout);
  renderFilters();
  renderNewsGrid();
  renderRecent();

  return {};
}
