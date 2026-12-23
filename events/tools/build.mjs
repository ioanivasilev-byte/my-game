// Качване: копира сайта в dist, слага връзката с базата и снимките на фирмите (те не са в хранилището).
import { build } from 'esbuild';
import { cp, rm, mkdir, writeFile, readFile } from 'node:fs/promises';
const { SUPABASE_URL: url, SUPABASE_KEY: key, SITE_KEY: site, PHOTO_KEY } = process.env;
if (!url || !key || !site || !PHOTO_KEY) throw new Error('Липсва настройка: SUPABASE_URL, SUPABASE_KEY, SITE_KEY или PHOTO_KEY');
await rm('dist', { recursive: true, force: true }); await mkdir('dist/img/firms', { recursive: true });
for (const f of ['index.html', 'panel.html', 'css', 'js', 'img', 'vendor']) await cp(f, 'dist/' + f, { recursive: true });
await writeFile('dist/js/config.js', `export default ${JSON.stringify({ url, key, site })};\n`);
await writeFile('dist/pokana.html', (await readFile('pokana.html', 'utf8')).replace('/*CONFIG*/null', JSON.stringify({ url, key })));
// По-малко файлове: телефонът иска няколко вместо десетки, а един пропуснат файл не спира сайта
await build({ entryPoints: ['dist/js/site.js'], outdir: 'dist/js', allowOverwrite: true, entryNames: 'site', bundle: true, splitting: true, format: 'esm', minify: true, target: 'es2022', logLevel: 'warning' });
let html = await readFile('dist/index.html', 'utf8'), css = ''; const sheets = [...html.matchAll(/<link rel="stylesheet" href="(css\/[^"]+)">\n?/g)];
for (const [tag, f] of sheets) { css += await readFile('dist/' + f, 'utf8') + '\n'; html = html.replace(tag, ''); }
await writeFile('dist/css/all.css', css);
const retry = 'const a=+(sessionStorage.gdr||0);if(a<3){sessionStorage.gdr=a+1;setTimeout(()=>location.reload(),900*(a+1))}';
const swap = (x, y) => { if (!html.includes(x)) throw new Error('няма ' + x); html = html.replace(x, y); };
swap('</head>', `<link rel="stylesheet" href="css/all.css" onerror="${retry}">\n</head>`);
swap('<script type="module" src="js/site.js"></script>', `<script type="module" src="js/site.js" onload="sessionStorage.removeItem('gdr')" onerror="${retry}"></script>`);
await writeFile('dist/index.html', html);
const get = async (name) => { for (let i = 0; ; i++) try { const r = await fetch(url + '/rest/v1/rpc/photo_get', { method: 'POST', headers: { apikey: key, 'content-type': 'application/json' }, body: JSON.stringify({ key: PHOTO_KEY, name }) }); if (!r.ok) throw new Error(await r.text()); return await r.json(); } catch (e) { if (i > 3) throw e; } };
const names = await get(null) || [];
for (let i = 0; i < names.length; i += 6) await Promise.all(names.slice(i, i + 6).map(async (n) => { if (!/^[\w-]+\.jpg$/.test(n)) throw new Error(n); await writeFile('dist/img/firms/' + n, Buffer.from(await get(n), 'base64')); }));
console.log('снимки:', names.length);
