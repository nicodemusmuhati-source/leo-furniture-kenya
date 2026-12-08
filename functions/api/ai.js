// Backup AI for the Leo Furniture admin page, run on Cloudflare Workers AI (free daily allowance).
// Used only when Google's free Gemini allowance is used up or busy.
// Needs a Workers AI binding named "AI" on this Pages project (Settings > Bindings).
// Only signed-in shop editors may use it: the admin's Google account, or an active PIN editor.
import { PROJECT } from '../_lib/shared.js';

const OWNER = 'nicodemusmuhati@gmail.com';
const MODELS = [
  '@cf/meta/llama-4-scout-17b-16e-instruct',
  '@cf/mistralai/mistral-small-3.1-24b-instruct',
  '@cf/meta/llama-3.2-11b-vision-instruct',
];
const JWKS = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
let keys = null, keysAt = 0;

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const b64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));

async function verify(token) {
  const [h, p, sig] = String(token || '').split('.');
  if (!sig) return null;
  const head = JSON.parse(new TextDecoder().decode(b64u(h))), body = JSON.parse(new TextDecoder().decode(b64u(p)));
  if (head.alg !== 'RS256') return null;
  if (!keys || Date.now() - keysAt > 3600e3) { keys = (await (await fetch(JWKS)).json()).keys; keysAt = Date.now(); }
  const jwk = keys.find(k => k.kid === head.kid);
  if (!jwk) return null;
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64u(sig), new TextEncoder().encode(h + '.' + p));
  const now = Date.now() / 1000;
  if (!ok || body.aud !== PROJECT || body.iss !== 'https://securetoken.google.com/' + PROJECT || body.exp < now || !body.sub) return null;
  return body;
}

async function isEditor(u, token) {
  const via = u.firebase && u.firebase.sign_in_provider;
  if (via === 'google.com') return u.email === OWNER && u.email_verified === true;
  if (via !== 'password') return false;
  const r = await fetch(`https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/editors/${encodeURIComponent(u.sub)}`, { headers: { authorization: 'Bearer ' + token } });
  if (!r.ok) return false;
  const f = (await r.json()).fields || {};
  return f.active && f.active.booleanValue === true;
}

const clean = t => String(t || '').replace(/^```(json)?|```$/g, '').trim();

async function runModel(ai, model, prompt, image, maxTokens) {
  const content = [{ type: 'text', text: prompt }];
  if (image) content.push({ type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + image } });
  const call = input => ai.run(model, input);
  let r;
  try {
    r = await call({ messages: [{ role: 'user', content: image ? content : prompt }], max_tokens: maxTokens, temperature: 0.3 });
  } catch (e) {
    const m = String(e && e.message || e);
    if (/agree/i.test(m)) { await call({ prompt: 'agree' }); r = await call({ messages: [{ role: 'user', content: image ? content : prompt }], max_tokens: maxTokens, temperature: 0.3 }); }
    else if (image) r = await call({ messages: [{ role: 'user', content: prompt }], image: [...b64u(image)], max_tokens: maxTokens, temperature: 0.3 });
    else throw e;
  }
  const out = typeof r === 'string' ? r : r && (r.response ?? r.result?.response ?? r.choices?.[0]?.message?.content);
  return typeof out === 'string' ? out : JSON.stringify(out);
}

export async function onRequestPost({ request, env }) {
  if (!env.AI) return json({ error: 'not-set-up' }, 503);
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  let u = null;
  try { u = await verify(token); } catch { u = null; }
  if (!u || !(await isEditor(u, token).catch(() => false))) return json({ error: 'not-allowed' }, 403);

  let q;
  try { q = await request.json(); } catch { return json({ error: 'bad-request' }, 400); }
  const prompt = String(q.prompt || '').slice(0, 6000), image = q.image ? String(q.image) : '';
  if (!prompt || image.length > 2_500_000) return json({ error: 'bad-request' }, 400);
  const maxTokens = Math.min(1024, Math.max(64, Number(q.maxTokens) || 700));

  let last = '';
  for (const model of MODELS) {
    try {
      const text = clean(await runModel(env.AI, model, prompt, image, maxTokens));
      if (q.json) {
        const m = text.match(/\{[\s\S]*\}/);
        if (!m) throw new Error('no JSON in reply');
        return json({ model, data: JSON.parse(m[0]) });
      }
      return json({ model, text });
    } catch (e) { last = String(e && e.message || e).slice(0, 200); }
  }
  const quota = /neuron|daily|limit|429|exhaust/i.test(last);
  return json({ error: quota ? 'quota' : 'failed', detail: last }, quota ? 429 : 502);
}
