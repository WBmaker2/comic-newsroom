import type { ComicProject } from '../domain/types';
import { renderComicSvg } from '../render/comic-svg';

export type PrintKind = 'comic' | 'wall-guide' | 'wall-banner' | 'feedback-cards';

export function getPrintRoot(): HTMLElement | null {
  return document.getElementById('print-root');
}

/** 인쇄 영역을 비운다. */
export function clearPrintRoot(): void {
  const root = getPrintRoot();
  if (!root) return;
  while (root.firstChild) root.removeChild(root.firstChild);
  delete root.dataset.printKind;
}

export function setPrintSvg(kind: PrintKind, svg: SVGSVGElement): void {
  const root = getPrintRoot();
  if (!root) return;
  while (root.firstChild) root.removeChild(root.firstChild);
  root.dataset.printKind = kind;
  svg.setAttribute('width', '100%');
  svg.setAttribute('height', '100%');
  root.appendChild(svg);
}

/** 현재 프로젝트의 최종 페이지를 인쇄 영역에 준비한다(인쇄 대화상자는 열지 않음). */
export interface ComicPrintOptions {
  highContrast?: boolean;
}

export function prepareComicPrint(project: ComicProject, options: ComicPrintOptions = {}): void {
  const svg = renderComicSvg(project, {
    mode: 'final',
    idPrefix: `print-comic-${Date.now()}`,
    highContrast: options.highContrast === true,
  }) as SVGSVGElement;
  setPrintSvg('comic', svg);
}

/** 인쇄 영역에 최종 만화를 채우고 브라우저 인쇄 대화상자를 연다. */
export function printComic(project: ComicProject, options: ComicPrintOptions = {}): void {
  prepareComicPrint(project, options);
  window.print();
}


