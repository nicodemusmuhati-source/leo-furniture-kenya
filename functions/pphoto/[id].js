import { PROJECT, KEY } from '../_lib/shared.js';
// /pphoto/<photoId>.jpg — serves one of a product's extra photos (stored in Firestore) as a normal image file.
// Used by the admin "Leo backdrop" button, so Cloudflare can cut the furniture out of the photo.
export async function onRequest({ params }) {
  const id = String(params.id || '').replace(/\.(jpe?g|png|webp)$/i, '');
  if (!/^[A-Za-z0-9_-]{1,60}$/.test(id)) return new Response('Not found', { status: 404 });
  const r = await fetch(`https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/photos/${id}?key=${KEY}`);
  if (!r.ok) return new Response('Not found', { status: 404 });
  const img = (await r.json()).fields?.img?.stringValue || '';
  const m = img.match(/^data:(image\/[a-z+.-]+)[^,]*;base64,(.+)$/i);
  if (!m) return new Response('Not found', { status: 404 });
  const bin = atob(m[2]); const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Response(bytes, { headers: { 'content-type': m[1], 'cache-control': 'public, max-age=300' } });
}
