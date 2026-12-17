import { test, expect } from '@playwright/test';

test('home loads and is cross-origin isolated', async ({ page, baseURL }) => {
  const foreign: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith(baseURL!) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) foreign.push(r.url());
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(await page.evaluate(() => crossOriginIsolated)).toBe(true);
  expect(foreign).toEqual([]);
});

test('the page never allows eval; only the office engine worker files do', async ({ request }) => {
  const page = (await request.get('/')).headers()['content-security-policy'];
  expect(page).toContain("script-src 'self' 'wasm-unsafe-eval';");
  expect(page).not.toMatch(/'unsafe-eval'/);
  const manifest = await (await request.get('/engines.json')).json();
  const worker = (await request.get(`${manifest.office.base}browser.worker.global.js`)).headers()['content-security-policy'];
  expect(worker).toMatch(/script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval';/);
  expect(worker).toContain("connect-src 'self' blob: data:;"); // still can't talk to anyone else
});
