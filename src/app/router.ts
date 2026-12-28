export type Route =
  | { name: 'home' }
  | { name: 'check'; newsId: string }
  | { name: 'template'; newsId: string; skipped: boolean }
  | { name: 'editor'; projectId: string }
  | { name: 'classroom' };

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** 해시(#/...)를 화면 경로 객체로 바꾼다. 알 수 없는 경로는 홈으로 보낸다. */
export function parseRoute(hash: string): Route {
  const raw = hash.replace(/^#/, '');
  const [pathPart, queryPart = ''] = raw.split('?');
  const segments = pathPart.split('/').filter(Boolean).map(safeDecode);
  const query = new URLSearchParams(queryPart);

  if (segments.length === 0 || (segments.length === 1 && segments[0] === 'home')) {
    return { name: 'home' };
  }
  if (segments[0] === 'check' && segments[1]) {
    return { name: 'check', newsId: segments[1] };
  }
  if (segments[0] === 'template' && segments[1]) {
    return { name: 'template', newsId: segments[1], skipped: query.get('skipped') === '1' };
  }
  if (segments[0] === 'editor' && segments[1]) {
    return { name: 'editor', projectId: segments[1] };
  }
  if (segments[0] === 'classroom') {
    return { name: 'classroom' };
  }
  return { name: 'home' };
}

export function routeToHash(route: Route): string {
  switch (route.name) {
    case 'home':
      return '#/home';
    case 'check':
      return `#/check/${encodeURIComponent(route.newsId)}`;
    case 'template':
      return `#/template/${encodeURIComponent(route.newsId)}${route.skipped ? '?skipped=1' : ''}`;
    case 'editor':
      return `#/editor/${encodeURIComponent(route.projectId)}`;
    case 'classroom':
      return '#/classroom';
    default:
      return '#/home';
  }
}

export function navigate(hash: string, onSame?: () => void): void {
  const next = hash.startsWith('#') ? hash : `#${hash}`;
  if (window.location.hash === next) {
    onSame?.();
    return;
  }
  window.location.hash = next;
}

export function startRouter(onRoute: (route: Route) => void): () => void {
  if (!window.location.hash || window.location.hash === '#') {
    window.history.replaceState(null, '', '#/home');
  }
  const listener = () => onRoute(parseRoute(window.location.hash));
  window.addEventListener('hashchange', listener);
  listener();
  return () => window.removeEventListener('hashchange', listener);
}
