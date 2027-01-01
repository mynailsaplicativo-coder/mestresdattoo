// CINE TATTOO · filme guardado no próprio site. Os pedaços ficam em /cine/filme/<n>/ criptografados (AES-128).
// O repositório é público: a chave de cada filme mora em src/cineFilmes.js embrulhada, e só este servidor desembrulha,
// com um segredo derivado da SUPABASE_SERVICE_ROLE_KEY. Se essa chave do Supabase for trocada, tem que embrulhar
// de novo: node scripts/cine-embrulha.mjs (usa as chaves guardadas no PC do Yuri, pasta .cine-tattoo).
import { createDecipheriv, createHmac, createPrivateKey, createPublicKey, diffieHellman, timingSafeEqual } from 'node:crypto';
import FILMES from '../src/cineFilmes.js';

const HORAS = 6;
const deriva = (uso) => createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY).update(`cine-tattoo:${uso}`).digest();
const privada = () => createPrivateKey({ key: Buffer.concat([Buffer.from('302e020100300506032b656e04220420', 'hex'), deriva('cofre')]), format: 'der', type: 'pkcs8' });
export const publica = () => createPublicKey(privada()).export({ format: 'der', type: 'spki' }).toString('base64');

function chaveDo(f) {
  const { de, iv, tag, ch } = FILMES[f].cofre, b = (x) => Buffer.from(x, 'base64');
  const k = createHmac('sha256', diffieHellman({ privateKey: privada(), publicKey: createPublicKey({ key: b(de), format: 'der', type: 'spki' }) })).update(`filme:${f}`).digest();
  const d = createDecipheriv('aes-256-gcm', k, b(iv)); d.setAuthTag(b(tag));
  return Buffer.concat([d.update(b(ch)), d.final()]);
}
// Só vende e só abre se a chave desembrulha de verdade
export const passa = (f) => { try { return chaveDo(f).length === 16; } catch { return false; } };

const assina = (t) => createHmac('sha256', deriva('passe')).update(t).digest('hex');
export const passe = (f) => { const t = `${f}.${Math.floor(Date.now() / 1000) + HORAS * 3600}`; return `${t}.${assina(t)}`; };
function confere(p) {
  const m = /^(\d+)\.(\d+)\.([0-9a-f]{64})$/.exec(String(p || ''));
  if (!m || !FILMES[m[1]] || Number(m[2]) < Date.now() / 1000) return null;
  return timingSafeEqual(Buffer.from(m[3]), Buffer.from(assina(`${m[1]}.${m[2]}`))) ? m[1] : null;
}

// GET ?rolo=<passe>: lista dos pedaços. GET ?chave=<passe>: a chave que abre eles.
export function projeta(q, res) {
  const f = confere(q.rolo || q.chave);
  if (!f) return res.status(403).json({ error: 'Essa sessão venceu. Abre o filme de novo.' });
  if (q.chave) { res.setHeader('Content-Type', 'application/octet-stream'); return res.end(chaveDo(f)); }
  const s = FILMES[f].pedacos;
  res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
  return res.end(['#EXTM3U', '#EXT-X-VERSION:3', `#EXT-X-TARGETDURATION:${Math.ceil(Math.max(...s))}`, '#EXT-X-MEDIA-SEQUENCE:0', '#EXT-X-PLAYLIST-TYPE:VOD', `#EXT-X-KEY:METHOD=AES-128,URI="/api/cine-ingresso?chave=${q.rolo}",IV=0x${"0".repeat(32)}`,
    ...s.flatMap((d, i) => [`#EXTINF:${d.toFixed(6)},`, `/cine/filme/${f}/${String(i).padStart(4, '0')}.ts`]), '#EXT-X-ENDLIST', ''].join('\n'));
}
