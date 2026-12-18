// UFT · SAQUE POR PIX
// Jogador: vê o saldo sacável e pede saque (só Tinta que veio de venda de carta ou prêmio).
// Admin (chave UFT_ADMIN_KEY na Vercel): aprova -> o site manda o PIX pelo Asaas; recusa -> a Tinta volta.
import { timingSafeEqual } from 'node:crypto';
import { hashToken, hasDb, configured, sb, rpc, asaas } from './_uft.js';

export const MIN_PAYOUT = 2000; // R$ 20,00
const bad = (res, code, msg) => res.status(code).json({ error: msg });
const digits = (s) => String(s || '').replace(/\D/g, '');

function isAdmin(req) {
  const want = process.env.UFT_ADMIN_KEY || '';
  const got = String(req.headers['x-uft-admin'] || '');
  if (want.length < 16 || got.length !== want.length) return false;
  return timingSafeEqual(Buffer.from(got), Buffer.from(want));
}

// Confere a chave PIX e devolve no formato que o Asaas aceita
function normPix(type, key) {
  key = String(key || '').trim();
  if (type === 'CPF') { const d = digits(key); return d.length === 11 ? d : null; }
  if (type === 'CNPJ') { const d = digits(key); return d.length === 14 ? d : null; }
  if (type === 'EMAIL') return /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i.test(key) ? key.toLowerCase() : null;
  if (type === 'PHONE') { let d = digits(key); if (d.length === 10 || d.length === 11) d = '55' + d; return /^55\d{10,11}$/.test(d) ? '+' + d : null; }
  if (type === 'EVP') return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key) ? key.toLowerCase() : null;
  return null;
}
const mask = (k) => (k.length <= 6 ? '***' : k.slice(0, 3) + '***' + k.slice(-3));

async function walletOf(hash) {
  const [w] = await sb(`uft_wallets?token_hash=eq.${hash}&select=balance,earned`);
  const balance = w?.balance || 0;
  return { balance, payable: Math.min(w?.earned || 0, balance) };
}

