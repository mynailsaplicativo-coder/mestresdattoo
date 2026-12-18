// UFT · MERCADO DE CARTAS (Arcanos da Tinta) com PIX (Asaas) e regra de lote
// - Abaixo de R$ 5,00: só em lote de 3 cartas ou mais
// - Carta comum: sempre em lote de 3 ou mais (sozinha nunca passa de R$ 3,00)
// - Comprador paga PIX; vendedor recebe 70% em Tinta (1 Tinta = R$ 0,01); plataforma 30%
import { hashToken, hasDb, configured, sb, rpc, asaas, customerId } from './_uft.js';
import { RARITY_VALUE, lotValueRange } from '../src/uftRules.js';

// Piso e teto de UMA carta em centavos de real. O valor real de cada carta
// é calculado em src/uftRules.js (varia dentro da faixa da raridade).
export const CARD_VALUE = RARITY_VALUE;
const SELLER_PCT = 70;
const RESERVE_MIN = 30;
const LOTE_MINIMO = 3;          // cartas por lote quando a venda é barata
const LOTE_VALOR_MIN = 500;     // R$ 5,00
const LOTE_MIN_RARITY = { comum: 3 };

const todayBR = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const brl = (cents) => (cents / 100).toFixed(2);
const bad = (res, code, msg) => res.status(code).json({ error: msg });

