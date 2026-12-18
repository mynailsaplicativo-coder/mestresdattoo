// UFT · TEMPORADA 1 — inscrição de R$ 30 via PIX (Asaas)
// 70% das inscrições viram premiação: 50% campeão, 30% vice, 20% terceiro.
import { configured, hasDb, hashToken, sb, asaas, customerId, seasonStats, seasonEntry, creditSeason } from './_uft.js';
import { SEASON_FALLBACK, SEASON_ENTRY_CENTS, resultOf } from '../src/uftRules.js';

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

const todayBR = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const brl = (cents) => (Number(cents) / 100).toFixed(2);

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
      return res.json({ ...info, configured: configured(), entry, min_entry_cents: SEASON_ENTRY_CENTS, ranking: await ranking() });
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
    if (!configured()) return res.status(503).json({ error: 'Pagamento ainda não configurado (falta a chave do Asaas na Vercel).' });
    if (!hash) return res.status(400).json({ error: 'Carteira inválida.' });

    // ---------------- INSCREVER ----------------
    if (body.action === 'enter') {
      const nick = String(body.nick || '').trim().slice(0, 40) || null;
      const ig = String(body.ig || '').trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/[/?#].*$/, '').replace(/^@/, '').toLowerCase().slice(0, 40);
      if (!nick || !/^[a-z0-9._]{2,30}$/.test(ig)) return res.status(400).json({ error: 'Coloca teu nome e o @ do Instagram.' });
      const existing = await seasonEntry(hash);
      if (existing?.status === 'paid') return res.status(409).json({ error: 'Você já está inscrito na Temporada 1.' });

      let dir;
      try { dir = await customerId(); }
      catch { return res.status(503).json({ error: 'Falta configurar o cliente do Asaas na Vercel (ASAAS_CUSTOMER_ID).' }); }

      const pay = await asaas('/payments', {
        method: 'POST',
        body: JSON.stringify({
          customer: dir,
          billingType: 'PIX',
          value: Number(brl(SEASON_ENTRY_CENTS)),
          dueDate: todayBR(),
          description: 'UFT · Inscrição Temporada 1',
          externalReference: `uft-season-${SEASON_FALLBACK.id}`,
        }),
      });

      let row;
      try {
        [row] = await sb('uft_season_entries', {
          method: 'POST',
          body: JSON.stringify([{
            season_id: SEASON_FALLBACK.id,
            token_hash: hash,
            nick,
            ig,
            status: 'pending',
            value_cents: SEASON_ENTRY_CENTS,
            asaas_id: pay.id,
            ...(/^[a-z0-9]{6,12}$/.test(String(body.ref || '')) ? { ref_code: String(body.ref) } : {}),
          }]),
        });
      } catch (e) { return res.status(500).json({ error: 'Não deu pra registrar a inscrição: ' + String(e.message || e).slice(0, 120) }); }

      let qr = null;
      try { qr = await asaas(`/payments/${pay.id}/pixQrCode`); } catch { /* segue sem QR */ }

      return res.json({
        entry: { id: row?.id, asaas_id: pay.id, value_cents: SEASON_ENTRY_CENTS, status: 'pending' },
        pix: qr ? { encodedImage: qr.encodedImage, payload: qr.payload, expirationDate: qr.expirationDate } : null,
      });
    }

    return res.status(400).json({ error: 'Ação inválida.' });
  } catch (e) {
    return res.status(500).json({ error: 'Não deu certo agora.', detail: String(e.message || e).slice(0, 200) });
  }
}
