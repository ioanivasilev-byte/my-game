// Връзка с базата. js/config.js се прави при качването (tools/build.mjs); без него сайтът работи както преди, само в този браузър.
let c = null; try { c = (await import('./config.js')).default; } catch { /* копие без база */ }
export const online = !!c, site = c?.site || '';
export async function call(fn, args) {
  const r = await fetch(`${c.url}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: c.key, 'content-type': 'application/json' }, body: JSON.stringify(args) });
  const t = await r.text(); if (!r.ok) throw Object.assign(new Error(t), { status: r.status }); return t ? JSON.parse(t) : null;
}
