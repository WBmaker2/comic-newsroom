import { test, expect, type Page } from '@playwright/test';

interface AuditIssue {
  kind: string;
  detail: string;
}

/** 화면에 보이는 컨트롤의 접근 가능한 이름·레이블·중복 ID·SVG 설명을 점검한다. */
async function auditAccessibility(page: Page): Promise<AuditIssue[]> {
  return page.evaluate(() => {
    const issues: Array<{ kind: string; detail: string }> = [];
    const isVisible = (el: Element): boolean => {
      const style = window.getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
    };
    const labelledBy = (el: Element): string => {
      const id = el.getAttribute('aria-labelledby');
      if (!id) return '';
      return id
        .split(/\s+/)
        .map((part) => document.getElementById(part)?.textContent?.trim() ?? '')
        .join(' ')
        .trim();
    };
    for (const el of document.querySelectorAll('button, a[href]')) {
      if (!isVisible(el)) continue;
      const name =
        (el.getAttribute('aria-label') ?? '').trim() ||
        labelledBy(el) ||
        (el.textContent ?? '').trim() ||
        (el.getAttribute('title') ?? '').trim();
      if (!name) issues.push({ kind: 'unnamed-control', detail: `${el.tagName.toLowerCase()}.${el.className}` });
    }
    for (const el of document.querySelectorAll('input:not([type="hidden"]), select, textarea')) {
      if (!isVisible(el)) continue;
      const id = el.getAttribute('id');
      const hasLabel =
        (el.getAttribute('aria-label') ?? '').trim() ||
        labelledBy(el) ||
        (id ? document.querySelector(`label[for="${CSS.escape(id)}"]`) : null) ||
        el.closest('label');
      if (!hasLabel) {
        issues.push({ kind: 'unlabeled-field', detail: `${el.tagName.toLowerCase()}#${id ?? ''}[name=${el.getAttribute('name') ?? ''}]` });
      }
    }
    const idCounts = new Map<string, number>();
    for (const el of document.querySelectorAll('[id]')) {
      idCounts.set(el.id, (idCounts.get(el.id) ?? 0) + 1);
    }
    for (const [id, count] of idCounts) {
      if (count > 1) issues.push({ kind: 'duplicate-id', detail: `${id} ×${count}` });
    }
    for (const el of document.querySelectorAll('svg[role="img"]')) {
      if (!isVisible(el)) continue;
      if (!(el.getAttribute('aria-label') ?? '').trim() && !el.querySelector('title')) {
        issues.push({ kind: 'unlabeled-svg', detail: el.getAttribute('class') ?? 'svg' });
      }
    }
    return issues;
  });
}

async function expectNoIssues(page: Page, label: string): Promise<void> {
  const issues = await auditAccessibility(page);
  expect(issues, `${label} 접근성 점검: ${JSON.stringify(issues)}`).toEqual([]);
}

test.describe('접근성 자동 점검', () => {
  test('홈·퀴즈·템플릿·편집기·미리보기·설정·수업 가이드에 이름 없는 컨트롤이나 중복 ID가 없다', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('today-cta')).toBeVisible();
    await expectNoIssues(page, '홈');

    await page.getByTestId('open-settings').click();
    await expect(page.locator('.settings-modal')).toBeVisible();
    await expectNoIssues(page, '설정');
    await page.keyboard.press('Escape');
    await expect(page.locator('.modal')).toHaveCount(0);

    await page.getByTestId('today-cta').click();
    await expect(page.getByTestId('quiz-statement')).toBeVisible();
    await expectNoIssues(page, '확인 퀴즈');

    await page.getByTestId('skip-quiz').click();
    await expect(page.getByTestId('template-start')).toBeVisible();
    await expectNoIssues(page, '템플릿');

    await page.getByTestId('template-start').click();
    await page.waitForURL(/#\/editor\//);
    await expect(page.locator('[data-testid="canvas-stage"] svg.comic-svg--edit')).toBeVisible();
    await expectNoIssues(page, '편집기');

    await page.getByTestId('preview-open').click();
    await expect(page.getByTestId('preview-frame').locator('svg.comic-svg--final')).toBeVisible();
    await expectNoIssues(page, '미리보기');
    await page.keyboard.press('Escape');

    await page.goto('/#/classroom');
    await expect(page.locator('.class-flow-list')).toBeVisible();
    await expectNoIssues(page, '수업 가이드');
  });

  test('모달을 Esc로 닫으면 원래 초점 버튼으로 돌아간다', async ({ page }) => {
    await page.goto('/');
    const openButton = page.getByTestId('open-settings');
    await openButton.click();
    await expect(page.locator('.settings-modal')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.modal')).toHaveCount(0);
    await expect(openButton).toBeFocused();
  });
});

test.describe('200% 확대에 해당하는 좁은 데스크톱 화면', () => {
  test.use({ viewport: { width: 720, height: 450 } });

  test('홈·편집기·미리보기에서 가로 스크롤 없이 주요 버튼을 쓸 수 있다', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('today-cta')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByTestId('today-cta').click();
    await page.getByTestId('skip-quiz').click();
    await page.getByTestId('template-start').click();
    await page.waitForURL(/#\/editor\//);
    await expect(page.locator('[data-testid="canvas-stage"] svg.comic-svg--edit')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByTestId('preview-open').click();
    await expect(page.getByTestId('preview-frame').locator('svg.comic-svg--final')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});
