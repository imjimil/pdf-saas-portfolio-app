// Dev aid: screenshots of each converter stage on phone + desktop. Usage: node scripts/flow-shots.mjs <outDir> <fixture> <targetChip>
import { chromium, webkit, devices } from '@playwright/test';
import { readFileSync } from 'fs';
const [out, fx = 'sample.csv', target = '.json'] = process.argv.slice(2);
for (const [label, opts, bt] of [['phone', devices['iPhone 15'], webkit], ['desktop', { viewport: { width: 1440, height: 1000 } }, chromium]]) {
  const b = await bt.launch();
  for (const scheme of ['light', 'dark']) {
    const p = await (await b.newContext({ ...opts, colorScheme: scheme })).newPage();
    await p.goto('http://localhost:4173/');
    await p.locator('input[name=files]').setInputFiles({ name: fx, mimeType: '', buffer: readFileSync(`tests/fixtures/${fx}`) });
    await p.waitForTimeout(300);
    await p.screenshot({ path: `${out}/${label}-${scheme}-1-added.png` });
    await p.getByRole('button', { name: new RegExp('^\\' + target) }).first().click();
    await p.waitForTimeout(300);
    await p.screenshot({ path: `${out}/${label}-${scheme}-2-target.png`, fullPage: true });
    await p.getByRole('button', { name: /^convert/i }).click();
    await p.getByRole('link', { name: /^download/i }).first().waitFor();
    await p.waitForTimeout(800);
    await p.screenshot({ path: `${out}/${label}-${scheme}-3-done.png` });
  }
  await b.close();
}
