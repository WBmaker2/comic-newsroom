import type { AppContext } from '../app/context';
import { el } from './dom';
import { icon } from './icons';
import { openHelpModal } from './help';
import { openSettingsModal, type SettingsContext } from './settings';
import { openUpdatesModal } from './updates';

/** 상단 공통 머리말. 홈과 수업 가이드에서 쓴다. */
export function createSiteHeader(
  ctx: AppContext,
  active: 'home' | 'classroom',
): HTMLElement {
  const settingsCtx: SettingsContext = {
    getSettings: () => ctx.getSettings(),
    updateSettings: (patch) => ctx.updateSettings(patch),
    refreshView: () => ctx.refreshView(),
  };

  const nav = el('nav', { class: 'site-nav', 'aria-label': '주요 메뉴' }, [
    el(
      'a',
      {
        class: 'nav-link',
        href: '#/home',
        'aria-current': active === 'home' ? 'page' : undefined,
      },
      '홈',
    ),
    el(
      'a',
      {
        class: 'nav-link',
        href: '#/classroom',
        'aria-current': active === 'classroom' ? 'page' : undefined,
      },
      [icon('book', 18), el('span', {}, '수업 가이드')],
    ),
    el(
      'button',
      {
        type: 'button',
        class: 'nav-btn',
        'data-testid': 'open-updates',
        on: { click: () => openUpdatesModal() },
      },
      [icon('history', 18), el('span', {}, '업데이트 내역')],
    ),
    el(
      'button',
      {
        type: 'button',
        class: 'nav-btn',
        'data-testid': 'open-help',
        on: { click: () => openHelpModal() },
      },
      [icon('help', 18), el('span', {}, '도움말')],
    ),
    el(
      'button',
      {
        type: 'button',
        class: 'nav-btn',
        'data-testid': 'open-settings',
        on: { click: () => openSettingsModal(settingsCtx) },
      },
      [icon('settings', 18), el('span', {}, '설정')],
    ),
  ]);

  return el('header', { class: 'site-header' }, [
    el('div', { class: 'site-header-inner' }, [
      el('a', { class: 'brand', href: '#/home', 'aria-label': '만화 신문 편집국 홈으로' }, [
        el('span', { class: 'brand-mark', 'aria-hidden': 'true' }, [
          el('span', { class: 'brand-mark-line' }),
          el('span', { class: 'brand-mark-line' }),
          el('span', { class: 'brand-mark-dot' }),
        ]),
        el('span', { class: 'brand-text' }, [
          el('span', { class: 'brand-title' }, '만화 신문 편집국'),
          el('span', { class: 'brand-tag' }, '읽고 · 따지고 · 만화로 그리기'),
        ]),
      ]),
      nav,
    ]),
  ]);
}

export function createSiteFooter(): HTMLElement {
  return el('footer', { class: 'site-footer' }, [
    el('div', { class: 'site-footer-inner' }, [
      el('p', { class: 'footer-brand' }, [
        el('strong', {}, '만화 신문 편집국'),
        el('span', {}, ' — 짧은 소식을 만화 한 장으로 다시 쓰는 교실 창작 도구'),
      ]),
      el('p', { class: 'footer-meta' }, '모든 작품은 이 기기에만 저장됩니다 · 외부 전송 없음 · 오프라인 사용 가능'),
    ]),
  ]);
}
