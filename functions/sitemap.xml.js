import { PROJECT, KEY } from './_lib/shared.js';
// /sitemap.xml — tells Google and Bing about the home page and every product page, kept up to date automatically.
export async function onRequest({ request }) {
  const { origin } = new URL(request.url);
  let urls = [`<url><loc>${origin}/</loc><changefreq>daily</changefreq><priority>1.0</priority></url>`];
  try {
    const r = await fetch(`https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/products?pageSize=300&mask.fieldPaths=name&key=${KEY}`, { cf: { cacheTtl: 300 } });
    const docs = r.ok ? ((await r.json()).documents || []) : [];
    for (const d of docs) {
      const id = d.name.split('/').pop();
      urls.push(`<url><loc>${origin}/p/${encodeURIComponent(id)}</loc><lastmod>${(d.updateTime || '').slice(0, 10)}</lastmod><changefreq>weekly</changefreq><priority>0.8</priority></url>`);
    }
  } catch {}
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`,
    { headers: { 'content-type': 'application/xml;charset=utf-8', 'cache-control': 'public, max-age=600' } });
}
