import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const TODAY_CTA = '[data-testid="today-cta"]';

async function waitEditorReady(page: Page): Promise<void> {
  await expect(page.locator('[data-testid="canvas-stage"] svg.comic-svg--edit')).toBeVisible();
  await expect(page.getByTestId('save-chip')).toContainText('저장됨');
}

/** 홈 → 오늘의 소식 → 확인 퀴즈 건너뛰기 → 기본 4컷 템플릿으로 편집기까지 연다. */
async function openNewProject(page: Page): Promise<void> {
  await page.goto('/');
  await page.locator(TODAY_CTA).click();
  await expect(page.getByTestId('quiz-statement')).toBeVisible();
  await page.getByTestId('skip-quiz').click();
  await expect(page.getByTestId('template-start')).toBeVisible();
  await page.getByTestId('template-start').click();
  await page.waitForURL(/#\/editor\//);
  await waitEditorReady(page);
}

async function addFromToolbar(page: Page, tool: string, optionTestId: string): Promise<void> {
  await page.getByTestId(`tool-${tool}`).click();
  await page.getByTestId(optionTestId).click();
}

async function geometryValue(page: Page, field: string): Promise<number> {
  return Number(await page.getByTestId(`geometry-${field}`).inputValue());
}

async function waitSaved(page: Page): Promise<void> {
  await expect(page.getByTestId('save-chip')).toContainText('저장됨', { timeout: 8000 });
}

async function tabUntilFocused(page: Page, selector: string, maxTabs = 140): Promise<void> {
  for (let i = 0; i < maxTabs; i += 1) {
    const focused = await page.evaluate(
      (sel) => Boolean(document.activeElement && document.activeElement.matches(sel)),
      selector,
    );
    if (focused) return;
    await page.keyboard.press('Tab');
  }
  throw new Error(`키보드 Tab으로 ${selector}에 도달하지 못했어요.`);
}

test.describe('만화 신문 편집국 핵심 흐름', () => {
  test('1. 홈 오늘의 소식 → 확인 퀴즈 응답 → 해설 → 만화 만들기', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('만화로 다시 그리기');
    await expect(page.locator('.today-card .badge--example')).toHaveText('예시 소식');
    await expect(page.locator('.today-card')).toContainText('실제 기사가 아닙니다');
    await expect(page.locator('.today-title')).not.toBeEmpty();
    await expect(page.locator('.news-card')).toHaveCount(11); // 내장 12개 중 오늘의 소식 1개 제외

    await page.locator(TODAY_CTA).click();
    await expect(page.getByRole('heading', { name: '사실일까, 의견일까?' })).toBeVisible();
    await expect(page.getByTestId('quiz-statement')).not.toBeEmpty();
    await expect(page.locator('.source-panel')).toContainText('실제 기사가 아닙니다');

    await page.getByTestId('choice-fact').click();
    await expect(page.getByTestId('quiz-feedback')).toBeVisible();
    await expect(page.getByTestId('feedback-heading')).not.toBeEmpty();
    await expect(page.getByTestId('feedback-explanation')).not.toBeEmpty();
    await expect(page.getByTestId('quiz-feedback')).toHaveAttribute('aria-live', 'polite');
    await expect(page.getByTestId('choice-fact')).toBeDisabled();

    // 다시 생각해 보기 → 선택 해제 후 다시 응답
    await page.getByTestId('quiz-retry').click();
    await expect(page.getByTestId('quiz-feedback')).toBeHidden();
    await expect(page.getByTestId('choice-opinion')).toBeEnabled();
    await page.getByTestId('choice-opinion').click();
    await expect(page.getByTestId('feedback-explanation')).toBeVisible();

    await page.getByTestId('quiz-next').click();
    await expect(page).toHaveURL(/#\/template\//);
    await expect(page.getByTestId('template-start')).toBeVisible();
    await expect(page.locator('.template-option')).toHaveCount(6);
    await expect(page.locator('.template-input:checked')).toHaveValue('four-grid');
  });

  test('2. 4컷 템플릿 → 스틱맨 추가·이동·복제 → 말풍선 텍스트 → 자막', async ({ page }) => {
    await openNewProject(page);
    await expect(page.locator('.comic-svg--edit .panel')).toHaveCount(4);
    await expect(page.locator('.comic-svg--edit .comic-element')).toHaveCount(0);

    // 스틱맨 추가
    await addFromToolbar(page, 'figure', 'add-figure-laugh');
    await expect(page.locator('.comic-svg--edit .comic-element--figure')).toHaveCount(1);
    await expect(page.locator('.inspector-title')).toHaveText('스틱맨 1');

    // 드래그 이동
    const beforeX = await geometryValue(page, 'x');
    const figureBox = await page.locator('.comic-svg--edit .comic-element--figure').first().boundingBox();
    expect(figureBox).not.toBeNull();
    if (figureBox) {
      const cx = figureBox.x + figureBox.width / 2;
      const cy = figureBox.y + figureBox.height / 2;
      await page.mouse.move(cx, cy);
      await page.mouse.down();
      await page.mouse.move(cx + 28, cy + 14, { steps: 5 });
      await page.mouse.up();
    }
    await expect.poll(() => geometryValue(page, 'x')).not.toBe(beforeX);

    // 복제
    await page.getByTestId('element-duplicate').click();
    await expect(page.locator('.comic-svg--edit .comic-element--figure')).toHaveCount(2);
    await expect(page.locator('.inspector-title')).toHaveText('스틱맨 2');

    // 말풍선 추가 + 텍스트 입력
    await addFromToolbar(page, 'bubble', 'add-bubble-speech');
    await expect(page.locator('.comic-svg--edit .comic-element--bubble')).toHaveCount(1);
    await page.getByTestId('bubble-text').fill('체육대회 종목은 우리가 직접 투표로 정해요!');
    const bubble = page.locator('.comic-svg--edit .comic-element--bubble').first();
    await expect(bubble.locator('.block-text')).toContainText('체육대회');
    await expect(page.getByTestId('bubble-text').locator('..').locator('.counter')).toContainText('/80');

    // 자막 추가
    await addFromToolbar(page, 'caption', 'add-caption-top');
    await expect(page.locator('.comic-svg--edit .comic-element--caption')).toHaveCount(1);
    await page.getByTestId('caption-text').fill('수요일까지 투표');
    await expect(page.locator('.comic-svg--edit .comic-element--caption .block-text')).toContainText('수요일까지');
    await expect(page.locator('.comic-svg--edit .comic-element')).toHaveCount(4);

    await waitSaved(page);
  });

  test('3. 요소 목록 선택 → 속성 숫자 입력·방향키 이동·속성 패널로 이동', async ({ page }) => {
    await openNewProject(page);
    await addFromToolbar(page, 'figure', 'add-figure-stand');
    await addFromToolbar(page, 'prop', 'add-prop-tree');

    const option = page.locator('.element-option', { hasText: '스틱맨 1' });
    await option.click();
    await expect(option).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('.inspector-title')).toHaveText('스틱맨 1');

    // 숫자 입력으로 X 위치 변경
    const xInput = page.getByTestId('geometry-x');
    await xInput.fill('20');
    await xInput.press('Enter');
    await page.getByTestId('geometry-y').focus();
    await expect.poll(async () => page.locator('.comic-svg--edit .comic-element--figure').getAttribute('transform')).toContain('translate');
    expect(await geometryValue(page, 'x')).toBe(20);

    // 요소 목록에서 키보드 방향키로 1칸 이동
    await option.focus();
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => geometryValue(page, 'x')).toBe(21);
    await page.keyboard.press('Shift+ArrowDown');
    expect(await geometryValue(page, 'y')).toBeGreaterThan(0);

    // 접근성: 속성 편집으로 초점 이동 버튼
    await page.getByTestId('focus-inspector').click();
    const focusInsideInspector = await page.evaluate(() => {
      const inspector = document.getElementById('inspector-panel');
      return Boolean(inspector && document.activeElement && inspector.contains(document.activeElement));
    });
    expect(focusInsideInspector).toBe(true);

    // 배경 변경이 캔버스와 저장 대상에 반영된다
    await page.locator('.panel-clip').first().click({ position: { x: 8, y: 8 } });
    await page.getByTestId('bg-dots-cream').click();
    await expect(page.locator('.comic-svg--edit .panel-clip').first().locator('pattern')).toHaveCount(1);

    await waitSaved(page);
  });

  test('4. 내 소식 직접 넣기: 개인정보 패턴 차단 → 정상 저장 후 홈 목록 표시', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('open-custom-news').click();
    await expect(page.locator('.custom-news-modal')).toBeVisible();

    await page.locator('#cn-title').fill('우리 반 텃밭에 새싹이 났어요');
    await page.locator('#cn-summary-1').fill('지난주에 심은 상추 씨앗에서 작은 새싹이 돋아났어요.');
    await page.locator('#cn-summary-2').fill('매일 아침 물을 주고 잎의 크기를 자로 쟀어요.');
    await page.locator('#cn-summary-3').fill('텃밭을 가꾸는 일은 정말 보람찬 활동이에요.');
    await page.locator('.copy-chip', { hasText: '3줄' }).click();
    await expect(page.locator('#cn-statement')).toHaveValue('텃밭을 가꾸는 일은 정말 보람찬 활동이에요.');
    await page.locator('input[name="cn-answer"][value="opinion"]').check({ force: true });
    await page.locator('#cn-explanation').fill(
      '의견이에요. 보람찬 활동이라는 말은 사람마다 다르게 느끼는 가치 판단이에요. 새싹이 났다는 사실과 잎 크기를 쟀다는 기록은 누구나 확인할 수 있어요.',
    );
    await page.locator('#cn-confirm').check({ force: true });

    // 이메일 패턴이 들어가면 저장을 막는다
    await page.locator('#cn-title').fill('문의는 student@example.com 텃밭 새싹');
    await page.getByTestId('save-custom-news').click();
    await expect(page.locator('.custom-news-form .form-error')).toContainText('연락처나 이름은 빼고 적어 주세요');
    await expect(page.locator('.custom-news-modal')).toBeVisible();

    // 고친 뒤 저장
    await page.locator('#cn-title').fill('우리 반 텃밭에 새싹이 났어요');
    await page.getByTestId('save-custom-news').click();
    await expect(page.locator('.custom-news-modal')).toBeHidden();
    const card = page.locator('.news-card[data-origin="local"]');
    await expect(card).toHaveCount(1);
    await expect(card).toContainText('우리 반 텃밭에 새싹이 났어요');
    await expect(card).toContainText('예시 소식');
    await expect(card).toContainText('실제 기사가 아닙니다');
    await expect(page.getByTestId('news-count')).toContainText('내 소식 1개');
  });

  test('5. 미리보기: 편집 핸들·격자 없이 머리말·출처·예시 배지 표시', async ({ page }) => {
    await openNewProject(page);
    await addFromToolbar(page, 'figure', 'add-figure-stand');
    await page.getByTestId('preview-open').click();
    const frame = page.getByTestId('preview-frame');
    await expect(frame).toBeVisible();
    const finalSvg = frame.locator('svg.comic-svg--final');
    await expect(finalSvg).toBeVisible();
    await expect(finalSvg).toHaveAttribute('role', 'img');
    await expect(finalSvg).toHaveAttribute('aria-label', /4컷 만화/);
    await expect(finalSvg.locator('.sel-handle')).toHaveCount(0);
    await expect(finalSvg.locator('.editor-grid')).toHaveCount(0);
    await expect(finalSvg.locator('.panel-tag')).toHaveCount(0);
    await expect(frame).toContainText('오늘의 만화 신문');
    await expect(frame).toContainText('출처:');
    await expect(frame).toContainText('예시 소식');
    await expect(frame).toContainText('실제 기사가 아닙니다');
    await expect(page.locator('.preview-note')).toContainText('예시 소식');
    await page.keyboard.press('Escape');
    await expect(frame).toBeHidden();
  });

  test('6. PNG 저장 다운로드와 A4 인쇄 미리보기', async ({ page }) => {
    await openNewProject(page);
    await addFromToolbar(page, 'figure', 'add-figure-laugh');
    await waitSaved(page);

    const downloadPromise = page.waitForEvent('download');
    await page.getByTestId('png-save').click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^comic-news_\d{8}\.png$/);
    const pngPath = test.info().outputPath('export.png');
    await download.saveAs(pngPath);
    const buffer = await readFile(pngPath);
    expect(buffer.length).toBeGreaterThan(5000);
    expect(Array.from(buffer.subarray(0, 8))).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

    await page.evaluate(() => {
      (window as unknown as { __printed: number; print: () => void }).__printed = 0;
      (window as unknown as { print: () => void }).print = () => {
        (window as unknown as { __printed: number }).__printed += 1;
      };
    });
    await page.getByTestId('print-button').click();
    expect(await page.evaluate(() => (window as unknown as { __printed: number }).__printed)).toBe(1);
    await expect(page.locator('#print-root[data-print-kind="comic"] svg.comic-svg--final')).toHaveCount(1);

    await page.emulateMedia({ media: 'print' });
    const printLayout = await page.evaluate(() => {
      const root = document.getElementById('print-root') as HTMLElement;
      const app = document.getElementById('app') as HTMLElement;
      const svg = root.querySelector('svg') as SVGSVGElement;
      const r = root.getBoundingClientRect();
      const s = svg.getBoundingClientRect();
      return {
        appDisplay: getComputedStyle(app).display,
        rootDisplay: getComputedStyle(root).display,
        rootWidth: Math.round(r.width),
        rootHeight: Math.round(r.height),
        svgWidth: Math.round(s.width),
        svgHeight: Math.round(s.height),
        handles: svg.querySelectorAll('.sel-handle').length,
        scrollHeight: document.documentElement.scrollHeight,
      };
    });
    expect(printLayout.appDisplay).toBe('none');
    expect(printLayout.rootDisplay).toBe('block');
    expect(printLayout.rootWidth).toBeGreaterThan(780);
    expect(printLayout.rootWidth).toBeLessThan(810);
    expect(printLayout.rootHeight).toBeGreaterThan(1100);
    expect(printLayout.rootHeight).toBeLessThan(1140);
    expect(printLayout.svgWidth).toBe(printLayout.rootWidth);
    expect(printLayout.svgHeight).toBe(printLayout.rootHeight);
    expect(printLayout.handles).toBe(0);
    expect(printLayout.scrollHeight).toBeLessThanOrEqual(printLayout.rootHeight + 2);
    await page.emulateMedia({ media: 'screen' });
  });

  test('7. 자동 저장 복원, 삭제 2차 확인, 10개 상한', async ({ page }) => {
    await openNewProject(page);
    await addFromToolbar(page, 'figure', 'add-figure-point');
    await addFromToolbar(page, 'bubble', 'add-bubble-thought');
    await page.getByTestId('bubble-text').fill('다음 주에 다시 만나요!');
    await waitSaved(page);
    const editorUrl = page.url();
    const editorHash = await page.evaluate(() => location.hash);

    // 새로고침 후 복원
    await page.reload();
    await waitEditorReady(page);
    expect(await page.evaluate(() => location.hash)).toBe(editorHash);
    await expect(page.locator('.comic-svg--edit .comic-element')).toHaveCount(2);
    await expect(page.locator('.comic-svg--edit .comic-element--bubble .block-text')).toContainText('다음 주에 다시 만나요');
    expect(page.url()).toBe(editorUrl);

    // 홈 최근 작품 → 삭제 2차 확인(취소 후 유지, 확인 후 삭제)
    await page.getByTestId('editor-home').click();
    await expect(page.locator('.project-card')).toHaveCount(1);
    const projectId = await page.locator('.project-card').getAttribute('data-project-id');
    expect(projectId).toBeTruthy();
    const deleteButton = page.getByTestId(`delete-project-${projectId}`);
    await deleteButton.click();
    await expect(page.locator('.modal-title')).toHaveText('이 작품을 삭제할까요?');
    await page.locator('.modal-footer .btn', { hasText: '취소' }).click();
    await expect(page.locator('.project-card')).toHaveCount(1);
    await deleteButton.click();
    await page.getByTestId('confirm-ok').click();
    await expect(page.locator('.project-card')).toHaveCount(0);
    await expect(page.locator('.recent-empty')).toBeVisible();

    // 10개 상한: 같은 작품을 10개로 복제해 저장한 뒤 새 템플릿 시작
    await openNewProject(page);
    await addFromToolbar(page, 'figure', 'add-figure-stand');
    await waitSaved(page);
    const seeded = await page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open('comic-newsroom');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      const all = await new Promise<Record<string, unknown>[]>((resolve, reject) => {
        const req = db.transaction('projects').objectStore('projects').getAll();
        req.onsuccess = () => resolve(req.result as Record<string, unknown>[]);
        req.onerror = () => reject(req.error);
      });
      const base = JSON.parse(JSON.stringify(all[0])) as Record<string, unknown>;
      const now = Date.now();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('projects', 'readwrite');
        const store = tx.objectStore('projects');
        store.clear();
        for (let i = 0; i < 10; i += 1) {
          const clone = JSON.parse(JSON.stringify(base)) as Record<string, unknown>;
          clone.id = `limit-${String(i + 1).padStart(4, '0')}`;
          clone.title = `한도 작품 ${String(i + 1).padStart(2, '0')}`;
          clone.updatedAt = now - 1_000_000 + i * 1000;
          clone.createdAt = (clone.updatedAt as number) - 5000;
          store.put(clone);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
      return 10;
    });
    expect(seeded).toBe(10);

    await page.goto('/#/template/example-12?skipped=1');
    await page.getByTestId('template-start').click();
    await expect(page.locator('.modal-title')).toHaveText('작품이 이미 10개예요');
    await expect(page.locator('.confirm-message')).toContainText('한도 작품 01');
    await page.locator('.modal-footer .btn', { hasText: '취소' }).click();
    await expect(page).toHaveURL(/#\/template\/example-12/);
    await expect(page.locator('.modal')).toHaveCount(0);
    await page.getByTestId('template-start').click();
    await page.getByTestId('confirm-ok').click();
    await page.waitForURL(/#\/editor\//);
    await waitEditorReady(page);
    const after = await page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open('comic-newsroom');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      const all = await new Promise<{ id: string }[]>((resolve, reject) => {
        const req = db.transaction('projects').objectStore('projects').getAll();
        req.onsuccess = () => resolve(req.result as { id: string }[]);
        req.onerror = () => reject(req.error);
      });
      db.close();
      return { count: all.length, ids: all.map((p) => p.id) };
    });
    expect(after.count).toBe(10);
    expect(after.ids).not.toContain('limit-0001');
    expect(after.ids).toContain('limit-0010');
  });

  test('8. 오프라인 새로고침에서도 전체 흐름 동작하고 외부 요청이 0건이다', async ({ page, context }) => {
    const externalRequests: string[] = [];
    page.on('request', (request) => {
      const url = request.url();
      if (!url.startsWith('http://127.0.0.1:49322') && !url.startsWith('blob:') && !url.startsWith('data:')) {
        externalRequests.push(url);
      }
    });

    await page.goto('/');
    await expect(page.locator(TODAY_CTA)).toBeVisible();
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));

    await context.setOffline(true);
    try {
      await page.reload();
      await expect(page.locator(TODAY_CTA)).toBeVisible();
      await page.locator(TODAY_CTA).click();
      await expect(page.getByTestId('quiz-statement')).toBeVisible();
      await page.getByTestId('skip-quiz').click();
      await expect(page.getByTestId('template-start')).toBeVisible();
      await page.getByTestId('template-start').click();
      await page.waitForURL(/#\/editor\//);
      await waitEditorReady(page);
      await addFromToolbar(page, 'figure', 'add-figure-stand');
      await expect(page.locator('.comic-svg--edit .comic-element--figure')).toHaveCount(1);
      await page.getByTestId('preview-open').click();
      await expect(page.getByTestId('preview-frame').locator('svg.comic-svg--final')).toBeVisible();
      await page.keyboard.press('Escape');
    } finally {
      await context.setOffline(false);
    }
    expect(externalRequests).toEqual([]);
  });

  test('9. 키보드만으로 소식 → 퀴즈 → 템플릿 → 요소 추가·이동·텍스트 → 미리보기', async ({ page }) => {
    await page.goto('/');
    await tabUntilFocused(page, TODAY_CTA);
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('quiz-statement')).toBeVisible();

    await tabUntilFocused(page, '[data-testid="choice-fact"]');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('quiz-feedback')).toBeVisible();
    await tabUntilFocused(page, '[data-testid="quiz-next"]');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('template-start')).toBeVisible();

    await tabUntilFocused(page, '[data-testid="template-four-grid"]');
    await page.keyboard.press('Space');
    await expect(page.locator('.template-input:checked')).toHaveValue('four-grid');
    await tabUntilFocused(page, '[data-testid="template-start"]');
    await page.keyboard.press('Enter');
    await page.waitForURL(/#\/editor\//);
    await waitEditorReady(page);

    // 스틱맨 추가
    await tabUntilFocused(page, '[data-testid="add-figure-stand"]');
    await page.keyboard.press('Enter');
    await expect(page.locator('.comic-svg--edit .comic-element--figure')).toHaveCount(1);
    const beforeX = await geometryValue(page, 'x');
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => geometryValue(page, 'x')).toBe(beforeX + 1);

    // 말풍선 추가 → 자동으로 텍스트 입력란에 초점 → 타이핑
    await tabUntilFocused(page, '[data-testid="tool-bubble"]');
    await page.keyboard.press('Enter');
    await tabUntilFocused(page, '[data-testid="add-bubble-speech"]');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('bubble-text')).toBeFocused();
    await page.keyboard.type('키보드로도 만화를 완성해요');
    await expect(page.locator('.comic-svg--edit .comic-element--bubble .block-text')).toContainText('키보드로도');

    // 미리보기까지 키보드로 이동
    await tabUntilFocused(page, '[data-testid="preview-open"]', 180);
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('preview-frame').locator('svg.comic-svg--final')).toBeVisible();
    await expect(page.getByTestId('preview-frame')).toContainText('예시 소식');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('preview-frame')).toBeHidden();
  });

  test('10. 손상된 프로젝트 JSON은 전체를 거부하고 이유를 보여 준다', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('project-file').setInputFiles({
      name: 'broken.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ format: 'comic-newsroom', version: 1, project: { id: 'x', panels: [] } })),
    });
    await expect(page.locator('.modal-title')).toHaveText('작품을 가져오지 못했어요');
    await expect(page.locator('.confirm-message')).toContainText('프로젝트 파일이 올바르지 않아요');
    await page.locator('.modal-footer .btn', { hasText: '확인' }).click();
    await expect(page.locator('.modal')).toHaveCount(0);
    await expect(page.locator('.project-card')).toHaveCount(0);
  });
});

