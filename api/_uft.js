// Servidor do UFT: carteira de Tinta, recarga por PIX no Asaas e golpes especiais
import { createHash, randomInt } from 'node:crypto';
import { SEASON_FALLBACK, seasonPrize } from '../src/uftRules.js';
import { BY_RARITY, POWER } from '../src/uftDeck.js';

// Pacotes de recarga (1 Tinta = R$ 0,01) e preço dos golpes em Tinta
export const PACKS = { p5: { value: 5, credits: 500 }, p10: { value: 10, credits: 1100 }, p20: { value: 20, credits: 2400 } };
export const COSTS = { 25: 50, 60: 100, 150: 200 };

const SB = process.env.SUPABASE_URL || 'https://hevkfshckohyvfuyjcoe.supabase.co';
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ASAAS = process.env.ASAAS_API_KEY;
const ASAAS_URL = process.env.ASAAS_SANDBOX === '1' ? 'https://api-sandbox.asaas.com/v3' : 'https://api.asaas.com/v3';
export const configured = () => !!(KEY && ASAAS);
export const hasDb = () => !!KEY;

export const hashToken = (t) => (/^[A-Za-z0-9-]{32,80}$/.test(t || '') ? createHash('sha256').update(t).digest('hex') : null);

export async function sb(path, opts = {}) {
  const r = await fetch(`${SB}/rest/v1/${path}`, {
    ...opts,
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', Prefer: 'return=representation', ...(opts.headers || {}) },
  });
  const t = await r.text();
  if (!r.ok) { let m = t; try { m = JSON.parse(t).message || t; } catch { /* texto */ } throw new Error(m); }
  return t ? JSON.parse(t) : null;
}
export const rpc = (fn, args) => sb(`rpc/${fn}`, { method: 'POST', body: JSON.stringify(args) });

