import { defineConfig, type Plugin } from 'vite';
import { createHash } from 'node:crypto';
import { readdirSync, statSync, writeFileSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';

const CSP =
  "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'none'; base-uri 'none'; form-action 'none'";

function cspPlugin(): Plugin {
  return {
    name: 'comic-newsroom-csp',
    apply: 'build',
    transformIndexHtml(html) {
      return {
        html,
        tags: [
          {
            tag: 'meta',
            attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP },
            injectTo: 'head-prepend',
          },
        ],
      };
    },
  };
}

function walkFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = resolve(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walkFiles(full));
    else out.push(full);
  }
  return out;
}

function serviceWorkerPlugin(): Plugin {
  return {
    name: 'comic-newsroom-service-worker',
    apply: 'build',
    closeBundle() {
      const dist = resolve(process.cwd(), 'dist');
      const files = walkFiles(dist)
        .map((full) => `./${relative(dist, full).split(sep).join('/')}`)
        .filter((rel) => rel !== './sw.js' && !rel.endsWith('.map'))
        .sort();
      const precache = Array.from(new Set(['./', './index.html', ...files]));
      const version = createHash('sha256').update(precache.join('|')).digest('hex').slice(0, 12);
      const sw = `/* 만화 신문 편집국 서비스 워커 — 빌드할 때 자동 생성됩니다. */
const CACHE_NAME = 'comic-newsroom-${version}';
const PRECACHE = ${JSON.stringify(precache)};

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const scope = self.registration.scope;
      await cache.addAll(PRECACHE.map((path) => new URL(path, scope).href));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith('comic-newsroom-') && key !== CACHE_NAME)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const indexUrl = new URL('./index.html', self.registration.scope).href;
        try {
          // 온라인일 때는 항상 새 index.html을 받아 새 버전이 바로 보이게 한다.
          const fresh = await fetch(request);
          if (fresh && fresh.ok) {
            await cache.put(indexUrl, fresh.clone());
          }
          return fresh;
        } catch {
          const cached =
            (await cache.match(indexUrl, { ignoreVary: true })) ||
            (await cache.match(new URL('./', self.registration.scope).href, { ignoreVary: true }));
          if (cached) return cached;
          return new Response('오프라인 상태예요. 앱을 한 번 연 뒤 다시 시도해 주세요.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          });
        }
      })(),
    );
    return;
  }

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      // 빌드 미리보기 서버가 Vary: Origin을 붙여도 crossorigin 스크립트·스타일이
      // 오프라인 캐시에서 빠지지 않도록 Vary 비교를 건너뛴다.
      const cached = await cache.match(request, { ignoreSearch: true, ignoreVary: true });
      if (cached) return cached;
      try {
        return await fetch(request);
      } catch {
        return new Response('', { status: 504, statusText: 'Offline' });
      }
    })(),
  );
});
`;
      writeFileSync(resolve(dist, 'sw.js'), sw, 'utf8');
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [cspPlugin(), serviceWorkerPlugin()],
  build: {
    target: 'es2020',
    cssCodeSplit: false,
    sourcemap: false,
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
  },
});
