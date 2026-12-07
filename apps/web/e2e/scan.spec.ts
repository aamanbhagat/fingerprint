import { expect, test, type Page } from '@playwright/test';

async function waitForScan(page: Page) {
  await expect(page.getByRole('button', { name: 'Scan again' })).toBeEnabled({ timeout: 30_000 });
  await expect(page.getByRole('heading', { level: 1 })).not.toHaveText(/Scanning/);
}

test.describe('full scan', () => {
  test('completes, scores and flags headless automation', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('/');
    await expect(page.getByText(/checks complete/)).toBeVisible();
    await waitForScan(page);

    // Headless Playwright must be classified as automated: that is the point of the bot checks.
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Automated');
    await expect(page.getByText('navigator.webdriver is true', { exact: true })).toBeVisible();
    await expect(page.getByRole('img', { name: /Score \d+ out of 100/ })).toBeVisible();

    // Why / how-to-fix are shown for the first issue.
    await expect(page.getByText('Why it matters').first()).toBeVisible();
    await expect(page.getByText('How to fix').first()).toBeVisible();

    // Network data from the Go collector, with a Chromium TLS fingerprint.
    await page.getByRole('tab', { name: 'All data' }).click();
    const net = page.locator('section', { has: page.getByRole('heading', { name: 'IP & network' }) });
    await expect(net.getByText(/^t13[di]\d{4}h2_8daaf6152771_/)).toBeVisible();
    await expect(net.getByText('chromium', { exact: true })).toBeVisible();

    // Consistency matrix renders every signal.
    await page.getByRole('tab', { name: /Consistency/ }).click();
    await expect(page.getByRole('heading', { name: 'Operating system' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Browser engine' })).toBeVisible();

    // Keyboard navigation between tabs.
    await page.getByRole('tab', { name: /Consistency/ }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('tab', { name: 'All data' })).toHaveAttribute('aria-selected', 'true');

    expect(errors).toEqual([]);
  });

  test('rescan enables compare with previous', async ({ page }) => {
    await page.goto('/');
    await waitForScan(page);
    await page.getByRole('button', { name: 'Scan again' }).click();
    await expect(page.getByRole('button', { name: 'Scanning…' })).toBeVisible();
    await waitForScan(page);
    await page.getByRole('link', { name: 'Compare with previous' }).click();
    await expect(page).toHaveURL(/\/compare\?a=local%3A\d+&b=local%3A\d+/);
    await expect(page.getByRole('heading', { name: /Findings that changed/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Changed values \(\d+\)/ })).toBeVisible();
  });

  test('exports JSON', async ({ page }) => {
    await page.goto('/');
    await waitForScan(page);
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'JSON' }).click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(/^prism-scan-.*\.json$/);
  });
});

test('save, share, view and delete a report', async ({ page, context }) => {
  test.skip(!process.env.DATABASE_URL, 'DATABASE_URL not set');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await waitForScan(page);
  const score = await page.getByRole('img', { name: /Score/ }).getAttribute('aria-label');
  await page.getByRole('button', { name: 'Save & share' }).click();
  const link = page.getByRole('link', { name: /\/r\// });
  await expect(link).toBeVisible();
  const url = (await link.textContent())!;
  await page.goto(url);
  await expect(page.getByText(/Shared report from/)).toBeVisible();
  await expect(page.getByRole('img', { name: /Score/ })).toHaveAttribute('aria-label', score!);
  const id = url.split('/r/')[1];
  const api = await page.request.get(`/api/scans/${id}?results=0`);
  expect(api.ok()).toBe(true);
  expect((await api.json()).verdict).toBe('bot');
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Delete' }).click();
  await expect(page).toHaveURL('/');
  expect((await page.request.get(`/api/scans/${id}`)).status()).toBe(404);
});

test('tool page runs only its checks', async ({ page }) => {
  await page.goto('/tools/webrtc');
  await expect(page.getByRole('heading', { level: 1, name: 'WebRTC leak test' })).toBeVisible();
  await expect(page.getByText(/WebRTC leaks a different public IP|WebRTC exposes local network addresses/).first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('heading', { name: 'How this test works' })).toBeVisible();
});

test('theme toggle switches to dark', async ({ page }) => {
  await page.goto('/privacy');
  const toggle = page.getByRole('button', { name: /^Theme:/ });
  await toggle.click(); // system -> light
  await expect(page.locator('html')).toHaveClass(/light/);
  await toggle.click(); // light -> dark
  await expect(page.locator('html')).toHaveClass(/dark/);
});

test('mobile layout has no horizontal overflow', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, ignoreHTTPSErrors: true, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto('/');
  await waitForScan(page);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await page.getByRole('button', { name: 'Open menu' }).click();
  await expect(page.locator('#mobile-nav').getByRole('link', { name: 'Tools' })).toBeVisible();
  await ctx.close();
});
