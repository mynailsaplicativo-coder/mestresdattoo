import { PRICES, configured, sb, mp, credit } from './_uft.js';

// Data no formato que o Mercado Pago aceita, no fuso de Brasília
const mpDate = (ms) => new Date(ms - 3 * 3600e3).toISOString().replace('Z', '-03:00');

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') {
      if (req.query.ping) return res.json({ on: configured() });
      if (!configured()) return res.status(503).json({ error: 'off' });
      return res.json(await credit(req.query.id));
    }
    if (req.method !== 'POST') return res.status(405).end();
    if (!configured()) return res.status(503).json({ error: 'Pagamento ainda não configurado.' });
    const { battle_id, side, n, voter, sid, email } = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const amount = PRICES[n];
    if (!amount || !['a', 'b'].includes(side) || !/^[0-9a-f-]{36}$/i.test(battle_id || '')) return res.status(400).json({ error: 'Pedido inválido.' });
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email || '')) return res.status(400).json({ error: 'Coloque um e-mail válido.' });
    const [b] = await sb(`uft_battles?id=eq.${battle_id}&select=status,ends_at,theme`);
    if (!b || b.status !== 'live' || new Date(b.ends_at) - Date.now() < 15000) return res.status(409).json({ error: 'A luta já está acabando. Espera a próxima!' });
    const p = await mp('/v1/payments', {
      method: 'POST',
      headers: { 'X-Idempotency-Key': `${battle_id}-${sid}-${Date.now()}` },
      body: JSON.stringify({
        transaction_amount: amount,
        description: `UFT · +${n} golpes (${b.theme})`,
        payment_method_id: 'pix',
        payer: { email },
        date_of_expiration: mpDate(Math.min(Date.now() + 30 * 60e3, new Date(b.ends_at).getTime() + 60e3)),
        notification_url: `https://${req.headers.host}/api/uft-webhook`,
        metadata: { battle_id, side, n },
      }),
    });
    await sb('uft_boosts', { method: 'POST', body: JSON.stringify([{ id: String(p.id), battle_id, side, n, amount, voter: String(voter || 'Anônimo').slice(0, 24), sid: String(sid || '').slice(0, 20) }]) });
    const td = p.point_of_interaction?.transaction_data || {};
    return res.json({ id: String(p.id), qr: td.qr_code, qr64: td.qr_code_base64 });
  } catch (e) {
    return res.status(500).json({ error: 'Não deu para gerar o PIX agora. Tenta de novo.', detail: String(e.message || e).slice(0, 200) });
  }
}
