import { getProduct, page, esc, STARTERS, BOARD, CATS } from '../_lib/shared.js';
// /p/<productId> — the page for one product: shown to Google and other search engines as a full product page,
// used for link previews on WhatsApp/Facebook, and then opens the product on the site for people.
export async function onRequest({ params, request }) {
  const id = String(params.id || '');
  const { origin } = new URL(request.url);
  const p = (await getProduct(id)) || STARTERS[id] || null;
  if (!p) return Response.redirect(origin + '/', 302);
  const name = p.name || 'Leo Furniture';
  const cat = CATS[p.cat] || 'Furniture';
  const kes = p.kes ? ` · KES ${Number(p.kes).toLocaleString('en-KE')}` : '';
  let image = origin + BOARD;
  if (p.img?.startsWith('/')) image = origin + p.img;
  else if (p.img?.startsWith('data:image/')) image = `${origin}/pimg/${encodeURIComponent(id)}.jpg`;
  const desc = (p.desc || 'Real Craft. Real Quality. Real Kenyan. Handmade wooden furniture, delivered across Kenya.').slice(0, 300);
  const url = `${origin}/p/${encodeURIComponent(id)}`, go = `/#p=${encodeURIComponent(id)}`;
  const ld = {
    '@context': 'https://schema.org', '@type': 'Product', name, image: [image], description: desc, category: cat,
    brand: { '@type': 'Brand', name: 'Leo Furniture' }, url,
    ...(p.kes ? { offers: { '@type': 'Offer', price: Number(p.kes), priceCurrency: 'KES', availability: 'https://schema.org/InStock', itemCondition: 'https://schema.org/NewCondition', url, seller: { '@type': 'Organization', name: 'Leo Furniture' } } } : {})
  };
  const body = `<nav><a href="/">Leo Furniture</a> › <a href="/#shop">${esc(cat)}</a></nav>
<h1>${esc(name)}</h1>
<img src="${esc(image)}" alt="${esc(name)}" style="width:100%;max-width:640px;border-radius:12px">
<p><b>${esc(cat)}</b> · ${p.kes ? `KES ${Number(p.kes).toLocaleString('en-KE')}` : 'Ask for price'}${p.size ? ` · Size: ${esc(p.size)}` : ''}</p>
<p>${esc(p.desc || '')}</p>
<p>Handmade from solid wood by Vincent and the Leo Furniture workshop. Made to your size and colour. Delivery across Kenya. Pay with M-Pesa.</p>
<p>Call or WhatsApp Vincent: <a href="tel:+254729754199">0729 754 199</a> · <a href="https://wa.me/254729754199">WhatsApp</a></p>
<p><a href="${esc(go)}">See ${esc(name)} and more furniture on www.leofurniture.co.ke</a></p>`;
  return page({ origin, url, title: `${name}${kes} | ${cat} | Leo Furniture Kenya`, desc, image, alt: name, go, request, body, ld });
}
