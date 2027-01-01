// CINE TATTOO · ingresso pago no Stripe (página de pagamento do próprio Stripe).
// GET: meus ingressos. POST { filme }: abre o pagamento. POST { conferir }: volta do pagamento.
// POST { assistir }: confere o ingresso e devolve um link do filme que vence sozinho.
// POST com evento do Stripe (webhook): serve só de aviso, tudo é reconferido direto no Stripe.
import { createHash } from 'node:crypto';
import { hasDb, sb } from './_uft.js';
import { clerkUser } from './_clerk.js';
import { sala as plateia } from './cine.js';
import { poltronaValida } from '../src/cineSala.js';
import { DIAS, PRECO, SESSAO, VENDA, preVenda } from '../src/cineVenda.js';

const SITE = 'https://www.mestresdatattoo.com/cine-tattoo';
const chave = () => process.env.STRIPE_SECRET_KEY;
const pronto = () => !!chave() && hasDb();

// Vídeo no Bunny Stream: o link só abre com a assinatura feita aqui e vale por 6 horas
const HORAS = 6;
const video = (f) => { const v = String(process.env[`CINE_VIDEO_${f}`] || '').trim(); return /^[0-9a-f-]{36}$/i.test(v) ? v : null; };
const sala = () => { const lib = String(process.env.BUNNY_LIBRARY_ID || '').trim(), key = String(process.env.BUNNY_TOKEN_KEY || '').trim(); return /^\d+$/.test(lib) && key ? { lib, key } : null; };
const passa = (f) => !!(sala() && video(f));
const vende = (f) => !!VENDA[f]?.aberta && (preVenda(f) || passa(f));
function link(f) {
  const { lib, key } = sala(), v = video(f), expires = Math.floor(Date.now() / 1000) + HORAS * 3600;
  return `https://iframe.mediadelivery.net/embed/${lib}/${v}?token=${createHash('sha256').update(key + v + expires).digest('hex')}&expires=${expires}&autoplay=true&responsive=true`;
}

