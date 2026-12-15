// Funções de servidor do UFT (golpes especiais pagos via PIX do Mercado Pago)
export const PRICES = { 25: 0.5, 60: 1, 150: 2 };
const SB = process.env.SUPABASE_URL || 'https://hevkfshckohyvfuyjcoe.supabase.co';
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const MP = process.env.MP_ACCESS_TOKEN;
export const configured = () => !!(KEY && MP);

export async function sb(path, opts = {}) {
  const r = await fetch(`${SB}/rest/v1/${path}`, {
    ...opts,
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', Prefer: 'return=representation', ...(opts.headers || {}) },
  });
  const t = await r.text();
  if (!r.ok) throw new Error(t);
  return t ? JSON.parse(t) : null;
}

export async function mp(path, opts = {}) {
  const r = await fetch(`https://api.mercadopago.com${path}`, {
    ...opts,
    headers: { Authorization: `Bearer ${MP}`, 'Content-Type': 'application/json', ...(opts.headers || {}) },
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.message || `Mercado Pago ${r.status}`);
  return j;
}

// Confere o pagamento direto no Mercado Pago e, se aprovado, solta os golpes na luta (uma vez só)
export async function credit(id) {
  id = String(id || '').replace(/\D/g, '');
  if (!id) return { status: 'invalid' };
  const [row] = await sb(`uft_boosts?id=eq.${id}&select=*`);
  if (!row) return { status: 'unknown' };
  if (row.status !== 'pending') return { status: row.status };
  const p = await mp(`/v1/payments/${id}`);
  if (p.status !== 'approved') return { status: 'pending', mp: p.status };
  if (Number(p.transaction_amount) !== PRICES[row.n]) return { status: 'invalid' };
  // trava: só um processo credita
  const claimed = await sb(`uft_boosts?id=eq.${id}&status=eq.pending`, { method: 'PATCH', body: JSON.stringify({ status: 'processing' }) });
  if (!claimed?.length) return { status: 'processing' };
  const [b] = await sb(`uft_battles?id=eq.${row.battle_id}&select=status,ends_at`);
  const live = b && b.status === 'live' && Date.now() <= new Date(b.ends_at).getTime() + 2000;
  if (live) await sb('uft_taps', { method: 'POST', body: JSON.stringify([{ battle_id: row.battle_id, side: row.side, n: row.n, voter: row.voter, sid: row.sid, boost: true }]) });
  const status = live ? 'credited' : 'late';
  await sb(`uft_boosts?id=eq.${id}`, { method: 'PATCH', body: JSON.stringify({ status, credited_at: new Date().toISOString() }) });
  return { status };
}
