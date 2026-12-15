import { PACKS, COSTS, configured, hashToken, sb, rpc, asaas, customerId, balanceOf, creditTopup } from './_uft.js';

const today = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') {
      if (req.query.ping) return res.json({ on: configured() });
      if (!configured()) return res.status(503).json({ error: 'off' });
      const hash = hashToken(req.query.wallet);
      if (!hash) return res.status(400).json({ error: 'Carteira inválida.' });
      if (req.query.topup) {
        const [t] = await sb(`uft_topups?id=eq.${encodeURIComponent(req.query.topup)}&select=token_hash`);
        if (!t || t.token_hash !== hash) return res.status(404).json({ error: 'Recarga não encontrada.' });
        return res.json(await creditTopup(req.query.topup));
      }
      return res.json({ balance: await balanceOf(hash) });
    }
    if (req.method !== 'POST') return res.status(405).end();
    if (!configured()) return res.status(503).json({ error: 'Pagamento ainda não configurado.' });
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const hash = hashToken(body.wallet);
    if (!hash) return res.status(400).json({ error: 'Carteira inválida.' });

    if (body.action === 'topup') {
      const pack = PACKS[body.pack];
      if (!pack) return res.status(400).json({ error: 'Pacote inválido.' });
      const p = await asaas('/payments', {
        method: 'POST',
        body: JSON.stringify({ customer: await customerId(), billingType: 'PIX', value: pack.value, dueDate: today(), description: `UFT · ${pack.credits} de Tinta`, externalReference: 'uft-tinta' }),
      });
      await sb('uft_topups', { method: 'POST', body: JSON.stringify([{ id: p.id, token_hash: hash, amount: pack.value, credits: pack.credits }]) });
      const qr = await asaas(`/payments/${p.id}/pixQrCode`);
      return res.json({ id: p.id, qr: qr.payload, qr64: qr.encodedImage });
    }

    if (body.action === 'boost') {
      const cost = COSTS[body.n];
      if (!cost || !['a', 'b'].includes(body.side) || !/^[0-9a-f-]{36}$/i.test(body.battle_id || '')) return res.status(400).json({ error: 'Pedido inválido.' });
      try {
        const balance = await rpc('uft_spend_boost', { p_hash: hash, p_battle: body.battle_id, p_side: body.side, p_n: Number(body.n), p_cost: cost, p_voter: String(body.voter || 'Anônimo'), p_sid: String(body.sid || '') });
        return res.json({ balance });
      } catch (e) {
        if (/saldo_insuficiente/.test(e.message)) return res.status(402).json({ error: 'Tinta insuficiente.', balance: await balanceOf(hash) });
        if (/luta_fechada/.test(e.message)) return res.status(409).json({ error: 'A luta já acabou.' });
        throw e;
      }
    }
    return res.status(400).json({ error: 'Ação inválida.' });
  } catch (e) {
    return res.status(500).json({ error: 'Não deu certo agora. Tenta de novo.', detail: String(e.message || e).slice(0, 200) });
  }
}
