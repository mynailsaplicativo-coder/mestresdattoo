// UFT · TEMPORADA 1 — inscrição GRÁTIS com a conta do site (nome, @ e foto do cadastro).
// Sem prêmio em dinheiro: o pódio leva cinturão, cartas exclusivas e destaque no portal.
// (O fluxo antigo de PIX continua aqui só pra conferir inscrições pagas que já existam.)
import { randomBytes } from 'crypto';
import { configured, hasDb, hashToken, sb, rpc, seasonStats, seasonEntry, creditSeason, rewardRefs } from './_uft.js';
import { clerkUser } from './_clerk.js';
import { SEASON_FALLBACK, resultOf } from '../src/uftRules.js';

// Ranking da temporada: só tatuadores inscritos (pagos). Vitória 3 pts, empate 1, +1 por round vencido.
async function ranking() {
  try {
    const s = SEASON_FALLBACK;
    const entries = await sb(`uft_season_entries?season_id=eq.${s.id}&status=eq.paid&select=nick,ig&limit=5000`);
    const who = new Map((entries || []).filter(e => e.ig).map(e => [e.ig, { ig: e.ig, nick: e.nick, pts: 0, w: 0, l: 0, d: 0, rw: 0, fights: 0 }]));
    if (!who.size) return [];
    const now = new Date().toISOString();
    const bs = await sb(`uft_battles?status=eq.live&ends_at=gte.${encodeURIComponent(new Date(s.starts_at).toISOString())}&ends_at=lt.${encodeURIComponent(now)}&select=id,a_ig,b_ig&limit=5000`);
    const mine = (bs || []).filter(b => who.has(b.a_ig) || who.has(b.b_ig));
    if (!mine.length) return [...who.values()];
    const ids = mine.map(b => b.id).join(',');
    const [sc, rs] = await Promise.all([
      sb(`uft_score?battle_id=in.(${ids})&select=battle_id,a,b`),
      sb(`uft_round_score?battle_id=in.(${ids})&select=battle_id,round,side,pts`).catch(() => []),
    ]);
    const scBy = new Map((sc || []).map(x => [x.battle_id, x]));
    const rBy = new Map();
    for (const r of rs || []) { const a = rBy.get(r.battle_id) || [{ a: 0, b: 0 }, { a: 0, b: 0 }, { a: 0, b: 0 }]; if (r.round >= 1 && r.round <= 3) a[r.round - 1][r.side] = Number(r.pts) || 0; rBy.set(r.battle_id, a); }
    for (const b of mine) {
      const tot = scBy.get(b.id) || { a: 0, b: 0 };
      if (!(Number(tot.a) + Number(tot.b))) continue;
      const res = resultOf({ a: Number(tot.a), b: Number(tot.b), rounds: rBy.get(b.id) || null });
      for (const side of ['a', 'b']) {
        const p = who.get(b[side + '_ig']); if (!p) continue;
        p.fights++; p.rw += res.roundWins[side] || 0; p.pts += res.roundWins[side] || 0;
        if (!res.winner) { p.d++; p.pts += 1; } else if (res.winner === side) { p.w++; p.pts += 3; } else p.l++;
      }
    }
    return [...who.values()].sort((x, y) => y.pts - x.pts || y.w - x.w || y.rw - x.rw);
  } catch { return []; }
}


