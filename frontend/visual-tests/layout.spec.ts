import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { version } from '../package.json';

const date = '2026-11-12T00:00:00Z';
const character = {
  id: 'visual-character', characterName: '銀月森林的旅行者與失落王國守護者',
  race: '人類', currentClassesString: 'Fighter5', initialClassesString: 'Fighter5',
  currentGold: 120, currentDowntime: 20, currentMagicItems: 2, soulCoins: 0,
  initialGold: 120, initialDowntime: 20, createdAt: date, updatedAt: date,
};
const entries = [1, 2].map(id => ({
  id: `entry-${id}`, characterId: character.id,
  adventureName: `失落古城的漫長旅程與森林守護者的約定 ${id}`,
  adventureCode: 'TEST-01', playDate: '2026-11-10', dmName: '測試地下城主',
  startingClassesString: 'Fighter5', endingClassesString: 'Fighter5',
  startingLevel: 5, endingLevel: 5, goldChange: 10, goldTotal: 120,
  downtimeChange: 5, downtimeTotal: 20, magicItemsChange: 1, magicItemsTotal: 2,
  storyAwards: [], gainedItems: [], downtimeActivities: [], createdAt: date, updatedAt: date,
}));
const items = ['PERMANENT', 'CONSUMABLE'].flatMap(itemType => [1, 2].map(id => ({
  id: `${itemType}-${id}`, characterId: character.id, itemType,
  itemName: `森林守護者贈送的古老魔法物品與冒險紀念品 ${id}`,
  quantity: 2, rarity: 'UNCOMMON', requiresAttunement: itemType === 'PERMANENT',
  acquisitionSource: 'ADVENTURE', acquiredDate: '2026-11-10',
  createdAt: date, updatedAt: date,
})));
const screens = [
  { name: 'characters', path: '/characters', host: 'app-character-list' },
  { name: 'adventures', path: `/characters/${character.id}`, host: 'app-adventure-list' },
  { name: 'permanent', path: `/characters/${character.id}/inventory`, host: 'app-inventory-list' },
  { name: 'consumable', path: `/characters/${character.id}/inventory`, host: 'app-inventory-list' },
  ...['consume-dialog', 'movement-history', 'history-expanded', 'history-menu', 'history-edit', 'history-reverse', 'item-edit'].map(name =>
    ({ name, path: `/characters/${character.id}/inventory`, host: 'app-inventory-list' })),
];

const phoneReferenceHeights: Partial<Record<number, number>> = {
  402: 874, // iPhone 18 Pro / iPhone 17
  412: 891, // Galaxy S26 Ultra reference viewport
};
const mobileSweepWidths = [...Array.from({ length: 15 }, (_, i) => 320 + i * 20), 359, 599, 601]
  .sort((a, b) => a - b);

