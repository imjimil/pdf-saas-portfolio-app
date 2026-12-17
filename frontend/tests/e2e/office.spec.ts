import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createPandocInstance } from 'pandoc-wasm/core';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { addFiles, downloadBytes, fixture } from './helpers';

const require = createRequire(import.meta.url);
// One LibreOffice at a time per browser: several starting at once on one machine can stall each other.
test.describe.configure({ mode: 'serial' });
test.beforeEach(({}, info) => test.skip(info.project.name === 'webkit-ipad', 'phone + desktop cover the office engine; iPad repeats the phone path'));
test.setTimeout(120_000);

async function twoPageDocx(): Promise<Buffer> {
  const p = await createPandocInstance(readFileSync(require.resolve('pandoc-wasm/pandoc.wasm')));
  const md = '# Quarterly report\n\n| Region | Sales |\n|---|---|\n| North | 120 |\n| South | 95 |\n\n![Chart](chart.png)\n\n```{=openxml}\n<w:p><w:r><w:br w:type="page"/></w:r></w:p>\n```\n\n# Appendix\n\nSecond page.\n';
  const r = await p.convert({ from: 'markdown', to: 'docx', 'output-file': 'o.docx' }, md, { 'chart.png': new Blob([readFileSync(fixture('sample.png'))]) });
  return Buffer.from(await (r.files['o.docx'] as Blob).arrayBuffer());
}

async function pdfInfo(bytes: Uint8Array) {
  const doc = await getDocument({ data: new Uint8Array(bytes), isEvalSupported: false } as never).promise;
  let images = 0;
  for (let n = 1; n <= doc.numPages; n++) {
    const ops = await (await doc.getPage(n)).getOperatorList();
    images += ops.fnArray.filter((f) => f === OPS.paintImageXObject).length;
  }
  return { pages: doc.numPages, images };
}

/** First use of the office engine asks before a one-time download. */
async function convertOffice(page: Page, expectPrompt: boolean) {
  await page.getByRole('button', { name: /^convert/i }).click();
  const prompt = page.getByRole('dialog', { name: /one-time download/i });
  if (expectPrompt) {
    await expect(prompt).toBeVisible();
    await expect(prompt).toContainText(/\d+ MB/);
    await prompt.getByRole('button', { name: /^download/i }).click();
  } else {
    await expect(prompt).toHaveCount(0);
  }
}

test('docx with table and image to pdf keeps 2 pages and the image', async ({ page }) => {
  await page.goto('/');
  await addFiles(page, [{ name: 'report.docx', mimeType: '', buffer: await twoPageDocx() }]);
  await page.getByRole('button', { name: /^\.pdf/ }).click();
  await convertOffice(page, true);
  const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download report\.pdf/i }).click());
  expect(await pdfInfo(bytes)).toMatchObject({ pages: 2 });
  expect((await pdfInfo(bytes)).images).toBeGreaterThanOrEqual(1);
});

test('xlsx to pdf, then pptx to pdf page count equals slide count, with no second prompt', async ({ page }) => {
  await page.goto('/');
  await addFiles(page, ['sample.xlsx']);
  await page.getByRole('button', { name: /^\.pdf/ }).click();
  await convertOffice(page, true);
  const xlsx = await downloadBytes(page, () => page.getByRole('link', { name: /download sample\.pdf/i }).click());
  expect(xlsx.bytes.subarray(0, 5).toString()).toBe('%PDF-');

  await page.getByRole('button', { name: /start over|convert another/i }).click();
  await addFiles(page, ['sample.pptx']);
  await page.getByRole('button', { name: /^\.pdf/ }).click();
  await convertOffice(page, false); // first use shows the prompt, second use does not
  const pptx = await downloadBytes(page, () => page.getByRole('link', { name: /download sample\.pdf/i }).click());
  expect((await pdfInfo(pptx.bytes)).pages).toBe(3);
});

test('markdown to pdf goes through html', async ({ page }) => {
  await page.goto('/');
  await addFiles(page, ['sample.md']);
  await page.getByRole('button', { name: /^\.pdf/ }).click();
  await convertOffice(page, true);
  const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download sample\.pdf/i }).click());
  const doc = await getDocument({ data: new Uint8Array(bytes) } as never).promise;
  const text = (await (await doc.getPage(1)).getTextContent()).items.map((i) => ('str' in i ? i.str : '')).join(' ');
  expect(text).toContain('Hello');
});
