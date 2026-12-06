import { expect, test, type Page } from '@playwright/test';

const image = '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect width="200" height="100" fill="teal"/></svg>';
const now = '2026-01-01T00:00:00.000Z';
const user = { id: 'user', name: 'Test User', email: 'test@example.test', emailVerified: true, createdAt: now, updatedAt: now };

async function setup(page: Page) {
  const bookmarks = [
    { id: 'healthy', title: 'Healthy', cover: 'https://covers.example/healthy.svg' },
    { id: 'broken', title: 'Broken', cover: 'https://covers.example/broken.svg' },
    { id: 'missing', title: 'Missing', cover: null },
    { id: 'archived', title: 'Archived', cover: null, archivedAt: now },
  ].map((b) => ({ url: `https://example.com/${b.id}`, collectionIds: [], tags: [], isFavorite: false, createdAt: now, updatedAt: now, archivedAt: null as string | null, ...b }));
  const hits: Record<string, number> = {};
  let releaseLoading!: () => void;
  const loading = new Promise<void>(resolve => { releaseLoading = resolve; });
  await page.route('https://covers.example/**', async route => {
    const url = route.request().url();
    hits[url] = (hits[url] ?? 0) + 1;
    if (url.includes('broken')) await route.fulfill({ status: 404, body: 'missing' });
    else await route.fulfill({ contentType: 'image/svg+xml', body: image });
  });
  await page.route('**/api/auth/get-session', route => route.fulfill({ json: { user, session: { id: 'session', userId: user.id, token: 'test', expiresAt: '2099-01-01T00:00:00.000Z', createdAt: now, updatedAt: now } } }));
  await page.route(/\/(bookmarks|collections|tags|user\/me)(?:[/?]|$)/, async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === '/bookmarks' && request.method() === 'GET') {
      // Leave the loading state mounted long enough to exercise its transition.
      await loading;
      const data = bookmarks.filter(b => Boolean(b.archivedAt) === (url.searchParams.get('archived') === 'true'));
      return route.fulfill({ json: { data, pagination: { page: 1, limit: 50, total: data.length, totalPages: 1 } } });
    }
    if (url.pathname.startsWith('/bookmarks/') && request.method() === 'PATCH') {
      const bookmark = bookmarks.find(b => b.id === url.pathname.split('/').pop());
      if (bookmark) Object.assign(bookmark, request.postDataJSON());
      return route.fulfill({ json: bookmark });
    }
    if (url.pathname.startsWith('/bookmarks/bulk/') && request.method() === 'POST') {
      const ids: string[] = request.postDataJSON().ids;
      bookmarks.filter(b => ids.includes(b.id)).forEach(b => { b.archivedAt = url.pathname.endsWith('/archive') ? now : null; });
      return route.fulfill({ json: { ids, archived: ids.length, unarchived: ids.length } });
    }
    if (url.pathname === '/collections' || url.pathname === '/tags') return route.fulfill({ json: [] });
    if (url.pathname === '/user/me') return route.fulfill({ json: user });
    return route.fulfill({ status: 404, json: { message: `Unmocked ${request.method()} ${url.pathname}` } });
  });
  await page.goto('/dashboard');
  await expect(page.locator('[data-slot="skeleton"]').first()).toBeVisible();
  releaseLoading();
  return { bookmarks, hits };
}

const card = (page: Page, name: string) => page.locator('article').filter({ has: page.getByRole('link', { name, exact: true }) });
const opacity = (locator: ReturnType<Page['locator']>) => locator.evaluate(e => getComputedStyle(e.parentElement!).opacity);

test('covers survive rerenders and a changed URL on the same card', async ({ page }) => {
  const { bookmarks, hits } = await setup(page);
  const healthy = card(page, 'Healthy');
  const broken = card(page, 'Broken');
  const missing = card(page, 'Missing');
  await expect(healthy).toBeVisible();
  await expect(healthy.locator('..')).toHaveCSS('opacity', '1');
  await expect(healthy.locator('../..')).toHaveCSS('opacity', '1');
  await expect(healthy.locator('img')).toHaveJSProperty('complete', true);
  await expect.poll(() => healthy.locator('img').evaluate((e: HTMLImageElement) => e.naturalWidth)).toBeGreaterThan(0);
  await expect(healthy.locator('.bg-gradient-to-t')).toHaveCount(1);
  for (const c of [broken, missing]) {
    await expect(c.locator('img')).toHaveCount(0);
    await expect(c.locator('.bg-muted')).toHaveCount(1);
    await expect(c.locator('.bg-gradient-to-t')).toHaveCount(0);
  }
  await broken.evaluate(e => e.setAttribute('data-test-mounted', 'yes'));
  await broken.hover();
  await broken.getByRole('button', { name: 'Add to favorites' }).click();
  await expect(broken.getByRole('button', { name: 'Remove from favorites' })).toHaveAttribute('aria-pressed', 'true');
  expect(hits['https://covers.example/broken.svg']).toBe(1);
  bookmarks.find(b => b.id === 'broken')!.cover = 'https://covers.example/replacement.svg';
  await broken.getByRole('button', { name: 'Remove from favorites' }).click();
  await expect(broken.locator('img')).toHaveAttribute('src', 'https://covers.example/replacement.svg');
  await expect.poll(() => broken.locator('img').evaluate((e: HTMLImageElement) => e.naturalWidth)).toBeGreaterThan(0);
  await expect(broken).toHaveAttribute('data-test-mounted', 'yes');
  expect(hits['https://covers.example/broken.svg']).toBe(1);
});

