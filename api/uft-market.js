// UFT · MERCADO DE CARTAS (Arcanos da Tinta) com pagamento PIX (Asaas)
// - Anunciar carta: preço entre o piso e o teto da raridade
// - Comprar: gera um PIX do valor da carta; quando cai, a carta muda de dono
// - Vendedor recebe 70% em Tinta na carteira (1 Tinta = R$ 0,01), plataforma fica com 30%
import { hashToken, hasDb, configured, sb, rpc, asaas, customerId } from './_uft.js';

// Valor de cada raridade em centavos de real (piso = revenda, teto = compra)
export const CARD_VALUE = {
  comum: { min: 50, max: 300 },
  rara: { min: 100, max: 600 },
  epica: { min: 300, max: 1800 },
  lendaria: { min: 1500, max: 9000 },
  ultra: { min: 15000, max: 90000 },
};
const SELLER_PCT = 70;
const RESERVE_MIN = 30;

const todayBR = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const brl = (cents) => (cents / 100).toFixed(2);
const bad = (res, code, msg) => res.status(code).json({ error: msg });

async function releaseExpired() {
  const now = new Date().toISOString();
  try {
    await sb(`uft_market_listings?status=eq.reserved&reserved_until=lt.${now}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'active', reserved_until: null }),
    });
  } catch { /* sem problema */ }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET' && req.query.ping) return res.json({ on: hasDb() && configured() });
    if (!hasDb()) return bad(res, 503, 'Mercado ainda não ativado (falta a chave do Supabase na Vercel).');

    const body = req.method === 'POST' ? (typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {})) : {};
    const wallet = req.method === 'GET' ? req.query.wallet : body.wallet;
    const hash = hashToken(wallet);

    // ---------------- LISTA DE ANÚNCIOS ----------------
    if (req.method === 'GET' && req.query.list) {
      await releaseExpired();
      const rarity = String(req.query.rarity || '');
      const extra = rarity ? `&rarity=eq.${encodeURIComponent(rarity)}` : '';
      const listings = await sb(`uft_market_listings?status=eq.active${extra}&select=id,seller_hash,card_key,rarity,price_brl_cents,created_at&order=price_brl_cents.asc&limit=120`);
      return res.json({ listings: listings || [], values: CARD_VALUE, seller_pct: SELLER_PCT, ready: configured() });
    }

    if (!hash) return bad(res, 400, 'Carteira inválida. Abre o site no mesmo navegador de sempre.');

    // ---------------- MINHAS CARTAS / MEUS ANÚNCIOS ----------------
    if (req.method === 'GET' && req.query.mine) {
      await releaseExpired();
      const owned = await sb(`uft_owned?token_hash=eq.${hash}&select=id,card_key,rarity,power,serial,last_used,market_listing_id&order=created_at.desc&limit=300`);
      const listings = await sb(`uft_market_listings?seller_hash=eq.${hash}&status=in.(active,reserved)&select=id,owned_id,card_key,rarity,price_brl_cents,status,created_at&order=created_at.desc&limit=200`);
      return res.json({ owned: owned || [], listings: listings || [], values: CARD_VALUE, seller_pct: SELLER_PCT });
    }

    // ---------------- STATUS DE UM PEDIDO (PIX) ----------------
    if (req.method === 'GET' && req.query.order) {
      const id = Number(req.query.order);
      if (!id) return bad(res, 400, 'Pedido inválido.');
      const [o] = await sb(`uft_market_orders?id=eq.${id}&select=*`);
      if (!o) return bad(res, 404, 'Pedido não encontrado.');
      if (o.buyer_hash !== hash) return bad(res, 403, 'Esse pedido não é seu.');
      if (o.status === 'paid') {
        const [sale] = await sb(`uft_market_sales?listing_id=eq.${o.listing_id}&select=card_key,rarity,price_brl_cents&limit=1`);
        return res.json({ status: 'paid', sale });
      }
      if (o.status === 'refund') return res.json({ status: 'refund' });

      const p = await asaas(`/payments/${o.asaas_id}`);
      if (!['RECEIVED', 'CONFIRMED', 'RECEIVED_IN_CASH'].includes(p.status)) {
        return res.json({ status: 'pending', asaas: p.status });
      }
      if (Number(p.value) !== Number(o.price_brl_cents) / 100) return bad(res, 409, 'Valor do pagamento não confere.');
      const out = await rpc('uft_market_settle', { p_order: o.id });
      return res.json({ status: out?.status || 'paid', ...out });
    }

    // ---------------- ANUNCIAR ----------------
    if (req.method === 'POST' && body.action === 'list') {
      const ownedId = Number(body.owned_id);
      const price = Math.round(Number(body.price_brl_cents));
      if (!ownedId || !price) return bad(res, 400, 'Pedido inválido.');

      const [c] = await sb(`uft_owned?id=eq.${ownedId}&token_hash=eq.${hash}&select=id,card_key,rarity,market_listing_id`);
      if (!c) return bad(res, 404, 'Essa carta não está na tua coleção.');
      if (c.market_listing_id) return bad(res, 409, 'Essa carta já está à venda.');

      const faixa = CARD_VALUE[c.rarity] || CARD_VALUE.comum;
      if (price < faixa.min || price > faixa.max) {
        return bad(res, 400, `Preço fora da faixa dessa raridade: R$ ${brl(faixa.min)} a R$ ${brl(faixa.max)}.`);
      }

      const [listing] = await sb('uft_market_listings', {
        method: 'POST',
        body: JSON.stringify([{
          seller_hash: hash,
          owned_id: ownedId,
          card_key: c.card_key,
          rarity: c.rarity,
          price_brl_cents: price,
        }]),
      });
      if (!listing) return bad(res, 409, 'Não deu pra criar o anúncio.');
      await sb(`uft_owned?id=eq.${ownedId}`, { method: 'PATCH', body: JSON.stringify({ market_listing_id: listing.id }) });
      return res.json({ listing });
    }

    // ---------------- CANCELAR ----------------
    if (req.method === 'POST' && body.action === 'cancel') {
      const id = Number(body.listing_id);
      if (!id) return bad(res, 400, 'Pedido inválido.');
      const [l] = await sb(`uft_market_listings?id=eq.${id}&select=*`);
      if (!l) return bad(res, 404, 'Anúncio não encontrado.');
      if (l.seller_hash !== hash) return bad(res, 403, 'Esse anúncio não é seu.');
      if (l.status === 'sold') return bad(res, 409, 'Essa carta já foi vendida.');
      if (l.status === 'reserved' && l.reserved_until && new Date(l.reserved_until) > new Date()) {
        return bad(res, 409, 'Tem alguém pagando essa carta agora. Espera 30 minutos pra cancelar.');
      }
      await sb(`uft_market_listings?id=eq.${id}`, { method: 'PATCH', body: JSON.stringify({ status: 'canceled', reserved_until: null }) });
      await sb(`uft_owned?id=eq.${l.owned_id}`, { method: 'PATCH', body: JSON.stringify({ market_listing_id: null }) });
      return res.json({ ok: true });
    }

    // ---------------- COMPRAR (gera o PIX) ----------------
    if (req.method === 'POST' && body.action === 'buy') {
      if (!configured()) return bad(res, 503, 'Pagamento ainda não configurado (falta a chave do Asaas na Vercel).');
      const id = Number(body.listing_id);
      if (!id) return bad(res, 400, 'Pedido inválido.');

      const [l] = await sb(`uft_market_listings?id=eq.${id}&select=*`);
      if (!l) return bad(res, 404, 'Anúncio não encontrado.');
      if (l.seller_hash === hash) return bad(res, 409, 'Essa carta já é tua.');
      if (l.status === 'sold') return bad(res, 409, 'Essa carta já foi vendida.');
      if (l.status === 'canceled') return bad(res, 409, 'O vendedor cancelou esse anúncio.');
      if (l.status === 'reserved' && l.reserved_until && new Date(l.reserved_until) > new Date()) {
        return bad(res, 409, 'Alguém já está pagando essa carta. Tenta de novo em 30 minutos.');
      }

      const price = Number(l.price_brl_cents);
      let dir;
      try { dir = await customerId(); }
      catch { return bad(res, 503, 'Falta configurar o cliente do Asaas na Vercel (ASAAS_CUSTOMER_ID).'); }

      const pay = await asaas('/payments', {
        method: 'POST',
        body: JSON.stringify({
          customer: dir,
          billingType: 'PIX',
          value: Number(brl(price)),
          dueDate: todayBR(),
          description: `UFT · carta ${l.card_key} (${l.rarity})`,
          externalReference: 'uft-mkt-' + Math.random().toString(36).slice(2, 12),
        }),
      });

      let order;
      try {
        [order] = await sb('uft_market_orders', {
          method: 'POST',
          body: JSON.stringify([{ asaas_id: pay.id, listing_id: id, buyer_hash: hash, price_brl_cents: price }]),
        });
      } catch (e) { return bad(res, 500, 'Não deu pra registrar o pedido: ' + String(e.message || e).slice(0, 120)); }

      const until = new Date(Date.now() + RESERVE_MIN * 60000).toISOString();
      await sb(`uft_market_listings?id=eq.${id}`, { method: 'PATCH', body: JSON.stringify({ status: 'reserved', reserved_until: until }) });

      let qr = null;
      try { qr = await asaas(`/payments/${pay.id}/pixQrCode`); } catch { /* segue sem QR, tem o copia e cola */ }

      return res.json({
        order: { id: order.id, asaas_id: pay.id, price_brl_cents: price },
        pix: qr ? { encodedImage: qr.encodedImage, payload: qr.payload, expirationDate: qr.expirationDate } : null,
      });
    }

    return bad(res, 400, 'Ação inválida.');
  } catch (e) {
    return res.status(500).json({ error: 'Não deu certo agora.', detail: String(e.message || e).slice(0, 200) });
  }
}
