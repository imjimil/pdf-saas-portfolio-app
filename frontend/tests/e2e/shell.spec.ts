import { test, expect } from '@playwright/test';

test('header controls are ≥44px and keyboard reachable', async ({ page, browserName }) => {
  await page.goto('/');
  const header = page.getByRole('banner');
  const controls = header.locator('a, button');
  const n = await controls.count();
  expect(n).toBeGreaterThan(1);
  for (let i = 0; i < n; i++) {
    const c = controls.nth(i);
    if (!(await c.isVisible())) continue;
    const box = (await c.boundingBox())!;
    expect(box.height, await c.innerText()).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(44);
  }
  // Safari only tabs to links with Option+Tab (its default setting).
  await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
  await expect(header.getByRole('link', { name: /burrow home/i })).toBeFocused();
});

test('theme toggle persists across reload without flash', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await page.getByRole('button', { name: /dark theme/i }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  // The class must be present before any app script runs.
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => ((window as any).__darkAtDcl = document.documentElement.classList.contains('dark')));
  });
  await page.reload();
  expect(await page.evaluate(() => (window as any).__darkAtDcl)).toBe(true);
  await expect(page.getByRole('button', { name: /light theme/i })).toBeVisible();
});

test('footer links to privacy and formats', async ({ page }) => {
  await page.goto('/');
  const footer = page.getByRole('contentinfo');
  await expect(footer.getByRole('link', { name: /privacy/i })).toBeVisible();
  await expect(footer.getByRole('link', { name: /formats/i })).toBeVisible();
});

test('the Tools tab lights up on tool pages', async ({ page }) => {
  await page.goto('/pdf?action=split');
  const nav = page.getByRole('navigation', { name: 'Main' }).filter({ visible: true }).first();
  await expect(nav.getByRole('link', { name: 'Tools', exact: true })).toHaveAttribute('aria-current', 'page');
});
