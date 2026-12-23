// Сайтът е заключен, докато фирмите разрешат снимките си. Линк с ?k=код го отваря и телефонът го помни.
export const config = { matcher: '/((?!pokana.html).*)' };
export default function middleware(req) {
  const u = new URL(req.url), key = process.env.SITE_KEY, k = u.searchParams.get('k')?.trim();
  if (key && k === key) { u.searchParams.delete('k'); return new Response(null, { status: 302, headers: { location: u.pathname + u.search, 'cache-control': 'no-store', 'set-cookie': `gd=${key}; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax` } }); }
  if (key && (req.headers.get('cookie') || '').split(/;\s*/).includes('gd=' + key)) return;
  return new Response(`<!DOCTYPE html><html lang="bg"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Golden Day</title><style>body{margin:0;min-height:100vh;display:grid;place-content:center;text-align:center;background:#0b1124;color:#fff;font:17px/1.5 system-ui;padding:20px}h1{font:300 52px Georgia,serif;margin:0 0 8px}input,button{height:52px;font-size:17px;border:0;border-radius:2px;padding:0 16px;margin:4px}button{background:#f3dfd3;color:#0b1124;font-weight:600}</style><h1>Golden Day</h1><p>${k ? 'Кодът не е верен. Опитайте пак.' : 'Сайтът още се подготвя. Въведете кода, за да влезете.'}</p><form><input name="k" aria-label="Код" autocapitalize="none" autocomplete="off" required> <button>Влез</button></form></html>`, { status: 401, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}
