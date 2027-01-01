// CINE TATTOO · plateia da estreia: a poltrona vem com o ingresso pago (api/cine-ingresso.js).
// Aqui a pessoa vê a sala e, com ingresso valendo, escolhe ou troca de poltrona.
// Nome e e-mail ficam só no banco; a página pública recebe apenas quais poltronas estão ocupadas.
import { hasDb, sb } from './_uft.js';
import { clerkUser } from './_clerk.js';
import { LUGARES, poltronaValida } from '../src/cineSala.js';
import { SESSAO } from '../src/cineVenda.js';

const falta = (m) => /cine_plateia/.test(m) && /not exist|not find|schema cache/i.test(m);

export const temIngresso = async (userId) => !!(await sb(`cine_ingressos?clerk_id=eq.${encodeURIComponent(userId)}&filme=eq.${SESSAO}&status=eq.pago&vale_ate=gt.${new Date().toISOString()}&select=id&limit=1`)).length;

export async function sala(userId) {
  const [minha] = userId ? await sb(`cine_plateia?clerk_id=eq.${encodeURIComponent(userId)}&select=nome,sessao,poltrona`) : [];
  // Sessão aberta = a última; quando lota, abre a próxima.
  const [ult] = await sb('cine_plateia?select=sessao&order=sessao.desc&limit=1');
  let sessao = ult?.sessao || 1;
  let rows = await sb(`cine_plateia?sessao=eq.${sessao}&select=poltrona`);
  if (rows.length >= LUGARES && !minha) { sessao += 1; rows = []; }
  if (minha && minha.sessao !== sessao) { sessao = minha.sessao; rows = await sb(`cine_plateia?sessao=eq.${sessao}&select=poltrona`); }
  return { sessao, ocupadas: rows.map(r => r.poltrona), minha: minha || null, pago: userId ? await temIngresso(userId) : false };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (!hasDb()) return res.status(503).json({ error: 'A plateia ainda não abriu.' });
    const user = await clerkUser(req);
    if (req.method === 'GET') return res.json(await sala(user?.id));
    if (req.method !== 'POST') return res.status(405).json({ error: 'Método não aceito.' });

    if (!user) return res.status(401).json({ error: 'Entra na tua conta do site pra guardar a poltrona.' });
    const b = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const poltrona = String(b.poltrona || '').toUpperCase();
    const nome = String(b.nome || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    const email = String(b.email || '').trim().slice(0, 120);
    if (!poltronaValida(poltrona)) return res.status(400).json({ error: 'Escolhe uma poltrona da sala.' });
    if (nome.length < 2) return res.status(400).json({ error: 'Coloca o nome que vai no ingresso.' });
    const dados = { nome, poltrona, email: /^\S+@\S+\.\S+$/.test(email) ? email : null };

    const antes = await sala(user.id);
    if (!antes.pago) return res.status(402).json({ error: 'A poltrona é tua depois do pagamento do ingresso.' });
    try {
      if (antes.minha) await sb(`cine_plateia?clerk_id=eq.${encodeURIComponent(user.id)}`, { method: 'PATCH', body: JSON.stringify(dados) });
      else await sb('cine_plateia', { method: 'POST', body: JSON.stringify({ ...dados, clerk_id: user.id, sessao: antes.sessao }) });
    } catch (e) {
      if (/duplicate|unique/i.test(e.message)) return res.status(409).json({ error: 'Alguém acabou de sentar nessa. Escolhe outra poltrona.', ...(await sala(user.id)) });
      throw e;
    }
    return res.json(await sala(user.id));
  } catch (e) {
    const m = String(e?.message || '');
    if (falta(m)) return res.status(503).json({ error: 'A plateia ainda não abriu.' });
    console.error('cine', m);
    return res.status(500).json({ error: 'Deu ruim aqui do nosso lado. Tenta de novo em um minuto.' });
  }
}