export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET' && req.query.ping) return res.json({ on: hasDb() && configured() });
    if (!hasDb()) return res.status(503).json({ error: 'Temporada ainda não ativada (falta a chave do Supabase na Vercel).' });

    const body = req.method === 'POST' ? (typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {})) : req.query;
    const hash = hashToken(body.wallet);

    // ---------------- STATUS / PREMIAÇÃO ----------------
    if (req.method === 'GET' && body.status) {
      const info = await seasonStats(SEASON_FALLBACK.id);
      const entry = hash ? await seasonEntry(hash) : null;
      return res.json({ ...info, configured: configured(), entry, free: true, ranking: await ranking() });
    }

    // ---------------- CONFERIR UM PIX ----------------
    if (req.method === 'GET' && body.entry) {
      if (!hash) return res.status(400).json({ error: 'Carteira inválida.' });
      const id = String(body.entry);
      const [e] = await sb(`uft_season_entries?asaas_id=eq.${encodeURIComponent(id)}&select=token_hash`);
      if (!e || e.token_hash !== hash) return res.status(404).json({ error: 'Inscrição não encontrada.' });
      const out = await creditSeason(id);
      const info = await seasonStats(SEASON_FALLBACK.id);
      return res.json({ ...out, ...info, entry: await seasonEntry(hash) });
    }

    if (req.method !== 'POST') return res.status(405).end();
    if (!hash) return res.status(400).json({ error: 'Carteira inválida. Abre o site no mesmo navegador de sempre.' });

    // ---------------- INSCREVER (grátis, com a conta do site) ----------------
    if (body.action === 'enter') {
      const u = await clerkUser(req);
      if (!u) return res.status(401).json({ error: 'Entra na tua conta do site pra se inscrever.' });
      const nick = String(body.nick || '').trim().slice(0, 40) || null;
      const ig = String(body.ig || '').trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/[/?#].*$/, '').replace(/^@/, '').toLowerCase().slice(0, 40);
      const photo = /^https:\/\/[^\s"'<>]{8,500}$/.test(String(body.photo || '')) ? String(body.photo) : null;
      if (!nick || !/^[a-z0-9._]{2,30}$/.test(ig)) return res.status(400).json({ error: 'Coloca teu nome e o @ do Instagram.' });
      const sid = SEASON_FALLBACK.id;
      const mine = await seasonEntry(hash);
      if (mine?.status === 'paid') return res.status(409).json({ error: 'Tu já está inscrito na Temporada 1.' });
      const [byAcc] = await sb(`uft_season_entries?season_id=eq.${sid}&clerk_id=eq.${encodeURIComponent(u.id)}&status=eq.paid&select=ig`).catch(() => []);
      if (byAcc) return res.status(409).json({ error: `Essa conta já está inscrita como @${byAcc.ig}.` });
      const [byIg] = await sb(`uft_season_entries?season_id=eq.${sid}&ig=eq.${encodeURIComponent(ig)}&status=eq.paid&select=id`);
      if (byIg) return res.status(409).json({ error: 'Esse @ já está inscrito na Temporada 1.' });

      const pid = 'free_' + randomBytes(9).toString('hex');
      try {
        await sb('uft_season_entries', {
          method: 'POST',
          body: JSON.stringify([{
            season_id: sid, token_hash: hash, nick, ig, photo, clerk_id: u.id,
            status: 'pending', value_cents: 0, asaas_id: pid,
            ...(/^[a-z0-9]{6,12}$/.test(String(body.ref || '')) ? { ref_code: String(body.ref) } : {}),
          }]),
        });
      } catch (e) {
        const m = String(e.message || e);
        if (/clerk_id|photo/.test(m)) return res.status(503).json({ error: 'Falta rodar o SQL da temporada grátis no Supabase.' });
        return res.status(500).json({ error: 'Não deu pra registrar a inscrição: ' + m.slice(0, 120) });
      }
      let out;
      try { out = (await rpc('uft_season_confirm', { p_id: pid })) || {}; }
      catch (e) {
        await sb(`uft_season_entries?asaas_id=eq.${pid}`, { method: 'PATCH', body: JSON.stringify({ status: 'canceled' }) }).catch(() => {});
        if (/duplicate|unique/i.test(String(e.message || e))) return res.status(409).json({ error: 'Esse @ já está inscrito na Temporada 1.' });
        return res.status(500).json({ error: 'Não deu pra confirmar a inscrição agora. Tenta de novo.' });
      }
      const { inviter, ...rest } = out;
      if (inviter) await rewardRefs(inviter).catch(() => {});
      const info = await seasonStats(sid);
      return res.json({ ...info, status: 'paid', founder: Number(rest.founder) || 0, entry: await seasonEntry(hash), ranking: await ranking() });
    }

    return res.status(400).json({ error: 'Ação inválida.' });
  } catch (e) {
    return res.status(500).json({ error: 'Não deu certo agora.', detail: String(e.message || e).slice(0, 200) });
  }
}
