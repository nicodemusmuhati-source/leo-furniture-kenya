import { getProduct } from '../_lib/shared.js';
// /pimg/<productId>.jpg — serves a product photo (stored in Firestore) as a normal image file,
// for link previews and for the Showroom's first, fast view. With ?v=<version> it is cached at the edge.
export async function onRequest({ request, params, waitUntil }) {
  const url = new URL(request.url), versioned = url.searchParams.has('v');
  const cache = caches.default;
  if (versioned) { const hit = await cache.match(request); if (hit) return hit; }
  const id = String(params.id || '').replace(/\.(jpe?g|png|webp)$/i, '');
  const p = await getProduct(id, versioned);
  const m = p?.img?.match(/^data:(image\/[a-z+.-]+)[^,]*;base64,(.+)$/i);
  if (!m) return new Response('Not found', { status: 404 });
  const bin = atob(m[2]); const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const res = new Response(bytes, { headers: { 'content-type': m[1], 'cache-control': versioned ? 'public, max-age=31536000, immutable' : 'public, max-age=600' } });
  if (versioned) waitUntil(cache.put(request, res.clone()));
  return res;
}
