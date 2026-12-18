// UFT · TROCA DE CARTAS
// 1) Quem abre escolhe as cartas que oferece e manda o link.
// 2) O outro abre o link e escolhe as cartas dele pra dar em troca.
// 3) Quem abriu aceita (as cartas trocam de dono na hora) ou recusa (o outro pode oferecer de novo).
// Carta usada não troca. Carta em troca fica guardada na coleção e não pode ser usada em luta.
import { randomInt } from 'node:crypto';
import { hasDb, hashToken, sb, rpc } from './_uft.js';

const bad = (res, code, msg) => res.status(code).json({ error: msg });
const newCode = () => Array.from({ length: 10 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[randomInt(0, 31)]).join('');
const codeOk = (c) => /^[a-z0-9]{10}$/.test(String(c || ''));
const clean = ({ token_hash, ...r }) => r;

async function cardsOf(ids) {
  if (!ids?.length) return [];
  const rows = await sb(`uft_owned?id=in.(${ids.map(Number).join(',')})&select=*`);
  return (rows || []).map(clean);
}
async function view(t, hash) {
  const role = t.from_hash === hash ? 'owner' : t.to_hash === hash ? 'proposer' : 'visitor';
  return {
    code: t.code, status: t.status, note: t.note, role, created_at: t.created_at, updated_at: t.updated_at,
    give: await cardsOf(t.give_ids), get: await cardsOf(t.get_ids),
  };
}
const ERR = {
  carta_indisponivel: [409, 'Alguma carta não está disponível: já foi usada, está à venda ou em outra troca.'],
  troca_ocupada: [409, 'Alguém já fez uma oferta nessa troca. Espera o dono responder.'],
  troca_propria: [409, 'Essa troca é tua. Manda o link pra outra pessoa.'],
  muitas_trocas: [409, 'Tu já tem 5 trocas abertas. Fecha alguma antes.'],
  troca_invalida: [409, 'Essa troca não pode mais ser feita.'],
};
const fail = (res, e) => {
  const k = Object.keys(ERR).find(x => String(e.message || '').includes(x));
  if (k) return bad(res, ERR[k][0], ERR[k][1]);
  throw e;
};

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (!hasDb()) return bad(res, 503, 'Trocas ainda não ativadas.');
    const body = req.method === 'POST' ? (typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {})) : req.query;
    const hash = hashToken(body.wallet);
    if (!hash) return bad(res, 400, 'Carteira inválida. Abre o site no mesmo navegador de sempre.');

    if (req.method === 'GET') {
      if (body.code) {
        if (!codeOk(body.code)) return bad(res, 400, 'Link de troca inválido.');
        const [t] = await sb(`uft_trades?code=eq.${body.code}&select=*`);
        if (!t) return bad(res, 404, 'Troca não encontrada.');
        return res.json({ trade: await view(t, hash) });
      }
      const rows = await sb(`uft_trades?or=(from_hash.eq.${hash},to_hash.eq.${hash})&status=in.(open,proposed)&select=*&order=updated_at.desc&limit=20`);
      const trades = [];
      for (const t of rows || []) trades.push(await view(t, hash));
      return res.json({ trades });
    }
    if (req.method !== 'POST') return res.status(405).end();
    const ids = [...new Set((body.owned_ids || []).map(Number).filter(Boolean))];

    if (body.action === 'create') {
      if (!ids.length || ids.length > 10) return bad(res, 400, 'Escolhe de 1 a 10 cartas pra oferecer.');
      try {
        const out = await rpc('uft_trade_create', { p_hash: hash, p_ids: ids, p_note: String(body.note || '').slice(0, 200), p_code: newCode() });
        return res.json(out);
      } catch (e) { return fail(res, e); }
    }
    if (!codeOk(body.code)) return bad(res, 400, 'Link de troca inválido.');
    if (body.action === 'propose') {
      if (!ids.length || ids.length > 10) return bad(res, 400, 'Escolhe de 1 a 10 cartas pra dar em troca.');
      try { return res.json(await rpc('uft_trade_propose', { p_hash: hash, p_code: body.code, p_ids: ids })); }
      catch (e) { return fail(res, e); }
    }
    if (['accept', 'reject', 'cancel', 'withdraw'].includes(body.action)) {
      try { return res.json(await rpc('uft_trade_act', { p_hash: hash, p_code: body.code, p_action: body.action })); }
      catch (e) { return fail(res, e); }
    }
    return bad(res, 400, 'Ação inválida.');
  } catch (e) {
    return res.status(500).json({ error: 'Não deu certo agora. Tenta de novo.', detail: String(e.message || e).slice(0, 200) });
  }
}
