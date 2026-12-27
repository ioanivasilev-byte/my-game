// node export.cjs <outdir> : needs the dev server on 5173
const { chromium } = require('playwright'), fs = require('fs');
(async () => {
  const out = process.argv[2], b = await chromium.launch(), page = await b.newPage();
  page.on('pageerror', (e) => console.log('E', e.message));
  await page.goto('http://localhost:5173/tools/weapons/export.html');
  await page.waitForFunction('window.ready', null, { timeout: 60000 });
  for (const id of await page.evaluate('ids')) { const d = await page.evaluate((i) => window.dump(i), id); fs.writeFileSync(`${out}/${id}.json`, JSON.stringify(d)); console.log(id, d.length, 'shapes', d.reduce((a, x) => a + (x.p.length * 0.75) / 36, 0) | 0, 'tris', [...new Set(d.map((x) => x.part))].join()); }
  await b.close();
})();
