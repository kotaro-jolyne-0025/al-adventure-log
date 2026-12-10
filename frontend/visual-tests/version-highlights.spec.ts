import { expect, test } from '@playwright/test';
import { version } from '../package.json';
import { versionHighlights } from '../src/app/core/config/version-highlights';

for (const [theme, width] of [['light', 320], ['dark', 1280]] as const) {
  test(`version highlights ${theme} ${width}`, async ({ page, context, browser }) => {
    const highlights = versionHighlights[version];
    test.skip(!highlights?.length, 'No highlights for this version');
    await page.setViewportSize({ width, height: 640 });
    await page.route('**/api/**', route => route.fulfill({ status: 401, json: {} }));
    await page.addInitScript(theme => localStorage.setItem('dnd_theme', theme), theme);
    await page.goto('/login');
    const dialog = page.getByRole('dialog', { name: '更新內容' });
    await expect(page.locator('app-login')).toBeVisible();
    await expect(dialog).toHaveCount(0);
    expect(await page.evaluate(key => localStorage.getItem(key), `dnd_version_highlights:${version}`)).toBeNull();

    await page.getByRole('link', { name: '冒險紀錄表 Web版首頁' }).click();
    await expect(dialog.getByText(`v${version}`, { exact: true })).toBeVisible();
    const rows = dialog.getByRole('listitem');
    await expect(rows.getByRole('heading')).toHaveText(highlights!.map(highlight => highlight.title));
    await expect(rows.locator('p')).toHaveText(highlights!.map(highlight => highlight.description));
    await expect(dialog.getByRole('button', { name: '關閉' })).toBeFocused();
    const bounds = (await dialog.boundingBox())!;
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('main')).toBeFocused();

    const saved = await context.storageState();
    const reopened = await browser.newContext({ storageState: saved });
    try {
      const tab = await reopened.newPage();
      await tab.route('**/api/**', route => route.fulfill({ status: 401, json: {} }));
      await tab.goto(new URL('/', page.url()).href);
      const menu = tab.getByRole('button', { name: '更多選單' });
      await menu.click();
      await tab.getByRole('menuitem', { name: '更新內容' }).click();
      const reopenedDialog = tab.getByRole('dialog', { name: '更新內容' });
      await expect(reopenedDialog).toBeVisible();
      await reopenedDialog.getByRole('button', { name: '關閉' }).click();
      await expect(menu).toBeFocused();
    } finally {
      await reopened.close();
    }
  });
}