async function stripe(path, form) {
  const r = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: form ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${chave()}`, ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) },
    body: form ? new URLSearchParams(form).toString() : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error?.message || `Stripe ${r.status}`), { status: r.status });
  return j;
}

const meus = (id) => sb(`cine_ingressos?clerk_id=eq.${encodeURIComponent(id)}&status=eq.pago&vale_ate=gt.${new Date().toISOString()}&select=filme,vale_ate&order=vale_ate.desc`);

// Guarda a poltrona paga. Se alguém pagou antes pela mesma, o ingresso vale igual e a pessoa escolhe outra de graça.
async function senta(m, email) {
  const p = await plateia(m.clerk_id);
  if (!p.pago || p.minha || p.ocupadas.includes(m.poltrona)) return;
  try { await sb('cine_plateia', { method: 'POST', body: JSON.stringify({ clerk_id: m.clerk_id, nome: m.nome || 'Convidado', email: email || null, sessao: p.sessao, poltrona: m.poltrona }) }); }
  catch (e) { if (!/duplicate|unique/i.test(e.message)) throw e; }
}

// Confere a compra no Stripe e libera o ingresso (uma vez só por pagamento)
async function confirma(id, dono) {
  if (!/^cs_[A-Za-z0-9_]+$/.test(String(id || ''))) return 'invalido';
  const s = await stripe(`checkout/sessions/${id}`);
  const m = s.metadata || {};
  if (m.origem !== 'cine-tattoo' || !m.clerk_id || !VENDA[m.filme]) return 'invalido';
  if (dono && m.clerk_id !== dono) return 'invalido';
  if (s.payment_status !== 'paid') return s.status === 'expired' ? 'expirado' : 'pendente';
  if (s.amount_total !== PRECO || s.currency !== 'brl') return 'invalido';
  await sb('cine_ingressos?on_conflict=stripe_id', {
    method: 'POST',
    headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
    body: JSON.stringify({ stripe_id: s.id, pagamento_id: s.payment_intent, clerk_id: m.clerk_id, filme: Number(m.filme), valor_centavos: s.amount_total, vale_ate: new Date((preVenda(m.filme) ? VENDA[m.filme].abre : Date.now()) + DIAS * 864e5).toISOString() }),
  });
  if (Number(m.filme) === SESSAO && poltronaValida(m.poltrona)) await senta(m, s.customer_details?.email);
  return 'pago';
}

async function aviso(ev) {
  const o = ev.data?.object || {};
  if (/^checkout\.session\.(completed|async_payment_succeeded)$/.test(ev.type)) {
    // a conta pode ter outras vendas: só olha as do cinema
    if (o.metadata?.origem === 'cine-tattoo') await confirma(o.id);
  } else if (ev.type === 'charge.refunded' && /^ch_[A-Za-z0-9]+$|^py_[A-Za-z0-9]+$/.test(o.id || '')) {
    const c = await stripe(`charges/${o.id}`);
    if (!c.refunded || !c.payment_intent) return;
    const voltou = await sb(`cine_ingressos?pagamento_id=eq.${encodeURIComponent(c.payment_intent)}`, { method: 'PATCH', body: JSON.stringify({ status: 'devolvido' }) });
    // dinheiro devolvido: a poltrona da estreia fica livre de novo
    for (const i of voltou || []) if (i.filme === SESSAO && !(await plateia(i.clerk_id)).pago) await sb(`cine_plateia?clerk_id=eq.${encodeURIComponent(i.clerk_id)}`, { method: 'DELETE' });
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const b = req.method === 'POST' ? (typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {})) : {};

  if (b.object === 'event') {
    // a conta do Stripe recebe avisos de outros projetos: esses saem daqui com "ok" e pronto
    if (/^checkout\.session\./.test(b.type) && b.data?.object?.metadata?.origem !== 'cine-tattoo') return res.json({ ok: true });
    if (b.type === 'charge.refunded' && !pronto()) return res.json({ ok: true }); // sem chave não existe ingresso vendido
    if (!pronto()) return res.status(503).json({ error: 'Pagamento não configurado.' });
    try { await aviso(b); return res.json({ ok: true }); }
    catch (e) {
      if (e.status === 404) return res.json({ ok: true }); // não existe nesta conta: nada a fazer
      console.error('cine-ingresso aviso', e.message); return res.status(500).json({ error: 'tenta de novo' }); // o Stripe reenvia
    }
  }

  try {
    const user = await clerkUser(req);
    const aberta = pronto() ? Object.keys(VENDA).filter(vende).map(Number) : [];
    if (req.method === 'GET') return res.json({ aberta, meus: user && pronto() ? await meus(user.id) : [] });
    if (req.method !== 'POST') return res.status(405).json({ error: 'Método não aceito.' });
    if (!user) return res.status(401).json({ error: 'Entra na tua conta do site pra comprar o ingresso.' });
    if (!pronto()) return res.status(503).json({ error: 'A bilheteria ainda não abriu.' });

    if (b.conferir) { const status = await confirma(b.conferir, user.id); return res.json({ status, aberta, meus: await meus(user.id) }); }

    if (b.assistir) {
      const f = Number(b.assistir);
      if (!(await meus(user.id)).some(i => i.filme === f)) return res.status(403).json({ error: 'Teu ingresso pra esse filme não tá valendo.' });
      if (preVenda(f)) return res.status(403).json({ error: `O filme abre dia ${VENDA[f].dia}. Teu ingresso tá garantido.` });
      if (!passa(f)) return res.status(503).json({ error: 'O filme tá fora do ar agora. Teu ingresso continua valendo, tenta daqui a pouco.' });
      return res.json({ url: link(f) });
    }

    const filme = Number(b.filme);
    if (!aberta.includes(filme)) return res.status(409).json({ error: 'A venda desse filme ainda não abriu.' });
    if ((await meus(user.id)).some(i => i.filme === filme)) return res.status(409).json({ error: 'Tu já tem ingresso pra esse filme.' });
    const extra = {};
    if (filme === SESSAO && b.poltrona) {
      const poltrona = String(b.poltrona).toUpperCase(), nome = String(b.nome || '').replace(/\s+/g, ' ').trim().slice(0, 40);
      if (!poltronaValida(poltrona)) return res.status(400).json({ error: 'Escolhe uma poltrona da sala.' });
      if (nome.length < 2) return res.status(400).json({ error: 'Coloca o nome que vai no ingresso.' });
      const p = await plateia(user.id);
      if (p.ocupadas.includes(poltrona) && p.minha?.poltrona !== poltrona) return res.status(409).json({ error: 'Alguém acabou de sentar nessa. Escolhe outra poltrona.', ...p });
      extra['metadata[poltrona]'] = poltrona; extra['metadata[nome]'] = nome;
    }
    // Sem fixar a forma de pagamento: aparecem as que estiverem ligadas no painel do Stripe (cartão, PIX...)
    const s = await stripe('checkout/sessions', {
      mode: 'payment', locale: 'pt-BR',
      'line_items[0][quantity]': '1',
      'line_items[0][price_data][currency]': 'brl',
      'line_items[0][price_data][unit_amount]': String(PRECO),
      'line_items[0][price_data][product_data][name]': `Cine Tattoo: ${VENDA[filme].titulo}`,
      'line_items[0][price_data][product_data][description]': preVenda(filme) ? `Estreia dia ${VENDA[filme].dia}. ${extra['metadata[poltrona]'] ? `Poltrona ${extra['metadata[poltrona]']}. ` : ''}Assiste por ${DIAS} dias` : `Ingresso pra assistir por ${DIAS} dias`,
      'metadata[origem]': 'cine-tattoo', 'metadata[clerk_id]': user.id, 'metadata[filme]': String(filme),
      ...extra,
      'payment_intent_data[metadata][origem]': 'cine-tattoo',
      success_url: `${SITE}?compra={CHECKOUT_SESSION_ID}`, cancel_url: SITE,
    });
    return res.json({ url: s.url });
  } catch (e) {
    const m = String(e?.message || '');
    console.error('cine-ingresso', m);
    if (/cine_ingressos/.test(m) && /not exist|not find|schema cache/i.test(m)) return res.status(503).json({ error: 'A bilheteria ainda não abriu.' });
    return res.status(500).json({ error: 'Não deu pra falar com o pagamento. Tenta de novo em um minuto.' });
  }
}
