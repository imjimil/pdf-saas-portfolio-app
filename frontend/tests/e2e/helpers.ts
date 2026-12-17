import { expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { PDFDocument, StandardFonts, degrees } from '@cantoo/pdf-lib';

export const fixture = (name: string) => new URL(`../fixtures/${name}`, import.meta.url).pathname;

export async function addFiles(page: Page, files: (string | { name: string; mimeType: string; buffer: Buffer })[]) {
  // Playwright can't mix paths and buffers in one call, so read fixtures into buffers.
  const payload = files.map((f) => (typeof f === 'string' ? { name: f, mimeType: '', buffer: readFileSync(fixture(f)) } : f));
  await page.locator('input[type=file][name=files]').setInputFiles(payload);
}

export async function downloadBytes(page: Page, trigger: () => Promise<void>) {
  const [d] = await Promise.all([page.waitForEvent('download'), trigger()]);
  return { name: d.suggestedFilename(), bytes: readFileSync((await d.path())!) };
}

/** Press Tab (Option+Tab on WebKit) until an element whose accessible text matches is focused. */
export async function tabTo(page: Page, browserName: string, re: RegExp, max = 40) {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
    const t = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      return (el?.getAttribute('aria-label') ?? '') + ' ' + (el?.innerText ?? '');
    });
    if (re.test(t)) return;
  }
  throw new Error(`Could not tab to ${re}`);
}

export async function expectNoSeriousA11y(page: Page) {
  const r = await new AxeBuilder({ page }).analyze();
  const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

/** Opens the options UI: a bottom sheet on phones, already inline on wide screens. Returns a closer. */
export async function openOptions(page: Page) {
  if (page.viewportSize()!.width >= 768) return async () => {};
  await page.getByRole('button', { name: /^options/i }).click();
  await expect(page.getByRole('dialog', { name: 'Options' })).toBeVisible();
  return async () => page.getByRole('button', { name: 'Close' }).click();
}

/** Clicks a target chip, opening "All formats" first when it isn't among the top picks. */
export async function pickTarget(page: Page, ext: string) {
  const chip = page.getByRole('button', { name: new RegExp(`^\\.${ext}\\b`) });
  if (!(await chip.first().isVisible())) await page.getByRole('button', { name: /^all formats/i }).click();
  await chip.first().click();
}

/** A PDF with one labelled page per size; `rotate` sets every page's /Rotate, `password` encrypts it. */
export async function makePdf(sizes: [number, number][], password?: string, rotate = 0) {
  const d = await PDFDocument.create();
  const font = await d.embedFont(StandardFonts.Helvetica);
  sizes.forEach(([w, h], i) => {
    const page = d.addPage([w, h]);
    page.drawText(`Page ${i + 1}`, { x: 20, y: h - 40, size: 18, font });
    page.setRotation(degrees(rotate));
  });
  if (password) d.encrypt({ userPassword: password, ownerPassword: password });
  return Buffer.from(await d.save());
}

/** The text PDF.js finds on each page, as a reader would see it. */
export async function pdfPageTexts(bytes: Buffer): Promise<string[]> {
  const doc = await getDocument({ data: new Uint8Array(bytes) } as never).promise;
  const texts: string[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const { items } = await (await doc.getPage(n)).getTextContent();
    texts.push(items.map((i) => ('str' in i ? i.str : '')).join(' '));
  }
  return texts;
}
