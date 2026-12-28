import type { ComicProject } from '../domain/types';
import {
  COLLECTION_FORMAT,
  MAX_COLLECTION_BYTES,
  mergeCollection,
  parseCollectionImport,
  serializeCollection,
} from '../export/collection';
import { PORTFOLIO_LAYOUTS, preparePortfolioPrint, type PortfolioLayout } from '../export/portfolio';
import { projectPrivacyWarning } from '../export/file-names';
import { cleanText, formatLocalDateLabel } from '../domain/news';
import { ValidationError } from '../domain/news';
import { downloadTextFile, compactDateLabel } from '../export/download';
import { listProjects, putProject } from '../storage/idb';
import { clearNode, el } from './dom';
import { icon } from './icons';
import { openConfirm, openMessageDialog, openModal } from './modal';
import { showToast } from './toast';

export interface CollectionModalOptions {
  projects: ComicProject[];
  classTitle: string;
  onChanged: () => void | Promise<void>;
}

/** 작품 묶음 내보내기·가져오기와 우리 반 만화 신문(작품집) 인쇄를 한 창에서 처리한다. */
export function openCollectionModal(options: CollectionModalOptions): void {
  const selectedIds = new Set<string>(options.projects.slice(0, 10).map((project) => project.id));
  let layout: PortfolioLayout = 'one';
  let lastPrint: () => void = () => undefined;
  let importing = false;

  const listHost = el('div', { class: 'collection-list' });
  const countNote = el('p', { class: 'helper-text', 'aria-live': 'polite' });
  const classTitleInput = el('input', {
    type: 'text',
    id: 'collection-class-title',
    class: 'input',
    maxlength: 20,
    value: options.classTitle,
    autocomplete: 'off',
    'data-testid': 'portfolio-class-title',
  }) as HTMLInputElement;
  const layoutButtons: HTMLButtonElement[] = [];
  const layoutNote = el('p', { class: 'helper-text' });
  const exportBtn = el(
    'button',
    { type: 'button', class: 'btn btn--outline', 'data-testid': 'collection-export', on: { click: handleExport } },
    [icon('download', 18), '선택 작품 묶음 내보내기'],
  );
  const printBtn = el(
    'button',
    { type: 'button', class: 'btn btn--accent', 'data-testid': 'portfolio-print', on: { click: handlePortfolioPrint } },
    [icon('printer', 18), '우리 반 만화 신문 인쇄'],
  );
  const importBtn = el(
    'button',
    { type: 'button', class: 'btn btn--outline', 'data-testid': 'collection-import', on: { click: () => importInput.click() } },
    [icon('fileJson', 18), '작품 묶음 가져오기'],
  );
  const importInput = el('input', {
    type: 'file',
    accept: '.json,application/json',
    class: 'visually-hidden-file',
    tabindex: '-1',
    'aria-hidden': 'true',
    'aria-label': '작품 묶음 JSON 파일 선택',
    'data-testid': 'collection-file',
  }) as HTMLInputElement;
  importInput.addEventListener('change', async () => {
    const file = importInput.files?.[0];
    importInput.value = '';
    if (file) await handleImportFile(file);
  });

  const getSelected = (): ComicProject[] =>
    options.projects.filter((project) => selectedIds.has(project.id));

  const updateState = () => {
    const count = selectedIds.size;
    countNote.textContent = `작품 ${options.projects.length}개 중 ${count}개를 골랐어요. (최대 10개)`;
    exportBtn.disabled = count === 0;
    printBtn.disabled = count === 0;
    exportBtn.setAttribute('aria-disabled', String(count === 0));
    printBtn.setAttribute('aria-disabled', String(count === 0));
  };

  const renderList = () => {
    clearNode(listHost);
    if (!options.projects.length) {
      listHost.appendChild(el('p', { class: 'helper-text' }, '아직 저장된 작품이 없어요.'));
      updateState();
      return;
    }
    for (const project of options.projects) {
      const checkbox = el('input', {
        type: 'checkbox',
        id: `collection-pick-${project.id}`,
        checked: selectedIds.has(project.id),
        'data-testid': `collection-pick-${project.id}`,
        on: {
          change: () => {
            if (checkbox.checked) selectedIds.add(project.id);
            else selectedIds.delete(project.id);
            updateState();
          },
        },
      }) as HTMLInputElement;
      listHost.appendChild(
        el('label', { class: 'collection-item', for: `collection-pick-${project.id}` }, [
          checkbox,
          el('span', { class: 'collection-item-body' }, [
            el('strong', {}, project.title),
            el('small', {}, [
              `${project.newsItem.isExample ? '예시 소식' : '직접 입력 소식'}`,
              project.masthead.authorAlias ? ` · 별명 ${project.masthead.authorAlias}` : '',
            ].join('')),
          ]),
        ]),
      );
    }
    updateState();
  };

  function handleExport(): void {
    const selected = getSelected();
    if (!selected.length) return;
    try {
      const text = serializeCollection(selected);
      const filename = `우리반-작품묶음_${compactDateLabel()}.json`;
      downloadTextFile(filename, text, 'application/json');
      showToast(`작품 ${selected.length}편을 묶음 파일로 저장했어요: ${filename}`, 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : '작품 묶음을 내보내지 못했어요.', 'error');
    }
  }

  function handlePortfolioPrint(): void {
    const selected = getSelected();
    if (!selected.length) return;
    const title = cleanText(classTitleInput.value, 20) || '우리 반 만화 신문';
    const warnings = selected.map(projectPrivacyWarning).filter((w): w is string => Boolean(w));
    if (warnings.length) {
      void openMessageDialog({ title: '작품집을 인쇄하기 전에 확인해 주세요', message: warnings[0] });
      return;
    }
    lastPrint = () =>
      preparePortfolioPrint(selected, {
        classTitle: title,
        dateLabel: formatLocalDateLabel(),
        layout,
      });
    handle.close();
    lastPrint();
    window.print();
  }

  const handleImportFile = async (file: File): Promise<void> => {
    if (importing) return;
    if (file.size > MAX_COLLECTION_BYTES) {
      await openMessageDialog({
        title: '작품 묶음을 가져오지 못했어요',
        message: '작품 묶음 파일은 5MB(5,000,000바이트) 이하여야 해요.',
      });
      return;
    }
    let text = '';
    try {
      text = await file.text();
    } catch {
      await openMessageDialog({ title: '작품 묶음을 가져오지 못했어요', message: '파일을 읽지 못했어요.' });
      return;
    }
    const parsed = parseCollectionImport(text);
    if (!parsed.ok) {
      await openMessageDialog({ title: '작품 묶음을 가져오지 못했어요', message: parsed.error });
      return;
    }
    importing = true;
    try {
      const existing = await listProjects();
      let merged: ComicProject[];
      try {
        merged = mergeCollection(existing, parsed.projects);
      } catch (error) {
        await openMessageDialog({
          title: '작품 묶음을 합치지 못했어요',
          message: error instanceof ValidationError ? error.message : '작품 수를 확인해 주세요.',
        });
        return;
      }
      const ok = await openConfirm({
        title: '작품 묶음을 이 기기에 합칠까요?',
        message: `작품 ${parsed.projects.length}편을 기존 작품 ${existing.length}편에 더해 모두 ${merged.length}편이 돼요. ID가 겹치면 새 ID로 안전하게 추가해요.`,
        confirmLabel: '작품 합치기',
        cancelLabel: '취소',
        danger: false,
      });
      if (!ok) return;
      for (const project of merged.slice(existing.length)) {
        await putProject(project);
      }
      showToast(`작품 ${parsed.projects.length}편을 합쳤어요.`, 'success');
      handle.close();
      await options.onChanged();
    } catch {
      await openMessageDialog({
        title: '작품 묶음을 합치지 못했어요',
        message: '이 기기 저장 공간이 부족할 수 있어요. 사용하지 않는 작품을 정리한 뒤 다시 시도해 주세요.',
      });
    } finally {
      importing = false;
    }
  };

  const layoutPicker = el(
    'div',
    { class: 'seg seg--three', role: 'group', 'aria-label': '작품집 배치' },
    PORTFOLIO_LAYOUTS.map((item) => {
      const button = el(
        'button',
        {
          type: 'button',
          class: 'seg-btn seg-btn--stack',
          'aria-pressed': String(item.id === layout),
          'data-testid': `portfolio-layout-${item.id}`,
          on: {
            click: () => {
              layout = item.id;
              button.setAttribute('aria-pressed', 'true');
              layoutButtons.forEach((btn) => {
                if (btn !== button) btn.setAttribute('aria-pressed', 'false');
              });
              layoutNote.textContent = item.hint;
            },
          },
        },
        [el('span', { class: 'seg-btn-main' }, item.label), el('span', { class: 'seg-btn-sub' }, `A4 ${item.perPage}편` )],
      ) as HTMLButtonElement;
      layoutButtons.push(button);
      return button;
    }),
  );
  layoutNote.textContent = PORTFOLIO_LAYOUTS[0].hint;

  const handle = openModal({
    title: '우리 반 만화 신문 · 작품 묶음',
    size: 'lg',
    className: 'collection-modal',
    content: el('div', { class: 'collection-content' }, [
      el('p', { class: 'modal-lead' }, '여러 작품을 모아 우리 반 만화 신문(작품집)으로 인쇄하거나, 파일 하나로 묶어 다른 기기로 옮길 수 있어요.'),
      el('section', { class: 'collection-section' }, [
        el('h3', {}, [icon('checkCircle', 18), '작품 고르기']),
        countNote,
        listHost,
      ]),
      el('section', { class: 'collection-section' }, [
        el('h3', {}, [icon('printer', 18), '우리 반 만화 신문 인쇄']),
        el('div', { class: 'field' }, [
          el('label', { class: 'field-label', for: 'collection-class-title' }, '신문·작품집 제목'),
          classTitleInput,
          el('p', { class: 'helper-text' }, '표지와 뒤표지에 들어가요. 20자 이내, 이름·연락처는 넣지 않아요.'),
        ]),
        el('div', { class: 'field' }, [
          el('span', { class: 'field-label' }, '한 장에 몇 편씩 담을까요?'),
          layoutPicker,
          layoutNote,
        ]),
        el('p', { class: 'helper-text' }, '표지·차례·작품 페이지·뒤표지가 A4 여러 장으로 인쇄돼요. 인쇄 대화상자에서 A4 세로·여백 없음·배경 그래픽 켜기를 골라 주세요.'),
        el('div', { class: 'collection-actions' }, [printBtn]),
      ]),
      el('section', { class: 'collection-section' }, [
        el('h3', {}, [icon('fileJson', 18), '작품 묶음 파일']),
        el('p', { class: 'helper-text' }, '선택한 작품을 파일 하나로 내보내거나, 다른 기기에서 받은 작품 묶음을 기존 작품을 지우지 않고 합쳐요.'),
        el('div', { class: 'collection-actions' }, [exportBtn, importBtn, importInput]),
      ]),
      el('div', { class: 'visually-hidden', 'aria-hidden': 'true', 'data-testid': 'collection-format' }, COLLECTION_FORMAT),
    ]),
    footer: el('button', { type: 'button', class: 'btn btn--outline', on: { click: () => handle.close() } }, '닫기'),
  });

  renderList();
  void lastPrint;
}
