import { chromium, webkit, devices } from '@playwright/test';
import fs from 'fs';
const out = process.argv[2], base = 'http://localhost:4173', paths = (process.argv[3] || '/').split(',');
const svg = fs.readFileSync('public/favicon.svg', 'utf8');
const b = await chromium.launch();
// icons: 192, 512, maskable 512 (mark inset to the 80% safe zone)
for (const [name, size, pad] of [['icon-192.png', 192, 0], ['icon-512.png', 512, 0], ['maskable-512.png', 512, 0.12]]) {
  const p = await b.newPage({ viewport: { width: size, height: size } });
  await p.setContent(`<body style="margin:0;background:#3B1238"><div style="padding:${size * pad}px">${svg.replace('<svg ', `<svg width="${size * (1 - 2 * pad)}" height="${size * (1 - 2 * pad)}" `)}</div></body>`);
  await p.screenshot({ path: `public/icons/${name}` }); await p.close();
}
for (const [label, ctxOpts, bt] of [['phone', devices['iPhone 15'], webkit], ['desktop', { viewport: { width: 1440, height: 900 } }, chromium]]) {
  const br = bt === chromium ? b : await webkit.launch();
  for (const scheme of ['light', 'dark']) {
    const ctx = await br.newContext({ ...ctxOpts, colorScheme: scheme });
    const p = await ctx.newPage();
    for (const path of paths) { await p.goto(base + path); await p.waitForTimeout(400); await p.screenshot({ path: `${out}/${label}-${scheme}${path.replace(/\W+/g, '_')}.png`, fullPage: process.env.FULL === '1' }); }
    await ctx.close();
  }
  if (br !== b) await br.close();
}
await b.close();
