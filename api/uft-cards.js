import { randomInt } from 'node:crypto';
import { hasDb, hashToken, sb, rpc, rewardRefs, refCodeOk, REF_RULES } from './_uft.js';
import { BY_RARITY, LEGENDS_BY_RARITY, LEGEND_CHANCE, POWER } from '../src/uftDeck.js';
import { XP_PER_USE } from '../src/uftRules.js';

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
// select=* é de propósito: funciona antes e depois da migração de XP.
// O token_hash nunca volta pro navegador.
const clean = (rows) => (rows || []).map(({ token_hash, ...r }) => r);
const owned = async (query) => clean(await sb(`uft_owned?${query}&select=*`));
const pickKey = (r) => { const L = LEGENDS_BY_RARITY[r]; const k = L?.length && randomInt(0, 100) < (LEGEND_CHANCE[r] || 0) ? L : BY_RARITY[r]; return k[randomInt(0, k.length)]; };
const newCode = () => Array.from({ length: 8 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[randomInt(0, 31)]).join('');
async function myCode(hash) {
  const [c] = await sb(`uft_ref_codes?token_hash=eq.${hash}&select=code`);
  if (c) return c.code;
  for (let i = 0; i < 4; i++) {
    try { const [n] = await sb('uft_ref_codes', { method: 'POST', body: JSON.stringify([{ code: newCode(), token_hash: hash }]) }); if (n) return n.code; }
    catch { const [again] = await sb(`uft_ref_codes?token_hash=eq.${hash}&select=code`); if (again) return again.code; }
  }
  throw new Error('Não deu pra criar teu link agora.');
}
const missingFn = (e) => /PGRST202|Could not find the function|function .* does not exist|schema cache/i.test(String(e?.message || e));

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET' && req.query.ping) return res.json({ on: hasDb() });
    if (!hasDb()) return res.status(503).json({ error: 'Cards ainda não ativados.' });
    const body = req.method === 'POST' ? (typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {})) : req.query;
    // placar de quem mais convidou (público, sem dado pessoal)
    if (req.method === 'GET' && body.reftop) {
      try {
        const rows = await sb('uft_ref_top?select=inviter_hash,artists,fans,nick&limit=200');
        const top = (rows || []).map(r => ({ name: r.nick || 'Torcedor ' + r.inviter_hash.slice(0, 4).toUpperCase(), artists: Number(r.artists), fans: Number(r.fans), pts: Number(r.artists) * 5 + Number(r.fans) }))
          .sort((a, b) => b.pts - a.pts).slice(0, 10);
        return res.json({ top, rules: REF_RULES });
      } catch { return res.json({ top: [], rules: REF_RULES }); }
    }
    const hash = hashToken(body.wallet);
    if (!hash) return res.status(400).json({ error: 'Coleção inválida.' });

    if (req.method === 'GET') {
      if (body.pack) {
        const [p] = await sb(`uft_packs?battle_id=eq.${encodeURIComponent(body.pack)}&token_hash=eq.${hash}&select=id`);
        return res.json({ opened: !!p });
      }
      if (body.ref) {
        const code = await myCode(hash);
        const st = await rewardRefs(hash).catch(() => ({ artist: 0, fan: 0, rewards: [] }));
        const got = await sb(`uft_ref_rewards?inviter_hash=eq.${hash}&select=kind`).catch(() => []);
        return res.json({ code, artists: st.artist, fans: st.fan, cards_won: (got || []).length, new_rewards: st.rewards, rules: REF_RULES });
      }
      if (body.uses) {
        try {
          const rows = await sb(`uft_card_uses?battle_id=eq.${encodeURIComponent(body.uses)}&select=battle_id,side,round,skill,skill_ms,created_at,sid&order=created_at`);
          return res.json({ uses: rows || [] });
        } catch { return res.json({ uses: [] }); }
      }
      return res.json({ cards: await owned(`token_hash=eq.${hash}&order=created_at.desc&limit=500`) });
    }

    // ---------------- ABRIR PACOTE (agora vem 1 carta) ----------------
    if (body.action === 'open') {
      const bid = String(body.battle_id || ''), sid = String(body.sid || '').slice(0, 20);
      if (!/^[0-9a-f-]{36}$/i.test(bid) || !sid) return res.status(400).json({ error: 'Pedido inválido.' });
      const [b] = await sb(`uft_battles?id=eq.${bid}&select=*`);
      if (!b) return res.status(404).json({ error: 'Essa luta não existe.' });
      if (!b.ends_at || new Date(b.ends_at) > new Date()) return res.status(409).json({ error: 'O pacote abre quando a luta acabar.' });
      // já abriu? devolve a mesma carta
      const [mine] = await sb(`uft_packs?battle_id=eq.${bid}&token_hash=eq.${hash}&select=id`);
      if (mine) return res.json({ cards: await owned(`pack_id=eq.${mine.id}&order=id`), again: true });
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
      const r = roll(luck, fav === win);
      const key = pickKey(r.id);
      await sb('uft_owned', {
        method: 'POST',
        body: JSON.stringify([{ token_hash: hash, card_key: key, pack_id: pack.id, rarity: r.id, power: POWER[r.id], serial: randomInt(1, 10000) }]),
      });
      // torcida do vencedor: carta bônus
      if (win && fav === win) {
        const r2 = roll(luck * .5);
        await sb('uft_owned', { method: 'POST', body: JSON.stringify([{ token_hash: hash, card_key: pickKey(r2.id), pack_id: pack.id, rarity: r2.id, power: POWER[r2.id], serial: randomInt(1, 10000) }]) });
      }
      // veio pelo link de alguém? conta 1 torcedor convidado (só no 1º pacote dessa pessoa)
      if (refCodeOk(body.ref)) {
        try {
          const [c] = await sb(`uft_ref_codes?code=eq.${body.ref}&select=token_hash`);
          if (c && c.token_hash !== hash) {
            await sb('uft_referrals', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify([{ invitee_hash: hash, inviter_hash: c.token_hash, kind: 'fan' }]) });
            await rewardRefs(c.token_hash);
          }
        } catch { /* convite é bônus, não trava o pacote */ }
      }
      return res.json({ cards: await owned(`pack_id=eq.${pack.id}&order=id`), bonus: !!(win && fav === win) });
    }

    // ---------------- GUARDAR NA COLEÇÃO (não usa mais, pode vender e trocar) ----------------
    if (body.action === 'keep') {
      const ids = [...new Set((body.owned_ids || []).map(Number).filter(Boolean))].slice(0, 50);
      if (!ids.length) return res.status(400).json({ error: 'Pedido inválido.' });
      const n = await rpc('uft_card_keep', { p_hash: hash, p_ids: ids });
      return res.json({ kept: n });
    }

    // ---------------- USAR CARTA NO ROUND ----------------
    if (body.action === 'use') {
      if (!['a', 'b'].includes(body.side) || !/^[0-9a-f-]{36}$/i.test(body.battle_id || '') || !Number(body.owned_id)) return res.status(400).json({ error: 'Pedido inválido.' });
      const args = {
        p_hash: hash, p_owned: Number(body.owned_id), p_battle: body.battle_id, p_side: body.side,
        p_voter: String(body.voter || 'Anônimo').slice(0, 40), p_sid: String(body.sid || '').slice(0, 40),
      };
      try {
        const out = await rpc('uft_cast_once', args);
        return res.json(out || { power: 0 });
      } catch (e) {
        const msg = String(e.message || '');
        if (/carta_usada|duplicate key/i.test(msg)) return res.status(409).json({ error: 'Essa carta já foi jogada neste round. Espera o próximo round!' });
        if (/luta_fechada|fora_do_round/.test(msg)) return res.status(409).json({ error: 'A luta já acabou ou o round virou. Tenta na próxima.' });
        if (/carta_gasta/.test(msg)) return res.status(409).json({ error: 'Essa carta já foi usada. Ela fica no álbum como obtida.' });
        if (/carta_guardada/.test(msg)) return res.status(409).json({ error: 'Essa carta está guardada na coleção: dá pra vender ou trocar, mas não usar.' });
        if (/carta_invalida/.test(msg)) return res.status(404).json({ error: 'Essa carta não está na tua coleção.' });
        if (!missingFn(e)) throw e;
        // fallback: banco ainda sem a migração nova. Mantém a carta funcionando como antes (1x por dia).
        const power = await rpc('uft_use_card', args);
        try {
          const [o] = await sb(`uft_owned?id=eq.${Number(body.owned_id)}&token_hash=eq.${hash}&select=*`);
          if (o && o.xp != null) {
            const xp = Number(o.xp) + XP_PER_USE;
            await sb(`uft_owned?id=eq.${Number(body.owned_id)}`, { method: 'PATCH', body: JSON.stringify({ xp }) });
          }
        } catch { /* coluna xp ainda não existe */ }
        return res.json({ power, fallback: true });
      }
    }
    return res.status(400).json({ error: 'Ação inválida.' });
  } catch (e) {
    return res.status(500).json({ error: 'Não deu certo agora. Tenta de novo.', detail: String(e.message || e).slice(0, 200) });
  }
}
