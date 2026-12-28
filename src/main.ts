import './styles/main.css';
import './styles/print.css';
import type { AppContext, MountedView } from './app/context';
import { parseRoute, startRouter, type Route } from './app/router';
import {
  applySettingsToDocument,
  loadSettings,
  sanitizeSettings,
  saveSettings,
} from './storage/local';
import { clearPrintRoot } from './export/print';
import { flushRegisteredSave } from './app/bridge';
import { closeAllModals } from './ui/modal';
import { renderHome } from './ui/home';
import { renderCheckQuiz } from './ui/check-quiz';
import { renderTemplatePicker } from './ui/template-picker';
import { renderEditor } from './ui/editor';
import { renderClassroom } from './ui/classroom';

const appRoot = document.getElementById('app');
if (!appRoot) throw new Error('앱을 넣을 #app 요소를 찾지 못했어요.');

let settings = loadSettings();
applySettingsToDocument(settings);

let viewCleanup: (() => void | Promise<void>) | null = null;
let printProvider: (() => void) | null = null;
let routeQueue: Promise<void> = Promise.resolve();

const ctx: AppContext = {
  getSettings: () => ({ ...settings }),
  updateSettings: (patch) => {
    settings = sanitizeSettings({ ...settings, ...patch });
    saveSettings(settings);
    applySettingsToDocument(settings);
  },
  refreshView: () => {
    closeAllModals();
    scheduleRoute();
  },
  setPrintProvider: (provider) => {
    printProvider = provider;
  },
};

window.addEventListener('beforeprint', () => {
  if (printProvider) printProvider();
});

function renderFatalError(error: unknown): void {
  if (!appRoot) return;
  appRoot.textContent = '';
  const box = document.createElement('div');
  box.className = 'fatal-error';
  const title = document.createElement('h1');
  title.textContent = '편집국 문을 열지 못했어요';
  const message = document.createElement('p');
  message.textContent =
    error instanceof Error
      ? `잠시 후 다시 시도해 주세요. (${error.message})`
      : '잠시 후 다시 시도해 주세요.';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'btn btn--primary';
  button.textContent = '다시 불러오기';
  button.addEventListener('click', () => window.location.reload());
  box.append(title, message, button);
  appRoot.appendChild(box);
}

async function mountRoute(route: Route): Promise<MountedView | void> {
  switch (route.name) {
    case 'home':
      return renderHome(appRoot as HTMLElement, ctx);
    case 'check':
      return renderCheckQuiz(appRoot as HTMLElement, { newsId: route.newsId }, ctx);
    case 'template':
      return renderTemplatePicker(
        appRoot as HTMLElement,
        { newsId: route.newsId, skipped: route.skipped },
        ctx,
      );
    case 'editor':
      return renderEditor(appRoot as HTMLElement, { projectId: route.projectId }, ctx);
    case 'classroom':
      return renderClassroom(appRoot as HTMLElement, ctx);
    default:
      return renderHome(appRoot as HTMLElement, ctx);
  }
}

async function handleRoute(): Promise<void> {
  if (viewCleanup) {
    try {
      await viewCleanup();
    } catch {
      // 이전 화면 정리 실패가 다음 화면을 막지 않게 한다.
    }
    viewCleanup = null;
  }
  closeAllModals();
  clearPrintRoot();
  printProvider = null;
  document.body.classList.remove('editor-open');

  const route = parseRoute(window.location.hash || '#/home');
  const mounted = await mountRoute(route);
  viewCleanup = mounted?.cleanup ?? null;
  document.body.dataset.view = route.name;
  window.scrollTo(0, 0);
}

function scheduleRoute(): void {
  routeQueue = routeQueue
    .then(() => handleRoute())
    .catch((error: unknown) => {
      console.error(error);
      renderFatalError(error);
    });
}

startRouter(() => scheduleRoute());

function showUpdateBanner(): void {
  if (document.getElementById('update-banner')) return;
  const banner = document.createElement('div');
  banner.id = 'update-banner';
  banner.className = 'update-banner';
  banner.setAttribute('role', 'status');
  const text = document.createElement('span');
  text.textContent = '새 버전이 준비됐어요. 새로고침하면 최신 기능을 쓸 수 있어요.';
  const reload = document.createElement('button');
  reload.type = 'button';
  reload.className = 'btn btn--accent btn--sm';
  reload.textContent = '저장 후 새로고침';
  reload.addEventListener('click', () => {
    reload.disabled = true;
    reload.textContent = '저장 중…';
    void flushRegisteredSave().finally(() => {
      window.location.reload();
    });
  });
  const dismiss = document.createElement('button');
  dismiss.type = 'button';
  dismiss.className = 'btn btn--ghost btn--icon btn--sm';
  dismiss.setAttribute('aria-label', '새 버전 안내 닫기');
  dismiss.textContent = '×';
  dismiss.addEventListener('click', () => banner.remove());
  banner.append(text, reload, dismiss);
  document.body.appendChild(banner);
}

// 서비스 워커는 프로덕션 빌드에서만 등록한다(개발 중 HMR 캐시 충돌 방지).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const swUrl = new URL('sw.js', document.baseURI);
    let seenController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!seenController) {
        seenController = true;
        return;
      }
      showUpdateBanner();
    });
    navigator.serviceWorker
      .register(swUrl)
      .then((registration) => {
        window.setInterval(() => {
          registration.update().catch(() => undefined);
        }, 30 * 60 * 1000);
      })
      .catch((error: unknown) => {
        console.warn('오프라인 캐시를 준비하지 못했어요.', error);
      });
  });
}
