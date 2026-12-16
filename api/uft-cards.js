import { randomInt } from 'node:crypto';
import { hasDb, hashToken, sb, rpc } from './_uft.js';

// Raridades: chance base (em 1000) e força do golpe que a carta solta na luta
const RAR = [
  { id: 'comum', w: 600, power: 10 },
  { id: 'rara', w: 250, power: 25 },
  { id: 'epica', w: 100, power: 60 },
  { id: 'lendaria', w: 40, power: 150 },
  { id: 'ultra', w: 10, power: 300 },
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
const ownedSel = 'id,rarity,power,serial,last_used,created_at,def:uft_card_defs(id,ig,name,photo,theme,label,won,side,battle_id)';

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
      if (!b || b.status !== 'live' || new Date(b.ends_at) > new Date()) return res.status(409).json({ error: 'O pacote abre quando a luta acabar.' });
      // já abriu? devolve as mesmas cartas
      const [mine] = await sb(`uft_packs?battle_id=eq.${bid}&token_hash=eq.${hash}&select=id`);
      if (mine) return res.json({ cards: await sb(`uft_owned?pack_id=eq.${mine.id}&select=${ownedSel}&order=id`), again: true });
      const taps = await sb(`uft_taps?battle_id=eq.${bid}&sid=eq.${encodeURIComponent(sid)}&select=n,side&limit=2000`);
      if (!taps.length) return res.status(403).json({ error: 'Só quem bateu na luta ganha pacote. Entra na próxima!' });
      let pack;
      try { [pack] = await sb('uft_packs', { method: 'POST', body: JSON.stringify([{ token_hash: hash, battle_id: bid, sid }]) }); }
      catch { return res.status(409).json({ error: 'O pacote dessa luta já foi aberto.' }); }
      // cartas dos dois lutadores (cria se ainda não existem)
      const [sc] = await sb(`uft_score?battle_id=eq.${bid}&select=a,b`);
      const win = sc ? (sc.a > sc.b ? 'a' : sc.b > sc.a ? 'b' : null) : null;
      const defsIn = ['a', 'b'].map(s => ({ battle_id: bid, side: s, ig: b[s + '_ig'], name: b[s + '_name'], photo: b[s + '_photo'], theme: b.theme, label: b[s + '_label'], won: win === s }));
      const defs = await sb('uft_card_defs?on_conflict=battle_id,side', { method: 'POST', headers: { Prefer: 'return=representation,resolution=merge-duplicates' }, body: JSON.stringify(defsIn) });
      const bySide = Object.fromEntries(defs.map(d => [d.side, d]));
      const tot = { a: 0, b: 0 }; for (const t of taps) tot[t.side] += t.n;
      const fav = tot.a >= tot.b ? 'a' : 'b', other = fav === 'a' ? 'b' : 'a';
      const luck = Math.min(1, (tot.a + tot.b) / 150) * .6 + (fav === win ? .4 : 0);
      const pool = await sb('uft_card_defs?select=id,won&order=id.desc&limit=500');
      const extra = pool[randomInt(0, pool.length)];
      const picks = [[bySide[fav], luck], [bySide[other], luck * .5], [extra, luck * .3]];
      const rows = [];
      for (const [d, lk] of picks) {
        const r = roll(lk, !!d.won);
        const cnt = await sb(`uft_owned?def_id=eq.${d.id}&select=id`, { headers: { Prefer: 'count=exact' } }).then(x => x.length).catch(() => 0);
        rows.push({ token_hash: hash, def_id: d.id, pack_id: pack.id, rarity: r.id, power: r.power, serial: cnt + rows.filter(x => x.def_id === d.id).length + 1 });
      }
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