async function releaseExpired() {
  try {
    await sb(`uft_market_listings?status=eq.reserved&reserved_until=lt.${new Date().toISOString()}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'active', reserved_until: null }),
    });
  } catch { /* sem problema */ }
}

// Junta os dados das cartas de cada anúncio
const clean = (rows) => (rows || []).map(({ token_hash, ...r }) => r);
async function hydrate(listings) {
  if (!listings || !listings.length) return [];
  const ids = listings.map(l => l.id);
  const items = await sb(`uft_market_listing_cards?listing_id=in.(${ids.join(',')})&select=listing_id,owned_id`);
  const ownedIds = [...new Set((items || []).map(i => i.owned_id))];
  const owned = ownedIds.length
    ? clean(await sb(`uft_owned?id=in.(${ownedIds.join(',')})&select=*`))
    : [];
  const byId = new Map((owned || []).map(o => [o.id, o]));
  const byListing = new Map();
  for (const it of (items || [])) {
    const arr = byListing.get(it.listing_id) || [];
    const card = byId.get(it.owned_id);
    if (card) arr.push(card);
    byListing.set(it.listing_id, arr);
  }
  return listings.map(l => ({ ...l, cards: byListing.get(l.id) || [] }));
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
      const listings = await sb(`uft_market_listings?status=eq.active${extra}&select=id,seller_hash,rarity,cards_count,price_brl_cents,created_at&order=price_brl_cents.asc&limit=60`);
      const full = await hydrate(listings);
      return res.json({ listings: full, values: CARD_VALUE, seller_pct: SELLER_PCT, lote_min: LOTE_MINIMO, lote_valor_min: LOTE_VALOR_MIN, ready: configured() });
    }

    if (!hash) return bad(res, 400, 'Carteira inválida. Abre o site no mesmo navegador de sempre.');

    // ---------------- MINHAS CARTAS / MEUS ANÚNCIOS ----------------
    if (req.method === 'GET' && req.query.mine) {
      await releaseExpired();
      const owned = clean(await sb(`uft_owned?token_hash=eq.${hash}&select=*&order=created_at.desc&limit=300`));
      const listings = await sb(`uft_market_listings?seller_hash=eq.${hash}&status=in.(active,reserved)&select=id,rarity,cards_count,price_brl_cents,status,created_at&order=created_at.desc&limit=100`);
      const full = await hydrate(listings);
      return res.json({ owned: owned || [], listings: full, values: CARD_VALUE, seller_pct: SELLER_PCT, lote_min: LOTE_MINIMO, lote_valor_min: LOTE_VALOR_MIN });
    }

    // ---------------- STATUS DE UM PEDIDO (PIX) ----------------
    if (req.method === 'GET' && req.query.order) {
      const id = Number(req.query.order);
      if (!id) return bad(res, 400, 'Pedido inválido.');
      const [o] = await sb(`uft_market_orders?id=eq.${id}&select=*`);
      if (!o) return bad(res, 404, 'Pedido não encontrado.');
      if (o.buyer_hash !== hash) return bad(res, 403, 'Esse pedido não é seu.');
      if (o.status === 'paid') {
        const [sale] = await sb(`uft_market_sales?listing_id=eq.${o.listing_id}&select=rarity,cards_count,price_brl_cents&limit=1`);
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

    // ---------------- ANUNCIAR (1 carta ou lote) ----------------
    if (req.method === 'POST' && body.action === 'list') {
      const ids = [...new Set((body.owned_ids || []).map(Number).filter(Boolean))].slice(0, 20);
      const price = Math.round(Number(body.price_brl_cents));
      if (!ids.length || !price) return bad(res, 400, 'Pedido inválido.');

      const cards = await sb(`uft_owned?id=in.(${ids.join(',')})&token_hash=eq.${hash}&select=*`);
      if ((cards || []).length !== ids.length) return bad(res, 404, 'Alguma dessas cartas não está na tua coleção.');
      if (cards.some(c => c.market_listing_id)) return bad(res, 409, 'Uma dessas cartas já está à venda. Cancela o anúncio antigo primeiro.');
      if (cards.some(c => c.state === 'used')) return bad(res, 409, 'Carta usada fica no álbum como obtida: não dá pra vender.');
      if (cards.some(c => c.trade_id)) return bad(res, 409, 'Uma dessas cartas está numa troca aberta.');

      const rarities = [...new Set(cards.map(c => c.rarity))];
      if (rarities.length > 1) return bad(res, 400, 'Todas as cartas do lote precisam ser da mesma raridade.');
      const rarity = rarities[0];
      const n = cards.length;

      if (n < (LOTE_MIN_RARITY[rarity] || 1)) {
        return bad(res, 400, `Carta ${rarity === 'comum' ? 'comum' : 'dessa raridade'} só vende em lote de ${LOTE_MIN_RARITY[rarity]} ou mais.`);
      }
      if (n < LOTE_MINIMO && price < LOTE_VALOR_MIN) {
        return bad(res, 400, `Venda abaixo de R$ ${brl(LOTE_VALOR_MIN)} só em lote de ${LOTE_MINIMO} cartas ou mais.`);
      }

      // Cada carta tem seu próprio valor de referência (varia dentro da faixa da raridade).
      // O lote vale a soma das cartas que estão nele, não raridade × quantidade.
      const faixa = lotValueRange(cards);
      if (price < faixa.min || price > faixa.max) {
        return bad(res, 400, `Preço fora da faixa desse lote (${n} carta${n > 1 ? 's' : ''} ${rarity}): R$ ${brl(faixa.min)} a R$ ${brl(faixa.max)}.`);
      }

      const [listing] = await sb('uft_market_listings', {
        method: 'POST',
        body: JSON.stringify([{ seller_hash: hash, rarity, cards_count: n, price_brl_cents: price }]),
      });
      if (!listing) return bad(res, 409, 'Não deu pra criar o anúncio.');

      await sb('uft_market_listing_cards', {
        method: 'POST',
        body: JSON.stringify(ids.map(owned_id => ({ listing_id: listing.id, owned_id }))),
      });
      // anunciar = guardar na coleção (a carta não pode mais ser usada em luta)
      await sb(`uft_owned?id=in.(${ids.join(',')})`, { method: 'PATCH', body: JSON.stringify({ market_listing_id: listing.id, ...('state' in cards[0] ? { state: 'kept' } : {}) }) });

      return res.json({ listing: { ...listing, cards_count: n } });
    }

    // ---------------- CANCELAR ----------------
    if (req.method === 'POST' && body.action === 'cancel') {
      const id = Number(body.listing_id);
      if (!id) return bad(res, 400, 'Pedido inválido.');
      const [l] = await sb(`uft_market_listings?id=eq.${id}&select=*`);
      if (!l) return bad(res, 404, 'Anúncio não encontrado.');
      if (l.seller_hash !== hash) return bad(res, 403, 'Esse anúncio não é seu.');
      if (l.status === 'sold') return bad(res, 409, 'Esse lote já foi vendido.');
      if (l.status === 'reserved' && l.reserved_until && new Date(l.reserved_until) > new Date()) {
        return bad(res, 409, 'Tem alguém pagando esse lote agora. Espera 30 minutos pra cancelar.');
      }

      const items = await sb(`uft_market_listing_cards?listing_id=eq.${id}&select=owned_id`);
      const ownedIds = (items || []).map(i => i.owned_id);
      await sb(`uft_market_listings?id=eq.${id}`, { method: 'PATCH', body: JSON.stringify({ status: 'canceled', reserved_until: null }) });
      if (ownedIds.length) await sb(`uft_owned?id=in.(${ownedIds.join(',')})`, { method: 'PATCH', body: JSON.stringify({ market_listing_id: null }) });
      return res.json({ ok: true });
    }

    // ---------------- COMPRAR (gera o PIX) ----------------
    if (req.method === 'POST' && body.action === 'buy') {
      if (!configured()) return bad(res, 503, 'Pagamento ainda não configurado (falta a chave do Asaas na Vercel).');
      const id = Number(body.listing_id);
      if (!id) return bad(res, 400, 'Pedido inválido.');

      const [l] = await sb(`uft_market_listings?id=eq.${id}&select=*`);
      if (!l) return bad(res, 404, 'Anúncio não encontrado.');
      if (l.seller_hash === hash) return bad(res, 409, 'Esse lote já é teu.');
      if (l.status === 'sold') return bad(res, 409, 'Esse lote já foi vendido.');
      if (l.status === 'canceled') return bad(res, 409, 'O vendedor cancelou esse anúncio.');
      if (l.status === 'reserved' && l.reserved_until && new Date(l.reserved_until) > new Date()) {
        return bad(res, 409, 'Alguém já está pagando esse lote. Tenta de novo em 30 minutos.');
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
          description: `UFT · ${l.cards_count}x carta ${l.rarity}`,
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
      try { qr = await asaas(`/payments/${pay.id}/pixQrCode`); } catch { /* segue sem QR */ }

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
