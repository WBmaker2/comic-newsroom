import type { ComicProject } from '../domain/types';
import { renderComicSvg } from '../render/comic-svg';

export type PrintKind =
  | 'comic'
  | 'wall-guide'
  | 'wall-banner'
  | 'feedback-cards'
  | 'portfolio'
  | 'role-cards'
  | 'lesson-plan';
export type PrintPaper = 'a4' | 'a3';

export function getPrintRoot(): HTMLElement | null {
  return document.getElementById('print-root');
}

function resetPrintRoot(root: HTMLElement): void {
  while (root.firstChild) root.removeChild(root.firstChild);
  delete root.dataset.printKind;
  delete root.dataset.paper;
  delete root.dataset.pages;
  if (typeof document !== 'undefined') {
    delete document.documentElement.dataset.printPaper;
    delete document.documentElement.dataset.printMultipage;
  }
}

/** 인쇄 영역을 비운다. */
export function clearPrintRoot(): void {
  const root = getPrintRoot();
  if (!root) return;
  resetPrintRoot(root);
}

export interface PrintOptions {
  paper?: PrintPaper;
}

export function setPrintSvg(kind: PrintKind, svg: SVGSVGElement, options: PrintOptions = {}): void {
  const root = getPrintRoot();
  if (!root) return;
  resetPrintRoot(root);
  root.dataset.printKind = kind;
  const paper: PrintPaper = options.paper === 'a3' ? 'a3' : 'a4';
  if (paper === 'a3') {
    root.dataset.paper = 'a3';
    document.documentElement.dataset.printPaper = 'a3';
  }
  svg.setAttribute('width', '100%');
  svg.setAttribute('height', '100%');
  root.appendChild(svg);
}

/** 여러 A4 페이지를 인쇄 영역에 넣는다(작품집 등). */
export function setPrintPages(
  kind: PrintKind,
  pages: SVGSVGElement[],
  options: PrintOptions = {},
): void {
  const root = getPrintRoot();
  if (!root) return;
  resetPrintRoot(root);
  root.dataset.printKind = kind;
  root.dataset.pages = 'multi';
  if (options.paper === 'a3') {
    root.dataset.paper = 'a3';
    document.documentElement.dataset.printPaper = 'a3';
  }
  document.documentElement.dataset.printMultipage = 'true';
  pages.forEach((svg, index) => {
    const section = document.createElement('section');
    section.className = 'print-page';
    section.dataset.pageIndex = String(index);
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', '100%');
    section.appendChild(svg);
    root.appendChild(section);
  });
}

/** 현재 프로젝트의 최종 페이지를 인쇄 영역에 준비한다(인쇄 대화상자는 열지 않음). */
export interface ComicPrintOptions {
  highContrast?: boolean;
  paper?: PrintPaper;
}

export function prepareComicPrint(project: ComicProject, options: ComicPrintOptions = {}): void {
  const svg = renderComicSvg(project, {
    mode: 'final',
    idPrefix: `print-comic-${Date.now()}`,
    highContrast: options.highContrast === true,
  }) as SVGSVGElement;
  setPrintSvg('comic', svg, { paper: options.paper });
}

/** 인쇄 영역에 최종 만화를 채우고 브라우저 인쇄 대화상자를 연다. */
export function printComic(project: ComicProject, options: ComicPrintOptions = {}): void {
  prepareComicPrint(project, options);
  window.print();
}
