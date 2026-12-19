// Confere quem está logado no site (sessão do Clerk) sem precisar da chave secreta:
// valida a assinatura do token com as chaves públicas do Clerk.
import { createPublicKey, verify } from 'crypto';

const ISS = (process.env.CLERK_ISSUER || 'https://clerk.mestresdatattoo.com').replace(/\/$/, '');
let cache = { at: 0, keys: [] };
async function keys(force) {
  if (force || !cache.keys.length || Date.now() - cache.at > 3600e3) {
    const r = await fetch(ISS + '/.well-known/jwks.json');
    const j = await r.json();
    cache = { at: Date.now(), keys: j.keys || [] };
  }
  return cache.keys;
}
const b64u = (s) => Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64');

export async function clerkUser(req) {
  try {
    const h = String(req.headers.authorization || '');
    const t = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
    const [h64, p64, s64] = t.split('.');
    if (!h64 || !p64 || !s64) return null;
    const head = JSON.parse(b64u(h64).toString());
    const pay = JSON.parse(b64u(p64).toString());
    if (head.alg !== 'RS256') return null;
    let k = (await keys()).find(x => x.kid === head.kid);
    if (!k) k = (await keys(true)).find(x => x.kid === head.kid);
    if (!k) return null;
    const ok = verify('RSA-SHA256', Buffer.from(h64 + '.' + p64), createPublicKey({ key: k, format: 'jwk' }), b64u(s64));
    const now = Date.now() / 1000;
    if (!ok || pay.iss !== ISS || !pay.sub) return null;
    if (pay.exp && pay.exp < now - 10) return null;
    if (pay.nbf && pay.nbf > now + 10) return null;
    return { id: pay.sub };
  } catch { return null; }
}