for (const theme of ['light', 'dark']) {
  for (const empty of [false, true]) {
    for (const width of empty ? [390, 1440] : [320, 360, 390, 402, 412, 600, 601, 768, 769, 1280, 1440]) {
      for (const screen of screens) {
        const isList = ['characters', 'adventures', 'permanent', 'consumable', 'movement-history'].includes(screen.name);
        const coversFlow = [390, 1440].includes(width) || (phoneReferenceHeights[width] && screen.name === 'item-edit');
        if (!isList && (empty || !coversFlow)) continue;
        test(`${screen.name}-${theme}-${width}-${empty ? 'empty' : 'populated'}`, async ({ page }) => {
          const unexpected: string[] = [];
          page.on('pageerror', error => unexpected.push(error.message));
          await page.setViewportSize({ width, height: phoneReferenceHeights[width] ?? 900 });
          await page.clock.setFixedTime(new Date(date));
          await page.addInitScript(({ theme, version }) => {
            localStorage.setItem('dnd_theme', theme);
            localStorage.setItem('dnd_version_highlights:' + version, 'shown');
          }, { theme, version });
          // Bundle the application's font families so network/font updates cannot change baselines.
          await page.route('https://fonts.googleapis.com/**', async route => {
            const css = ['inter', 'noto-sans-tc'].flatMap(family => [400, 500, 600, 700].map(weight =>
              readFileSync(resolve(`node_modules/@fontsource/${family}/${weight}.css`), 'utf8')
                .replaceAll('./files/', `https://visual-fonts.invalid/${family}/`))).join('\n');
            await route.fulfill({ contentType: 'text/css', body: css });
          });
          await page.route('https://visual-fonts.invalid/**', async route => {
            const [family, file] = new URL(route.request().url()).pathname.slice(1).split('/');
            await route.fulfill({ contentType: 'font/woff2', body: readFileSync(resolve(`node_modules/@fontsource/${family}/files/${file}`)) });
          });
          const responses: Record<string, unknown> = {
            '/api/auth/csrf': {},
            '/api/auth/me': { user: { id: 'visual-user', email: 'visual@example.invalid', displayName: '測試玩家' },
              session: { id: 'visual-session', issuedAt: date, expiresAt: '2026-11-13T00:00:00Z' } },
            '/api/characters': empty ? [] : [character, { ...character, id: 'second', characterName: '測試角色二' }],
            [`/api/characters/${character.id}`]: character,
            [`/api/characters/${character.id}/entries`]: empty ? [] : entries,
            [`/api/characters/${character.id}/inventory`]: empty ? [] : items,
            [`/api/characters/${character.id}/inventory/movements`]: { items: empty ? [] : [{
              id: 'movement', itemName: items[2].itemName, operation: 'CONSUME',
              quantityBefore: 3, quantityDelta: -1, quantityAfter: 2, reversible: true,
              reversed: false, createdAt: date, updatedAt: date, notes: '測試消耗備註',
            }, ...['ACQUIRE', 'ADJUST', 'REMOVE'].map((operation, index) => ({
              id: operation, itemType: 'PERMANENT', itemName: items[0].itemName, operation,
              quantityBefore: index === 0 ? 0 : 1, quantityDelta: index === 0 ? 1 : -1,
              quantityAfter: index === 0 ? 1 : 0, createdAt: date, updatedAt: date,
            }))], nextCursor: !empty && screen.name === 'movement-history' ? 'visual-next' : null },
            [`/api/characters/${character.id}/inventory/${items[2].id}`]: items[2],
          };
          await page.route('**/api/**', async route => {
            const url = new URL(route.request().url());
            const path = url.pathname;
            if (route.request().method() !== 'GET' || !(path in responses)) {
              unexpected.push(`${route.request().method()} ${path}`);
              await route.fulfill({ status: 500, json: { message: 'Undefined visual fixture' } });
              return;
            }
            if (path.endsWith('/movements') && url.searchParams.get('cursor') === 'visual-next') {
              await route.fulfill({ json: { items: [{
                id: 'older', itemType: 'PERMANENT', itemName: '前一天取得的魔法物品', operation: 'ACQUIRE',
                quantityBefore: 0, quantityDelta: 1, quantityAfter: 1, createdAt: '2026-11-11T00:00:00Z',
              }], nextCursor: null } });
            } else await route.fulfill({ json: responses[path] });
          });
          await page.goto(screen.path);
          const host = page.locator(screen.host);
          await expect(host).toBeVisible();
          if (screen.name === 'adventures') await expect(page).toHaveURL(/\/adventures$/);
          if (!['characters', 'adventures', 'permanent', 'movement-history'].includes(screen.name)) await page.getByRole('tab', { name: /消耗品/ }).click();
          await expect(host.locator('.skeleton-box')).toHaveCount(0);
          await expect(host.locator(empty ? '.empty-state:visible' : '.navigation-card:visible').first()).toBeVisible();
          if (screen.name === 'consume-dialog') {
            await page.getByRole('button', { name: /消耗物品/ }).first().click();
            await expect(page.getByRole('dialog')).toContainText('消耗數量');
          }
          if (screen.name.startsWith('history-') || screen.name === 'movement-history') {
            const nav = page.locator(width <= 600 ? '.character-bottom-nav' : '.character-top-nav');
            const history = nav.getByRole('link', { name: '物品異動紀錄', exact: true });
            if (screen.name === 'movement-history' && [320, 601].includes(width)) {
              await history.focus();
              await page.keyboard.press('Enter');
            } else await history.click();
            const selected = nav.locator('[aria-current="page"]');
            await expect(selected).toHaveCount(1);
            await expect(selected).toHaveText('物品異動紀錄');
            await expect(page).toHaveURL(/inventory\?view=history$/);
            await expect(host.getByRole('region', { name: '物品異動紀錄' })).toBeFocused();
            await expect(host.locator('.inventory-header')).toHaveCount(0);
            if (screen.name === 'movement-history') {
              if (empty) await expect(host.getByText('尚無異動紀錄。')).toBeVisible();
              else {
                await expect(host.locator('summary')).toHaveCount(4);
                await expect(host.getByRole('button', { name: /的紀錄操作/ })).toHaveCount(1);
              }
              if (!empty && [320, 601].includes(width)) {
                await page.goBack();
                await expect(selected).toHaveText('倉庫');
                await expect(selected).toBeFocused();
                await page.goForward();
                await expect(page).toHaveURL(/inventory\?view=history$/);
                await expect(selected).toHaveText('物品異動紀錄');
                await page.reload();
                await expect(selected).toHaveText('物品異動紀錄');
                const otherNav = page.locator(width <= 600 ? '.character-top-nav' : '.character-bottom-nav');
                await selected.focus();
                await page.setViewportSize({ width: width <= 600 ? 601 : 600, height: 900 });
                await expect(otherNav.locator('[aria-current="page"]')).toBeFocused();
                await page.setViewportSize({ width, height: 900 });
                await expect(selected).toBeFocused();
                await host.getByRole('region', { name: '物品異動紀錄' }).focus();
              }
              if (!empty && width === 320) {
                const more = host.getByRole('button', { name: '載入更多' });
                const zoom = await page.addStyleTag({ content: 'html { font-size: 200%; }' });
                await more.focus();
                await expect.poll(async () => {
                  const button = await more.boundingBox();
                  const bottomNav = await nav.boundingBox();
                  return button!.y + button!.height <= bottomNav!.y;
                }).toBe(true);
                await page.keyboard.press('Enter');
                await expect(host.getByText('前一天取得的魔法物品')).toBeVisible();
                await zoom.evaluate(node => node.remove());
                await page.evaluate(() => window.scrollTo(0, 0));
              }
            } else {
              await expect(page.locator('app-inventory-history summary').first()).toBeVisible();
              await page.locator('app-inventory-history summary').first().click();
              await expect(page.locator('app-inventory-history details[open]')).toContainText('測試消耗備註');
              if (screen.name !== 'history-expanded') {
                await page.getByRole('button', { name: /的紀錄操作/ }).first().click();
                if (screen.name === 'history-edit') await page.getByRole('menuitem', { name: '編輯', exact: true }).click();
                if (screen.name === 'history-reverse') await page.getByRole('menuitem', { name: '撤銷消耗' }).click();
                if (screen.name !== 'history-menu') await expect(page.getByRole('dialog')).toBeVisible();
              }
            }
          }
          if (screen.name === 'item-edit') {
            await page.getByRole('link', { name: /編輯物品/ }).first().click();
            await expect(page.locator('app-inventory-form form')).toBeVisible();
            await expect(page.locator('.character-bottom-nav, .character-top-nav')).toHaveCount(0);
            // The originating click can land over a different field after navigation.
            await page.mouse.move(0, 0);
          }
          await page.evaluate(() => document.fonts.ready);
          expect(await page.evaluate(() => document.fonts.check('16px "Noto Sans TC"', '冒險紀錄'))).toBe(true);
          await expect(page.locator('app-read-error')).toHaveCount(0);
          await expect(page.locator('body')).toHaveClass(new RegExp(`theme-${theme}`));
          expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(2);
          if (screen.name === 'permanent' && (width === 390 || phoneReferenceHeights[width]) && !empty) {
            const sameLine = await host.locator('.inventory-tab-label').first().evaluate(label => {
              const count = label.querySelector('.inventory-tab-count') as HTMLElement;
              const original = count.textContent;
              count.textContent = '（16）';
              const text = document.createRange();
              text.selectNodeContents(label.firstChild!);
              const aligned = Math.abs(text.getBoundingClientRect().top - count.getBoundingClientRect().top) <= 2;
              count.textContent = original;
              return aligned;
            });
            expect(sameLine).toBe(true);
          }
          const capsule = host.locator('.sort-toolbar-capsule:visible');
          if (await capsule.count()) {
            const box = await capsule.boundingBox();
            const container = host.locator(screen.host === 'app-inventory-list' ? '.filter-panel:visible' : '.list-tools');
            const bounds = await container.boundingBox();
            if (width <= 600) {
              expect(Math.abs(box!.x - bounds!.x)).toBeLessThanOrEqual(2);
              expect(Math.abs(box!.x + box!.width - bounds!.x - bounds!.width)).toBeLessThanOrEqual(2);
              const search = host.locator('.search-input:visible');
              const searchBox = await search.boundingBox();
              expect(searchBox!.y + searchBox!.height).toBeLessThanOrEqual(box!.y);
            }
            if (screen.name === 'adventures') {
              const search = host.locator('.search-input:visible');
              expect(Math.abs(box!.x + box!.width - bounds!.x - bounds!.width)).toBeLessThanOrEqual(2);
              if (width > 600) {
                const searchBar = await host.locator('.search-bar').boundingBox();
                expect(searchBar!.x + searchBar!.width).toBeLessThan(box!.x);
                expect(Math.abs(searchBar!.y + searchBar!.height / 2 - box!.y - box!.height / 2)).toBeLessThanOrEqual(2);
                expect(box!.width).toBeLessThan(400);
              }
              if ([390, 601].includes(width) && !empty) {
                await search.focus();
                await page.keyboard.press('Tab');
                await expect(capsule.locator('select')).toBeFocused();
                await page.keyboard.press('Tab');
                await expect(capsule.getByRole('button')).toBeFocused();
                await capsule.getByRole('button').blur();
              }
            }
            if (width >= 1280 && screen.host === 'app-inventory-list') {
              expect(Math.abs(box!.x + box!.width - bounds!.x - bounds!.width)).toBeLessThanOrEqual(2);
              expect(box!.width).toBeLessThan(400);
              const chips = await host.locator('.filter-chips-row:visible').boundingBox();
              expect(Math.abs(box!.y + box!.height / 2 - chips!.y - chips!.height / 2)).toBeLessThanOrEqual(2);
            }
            await expect(capsule).toHaveScreenshot('sort.png');
          }
          await expect(page).toHaveScreenshot('page.png', { fullPage: true });
          if (!empty && [320, 402, 412, 600, 601, 1440].includes(width) &&
              ['adventures', 'permanent', 'consumable'].includes(screen.name)) {
            const bar = host.locator('.search-bar:visible');
            const bounds = await bar.boundingBox();
            const sortBounds = await capsule.boundingBox();
            await bar.locator('.search-input').focus();
            await expect(bar).toHaveCSS('outline-style', 'solid');
            const outlineBleed = await bar.evaluate(element => {
              const style = getComputedStyle(element);
              return parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
            });
            expect(outlineBleed).toBeLessThanOrEqual(0);
            expect(await bar.boundingBox()).toEqual(bounds);
            expect(await capsule.boundingBox()).toEqual(sortBounds);
          }
          if (!empty && width === 390 && ['adventures', 'permanent', 'consumable'].includes(screen.name)) {
            const container = host.locator(screen.name === 'adventures' ? '.list-tools' : '.filter-panel:visible');
            const search = host.locator('.search-input:visible');
            await search.focus();
            for (const sampleWidth of mobileSweepWidths) {
              await test.step(`寬度掃描 ${sampleWidth}px`, async () => {
                await page.setViewportSize({ width: sampleWidth, height: 900 });
                const isCompact = sampleWidth <= 600;
                const nav = page.locator(isCompact ? '.character-bottom-nav' : '.character-top-nav');
                await expect(nav.locator('[aria-current="page"]')).toBeVisible();
                await expect(search).toBeFocused();
                expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(2);
                const sortBox = (await capsule.boundingBox())!;
                const searchBox = (await host.locator('.search-bar:visible').boundingBox())!;
                for (const box of [searchBox, sortBox]) {
                  expect(box.x).toBeGreaterThanOrEqual(0);
                  expect(box.x + box.width).toBeLessThanOrEqual(sampleWidth + 2);
                }
                if (isCompact) {
                  const bounds = (await container.boundingBox())!;
                  expect(Math.abs(sortBox.x - bounds.x)).toBeLessThanOrEqual(2);
                  expect(Math.abs(sortBox.x + sortBox.width - bounds.x - bounds.width)).toBeLessThanOrEqual(2);
                  expect(searchBox.y + searchBox.height).toBeLessThanOrEqual(sortBox.y);
                }
              });
            }
          }
          if (screen.name === 'permanent' && !empty &&
              [320, 360, 390, 600, 601, 1440].includes(width)) {
            const tablist = host.getByRole('tablist', { name: '倉庫分類' });
            const tabs = tablist.getByRole('tab');
            const first = tabs.nth(0);
            const second = tabs.nth(1);
            await page.setViewportSize({ width: width === 390 ? 430 : width, height: 900 });
            responses[`/api/characters/${character.id}/inventory`] = [
              ...items, ...Array.from({ length: 121 }, (_, index) => ({ ...items[0], id: `extra-${index}` })),
            ];
            await page.reload();
            await expect(first).toHaveAccessibleName(/永久性魔法物品.*123/);
            const [left, right, row] = await Promise.all([
              first.boundingBox(), second.boundingBox(), tablist.boundingBox(),
            ]);
            expect(left!.width).toBeCloseTo(row!.width / 2, 0);
            expect(right!.width).toBeCloseTo(left!.width, 0);
            expect(left!.height).toBe(right!.height);
            expect(left!.height).toBeGreaterThanOrEqual(64);
            await expect(first.locator('svg')).toHaveCSS('width', '24px');
            const underline = first.locator('.mdc-tab-indicator__content--underline');
            await expect(underline).toHaveCSS('border-top-width', '3px');
            const [indicator, label] = await Promise.all([
              underline.boundingBox(), first.locator('.inventory-tab-label').boundingBox(),
            ]);
            expect(indicator!.width).toBeCloseTo(label!.width, 0);
            expect(indicator!.x + indicator!.width / 2).toBeCloseTo(left!.x + left!.width / 2, 0);
            expect(await tablist.evaluate(element => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
            await expect(host.locator('.mat-mdc-tab-header-pagination:visible')).toHaveCount(0);
            await first.focus();
            await page.keyboard.press('ArrowRight');
            await expect(second).toBeFocused();
            await page.keyboard.press('Enter');
            await expect(second).toHaveAttribute('aria-selected', 'true');
            await first.click();
            await expect(first).toHaveAttribute('aria-selected', 'true');
            if (width === 320) {
              await page.addStyleTag({ content: 'html { font-size: 200%; }' });
              expect((await first.boundingBox())!.height).toBeGreaterThan(64);
              expect((await first.boundingBox())!.height).toBe((await second.boundingBox())!.height);
              expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth))
                .toBeLessThanOrEqual(2);
            }
            if (width === 320 || width === 1440) {
              const trigger = host.getByRole('button', { name: '篩選', exact: true });
              await trigger.click();
              const dialog = page.getByRole('dialog', { name: '篩選倉庫' });
              await expect(dialog.getByRole('checkbox')).toHaveCount(16);
              const box = (await dialog.boundingBox())!;
              expect(box.x).toBeGreaterThanOrEqual(0);
              expect(box.x + box.width).toBeLessThanOrEqual(width);
              const content = dialog.locator('mat-dialog-content');
              expect(await content.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
              await dialog.getByRole('button', { name: '取消' }).click();
              await expect(trigger).toBeFocused();
            }
            if (width === 390) {
              const trigger = host.getByRole('button', { name: /^篩選/ });
              await trigger.focus();
              await page.keyboard.press('Enter');
              const dialog = page.getByRole('dialog', { name: '篩選倉庫' });
              const rarity = dialog.getByRole('checkbox', { name: '非普通 (Uncommon)', exact: true });
              const scroll = dialog.getByRole('checkbox', { name: '卷軸 (Scroll)', exact: true });
              await rarity.check();
              await scroll.check();
              await page.keyboard.press('Escape');
              await expect(dialog).toBeHidden();
              await expect(trigger).toBeFocused();
              await trigger.click();
              await expect(rarity).not.toBeChecked();
              await expect(scroll).not.toBeChecked();
              await rarity.check();
              await scroll.check();
              await dialog.getByRole('button', { name: '套用' }).click();
              await expect(host.getByText('找不到符合的物品')).toBeVisible();
              await host.getByRole('button', { name: '移除條件：卷軸' }).click();
              await expect(host.getByText('找不到符合的物品')).toBeHidden();
              await host.getByRole('combobox', { name: '選擇倉庫排序依據' }).selectOption('createdAt');
              await host.getByRole('textbox', { name: '搜尋倉庫物品' }).fill('沒有這個物品');
              await expect(host.getByText('找不到符合的物品')).toBeVisible();
              await page.setViewportSize({ width: 601, height: 900 });
              await expect(host.getByRole('button', { name: '移除條件：非普通' })).toBeVisible();
              await expect(host.getByRole('combobox', { name: '選擇倉庫排序依據' })).toHaveValue('createdAt');
            }
          }
          if (screen.name === 'permanent' && !empty && width === 390) {
            await host.getByRole('button', { name: '清除搜尋' }).click();
            await host.getByRole('link', { name: /編輯物品/ }).first().click();
            const form = page.locator('app-inventory-form');
            const attunement = form.getByRole('checkbox', { name: /需同調/ });
            const attunementClass = form.getByRole('textbox', { name: '同調條件' });
            await expect(attunementClass).toBeVisible();
            await attunementClass.fill('能施展至少一種法術');
            await attunement.uncheck();
            await expect(attunementClass).toBeHidden();
            await attunement.check();
            await expect(attunementClass).toHaveValue('能施展至少一種法術');
            await page.goBack();
            await expect(host).toBeVisible();
          }
          if (screen.name === 'characters' && !empty && [320, 1440].includes(width)) {
            const avatar = 'data:image/svg+xml,' + encodeURIComponent(
              '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><rect width="300" height="200" fill="navy"/></svg>'
            );
            const characterWithAvatar = { ...character, avatarUrl: avatar };
            responses['/api/characters'] = [characterWithAvatar, { ...character, id: 'second', avatarUrl: '/missing-avatar.png' },
              { ...character, id: 'third' }];
            responses[`/api/characters/${character.id}`] = characterWithAvatar;
            await page.route('**/missing-avatar.png', route => route.fulfill({ status: 404 }));
            await page.reload();
            const trigger = page.getByRole('button', { name: /^放大頭像/ });
            await expect(trigger).toHaveCount(2);
            await trigger.first().focus();
            await page.keyboard.press('Enter');
            const dialog = page.getByRole('dialog', { name: character.characterName });
            const img = dialog.getByRole('img', { name: character.characterName });
            await expect(img).toBeVisible();
            const box = (await img.boundingBox())!;
            expect(box.width).toBeLessThanOrEqual(300);
            expect(box.width / box.height).toBeCloseTo(1.5, 1);
            await page.keyboard.press('Escape');
            await expect(dialog).toBeHidden();
            await expect(trigger.first()).toBeFocused();
            await trigger.nth(1).click();
            await expect(dialog.getByRole('img')).toHaveCount(0);
            await expect(dialog.locator('.fallback')).toBeVisible();
            await dialog.getByRole('button', { name: '關閉' }).click();
            await page.getByRole('link', { name: '查看角色：' + character.characterName }).first().click();
            await expect(page).toHaveURL(/\/adventures$/);
            await trigger.click();
            await expect(img).toBeVisible();
            await dialog.getByRole('button', { name: '關閉' }).click();
            await expect(trigger).toBeFocused();
          }
          expect(unexpected).toEqual([]);
        });
      }
    }
  }
}
