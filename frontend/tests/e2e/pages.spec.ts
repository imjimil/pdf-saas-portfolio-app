import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { expectNoSeriousA11y } from './helpers';

const vercel = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8'));
const PAGES = ['/', '/convert/heic-to-jpg', '/formats', '/pdf', '/pdf?action=merge', '/compress', '/image', '/image?action=resize', '/pdf?action=sign', '/privacy', '/compare', '/tools', '/no-such-page'];

/** Client-side navigation: the same router path a link click takes, without reloading the app per page. */
async function go(page: import('@playwright/test').Page, path: string) {
  await page.evaluate((p) => {
    history.pushState(null, '', p);
    dispatchEvent(new PopStateEvent('popstate'));
  }, path);
}

test('every pair page renders its h1', async ({ page }, info) => {
  test.skip(info.project.name !== 'chromium-desktop', 'one browser is enough for the full sweep');
  test.setTimeout(120_000);
  await page.goto('/formats');
  const links = await page.locator('main a[href^="/convert/"]').evaluateAll((as) =>
    [...new Map(as.map((a) => [a.getAttribute('href')!, a.querySelector('.sr-only')!.textContent!.slice(1, -1)])).entries()],
  );
  expect(links.length).toBeGreaterThan(400);
  const h1 = page.getByRole('heading', { level: 1 });
  for (const [href, labels] of links) {
    await go(page, href);
    await expect(h1, href).toHaveText(`Convert ${labels}`);
  }
});

test('an unknown pair shows not found with search', async ({ page }) => {
  await page.goto('/convert/heic-to-banana');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page not found');
  await expect(page.getByRole('searchbox', { name: 'Search conversions' })).toHaveValue('heic to banana');
  await page.getByRole('searchbox').fill('word to pdf');
  await page.getByRole('link', { name: /\.docx to \.pdf/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Convert Word to PDF');
  await expect(page).toHaveTitle('Convert Word to PDF · Burrow');
});

test('legacy /pdf-to-word redirects to /convert/pdf-to-docx', async ({ page }) => {
  const rule = vercel.redirects.find((r: { source: string }) => r.source === '/pdf-to-word');
  expect(rule).toMatchObject({ destination: '/convert/pdf-to-docx', permanent: true });
  for (const r of vercel.redirects as { destination: string }[]) {
    if (r.destination.startsWith('/convert/')) expect(r.destination, 'redirect target is a real pair').toMatch(/^\/convert\/[a-z0-9]+-to-[a-z0-9]+$/);
  }
  await page.goto(rule.destination);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Convert PDF to Word');
});

test('privacy page links to the source code', async ({ page }) => {
  await page.goto('/privacy');
  await expect(page.getByRole('main').getByRole('link', { name: 'source code' })).toHaveAttribute('href', /github\.com/);
});

test('pdf tools page presets the action from the link', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: /^Merge/ }).first().click();
  await expect(page).toHaveURL(/\/pdf\?action=merge$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^Merge/);
  await expect(page.getByRole('navigation', { name: 'PDF tools' }).getByRole('link', { name: /^Merge/ })).toHaveAttribute('aria-current', 'page');
});

test('no serious accessibility issues on any page', async ({ page }) => {
  for (const p of PAGES) {
    await page.goto(p);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expectNoSeriousA11y(page);
  }
});

test('no horizontal scroll at 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  for (const p of PAGES) {
    await page.goto(p);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth), p).toBeLessThanOrEqual(320);
  }
});

test('/tools is the Tools hub, not a redirect', async ({ page }) => {
  expect(vercel.redirects.find((r: { source: string }) => r.source === '/tools')).toBeUndefined();
  await page.goto('/tools');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tools');
  await page.getByRole('navigation', { name: 'PDF tools' }).getByRole('link', { name: /^Merge/ }).click();
  await expect(page).toHaveURL(/\/pdf\?action=merge$/);
});