// Atualiza um saque enviado conforme o status da transferência no Asaas
export async function syncTransfer(p) {
  if (!p?.asaas_id || p.status !== 'sent') return p.status;
  const t = await asaas(`/transfers/${p.asaas_id}`);
  if (t.status === 'DONE') {
    await sb(`uft_payouts?id=eq.${p.id}&status=eq.sent`, { method: 'PATCH', body: JSON.stringify({ status: 'paid', paid_at: new Date().toISOString() }) });
    return 'paid';
  }
  if (['FAILED', 'CANCELLED'].includes(t.status)) {
    await rpc('uft_payout_refund', { p_id: p.id, p_status: 'failed', p_note: `Asaas: ${t.failReason || t.status}`.slice(0, 200) });
    return 'failed';
  }
  return 'sent';
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (!hasDb()) return bad(res, 503, 'Saque ainda não ativado.');
    const body = req.method === 'POST' ? (typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {})) : {};

    // ================= ADMIN =================
    if (req.query.admin || body.admin) {
      if (!isAdmin(req)) return bad(res, 401, 'Chave de admin errada.');
      if (req.method === 'GET') {
        const st = String(req.query.status || 'open');
        const filter = st === 'open' ? 'status=in.(requested,sending,sent)' : st === 'all' ? 'id=gt.0' : `status=eq.${encodeURIComponent(st)}`;
        const payouts = await sb(`uft_payouts?${filter}&select=id,amount,pix_key,pix_type,holder,doc,status,asaas_id,note,created_at,reviewed_at,paid_at&order=created_at.desc&limit=200`);
        let entries = [];
        try { entries = await sb('uft_season_entries?status=eq.paid&select=id,nick,ig,season_id,paid_at&order=paid_at.asc&limit=500'); } catch { /* sem temporada */ }
        return res.json({ payouts: payouts || [], entries: entries || [], asaas: configured(), min: MIN_PAYOUT });
      }
      const id = Number(body.id);
      if (body.action === 'approve') {
        if (!configured()) return bad(res, 503, 'Falta a chave do Asaas na Vercel.');
        // trava o pedido pra não mandar o PIX duas vezes
        const [p] = await sb(`uft_payouts?id=eq.${id}&status=eq.requested`, { method: 'PATCH', body: JSON.stringify({ status: 'sending', reviewed_at: new Date().toISOString() }) });
        if (!p) return bad(res, 409, 'Esse saque não está mais esperando aprovação.');
        try {
          const t = await asaas('/transfers', {
            method: 'POST',
            body: JSON.stringify({
              value: p.amount / 100, operationType: 'PIX', pixAddressKey: p.pix_key, pixAddressKeyType: p.pix_type,
              description: `UFT saque #${p.id}`, externalReference: `uft-saque-${p.id}`,
            }),
          });
          await sb(`uft_payouts?id=eq.${p.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'sent', asaas_id: t.id, note: null }) });
          const status = await syncTransfer({ ...p, status: 'sent', asaas_id: t.id }).catch(() => 'sent');
          return res.json({ ok: true, status, asaas_id: t.id });
        } catch (e) {
          await sb(`uft_payouts?id=eq.${p.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'requested', note: `Asaas recusou: ${String(e.message || e)}`.slice(0, 200) }) });
          return bad(res, 502, `O Asaas não aceitou a transferência: ${String(e.message || e).slice(0, 160)}`);
        }
      }
      if (body.action === 'reject') {
        const out = await rpc('uft_payout_refund', { p_id: id, p_status: 'rejected', p_note: String(body.note || 'Recusado').slice(0, 200) });
        return res.json({ ok: true, ...out });
      }
      if (body.action === 'check') {
        const [p] = await sb(`uft_payouts?id=eq.${id}&select=*`);
        if (!p) return bad(res, 404, 'Saque não encontrado.');
        return res.json({ ok: true, status: await syncTransfer(p) });
      }
      if (body.action === 'prize') {
        const cents = Math.round(Number(body.cents));
        if (!cents || cents < 1 || cents > 10000000) return bad(res, 400, 'Valor inválido.');
        const [e] = await sb(`uft_season_entries?id=eq.${Number(body.entry_id)}&status=eq.paid&select=token_hash,nick`);
        if (!e) return bad(res, 404, 'Inscrito não encontrado.');
        const balance = await rpc('uft_credit_earned', { p_hash: e.token_hash, p_amount: cents });
        return res.json({ ok: true, nick: e.nick, balance });
      }
      return bad(res, 400, 'Ação inválida.');
    }

    // ================= JOGADOR =================
    const hash = hashToken(req.method === 'GET' ? req.query.wallet : body.wallet);
    if (!hash) return bad(res, 400, 'Carteira inválida. Abre o site no mesmo navegador de sempre.');

    if (req.method === 'GET') {
      const w = await walletOf(hash);
      let payouts = [];
      try { payouts = await sb(`uft_payouts?token_hash=eq.${hash}&select=id,amount,pix_key,pix_type,status,note,created_at,paid_at&order=created_at.desc&limit=20`); } catch { /* tabela ainda não criada */ }
      return res.json({ ...w, min: MIN_PAYOUT, payouts: (payouts || []).map(p => ({ ...p, pix_key: mask(p.pix_key) })) });
    }

    if (req.method === 'POST' && body.action === 'request') {
      const amount = Math.round(Number(body.amount));
      const type = String(body.pix_type || '');
      const key = normPix(type, body.pix_key);
      const holder = String(body.holder || '').trim().slice(0, 120);
      const doc = digits(body.doc);
      if (!key) return bad(res, 400, 'Chave PIX inválida pra esse tipo.');
      if (holder.length < 5) return bad(res, 400, 'Coloca o nome completo do titular da chave.');
      if (doc.length !== 11 && doc.length !== 14) return bad(res, 400, 'Coloca o CPF ou CNPJ do titular.');
      if (!amount || amount < MIN_PAYOUT) return bad(res, 400, `O saque mínimo é R$ ${(MIN_PAYOUT / 100).toFixed(2).replace('.', ',')}.`);
      try {
        const out = await rpc('uft_payout_request', { p_hash: hash, p_amount: amount, p_key: key, p_type: type, p_holder: holder, p_doc: doc });
        return res.json({ ok: true, ...out, ...(await walletOf(hash)) });
      } catch (e) {
        const m = String(e.message || '');
        if (/minimo/.test(m)) return bad(res, 400, 'Valor abaixo do mínimo.');
        if (/ja_tem_pedido/.test(m)) return bad(res, 409, 'Tu já tem um saque esperando. Espera ele ser pago.');
        if (/saldo_sacavel/.test(m)) return bad(res, 402, 'Saldo sacável insuficiente. Só a Tinta de venda de carta e prêmio pode virar PIX.');
        throw e;
      }
    }
    return bad(res, 400, 'Ação inválida.');
  } catch (e) {
    return res.status(500).json({ error: 'Não deu certo agora. Tenta de novo.', detail: String(e.message || e).slice(0, 200) });
  }
}