export async function asaas(path, opts = {}) {
  const r = await fetch(`${ASAAS_URL}${path}`, {
    ...opts,
    headers: { access_token: ASAAS, 'Content-Type': 'application/json', 'User-Agent': 'mestresdatattoo-uft', ...(opts.headers || {}) },
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.errors?.[0]?.description || `Asaas ${r.status}`);
  return j;
}

// Cliente do Asaas usado nas recargas (um cliente "Torcida UFT" com o CPF/CNPJ da página)
let customerCache = null;
export async function customerId() {
  if (process.env.ASAAS_CUSTOMER_ID) return process.env.ASAAS_CUSTOMER_ID;
  if (customerCache) return customerCache;
  const found = await asaas('/customers?externalReference=uft-torcida&limit=1');
  if (found.data?.[0]?.id) return (customerCache = found.data[0].id);
  const doc = (process.env.ASAAS_CUSTOMER_DOC || '').replace(/\D/g, '');
  if (!doc) throw new Error('Falta ASAAS_CUSTOMER_ID ou ASAAS_CUSTOMER_DOC na Vercel.');
  const c = await asaas('/customers', { method: 'POST', body: JSON.stringify({ name: 'Torcida UFT', cpfCnpj: doc, externalReference: 'uft-torcida', notificationDisabled: true }) });
  return (customerCache = c.id);
}

export async function balanceOf(hash) {
  const [w] = await sb(`uft_wallets?token_hash=eq.${hash}&select=balance`);
  return w?.balance || 0;
}

// Confere a cobrança direto no Asaas e credita a Tinta (uma vez só)
export async function creditTopup(id) {
  id = String(id || '');
  if (!/^pay_[A-Za-z0-9]+$/.test(id)) return { status: 'invalid' };
  const [t] = await sb(`uft_topups?id=eq.${id}&select=*`);
  if (!t) return { status: 'unknown' };
  if (t.status === 'credited') return { status: 'credited', balance: await balanceOf(t.token_hash) };
  const p = await asaas(`/payments/${id}`);
  if (!['RECEIVED', 'CONFIRMED', 'RECEIVED_IN_CASH'].includes(p.status)) return { status: 'pending' };
  if (Number(p.value) !== Number(t.amount)) return { status: 'invalid' };
  const balance = await rpc('uft_credit_topup', { p_id: id });
  return { status: 'credited', balance };
}

// ---------------- TEMPORADA 1 ----------------
// Inscrição de R$ 30 por PIX. 70% vira premiação (50% campeão, 30% vice, 20% terceiro).
export async function seasonStats(seasonId = SEASON_FALLBACK.id) {
  const season = { ...SEASON_FALLBACK, id: seasonId };
  let entries = 0;
  try {
    const rows = await sb(`uft_season_entries?season_id=eq.${encodeURIComponent(seasonId)}&status=eq.paid&select=id&limit=10000`);
    entries = (rows || []).length;
  } catch { /* tabela ainda não criada */ }
  return { season, entries, prize: seasonPrize(entries, season.pool_pct, season.entry_cents), entry_cents: season.entry_cents };
}

export async function seasonEntry(hash) {
  if (!hash) return null;
  try {
    const [e] = await sb(`uft_season_entries?token_hash=eq.${hash}&season_id=eq.${encodeURIComponent(SEASON_FALLBACK.id)}&select=*&order=created_at.desc&limit=1`);
    if (!e) return null;
    const { token_hash, ...rest } = e; return rest;
  } catch { return null; }
}

export async function creditSeason(id) {
  id = String(id || '');
  if (!/^pay_[A-Za-z0-9]+$/.test(id)) return { status: 'invalid' };
  const [e] = await sb(`uft_season_entries?asaas_id=eq.${id}&select=*`);
  if (!e) return { status: 'unknown' };
  if (e.status === 'paid') return { status: 'paid', entry: e };
  const p = await asaas(`/payments/${id}`);
  if (!['RECEIVED', 'CONFIRMED', 'RECEIVED_IN_CASH'].includes(p.status)) return { status: 'pending', asaas: p.status };
  if (Number(p.value) !== Number(e.value_cents) / 100) return { status: 'invalid' };
  const { inviter, ...out } = (await rpc('uft_season_confirm', { p_id: id })) || {};
  if (inviter) await rewardRefs(inviter).catch(() => {});
  return { status: 'paid', entry: { ...e, status: 'paid' }, ...out };
}

// ---------------- CONVITES ----------------
// Tatuador inscrito pelo teu link: 1 carta Épica cada (até 20).
// Torcedor que abriu o primeiro pacote pelo teu link: 1 carta Rara a cada 3 (até 10 cartas).
export const REF_RULES = { artist: { per: 1, rarity: 'epica', max: 20 }, fan: { per: 3, rarity: 'rara', max: 10 } };
export async function rewardRefs(inviter) {
  const rows = await sb(`uft_referrals?inviter_hash=eq.${inviter}&select=kind`);
  const n = { artist: 0, fan: 0 }; for (const r of rows || []) n[r.kind]++;
  const given = await sb(`uft_ref_rewards?inviter_hash=eq.${inviter}&select=kind,seq`);
  const got = { artist: 0, fan: 0 }; for (const g of given || []) got[g.kind] = Math.max(got[g.kind], g.seq);
  const out = [];
  for (const kind of ['artist', 'fan']) {
    const R = REF_RULES[kind];
    const due = Math.min(R.max, Math.floor(n[kind] / R.per));
    for (let seq = got[kind] + 1; seq <= due; seq++) {
      try { await sb('uft_ref_rewards', { method: 'POST', body: JSON.stringify([{ inviter_hash: inviter, kind, seq }]) }); }
      catch { continue; } // outro pedido já pagou esse
      const keys = BY_RARITY[R.rarity];
      const key = keys[randomInt(0, keys.length)];
      const [o] = await sb('uft_owned', { method: 'POST', body: JSON.stringify([{ token_hash: inviter, card_key: key, rarity: R.rarity, power: POWER[R.rarity], serial: randomInt(1, 10000) }]) });
      if (o) await sb(`uft_ref_rewards?inviter_hash=eq.${inviter}&kind=eq.${kind}&seq=eq.${seq}`, { method: 'PATCH', body: JSON.stringify({ owned_id: o.id }) });
      out.push({ kind, key });
    }
  }
  return { ...n, rewards: out };
}
export const refCodeOk = (c) => /^[a-z0-9]{6,12}$/.test(String(c || ''));
