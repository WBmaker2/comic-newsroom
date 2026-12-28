import { defineConfig } from '@playwright/test';

/**
 * 프로젝트 E2E 설정. 실행: npm run test:e2e
 * 별도 포트(49322)로 빌드 미리보기 서버를 띄워 다른 앱과 충돌하지 않게 한다.
 */
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 8_000 },
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:49322',
    viewport: { width: 1440, height: 900 },
    serviceWorkers: 'allow',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'firefox', use: { browserName: 'firefox' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
  webServer: {
    command: 'npm run build && npm run preview -- --port 49322 --strictPort',
    url: 'http://127.0.0.1:49322',
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
