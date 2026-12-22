// Началният филм: 99 кадъра от 3D сцената, които следват скрола.
// Кадрите идват в пакети (всеки 8-и, после 4-ти, 2-ри и останалите), затова филмът тръгва веднага и се изглажда, докато се зарежда.
const $ = (id) => document.getElementById(id), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const N = 99, box = $('film'), c = $('fc'), g = c.getContext('2d'), pc = $('fp'), pg = pc.getContext('2d'), nav = document.querySelector('#home .nav');
const chs = [...box.querySelectorAll('.ch')].map((el) => ({ el, a: +el.dataset.from, b: +el.dataset.to })), scr = box.firstElementChild;
let W = 0, H = 0, dir = '', set = {}, im = [], cur = 0, drawn = null, run = false, last = 0;
const clamp = (x) => Math.max(0, Math.min(1, x));

async function load(d) {
  if (set[d]) { im = set[d]; return; }
  const my = im = set[d] = Array(N), put = (i, src) => { const x = new Image(); x.onload = () => { my[i] = x; if (my === im) { drawn = null; kick(); } }; x.src = src; };
  if (calm) return put(84, `img/film/${d}-still.webp`);
  put(0, `img/film/${d}-start.webp`);
  for (const k of navigator.connection?.saveData ? [0, 1] : [0, 1, 2, 3, 4]) {
    if (my !== im) { delete set[d]; return; } // екранът е завъртян: другият формат е по-важен
    try { const p = (await import(`../img/film/${d}${k}.js`)).default; for (const i in p) if (+i) put(+i, 'data:image/webp;base64,' + p[i]); } catch (e) { console.warn('Филм', e); }
  }
}
function near(i) { for (let d = 0; d < N; d++) { if (im[i - d]) return im[i - d]; if (im[i + d]) return im[i + d]; } }
function size() {
  const r = scr.getBoundingClientRect(); if (!r.width) return; const k = Math.min(devicePixelRatio || 1, 2, 1800 / r.width);
  if (Math.abs(r.width * k - W) < 1 && Math.abs(r.height * k - H) < 1) return;
  W = c.width = pc.width = Math.round(r.width * k); H = c.height = pc.height = Math.round(r.height * k); drawn = null;
  const d = W / H < .85 ? 'p' : 'l'; if (d !== dir) { dir = d; load(d); }
}
const petals = Array.from({ length: 18 }, (_, i) => ({ x: (i * .618) % 1, y: (i * .381) % 1, s: .5 + (i * .27) % 1, a: i * 1.7, v: .035 + (i * .013) % .04 }));
function fall(dt, fade) {
  pg.clearRect(0, 0, W, H); if (fade <= 0) return; const u = Math.min(W, H) * .012;
  for (const p of petals) {
    p.y += p.v * dt * (.6 + p.s); p.a += dt * (.5 + p.s); p.x += Math.sin(p.a * .7) * dt * .02 + dt * .008; if (p.y > 1.05) { p.y = -.05; p.x = Math.random(); } if (p.x > 1.05) p.x = -.05;
    pg.save(); pg.translate(p.x * W, p.y * H); pg.rotate(p.a); pg.scale(1, .35 + .65 * Math.abs(Math.sin(p.a * 1.3))); pg.globalAlpha = fade * (.45 + p.s * .3); pg.fillStyle = p.s > 1 ? '#fff6f1' : '#f1cfc6';
    const r = u * (.6 + p.s * .9); pg.beginPath(); pg.moveTo(0, -r); pg.bezierCurveTo(r, -r * .8, r * .9, r * .7, 0, r); pg.bezierCurveTo(-r * .9, r * .7, -r, -r * .8, 0, -r); pg.fill(); pg.restore();
  }
}
function tick(now) {
  if (!run) return; const dt = Math.min(.05, (now - last) / 1000); last = now;
  const r = box.getBoundingClientRect(); if (!r.height) { run = false; return; }
  const to = calm ? .85 : clamp(-r.top / (r.height - scr.offsetHeight)); cur = Math.abs(to - cur) < .0004 ? to : cur + (to - cur) * Math.min(1, dt * 7 + .02);
  const x = near(Math.round(cur * (N - 1)));
  if (x && x !== drawn) { drawn = x; const k = Math.max(W / x.naturalWidth, H / x.naturalHeight), w = x.naturalWidth * k, h = x.naturalHeight * k; g.drawImage(x, (W - w) / 2, (H - h) / 2, w, h); }
  if (!calm) {
    let sh = .25; chs.forEach(({ el, a, b }) => { const o = Math.min(clamp((cur - a) / .05), clamp((b - cur) / .05)); el.style.opacity = o; el.style.transform = `translateY(${cur < a + .05 ? (1 - o) * 40 : (o - 1) * 40}px)`; el.style.visibility = o ? 'visible' : 'hidden'; sh = Math.max(sh, o); });
    scr.style.setProperty('--sh', sh); scr.style.setProperty('--sh0', clamp(1 - cur * 9)); fall(dt, clamp(1.6 - cur * 3.2)); requestAnimationFrame(tick);
  } else run = false;
}
function kick() { if (!run && box.offsetParent && box.getBoundingClientRect().bottom > 0) { run = true; last = performance.now(); requestAnimationFrame(tick); } }
new IntersectionObserver(([e]) => { if (e.isIntersecting) { size(); kick(); } else run = false; }).observe(box);
new ResizeObserver(() => { size(); kick(); }).observe(scr);

/* изречението, което светва дума по дума */
const say = $('say'); say.innerHTML = say.textContent.split(' ').map((w) => `<span>${w}</span>`).join(' '); const ws = [...say.children];
function scroll() {
  if (!box.offsetParent) return; nav.classList.toggle('on', box.getBoundingClientRect().bottom < 90);
  if (calm) return; const r = say.getBoundingClientRect(), p = (innerHeight * .86 - r.top) / (r.height + innerHeight * .3); if (p > -.3 && p < 1.6) ws.forEach((s, i) => s.style.setProperty('--o', .2 + .8 * clamp(p * (ws.length + 4) - i)));
}
addEventListener('scroll', scroll, { passive: true }); scroll();
