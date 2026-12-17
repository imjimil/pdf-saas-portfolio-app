import { test, expect, type Page } from '@playwright/test';
import { addFiles } from './helpers';

test.skip(({ browserName }) => browserName !== 'chromium', 'Playwright can only take Chromium offline with a service worker');

async function convert(page: Page, file: string, target: RegExp, out: RegExp) {
  await addFiles(page, [file]);
  await page.getByRole('button', { name: target }).click();
  await page.getByRole('button', { name: /^convert/i }).click();
  await expect(page.getByRole('link', { name: out })).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: /convert another file/i }).click();
}

test('after one csv→xlsx and one png→jpg online, both still work offline after a reload', async ({ page, context }) => {
  test.setTimeout(90_000);
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await convert(page, 'sample.csv', /^\.xlsx/, /download sample\.xlsx/i);
  await convert(page, 'sample.png', /^\.jpg/, /download sample\.jpg/i);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Turn any file into the one you need.');
  await convert(page, 'sample.csv', /^\.xlsx/, /download sample\.xlsx/i);
  await convert(page, 'sample.png', /^\.jpg/, /download sample\.jpg/i);
});

test('a file shared from another app opens in the converter', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // controlled from the next load on, as an installed app is
  const manifest = await page.evaluate(async () => (await fetch(document.querySelector<HTMLLinkElement>('link[rel=manifest]')!.href)).json());
  expect(manifest).toMatchObject({ name: 'Burrow', display: 'standalone', share_target: { action: '/share', method: 'POST' }, file_handlers: [{ action: '/' }], launch_handler: { client_mode: 'navigate-existing' } });
  expect(manifest.file_handlers[0].accept['application/pdf']).toEqual(['.pdf']);
  // The share sheet POSTs a form to the share target; the service worker answers it on the device.
  const landed = await page.evaluate(async () => {
    const form = new FormData();
    form.append('files', new File(['a,b\n1,2\n'], 'shared.csv', { type: 'text/csv' }));
    return (await fetch('/share', { method: 'POST', body: form })).url;
  });
  expect(new URL(landed).search).toBe('?shared');
  await page.goto('/?shared');
  await expect(page.getByText('shared.csv')).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
});
