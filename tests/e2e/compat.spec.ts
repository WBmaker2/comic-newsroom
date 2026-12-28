import { test, expect, type Page } from '@playwright/test';

async function reachEditor(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByTestId('today-cta')).toBeVisible();
  await page.getByTestId('today-cta').click();
  await expect(page.getByTestId('quiz-statement')).toBeVisible();
  await expect(page.getByTestId('choice-inference')).toBeVisible();
  await page.getByTestId('skip-quiz').click();
  await expect(page.getByTestId('template-start')).toBeVisible();
  await page.getByTestId('template-start').click();
  await page.waitForURL(/#\/editor\//);
  await expect(page.locator('[data-testid="canvas-stage"] svg.comic-svg--edit')).toBeVisible();
}

test.describe('브라우저 호환 핵심 흐름', () => {
  test('@compat 홈 → 퀴즈 → 템플릿 → 편집기 → 요소 추가 → 미리보기', async ({ page }) => {
    await reachEditor(page);
    await page.getByTestId('tool-figure').click();
    await page.getByTestId('add-figure-laugh').click();
    await expect(page.locator('.comic-svg--edit .comic-element--figure')).toHaveCount(1);
    await expect(page.locator('.inspector-title')).toContainText('스틱맨');
    await page.getByTestId('preview-open').click();
    const frame = page.getByTestId('preview-frame');
    await expect(frame.locator('svg.comic-svg--final')).toBeVisible();
    await expect(frame.locator('.source-strip')).toContainText('예시 소식');
    await page.keyboard.press('Escape');
    await expect(frame).toBeHidden();
  });

  test('@compat 320px 화면에서 가로 스크롤 없이 홈·편집기·미리보기 동작', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await reachEditor(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByTestId('preview-open').click();
    await expect(page.getByTestId('preview-frame').locator('svg.comic-svg--final')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.keyboard.press('Escape');
  });

  test('@compat 손상된 프로젝트 JSON은 이유를 보여 주고 거부한다', async ({ page }) => {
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
  });
});