test.describe('320px 모바일과 모션 줄이기', () => {
  test.use({ viewport: { width: 320, height: 720 } });

  test('11. 320px 폭에서 가로 스크롤 없이 주요 화면과 모달이 동작한다', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(page.locator(TODAY_CTA)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(
      await page.evaluate(() => getComputedStyle(document.querySelector('.btn-pulse') as Element, '::after').display),
    ).toBe('none');

    const routes: Array<[string, string]> = [
      ['/#/check/example-01', '[data-testid="quiz-statement"]'],
      ['/#/template/example-01?skipped=1', '[data-testid="template-start"]'],
      ['/#/classroom', '.class-flow-list'],
    ];
    for (const [route, selector] of routes) {
      await page.goto(route);
      await expect(page.locator(selector)).toBeVisible();
      await expect
        .poll(async () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
        .toBe(true);
    }

    await page.goto('/');
    await page.getByTestId('open-settings').click();
    await expect(page.locator('.settings-modal')).toBeVisible();
    const modalBox = await page.locator('.modal').boundingBox();
    expect(modalBox).not.toBeNull();
    if (modalBox) {
      expect(modalBox.x).toBeGreaterThanOrEqual(0);
      expect(modalBox.x + modalBox.width).toBeLessThanOrEqual(320);
    }
    await page.keyboard.press('Escape');

    await openNewProject(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await addFromToolbar(page, 'figure', 'add-figure-stand');
    await expect(page.locator('.comic-svg--edit .comic-element--figure')).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});
