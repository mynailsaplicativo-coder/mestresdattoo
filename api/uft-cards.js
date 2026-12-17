import { randomInt } from 'node:crypto';
import { hasDb, hashToken, sb, rpc } from './_uft.js';
import { BY_RARITY, POWER } from '../src/uftDeck.js';

// Raridades: chance base (em 1000) e força do golpe que a carta solta na luta
// Cartas caras saem bem menos: ultra 0,5% · lendária 3% · épica 8,5%
const RAR = [
  { id: 'comum', w: 640, power: 10 },
  { id: 'rara', w: 240, power: 25 },
  { id: 'epica', w: 85, power: 60 },
  { id: 'lendaria', w: 30, power: 150 },
  { id: 'ultra', w: 5, power: 300 },
];
const roll = (luck = 0, bump = false) => {
  // sorte (0 a 1) tira peso da comum e espalha nas raras
  const ws = RAR.map((r, i) => (i === 0 ? r.w * (1 - .45 * luck) : r.w * (1 + luck * (i * .5))));
  const tot = ws.reduce((a, b) => a + b, 0);
  let x = randomInt(0, 1e6) / 1e6 * tot, i = 0;
  for (; i < ws.length - 1; i++) { if (x < ws[i]) break; x -= ws[i]; }
  if (bump && i < RAR.length - 1 && randomInt(0, 100) < 30) i++;
  return RAR[i];
};
const ownedSel = 'id,card_key,rarity,power,serial,last_used,created_at';
const pickKey = (r) => { const k = BY_RARITY[r]; return k[randomInt(0, k.length)]; };

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET' && req.query.ping) return res.json({ on: hasDb() });
    if (!hasDb()) return res.status(503).json({ error: 'Cards ainda não ativados.' });
    const body = req.method === 'POST' ? (typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {})) : req.query;
    const hash = hashToken(body.wallet);
    if (!hash) return res.status(400).json({ error: 'Coleção inválida.' });

    if (req.method === 'GET') {
      if (body.pack) {
        const [p] = await sb(`uft_packs?battle_id=eq.${encodeURIComponent(body.pack)}&token_hash=eq.${hash}&select=id`);
        return res.json({ opened: !!p });
      }
      const cards = await sb(`uft_owned?token_hash=eq.${hash}&select=${ownedSel}&order=created_at.desc&limit=500`);
      return res.json({ cards });
    }

    if (body.action === 'open') {
      const bid = String(body.battle_id || ''), sid = String(body.sid || '').slice(0, 20);
      if (!/^[0-9a-f-]{36}$/i.test(bid) || !sid) return res.status(400).json({ error: 'Pedido inválido.' });
      const [b] = await sb(`uft_battles?id=eq.${bid}&select=*`);
      if (!b) return res.status(404).json({ error: 'Essa luta não existe.' });
      if (!b.ends_at || new Date(b.ends_at) > new Date()) return res.status(409).json({ error: 'O pacote abre quando a luta acabar.' });
      // já abriu? devolve as mesmas cartas
      const [mine] = await sb(`uft_packs?battle_id=eq.${bid}&token_hash=eq.${hash}&select=id`);
      if (mine) return res.json({ cards: await sb(`uft_owned?pack_id=eq.${mine.id}&select=${ownedSel}&order=id`), again: true });
      const taps = await sb(`uft_taps?battle_id=eq.${bid}&sid=eq.${encodeURIComponent(sid)}&select=n,side&limit=2000`);
      if (!taps.length) return res.status(403).json({ error: 'Só quem bateu na luta ganha pacote. Entra na próxima!' });
      let pack;
      try { [pack] = await sb('uft_packs', { method: 'POST', body: JSON.stringify([{ token_hash: hash, battle_id: bid, sid }]) }); }
      catch { return res.status(409).json({ error: 'O pacote dessa luta já foi aberto.' }); }
      const [sc] = await sb(`uft_score?battle_id=eq.${bid}&select=a,b`);
      const win = sc ? (sc.a > sc.b ? 'a' : sc.b > sc.a ? 'b' : null) : null;
      const tot = { a: 0, b: 0 }; for (const t of taps) tot[t.side] += t.n;
      const fav = tot.a >= tot.b ? 'a' : 'b';
      // sorte: quanto mais bateu e se apoiou quem venceu, mais chance de Arcano Maior
      const luck = Math.min(1, (tot.a + tot.b) / 150) * .6 + (fav === win ? .4 : 0);
      const rows = [luck, luck * .6, luck * .3, luck * .18, luck * .08].map((lk, i) => {
        const r = roll(lk, i === 0 && fav === win);
        const key = pickKey(r.id);
        return { token_hash: hash, card_key: key, pack_id: pack.id, rarity: r.id, power: POWER[r.id], serial: randomInt(1, 10000) };
      });
      await sb('uft_owned', { method: 'POST', body: JSON.stringify(rows) });
      return res.json({ cards: await sb(`uft_owned?pack_id=eq.${pack.id}&select=${ownedSel}&order=id`) });
    }

    if (body.action === 'use') {
      if (!['a', 'b'].includes(body.side) || !/^[0-9a-f-]{36}$/i.test(body.battle_id || '') || !Number(body.owned_id)) return res.status(400).json({ error: 'Pedido inválido.' });
      try {
        const power = await rpc('uft_use_card', { p_hash: hash, p_owned: Number(body.owned_id), p_battle: body.battle_id, p_side: body.side, p_voter: String(body.voter || 'Anônimo'), p_sid: String(body.sid || '') });
        return res.json({ power });
      } catch (e) {
        if (/carta_usada/.test(e.message)) return res.status(409).json({ error: 'Essa carta já foi usada hoje. Volta amanhã!' });
        if (/luta_fechada/.test(e.message)) return res.status(409).json({ error: 'A luta já acabou.' });
        throw e;
      }
    }
    return res.status(400).json({ error: 'Ação inválida.' });
  } catch (e) {
    return res.status(500).json({ error: 'Não deu certo agora. Tenta de novo.', detail: String(e.message || e).slice(0, 200) });
  }
}
