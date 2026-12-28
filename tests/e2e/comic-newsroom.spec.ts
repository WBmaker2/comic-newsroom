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

/** 내장 소식의 추가 확인 문항까지 이어서 답하고 만화로 가기 버튼이 보이게 한다. */
async function finishQuizChecks(page: Page): Promise<void> {
  for (let i = 0; i < 3; i += 1) {
    const cont = page.getByTestId('quiz-continue');
    if (!(await cont.isVisible().catch(() => false))) break;
    await cont.click();
    await expect(page.getByTestId('quiz-feedback')).toBeHidden();
    await page.getByTestId('choice-fact').click();
    await expect(page.getByTestId('quiz-feedback')).toBeVisible();
  }
  await expect(page.getByTestId('quiz-next')).toBeVisible();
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
    await expect(page.locator('.news-card')).toHaveCount(13); // 내장 14개 중 오늘의 소식 1개 제외

    await page.locator(TODAY_CTA).click();
    await expect(page.getByRole('heading', { name: '사실일까, 의견일까, 추측일까?' })).toBeVisible();
    await expect(page.getByTestId('choice-inference')).toBeVisible();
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
    await finishQuizChecks(page);

    await page.getByTestId('quiz-next').click();
    await expect(page).toHaveURL(/#\/template\//);
    await expect(page.getByTestId('template-start')).toBeVisible();
    await expect(page.locator('.template-option')).toHaveCount(9);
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
    await page.locator('.panel-tag[data-panel-tag="0"]').click();
    await expect(page.locator('.inspector-title')).toHaveText('칸 배경과 머리말');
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
    expect(download.suggestedFilename()).toMatch(/^만화신문_.+_\d{8}\.png$/);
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
    await expect(page.locator('.comic-svg--edit .comic-element--bubble')).toHaveAttribute(
      'aria-label',
      /다음 주에 다시 만나요/,
    );
    await expect(page.locator('.comic-svg--edit .comic-element--bubble .block-text')).toContainText('다음 주에');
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
    const continueBtn = page.getByTestId('quiz-continue');
    if (await continueBtn.isVisible().catch(() => false)) {
      await tabUntilFocused(page, '[data-testid="quiz-continue"]');
      await page.keyboard.press('Enter');
      await expect(page.getByTestId('quiz-feedback')).toBeHidden();
      await page.keyboard.press('Enter');
      await expect(page.getByTestId('quiz-feedback')).toBeVisible();
    }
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
    await tabUntilFocused(page, '[data-testid="preview-open"]', 280);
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

test.describe('2차 개선 기능', () => {
  test('12. 템플릿 변경·스토리보드·사실/상상·편집 기록·미리보기 옵션·글로 보기', async ({ page }) => {
    await openNewProject(page);
    await addFromToolbar(page, 'figure', 'add-figure-stand');
    await addFromToolbar(page, 'bubble', 'add-bubble-speech');
    await page.getByTestId('bubble-text').fill('오늘 급식실에 새로운 채식 메뉴가 두 가지나 늘어났대요! 친구들과 함께 먹어 보고 이야기해 봐요.');
    await expect(page.getByTestId('bubble-auto-tail')).toBeChecked();
    await page.getByTestId('truth-fact').click();

    // 두 번째 칸에 사실/상상 표시
    await page.locator('.comic-svg--edit .panel-clip').nth(1).click({ position: { x: 50, y: 50 } });
    await expect(page.locator('.inspector-title')).toHaveText('칸 배경과 머리말');
    await page.getByTestId('panel-truth-imagination').click();

    // 스토리보드 메모
    await page.getByTestId('tool-more').click();
    await page.getByTestId('more-storyboard').click();
    await page.getByTestId('storyboard-0-who').fill('급식실 친구들');
    await page.getByTestId('storyboard-0-why').fill('새 메뉴가 궁금해서');
    await page.getByTestId('storyboard-save').click();
    await expect(page.locator('.comic-svg--edit .panel-memo-dot')).toHaveCount(1);

    // 템플릿을 6컷으로 변경
    await page.getByTestId('more-template').click();
    await page.locator('label.template-option', { has: page.getByTestId('template-change-six-grid') }).click();
    await expect(page.locator('.template-change-summary')).toContainText('빈 칸 2개');
    await page.getByTestId('template-change-apply').click();
    await expect(page.locator('.comic-svg--edit .panel')).toHaveCount(6);
    await expect(page.locator('.comic-svg--edit .comic-element')).toHaveCount(2);
    await expect(page.locator('.comic-svg--edit .truth-badge')).toHaveCount(2);
    await expect(page.locator('.comic-svg--edit .panel-memo-dot')).toHaveCount(1);

    // 편집 기록에서 한 단계 되돌리기 → 다시 실행
    await page.getByTestId('history-open').click();
    await expect(page.locator('.history-item').first()).toContainText('템플릿 변경');
    await page.getByTestId('history-jump-1').click();
    await expect(page.locator('.comic-svg--edit .panel')).toHaveCount(4);
    await page.getByTestId('redo').click();
    await expect(page.locator('.comic-svg--edit .panel')).toHaveCount(6);

    // 미리보기: 범례·300dpi·흑백·글로 보기
    await page.getByTestId('preview-open').click();
    const frame = page.getByTestId('preview-frame');
    await expect(frame.locator('.truth-badge')).toHaveCount(2);
    await expect(frame.locator('.source-strip')).toContainText('사실');
    await expect(frame.locator('.source-strip')).toContainText('상상');
    await page.getByTestId('png-res-300').click();
    await expect(page.locator('.preview-res-note')).toContainText('2480×3508');
    await page.getByTestId('preview-grayscale').click();
    await expect(frame).toHaveClass(/is-grayscale/);
    await page.getByTestId('preview-transcript').click();
    await expect(page.getByTestId('transcript-text')).toContainText('급식실');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('transcript-text')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(frame).toBeHidden();
  });

  test('13. 다중 선택·정렬·그룹 이동·복사/붙여넣기·삭제와 되돌리기', async ({ page }) => {
    await openNewProject(page);
    await addFromToolbar(page, 'figure', 'add-figure-stand');
    await addFromToolbar(page, 'figure', 'add-figure-point');
    await addFromToolbar(page, 'prop', 'add-prop-tree');

    // 요소 목록에서 Shift+클릭으로 3개 선택
    await page.locator('.element-option', { hasText: '스틱맨 1' }).click();
    await page.locator('.element-option', { hasText: '스틱맨 2' }).click({ modifiers: ['Shift'] });
    await page.locator('.element-option', { hasText: '소품 1' }).click({ modifiers: ['Shift'] });
    await expect(page.locator('.inspector-head .eyebrow')).toContainText('3개 선택');
    await expect(page.locator('.selection-extra')).toHaveCount(2);

    // 위쪽 정렬 → 세 요소의 Y가 같아진다
    await page.getByTestId('align-top').click();
    const treeY = await page.getByTestId('geometry-y').inputValue();
    await page.locator('.element-option', { hasText: '스틱맨 1' }).click();
    expect(await page.getByTestId('geometry-y').inputValue()).toBe(treeY);

    // Ctrl/⌘+A로 다시 전체 선택 후 방향키 그룹 이동
    await page.keyboard.press('ControlOrMeta+a');
    await expect(page.locator('.inspector-head .eyebrow')).toContainText('3개 선택');
    const before = await page
      .locator('.comic-svg--edit .comic-element')
      .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('transform')));
    await page.keyboard.press('ArrowRight');
    await expect
      .poll(async () =>
        page
          .locator('.comic-svg--edit .comic-element')
          .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('transform'))),
      )
      .not.toEqual(before);

    // 복사 → 두 번째 칸에 붙여넣기
    await page.keyboard.press('ControlOrMeta+c');
    await page.locator('.comic-svg--edit .panel-clip').nth(1).click({ position: { x: 30, y: 30 } });
    await expect(page.locator('.rail-panel-chip')).toHaveText('2번째 칸');
    await page.keyboard.press('ControlOrMeta+v');
    await expect(page.locator('.comic-svg--edit .panel').nth(1).locator('.comic-element')).toHaveCount(3);
    await expect(page.locator('.comic-svg--edit .comic-element')).toHaveCount(6);

    // 묶음 삭제 → 되돌리기
    await page.getByTestId('element-delete').click();
    await expect(page.locator('.comic-svg--edit .comic-element')).toHaveCount(3);
    await page.keyboard.press('ControlOrMeta+z');
    await expect(page.locator('.comic-svg--edit .comic-element')).toHaveCount(6);
  });

  test('14. 복원 지점·고대비 설정·전체 백업 내보내기와 복원', async ({ page }) => {
    await openNewProject(page);
    await addFromToolbar(page, 'figure', 'add-figure-stand');
    await addFromToolbar(page, 'prop', 'add-prop-tree');
    await waitSaved(page);

    await page.getByTestId('snapshots-open').click();
    await expect(page.locator('.snapshot-item')).toHaveCount(1);
    await page.getByTestId('snapshot-save-now').click();
    await expect(page.locator('.snapshot-item')).toHaveCount(2);
    await page.getByTestId('snapshot-restore-1').click();
    await page.getByTestId('confirm-ok').click();
    await expect(page.locator('.modal')).toHaveCount(0);

    await page.getByTestId('editor-home').click();
    await expect(page.locator('.project-card')).toHaveCount(1);
    await page.getByTestId('open-settings').click();
    await page.locator('label[for="setting-high-contrast"]').click();
    await expect.poll(async () => page.evaluate(() => document.documentElement.dataset.contrast)).toBe('high');

    const backupDownloadPromise = page.waitForEvent('download');
    await page.getByTestId('backup-export').click();
    const backupDownload = await backupDownloadPromise;
    expect(backupDownload.suggestedFilename()).toMatch(/^comic-newsroom-backup_\d{8}\.json$/);
    const backupPath = test.info().outputPath('backup.json');
    await backupDownload.saveAs(backupPath);
    const backup = JSON.parse(await readFile(backupPath, 'utf8'));
    expect(backup.format).toBe('comic-newsroom-backup');
    expect(backup.projects).toHaveLength(1);
    expect(backup.settings.highContrast).toBe(true);
    await page.keyboard.press('Escape');

    // 작품을 지운 뒤 백업으로 복원
    const projectId = await page.locator('.project-card').getAttribute('data-project-id');
    await page.getByTestId(`delete-project-${projectId}`).click();
    await page.getByTestId('confirm-ok').click();
    await expect(page.locator('.project-card')).toHaveCount(0);

    await page.getByTestId('open-settings').click();
    await page.getByTestId('backup-file').setInputFiles(backupPath);
    await expect(page.locator('.modal-title', { hasText: '백업으로 이 기기의 데이터를 바꿀까요?' })).toBeVisible();
    await page.getByTestId('confirm-ok').click();
    await expect(page.locator('.project-card')).toHaveCount(1);
    await expect(page.locator('.recent-empty')).toHaveCount(0);
  });

  test('15. 컷 카드 내보내기·가져오기, 집중 모드, 학급 벽보·현수막·피드백 카드 인쇄', async ({ page }) => {
    await openNewProject(page);
    await addFromToolbar(page, 'figure', 'add-figure-stand');
    await addFromToolbar(page, 'prop', 'add-prop-tree');

    // 선택 해제 → 1번째 칸 배경 설정에서 상상 표시를 붙인다
    await page.keyboard.press('Escape');
    await expect(page.locator('.inspector-title')).toHaveText('칸 배경과 머리말');
    await page.getByTestId('panel-truth-imagination').click();
    await expect(page.locator('.comic-svg--edit .truth-badge')).toHaveCount(1);

    // 1번째 칸을 컷 카드로 내보내기
    const cutDownloadPromise = page.waitForEvent('download');
    await page.getByTestId('export-cut-card').click();
    const cutDownload = await cutDownloadPromise;
    expect(cutDownload.suggestedFilename()).toMatch(/^만화신문_.+_1컷\.json$/);
    const cutPath = test.info().outputPath('cut.json');
    await cutDownload.saveAs(cutPath);
    const cut = JSON.parse(await readFile(cutPath, 'utf8'));
    expect(cut.format).toBe('comic-newsroom-cut');
    expect(cut.panel.truthTag).toBe('imagination');
    expect(cut.panel.elements).toHaveLength(2);

    // PageDown 두 번으로 3번째 칸 이동 후 컷 카드 가져오기
    await page.keyboard.press('PageDown');
    await page.keyboard.press('PageDown');
    await expect(page.locator('.rail-panel-chip')).toHaveText('3번째 칸');
    await page.getByTestId('cut-card-file').setInputFiles(cutPath);
    await expect(page.locator('.comic-svg--edit .panel').nth(2).locator('.comic-element')).toHaveCount(2);
    await expect(page.locator('.comic-svg--edit .panel').nth(2).locator('.truth-badge')).toHaveCount(1);
    await expect(page.locator('.comic-svg--edit .panel').nth(0).locator('.comic-element')).toHaveCount(2);

    // 집중 모드 켜기/끄기
    await page.getByTestId('focus-mode-toggle').click();
    await expect(page.locator('.editor-shell')).toHaveClass(/is-focus-mode/);
    await expect(page.locator('.tools-panel')).toBeHidden();
    await page.getByTestId('focus-mode-toggle').click();
    await expect(page.locator('.editor-shell')).not.toHaveClass(/is-focus-mode/);
    await expect(page.locator('.tools-panel')).toBeVisible();

    // 학급 벽보 배치·가이드 인쇄·현수막·피드백 카드
    await page.goto('/#/classroom');
    await expect(page.locator('.class-flow-list')).toBeVisible();
    await page.getByTestId('wall-layout-2x1').click();
    await expect(page.locator('.wall-sheet')).toHaveCount(2);
    await expect(page.locator('.wall-diagram')).toHaveClass(/wall-diagram--cols-2/);
    await page.getByTestId('wall-layout-3x2').click();
    await expect(page.locator('.wall-sheet')).toHaveCount(6);
    await expect(page.locator('.wall-diagram')).toHaveClass(/wall-diagram--cols-3/);

    await page.evaluate(() => {
      (window as unknown as { __printed: number; print: () => void }).__printed = 0;
      (window as unknown as { print: () => void }).print = () => {
        (window as unknown as { __printed: number }).__printed += 1;
      };
    });
    await page.getByTestId('print-wall-guide').click();
    await expect(page.locator('#print-root[data-print-kind="wall-guide"] svg')).toHaveCount(1);
    expect(await page.evaluate(() => (window as unknown as { __printed: number }).__printed)).toBe(1);

    await page.getByTestId('open-banner-modal').click();
    await page.getByTestId('banner-title-input').fill('5학년 2반 만화 신문');
    await page.getByTestId('banner-print').click();
    await expect(page.locator('#print-root[data-print-kind="wall-banner"] svg')).toHaveCount(1);
    await expect(page.locator('.modal')).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { __printed: number }).__printed)).toBe(2);

    await page.getByTestId('print-feedback-cards').click();
    const feedbackPrint = page.locator('#print-root[data-print-kind="feedback-cards"] svg');
    await expect(feedbackPrint).toHaveCount(1);
    await expect(feedbackPrint).toContainText('칭찬 한 가지');
    expect(await page.evaluate(() => (window as unknown as { __printed: number }).__printed)).toBe(3);
  });

  test('16. 수업 모드 체크리스트·근거 메모·잠금·숨기기·자기 점검·SVG·글 설명 저장', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('open-settings').click();
    await page.locator('label[for="setting-simple-mode"]').click();
    await expect(page.getByTestId('setting-simple-mode')).toBeChecked();
    await page.keyboard.press('Escape');
    await expect(page.locator('.modal')).toHaveCount(0);

    await page.locator(TODAY_CTA).click();
    await expect(page.getByTestId('choice-inference')).toBeVisible();
    await expect(page.locator('.quiz-card .eyebrow')).toContainText('1/2문항');
    await page.getByTestId('choice-fact').click();
    await expect(page.getByTestId('quiz-continue')).toBeVisible();
    await page.getByTestId('quiz-continue').click();
    await expect(page.locator('.quiz-card .eyebrow')).toContainText('2/2문항');
    await page.getByTestId('choice-fact').click();
    await page.getByTestId('quiz-next').click();
    await expect(page.getByTestId('template-more')).toBeVisible();
    await page.getByTestId('template-more').locator('summary').click();
    await expect(page.locator('.template-option')).toHaveCount(9);
    await page.getByTestId('template-start').click();
    await page.waitForURL(/#\/editor\//);
    await waitEditorReady(page);

    await expect(page.locator('.editor-shell')).toHaveClass(/is-simple-mode/);
    await expect(page.locator('.tool-tabs .tool-tab')).toHaveCount(6);
    await expect(page.locator('.editor-checklist-item')).toHaveCount(5);
    await page.getByTestId('exit-simple-mode').click();
    await expect(page.locator('.tool-tabs .tool-tab')).toHaveCount(8);

    await addFromToolbar(page, 'figure', 'add-figure-stand');
    await page.getByTestId('truth-opinion').click();
    await page.getByTestId('evidence-input').fill('기사 2번째 줄');
    await expect(page.locator('.comic-svg--edit .truth-badge[data-truth-tag="opinion"]')).toHaveCount(1);

    await page.getByTestId('element-lock').click();
    await expect(page.getByTestId('geometry-x')).toBeDisabled();
    const lockedX = await geometryValue(page, 'x');
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => geometryValue(page, 'x')).toBe(lockedX);
    await page.getByTestId('element-lock').click();
    await expect(page.getByTestId('geometry-x')).toBeEnabled();

    await page.getByTestId('element-hide').click();
    await expect(page.locator('.comic-svg--edit .comic-element--figure')).toHaveCount(0);
    await page.getByTestId('element-hide').click();
    await expect(page.locator('.comic-svg--edit .comic-element--figure')).toHaveCount(1);

    await page.getByTestId('preview-open').click();
    const frame = page.getByTestId('preview-frame');
    await expect(frame.locator('.source-strip')).toContainText('의견');
    await expect(frame.locator('.source-strip')).toContainText('근거: 기사 2번째 줄');
    await expect(page.locator('.self-check-section .self-check-list li')).toHaveCount(4);
    await page.getByTestId('self-check-0').check();
    await expect(page.locator('.self-check-note')).toContainText('1/4');
    await page.getByTestId('preview-paper-a3').click();
    await expect(page.getByTestId('preview-paper-a3')).toHaveAttribute('aria-pressed', 'true');

    const svgDownloadPromise = page.waitForEvent('download');
    await page.getByTestId('preview-svg').click();
    const svgDownload = await svgDownloadPromise;
    expect(svgDownload.suggestedFilename()).toMatch(/^만화신문_.+_\d{8}\.svg$/);

    await page.getByTestId('preview-transcript').click();
    await page.getByTestId('alt-text-input').fill('도서관 소식을 친구들이 반갑게 이야기하는 만화.');
    await page.getByTestId('alt-text-save').click();
    await expect(page.locator('.toast', { hasText: '만화 설명글을 저장했어요' })).toBeVisible();
    const txtDownloadPromise = page.waitForEvent('download');
    await page.getByTestId('transcript-download').click();
    const txtDownload = await txtDownloadPromise;
    expect(txtDownload.suggestedFilename()).toMatch(/_설명\.txt$/);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(frame).toBeHidden();
  });

  test('17. 작품 묶음·작품집 인쇄·발표 모드·수업안·역할 카드·수업 팩', async ({ page }) => {
    await openNewProject(page);
    await addFromToolbar(page, 'figure', 'add-figure-stand');
    await waitSaved(page);
    await openNewProject(page);
    await addFromToolbar(page, 'figure', 'add-figure-laugh');
    await waitSaved(page);
    await page.getByTestId('editor-home').click();
    await expect(page.locator('.project-card')).toHaveCount(2);

    await page.getByTestId('open-collection').click();
    await expect(page.locator('.collection-item')).toHaveCount(2);
    const collectionDownloadPromise = page.waitForEvent('download');
    await page.getByTestId('collection-export').click();
    const collectionDownload = await collectionDownloadPromise;
    expect(collectionDownload.suggestedFilename()).toMatch(/^우리반-작품묶음_\d{8}\.json$/);
    const collectionPath = test.info().outputPath('collection.json');
    await collectionDownload.saveAs(collectionPath);
    const collection = JSON.parse(await readFile(collectionPath, 'utf8'));
    expect(collection.format).toBe('comic-newsroom-collection');
    expect(collection.projects).toHaveLength(2);

    await page.evaluate(() => {
      (window as unknown as { __printed: number; print: () => void }).__printed = 0;
      (window as unknown as { print: () => void }).print = () => {
        (window as unknown as { __printed: number }).__printed += 1;
      };
    });
    await page.getByTestId('portfolio-layout-two').click();
    await page.getByTestId('portfolio-class-title').fill('5학년 2반 만화 신문');
    await page.getByTestId('portfolio-print').click();
    // 표지 + 차례 + 작품 1쪽(2편) + 뒤표지 = 4쪽
    await expect(page.locator('#print-root[data-print-kind="portfolio"] .print-page')).toHaveCount(4);
    await expect(page.locator('#print-root[data-print-kind="portfolio"] .print-page').first()).toContainText('5학년 2반 만화 신문');
    expect(await page.evaluate(() => (window as unknown as { __printed: number }).__printed)).toBe(1);

    await page.getByTestId('open-presentation').click();
    await expect(page.locator('[data-testid="presentation-overlay"]')).toBeVisible();
    await expect(page.getByTestId('presentation-counter')).toHaveText('1 / 2');
    await page.getByTestId('presentation-next').click();
    await expect(page.getByTestId('presentation-counter')).toHaveText('2 / 2');
    await page.getByTestId('presentation-timer-toggle').click();
    await page.getByTestId('presentation-timer-reset').click();
    await expect(page.getByTestId('presentation-timer')).toHaveText('01:00');
    await page.getByTestId('presentation-close').click();
    await expect(page.locator('[data-testid="presentation-overlay"]')).toHaveCount(0);

    await page.goto('/#/classroom');
    await expect(page.locator('.class-flow-list')).toBeVisible();
    await page.getByTestId('lesson-plan-double').click();
    await expect(page.locator('.class-hero h1')).toContainText('80분');
    await page.getByTestId('print-lesson-plan').click();
    await expect(page.locator('#print-root[data-print-kind="lesson-plan"] svg')).toHaveCount(1);
    await page.getByTestId('print-role-cards').click();
    await expect(page.locator('#print-root[data-print-kind="role-cards"] svg')).toContainText('기자');
    const lessonDownloadPromise = page.waitForEvent('download');
    await page.getByTestId('lesson-pack-export').click();
    const lessonDownload = await lessonDownloadPromise;
    expect(lessonDownload.suggestedFilename()).toMatch(/^만화수업팩_\d{8}\.json$/);
    const lessonPath = test.info().outputPath('lesson.json');
    await lessonDownload.saveAs(lessonPath);
    const lesson = JSON.parse(await readFile(lessonPath, 'utf8'));
    expect(lesson.format).toBe('comic-newsroom-lesson');
    expect(lesson.rubric.length).toBeGreaterThan(0);
    await page.getByTestId('lesson-pack-file').setInputFiles(lessonPath);
    await page.getByTestId('confirm-ok').click();
    await expect(page.locator('.toast', { hasText: '적용했어요' })).toBeVisible();
  });

  test('18. 내 소식 추가 문항·수정·복제·팩 정보 저장', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('open-custom-news').click();
    await page.locator('#cn-title').fill('우리 반 텃밭에 새싹이 났어요');
    await page.locator('#cn-summary-1').fill('지난주에 심은 상추 씨앗에서 작은 새싹이 돋아났어요.');
    await page.locator('#cn-summary-2').fill('매일 아침 물을 주고 잎의 크기를 자로 쟀어요.');
    await page.locator('#cn-summary-3').fill('텃밭을 가꾸는 일은 정말 보람찬 활동이에요.');
    await page.locator('.copy-chip', { hasText: '3줄' }).click();
    await page.locator('input[name="cn-answer"][value="opinion"]').check({ force: true });
    await page.locator('#cn-explanation').fill('의견이에요. 보람찬 활동이라는 말은 사람마다 다르게 느끼는 가치 판단이에요. 새싹이 났다는 사실은 누구나 확인할 수 있어요.');
    await page.getByTestId('cn-add-extra-check').click();
    const extra = page.locator('.extra-check-item').first();
    await extra.locator('input').fill('상추 씨앗에서 새싹이 돋아났어요.');
    await extra.locator('select').selectOption('fact');
    await extra.locator('textarea').fill('사실이에요. 상추 씨앗에서 새싹이 났다는 것은 직접 보거나 관찰 일지로 확인할 수 있어요.');
    await page.locator('#cn-grade').selectOption('lower');
    await page.locator('#cn-confirm').check({ force: true });
    await page.getByTestId('save-custom-news').click();
    await expect(page.locator('.custom-news-modal')).toHaveCount(0);

    const localCards = page.locator('.news-card[data-origin="local"]');
    await expect(localCards).toHaveCount(1);
    await expect(localCards.first().locator('.badge--checks')).toHaveText('확인 2문항');
    const id = await localCards.first().getAttribute('data-news-id');
    expect(id).toBeTruthy();

    await page.getByTestId(`edit-custom-news-${id}`).click();
    await expect(page.locator('.modal-title')).toHaveText('내 소식 수정');
    await expect(page.locator('.extra-check-item')).toHaveCount(1);
    await expect(page.locator('#cn-confirm')).toBeChecked();
    await page.locator('#cn-title').fill('우리 반 텃밭에 새싹이 났어요 (고침)');
    await page.getByTestId('save-custom-news').click();
    await expect(page.locator('.custom-news-modal')).toHaveCount(0);
    await expect(localCards.first().locator('.news-card-title')).toHaveText('우리 반 텃밭에 새싹이 났어요 (고침)');

    await page.getByTestId(`duplicate-custom-news-${id}`).click();
    await expect(page.locator('.news-card[data-origin="local"]')).toHaveCount(2);
    await expect(page.locator('.news-card[data-origin="local"]', { hasText: '고침) 복사' })).toHaveCount(1);

    await page.getByTestId('open-custom-news').click();
    await page.locator('.manage-summary').click();
    await page.getByTestId('pack-title-input').fill('5학년 2반 소식 팩');
    await page.getByTestId('pack-description-input').fill('2학기 학교 소식');
    await page.getByTestId('pack-author-input').fill('담임 선생님');
    await page.getByTestId('pack-created-input').fill('2026-12-29');
    await page.getByTestId('pack-title-save').click();
    await expect(page.locator('.toast', { hasText: '5학년 2반 소식 팩' })).toBeVisible();
  });
});
