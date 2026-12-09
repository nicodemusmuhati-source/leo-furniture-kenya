// 1) Send visitors from old addresses to the main one, keeping the page they asked for.
//    Only the exact old hosts are redirected; Cloudflare preview links keep working.
// 2) Put the current product list (names, categories, prices; no photos) straight into the home page,
//    so the Showroom shows the real products at once, before the Firebase code has even loaded.
//    Photos then load as normal image files from /pimg/<id>.jpg.
import { PROJECT, KEY } from './_lib/shared.js';
const MAIN = 'leofurniture.co.ke';
const OLD = new Set(['leo-furniture-kenya.pages.dev', 'www.leofurniture.co.ke']);
const FIELDS = ['name', 'name_sw', 'cat', 'desc', 'desc_sw', 'size', 'kes', 'order', 'pics', 'updatedAt'];

async function productList(ctx) {
  const key = new Request('https://cache.leofurniture.internal/products-v1');
  const cache = caches.default;
  const hit = await cache.match(key);
  if (hit) return hit.text();
  const mask = FIELDS.map(f => 'mask.fieldPaths=' + f).join('&');
  const r = await fetch(`https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/products?pageSize=200&orderBy=order&${mask}&key=${KEY}`);
  if (!r.ok) return '[]';
  const docs = (await r.json()).documents || [];
  const val = x => x == null ? undefined : x.stringValue ?? (x.integerValue != null ? Number(x.integerValue) : x.doubleValue ?? x.timestampValue ?? x.booleanValue);
  const list = docs.map(d => {
    const f = d.fields || {}, o = { id: d.name.split('/').pop() };
    for (const k of FIELDS) { const v = val(f[k]); if (v !== undefined) o[k] = v; }
    o.v = Date.parse(o.updatedAt || d.updateTime) || 0; delete o.updatedAt;
    return o;
  });
  const body = JSON.stringify(list).replace(/</g, '\\u003c');
  ctx.waitUntil(cache.put(key, new Response(body, { headers: { 'cache-control': 'public, max-age=60' } })));
  return body;
}

export async function onRequest(ctx) {
  const { request, next } = ctx;
  const url = new URL(request.url);
  if (OLD.has(url.hostname)) {
    url.hostname = MAIN; url.protocol = 'https:'; url.port = '';
    return Response.redirect(url.toString(), 301);
  }
  const res = await next();
  if (request.method !== 'GET' || !(res.headers.get('content-type') || '').includes('text/html') || !(url.pathname === '/' || url.pathname === '/index.html')) return res;
  let data = '[]';
  try { data = await Promise.race([productList(ctx), new Promise(ok => setTimeout(() => ok('[]'), 1500))]); } catch { data = '[]'; }
  let first = [];
  try { first = JSON.parse(data).slice(0, 4); } catch {}
  return new HTMLRewriter().on('head', {
    element(el) {
      el.append(`<script>window.__P=${data}</script>` + first.map(p => `<link rel="preload" as="image" href="/pimg/${encodeURIComponent(p.id)}.jpg?v=${p.v}">`).join(''), { html: true });
    }
  }).transform(res);
}