test('keyboard focus, menu portal and selection keep controls visible', async ({ page }) => {
  await setup(page);
  const c = card(page, 'Healthy');
  const favorite = c.getByRole('button', { name: 'Add to favorites' });
  const menu = c.getByRole('button', { name: 'Actions for Healthy' });
  const checkbox = c.getByRole('checkbox', { name: 'Select Healthy' });
  await expect(c).toBeVisible();
  await page.mouse.move(0, 0);
  expect(await opacity(favorite)).toBe('0');
  await favorite.focus();
  await expect.poll(() => opacity(favorite)).toBe('1');
  expect(await favorite.evaluate(e => e.matches(':focus-visible') && getComputedStyle(e).boxShadow !== 'none')).toBe(true);
  await page.keyboard.press('Space');
  await expect(c.getByRole('button', { name: 'Remove from favorites' })).toHaveAttribute('aria-pressed', 'true');
  await menu.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitem', { name: 'Open', exact: true })).toBeVisible();
  await page.getByRole('menuitem', { name: 'Archive', exact: true }).focus();
  expect(await c.evaluate(e => e.contains(document.activeElement))).toBe(false);
  expect(await opacity(menu)).toBe('1');
  expect(await opacity(c.getByRole('button', { name: 'Remove from favorites' }))).toBe('1');
  expect(await opacity(checkbox)).toBe('1');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menuitem', { name: 'Open', exact: true })).toHaveCount(0);
  await expect(menu).toBeFocused();
  await checkbox.focus();
  await page.keyboard.press('Space');
  await expect(checkbox).toHaveAttribute('aria-checked', 'true');
  await page.locator('body').click({ position: { x: 1, y: 1 } });
  expect(await opacity(checkbox)).toBe('1');
  await expect(c.getByRole('link', { name: 'Healthy' })).toHaveAttribute('href', 'https://example.com/healthy');
});

test('compiled any-pointer rule reveals controls when its condition matches', async ({ page }) => {
  await setup(page);
  const c = card(page, 'Healthy');
  await expect(c).toBeVisible();
  await page.mouse.move(0, 0);
  const favorite = c.getByRole('button', { name: 'Add to favorites' });
  const checkbox = c.getByRole('checkbox', { name: 'Select Healthy' });
  expect(await page.evaluate(() => matchMedia('(pointer: fine)').matches)).toBe(true);
  expect(await page.evaluate(() => matchMedia('(any-pointer: coarse)').matches)).toBe(false);
  expect(await opacity(favorite)).toBe('0');
  expect(await opacity(checkbox)).toBe('0');
  // Chromium cannot emulate a fine primary pointer plus a coarse secondary pointer.
  // Audit the shipped CSS rule, then change its media condition in CSSOM to a
  // condition that matches this desktop. This tests style effects, not hardware.
  const count = await page.evaluate(() => {
    let matches = 0;
    const visit = (rules: CSSRuleList) => {
      for (const rule of rules) {
        if (rule instanceof CSSMediaRule && /any-pointer\s*:\s*coarse/.test(rule.conditionText)) {
          rule.media.mediaText = '(pointer: fine)';
          matches++;
        }
        if (rule instanceof CSSGroupingRule) visit(rule.cssRules);
      }
    };
    for (const sheet of document.styleSheets) visit(sheet.cssRules);
    return matches;
  });
  expect(count).toBeGreaterThan(0);
  await expect.poll(() => opacity(favorite)).toBe('1');
  await expect.poll(() => opacity(checkbox)).toBe('1');
});

for (const width of [320, 390]) {
  test(`touch controls work at ${width}px`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width, height: 844 }, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    await setup(page);
    const c = card(page, 'Healthy');
    await expect(c).toBeVisible();
    expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
    for (const control of [c.getByRole('button', { name: 'Add to favorites' }), c.getByRole('button', { name: 'Actions for Healthy' }), c.getByRole('checkbox', { name: 'Select Healthy' })]) expect(await opacity(control)).toBe('1');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await c.getByRole('checkbox', { name: 'Select Healthy' }).tap();
    await expect(c.getByRole('checkbox', { name: 'Select Healthy' })).toHaveAttribute('aria-checked', 'true');
    await c.getByRole('button', { name: 'Actions for Healthy' }).tap();
    await expect(page.getByRole('menuitem', { name: 'Open', exact: true })).toBeVisible();
    await context.close();
  });
}
