import { configured, credit } from './_uft.js';

// O Mercado Pago avisa aqui quando um PIX muda de status. O pagamento é sempre reconferido direto no Mercado Pago.
export default async function handler(req, res) {
  try {
    if (!configured()) return res.status(200).end();
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const id = req.query['data.id'] || req.query.id || body?.data?.id;
    const type = req.query.type || req.query.topic || body?.type;
    if (id && (!type || type === 'payment')) await credit(id);
  } catch { /* responde 200 para o Mercado Pago não insistir; o site também confere sozinho */ }
  return res.status(200).end();
}
