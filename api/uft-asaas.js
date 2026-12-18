import { configured, creditTopup, creditSeason, sb } from './_uft.js';
import { syncTransfer } from './uft-payout.js';

// Webhook do Asaas: avisa quando o PIX cai. A cobrança é sempre reconferida direto no Asaas.
export default async function handler(req, res) {
  try {
    const tk = process.env.ASAAS_WEBHOOK_TOKEN;
    if (tk && req.headers['asaas-access-token'] !== tk) return res.status(401).end();
    if (!configured() || req.method !== 'POST') return res.status(200).json({ ok: true });
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    if (/PAYMENT_(RECEIVED|CONFIRMED)/.test(body.event || '')) {
      const ref = String(body.payment?.externalReference || '');
      const id = body.payment?.id;
      if (ref === 'uft-tinta') await creditTopup(id);
      else if (ref.startsWith('uft-season-')) await creditSeason(id);
    }
    // saque por PIX: confirma direto no Asaas (pago ou falhou -> devolve a Tinta)
    if (/^TRANSFER_/.test(body.event || '') && String(body.transfer?.externalReference || '').startsWith('uft-saque-')) {
      const pid = Number(String(body.transfer.externalReference).slice(10));
      const [p] = await sb(`uft_payouts?id=eq.${pid}&select=*`);
      if (p && p.asaas_id === body.transfer.id) await syncTransfer(p);
    }
  } catch { /* responde 200 pro Asaas não pausar a fila; o site também confere sozinho */ }
  return res.status(200).json({ ok: true });
}
