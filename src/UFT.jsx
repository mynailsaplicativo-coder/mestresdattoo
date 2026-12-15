// UFT · ULTIMATE FIGHT TATTOO — batalhas de 1 minuto, votação tap-tap ao vivo
import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { useUser, SignInButton } from '@clerk/clerk-react';
import { Swords, Trophy, Zap, Share2, Upload, Clock, Play, Trash2, X, Users, Crown } from 'lucide-react';
import { supabase } from './supabaseClient';
import { uploadMedia } from './tattooweek/twData';
import { trackAction } from './analytics';

const ADMIN_EMAILS = ['yurilojavirtual@gmail.com'];
const COUNTDOWN_SEC = 15;          // contagem antes da luta começar
const FLUSH_MS = 600;              // envia os taps em lotes
const MAX_TAPS_PER_SEC = 14;       // limite humano de taps por segundo
const SQL_MSG = 'O UFT ainda não foi ativado no banco. Rode o arquivo uft.sql no Supabase.';
// Upgrades pagos: estrutura pronta, liga quando o meio de pagamento estiver configurado
const BOOSTS_ON = false;
const BOOSTS = [{ n: 25, price: 'R$ 0,50' }, { n: 60, price: 'R$ 1,00' }, { n: 150, price: 'R$ 2,00' }];

const normIg = (v) => (v || '').trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/[/?#].*$/, '').replace(/^@/, '').toLowerCase();
const now = () => Date.now();
const phaseOf = (b, t = now()) => {
  if (!b || b.status !== 'live' || !b.starts_at) return b?.status || 'draft';
  if (t < new Date(b.starts_at)) return 'countdown';
  if (t <= new Date(b.ends_at)) return 'fight';
  return 'over';
};
const sid = (() => { try { let s = localStorage.getItem('uft_sid'); if (!s) { s = Math.random().toString(36).slice(2, 12); localStorage.setItem('uft_sid', s); } return s; } catch { return 'x' + Math.random().toString(36).slice(2, 10); } })();
function useTick(ms) { const [, set] = useState(0); useEffect(() => { const t = setInterval(() => set(x => x + 1), ms); return () => clearInterval(t); }, [ms]); }

// ============ ESTILO ============
const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Anton&display=swap');
.uft{background:#040406;color:#fff;min-height:100vh}
.uft-wrap{max-width:1180px;margin:0 auto;padding:0 1.2rem}
.uft-hero{padding:8.5rem 0 2rem;text-align:center;background:radial-gradient(ellipse at 25% 0%,rgba(220,38,38,.35),transparent 55%),radial-gradient(ellipse at 75% 0%,rgba(37,99,235,.3),transparent 55%)}
@media(max-width:900px){.uft-hero{padding-top:11rem}}
.uft-kick{font-weight:900;letter-spacing:.3em;font-size:.75rem;color:#ffcc0d;text-transform:uppercase}
.uft-logo{font-family:Anton,Impact,sans-serif;font-size:clamp(3rem,10vw,7.5rem);line-height:.88;margin:.4rem 0 .4rem;letter-spacing:.02em}
.uft-logo .r{color:#ef4444;text-shadow:0 0 35px rgba(239,68,68,.7)}.uft-logo .b{color:#3b82f6;text-shadow:0 0 35px rgba(59,130,246,.7)}
.uft-sub{color:rgba(255,255,255,.7);max-width:640px;margin:0 auto;font-size:1.05rem;line-height:1.5}
.uft-btn{display:inline-flex;align-items:center;gap:.5rem;background:#ffcc0d;color:#000;font-weight:900;font-size:.85rem;padding:.85rem 1.3rem;border-radius:10px;border:none;cursor:pointer;text-decoration:none;letter-spacing:.03em}
.uft-btn.red{background:#dc2626;color:#fff}.uft-btn.blue{background:#2563eb;color:#fff}.uft-btn.ghost{background:transparent;color:#fff;border:1px solid rgba(255,255,255,.25)}
.uft-btn.sm{padding:.5rem .8rem;font-size:.76rem}.uft-btn:disabled{opacity:.45;cursor:not-allowed}
.uft-sec{margin:3rem 0}
.uft-h2{font-family:Anton,Impact,sans-serif;font-size:2rem;letter-spacing:.03em;text-transform:uppercase;margin:0 0 .6rem}
.uft-muted{color:rgba(255,255,255,.6)}
.uft-card{background:#0b0b0f;border:1px solid rgba(255,255,255,.08);border-radius:16px;padding:1.2rem}
.uft-note{background:rgba(220,38,38,.08);border:1px solid rgba(220,38,38,.35);border-radius:12px;padding:1rem 1.2rem}
/* arena */
.uft-arena{position:relative;border-radius:22px;overflow:hidden;border:1px solid rgba(255,255,255,.1);background:#08080b;box-shadow:0 30px 80px rgba(0,0,0,.6)}
.uft-top{display:flex;justify-content:space-between;align-items:center;padding:.8rem 1rem;background:rgba(0,0,0,.6);gap:.8rem;flex-wrap:wrap}
.uft-theme{font-family:Anton,Impact,sans-serif;font-size:1.3rem;letter-spacing:.05em;text-transform:uppercase}
.uft-live{display:inline-flex;gap:.4rem;align-items:center;font-weight:900;font-size:.72rem;letter-spacing:.15em;background:#dc2626;padding:.3rem .6rem;border-radius:6px}
.uft-live i{width:8px;height:8px;border-radius:50%;background:#fff;animation:uft-bl 1s infinite}@keyframes uft-bl{50%{opacity:.2}}
.uft-timer{font-family:Anton,Impact,sans-serif;font-size:2.2rem;line-height:1;color:#ffcc0d;min-width:90px;text-align:center}
.uft-timer.hot{color:#ef4444;animation:uft-shake .4s infinite}@keyframes uft-shake{25%{transform:translateX(-2px)}75%{transform:translateX(2px)}}
.uft-tug{height:22px;display:flex;background:#111}
.uft-tug .a{background:linear-gradient(90deg,#7f1d1d,#ef4444);transition:width .25s}.uft-tug .b{background:linear-gradient(90deg,#3b82f6,#1e3a8a);transition:width .25s;flex:1}
.uft-fight{display:grid;grid-template-columns:1fr 1fr;position:relative}
.uft-side{position:relative;aspect-ratio:4/5;background:#111 center/cover no-repeat;cursor:pointer;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;touch-action:manipulation;overflow:hidden}
.uft-side::after{content:'';position:absolute;inset:0;background:linear-gradient(180deg,transparent 45%,rgba(0,0,0,.9))}
.uft-side.a{box-shadow:inset 0 0 0 4px rgba(239,68,68,.0)}.uft-side.a.lead{box-shadow:inset 0 0 0 4px #ef4444}.uft-side.b.lead{box-shadow:inset 0 0 0 4px #3b82f6}
.uft-side.win::before{content:'VENCEU';position:absolute;z-index:3;top:1rem;left:50%;transform:translateX(-50%) rotate(-6deg);font-family:Anton,Impact,sans-serif;font-size:2.4rem;color:#ffcc0d;border:4px solid #ffcc0d;padding:.1rem .8rem;border-radius:10px;background:rgba(0,0,0,.6)}
.uft-side.lose{filter:grayscale(.85) brightness(.6)}
.uft-info{position:absolute;z-index:2;left:0;right:0;bottom:0;padding:1rem;display:flex;flex-direction:column;gap:.2rem}
.uft-info .lb{font-size:.72rem;font-weight:900;letter-spacing:.15em;text-transform:uppercase;opacity:.85}
.uft-info .nm{font-family:Anton,Impact,sans-serif;font-size:clamp(1.2rem,3vw,1.9rem);line-height:1}
.uft-info .ig{font-size:.8rem;font-weight:800;color:#ffcc0d}
.uft-score{font-family:Anton,Impact,sans-serif;font-size:clamp(2.2rem,6vw,3.6rem);line-height:1;text-shadow:0 4px 20px rgba(0,0,0,.8)}
.uft-side.a .uft-score{color:#fecaca}.uft-side.b .uft-score{color:#bfdbfe}
.uft-vs{position:absolute;z-index:4;left:50%;top:50%;transform:translate(-50%,-50%);width:78px;height:78px;border-radius:50%;background:#000;border:3px solid #ffcc0d;display:grid;place-items:center;font-family:Anton,Impact,sans-serif;font-size:1.9rem;color:#ffcc0d;box-shadow:0 0 40px rgba(255,204,13,.5)}
.uft-pop{position:absolute;z-index:5;font-family:Anton,Impact,sans-serif;font-size:1.8rem;pointer-events:none;animation:uft-pop .8s ease-out forwards;text-shadow:0 2px 10px #000}
@keyframes uft-pop{to{transform:translateY(-90px) scale(1.4);opacity:0}}
.uft-taps{display:grid;grid-template-columns:1fr 1fr;gap:.6rem;padding:.8rem}
.uft-tap{font-family:Anton,Impact,sans-serif;font-size:clamp(1.3rem,4vw,2rem);letter-spacing:.04em;padding:1.1rem .5rem;border-radius:14px;border:none;color:#fff;cursor:pointer;touch-action:manipulation;user-select:none;-webkit-tap-highlight-color:transparent;transition:transform .05s}
.uft-tap:active{transform:scale(.95)}.uft-tap.a{background:linear-gradient(180deg,#ef4444,#991b1b);box-shadow:0 8px 0 #450a0a}.uft-tap.b{background:linear-gradient(180deg,#3b82f6,#1e3a8a);box-shadow:0 8px 0 #172554}
.uft-tap:disabled{opacity:.35;cursor:not-allowed;box-shadow:none}
.uft-over{position:absolute;inset:0;z-index:6;display:grid;place-items:center;background:rgba(0,0,0,.72);text-align:center;padding:1rem}
.uft-big{font-family:Anton,Impact,sans-serif;font-size:clamp(4rem,16vw,9rem);line-height:1;color:#ffcc0d;text-shadow:0 0 40px rgba(255,204,13,.7);animation:uft-zoom 1s ease-in-out infinite}
@keyframes uft-zoom{50%{transform:scale(1.08)}}
.uft-bottom{display:grid;grid-template-columns:1fr 300px;gap:0;border-top:1px solid rgba(255,255,255,.08)}
@media(max-width:800px){.uft-bottom{grid-template-columns:1fr}}
.uft-me{padding:.8rem 1rem;display:flex;gap:.6rem;align-items:center;flex-wrap:wrap;font-size:.85rem}
.uft-me input{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.15);color:#fff;border-radius:8px;padding:.45rem .6rem;width:150px}
.uft-feed{border-left:1px solid rgba(255,255,255,.08);padding:.6rem .8rem;max-height:170px;overflow:hidden;display:flex;flex-direction:column;gap:.25rem;font-size:.8rem}
.uft-feed div{animation:uft-in .3s both;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}@keyframes uft-in{from{opacity:0;transform:translateX(-10px)}}
.uft-feed .ta{color:#fca5a5}.uft-feed .tb{color:#93c5fd}
.uft-boosts{display:flex;gap:.5rem;flex-wrap:wrap;padding:0 1rem .9rem}
.uft-in{width:100%;padding:.75rem .85rem;border-radius:9px;border:1px solid rgba(255,255,255,.15);background:rgba(255,255,255,.04);color:#fff;font-size:.95rem;box-sizing:border-box}
.uft-lab{display:flex;flex-direction:column;gap:.35rem;font-size:.76rem;font-weight:800;color:rgba(255,255,255,.7);letter-spacing:.04em}
.uft-form{display:grid;grid-template-columns:1fr 1fr;gap:1rem}@media(max-width:700px){.uft-form{grid-template-columns:1fr}}
.uft-photo{aspect-ratio:4/5;border-radius:12px;background:#111 center/cover;border:1px dashed rgba(255,255,255,.25);display:grid;place-items:center;color:rgba(255,255,255,.5);font-size:.85rem;cursor:pointer;position:relative;overflow:hidden}
.uft-photo input{position:absolute;inset:0;opacity:0;cursor:pointer}
.uft-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:1rem}
.uft-mini{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:.5rem;background:#0b0b0f;border:1px solid rgba(255,255,255,.08);border-radius:14px;padding:.8rem;color:#fff;text-decoration:none}
.uft-mini:hover{border-color:#ffcc0d}
.uft-mini .p{aspect-ratio:1/1;border-radius:10px;background:#111 center/cover;position:relative}
.uft-mini .p span{position:absolute;bottom:.3rem;left:.3rem;right:.3rem;font-size:.7rem;font-weight:900;background:rgba(0,0,0,.7);border-radius:5px;padding:.15rem .3rem;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.uft-mini .p.w{box-shadow:0 0 0 3px #ffcc0d}
.uft-mini .v{font-family:Anton,Impact,sans-serif;text-align:center;font-size:.9rem;color:#ffcc0d}
.uft-mini .v b{display:block;font-size:1.2rem;color:#fff}
.uft-rank{width:100%;border-collapse:collapse}.uft-rank td{padding:.6rem .5rem;border-bottom:1px solid rgba(255,255,255,.06);font-size:.9rem}
.uft-av{width:38px;height:38px;border-radius:50%;background:#222 center/cover;display:inline-block;vertical-align:middle;margin-right:.6rem}
.uft-how{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:1rem}
.uft-how div{background:#0b0b0f;border:1px solid rgba(255,255,255,.08);border-radius:14px;padding:1.1rem}.uft-how b{font-family:Anton,Impact,sans-serif;font-size:1.4rem;color:#ffcc0d;display:block;margin-bottom:.3rem}
.uft-adm table{width:100%;border-collapse:collapse;font-size:.85rem}.uft-adm td{padding:.55rem .4rem;border-bottom:1px solid rgba(255,255,255,.07);vertical-align:middle}
`;
const Shell = ({ Header, children }) => <div className="uft"><style>{CSS}</style>{Header && <Header />}{children}</div>;

// ============ DADOS ============
async function fetchScore(id) {
  const { data } = await supabase.from('uft_score').select('*').eq('battle_id', id).maybeSingle();
  return data || { a: 0, b: 0, voters: 0 };
}

function useBattle(id) {
  const [b, setB] = useState(undefined);
  const [score, setScore] = useState({ a: 0, b: 0, voters: 0 });
  const [feed, setFeed] = useState([]);
  const mine = useRef({ a: 0, b: 0 }); // taps meus ainda não confirmados pelo servidor
  const load = useCallback(async () => {
    if (!id) return;
    const { data, error } = await supabase.from('uft_battles').select('*').eq('id', id).maybeSingle();
    if (error) { setB(null); return; }
    setB(data || null);
    if (data) setScore(await fetchScore(id));
  }, [id]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (!id) return;
    const ch = supabase.channel('uft-' + id)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'uft_taps', filter: `battle_id=eq.${id}` }, (p) => {
        const r = p.new;
        if (r.sid === sid) { mine.current[r.side] = Math.max(0, mine.current[r.side] - r.n); }
        else setScore(s => ({ ...s, [r.side]: s[r.side] + r.n }));
        setFeed(f => [{ k: r.id, voter: r.voter || 'Anônimo', side: r.side, n: r.n }, ...f].slice(0, 12));
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'uft_battles', filter: `id=eq.${id}` }, (p) => setB(p.new))
      .subscribe();
    // reforço: confere o placar real a cada 3s (se o tempo real falhar, continua funcionando)
    const t = setInterval(async () => {
      const s = await fetchScore(id);
      setScore(cur => ({ a: Math.max(s.a + mine.current.a, cur.a - 0), b: Math.max(s.b + mine.current.b, cur.b - 0), voters: s.voters }));
    }, 3000);
    return () => { supabase.removeChannel(ch); clearInterval(t); };
  }, [id]);
  return { b, setB, score, setScore, feed, setFeed, mine, reload: load };
}

// ============ ARENA ============
export function Arena({ id, compact }) {
  const { user } = useUser();
  const { b, score, setScore, feed, setFeed, mine } = useBattle(id);
  useTick(250);
  const [nick, setNick] = useState(() => { try { return localStorage.getItem('uft_nick') || ''; } catch { return ''; } });
  const [pops, setPops] = useState([]);
  const pend = useRef({ a: 0, b: 0 });
  const rate = useRef([]);
  const [err, setErr] = useState('');
  const myNick = (nick || user?.firstName || 'Anônimo').slice(0, 24);
  useEffect(() => { try { if (nick) localStorage.setItem('uft_nick', nick); } catch { /* sem storage */ } }, [nick]);
  // envia os taps acumulados em lote
  useEffect(() => {
    const t = setInterval(async () => {
      for (const side of ['a', 'b']) {
        let n = pend.current[side]; if (!n) continue;
        n = Math.min(40, n); pend.current[side] -= n;
        const { error } = await supabase.from('uft_taps').insert([{ battle_id: id, side, n, voter: myNick, sid }]);
        if (error) { mine.current[side] = Math.max(0, mine.current[side] - n); setScore(s => ({ ...s, [side]: Math.max(0, s[side] - n) })); if (!/row-level|policy/i.test(error.message)) setErr('Conexão instável, alguns taps não entraram.'); }
      }
    }, FLUSH_MS);
    return () => clearInterval(t);
  }, [id, myNick, mine, setScore]);
  if (b === undefined) return <div className="uft-card">Carregando batalha...</div>;
  if (b === null) return <div className="uft-note">{SQL_MSG}</div>;
  const ph = phaseOf(b);
  const total = score.a + score.b;
  const pa = total ? Math.round(score.a / total * 100) : 50;
  const left = ph === 'countdown' ? Math.ceil((new Date(b.starts_at) - now()) / 1000) : ph === 'fight' ? Math.ceil((new Date(b.ends_at) - now()) / 1000) : 0;
  const winner = ph === 'over' ? (score.a === score.b ? null : score.a > score.b ? 'a' : 'b') : null;
  const tap = (side, e) => {
    if (ph !== 'fight') return;
    const t = now(); rate.current = rate.current.filter(x => t - x < 1000);
    if (rate.current.length >= MAX_TAPS_PER_SEC) return;
    rate.current.push(t);
    pend.current[side]++; mine.current[side]++;
    setScore(s => ({ ...s, [side]: s[side] + 1 }));
    const r = e?.currentTarget?.getBoundingClientRect?.();
    const x = r ? (e.clientX || r.left + r.width / 2) - r.left : 100, y = r ? (e.clientY || r.top + r.height / 2) - r.top : 100;
    const k = t + Math.random();
    setPops(p => [...p.slice(-14), { k, side, x, y }]);
    setTimeout(() => setPops(p => p.filter(q => q.k !== k)), 800);
    if (rate.current.length === 1 && !pend.started) { pend.started = true; trackAction('uft_tap', b.theme); }
  };
  const share = async () => {
    const url = `${window.location.origin}/uft/b/${b.id}`;
    const text = `UFT ao vivo: ${b.a_label || b.a_name} x ${b.b_label || b.b_name} (${b.theme}). Entra e vota no tap!`;
    try { if (navigator.share) await navigator.share({ title: 'UFT · Ultimate Fight Tattoo', text, url }); else { await navigator.clipboard.writeText(`${text} ${url}`); alert('Link copiado!'); } } catch { /* cancelado */ }
  };
  const Side = ({ s }) => {
    const lead = ph === 'fight' && (s === 'a' ? score.a > score.b : score.b > score.a);
    return (
      <div className={`uft-side ${s} ${lead ? 'lead' : ''} ${winner === s ? 'win' : ''} ${winner && winner !== s ? 'lose' : ''}`} style={{ backgroundImage: `url("${b[s + '_photo'] || ''}")` }} onPointerDown={(e) => tap(s, e)}>
        {pops.filter(p => p.side === s).map(p => <span key={p.k} className="uft-pop" style={{ left: p.x - 14, top: p.y - 20, color: s === 'a' ? '#fca5a5' : '#93c5fd' }}>+1</span>)}
        <div className="uft-info">
          <span className="uft-score">{score[s]}</span>
          {b[s + '_label'] && <span className="lb">{b[s + '_label']}</span>}
          <span className="nm">{b[s + '_name'] || 'Aguardando desafiante'}</span>
          {b[s + '_ig'] && <a className="ig" href={`https://instagram.com/${b[s + '_ig']}`} target="_blank" rel="noreferrer" onPointerDown={e => e.stopPropagation()}>@{b[s + '_ig']}</a>}
        </div>
      </div>
    );
  };
  return (
    <div className="uft-arena">
      <div className="uft-top">
        <span style={{ display: 'flex', gap: '.7rem', alignItems: 'center', flexWrap: 'wrap' }}>
          {ph === 'fight' && <span className="uft-live"><i /> AO VIVO</span>}
          {ph === 'countdown' && <span className="uft-live" style={{ background: '#ca8a04' }}><i /> VAI COMEÇAR</span>}
          {ph === 'over' && <span className="uft-live" style={{ background: '#374151' }}>ENCERRADA</span>}
          <span className="uft-theme">{b.theme}</span>
        </span>
        <span className={`uft-timer ${ph === 'fight' && left <= 10 ? 'hot' : ''}`}>{ph === 'fight' ? `0:${String(Math.max(0, left)).padStart(2, '0')}` : ph === 'countdown' ? `${left}s` : ph === 'over' ? 'FIM' : '--'}</span>
        <span className="uft-muted" style={{ fontSize: '.8rem' }}><Users size={13} style={{ verticalAlign: -2 }} /> {score.voters} votando</span>
      </div>
      <div className="uft-tug"><div className="a" style={{ width: `${pa}%` }} /><div className="b" /></div>
      <div className="uft-fight">
        {Side({ s: 'a' })}
        {Side({ s: 'b' })}
        <div className="uft-vs">VS</div>
        {ph === 'countdown' && <div className="uft-over"><div><div className="uft-big">{left}</div><p style={{ fontWeight: 900 }}>Prepara o dedo. Quando zerar, toca sem parar no teu favorito!</p></div></div>}
        {ph === 'over' && (
          <div className="uft-over" style={{ background: 'rgba(0,0,0,.55)', pointerEvents: 'none' }}>
            <div>
              <div className="uft-big" style={{ fontSize: 'clamp(2.4rem,8vw,4.5rem)', animation: 'none' }}>{winner ? `${(b[winner + '_name'] || '').split(' ')[0]} VENCEU` : 'EMPATE'}</div>
              <p style={{ fontWeight: 900, fontSize: '1.1rem' }}>{score.a} x {score.b} taps · {score.voters} pessoas votaram</p>
            </div>
          </div>
        )}
        {(ph === 'draft' || ph === 'open' || ph === 'ready') && <div className="uft-over"><div><Swords size={44} color="#ffcc0d" /><p style={{ fontWeight: 900, fontSize: '1.1rem' }}>{ph === 'open' ? 'Esperando o desafiante aceitar.' : 'Batalha ainda não começou.'}</p></div></div>}
      </div>
      <div className="uft-taps">
        <button className="uft-tap a" disabled={ph !== 'fight'} onPointerDown={(e) => tap('a', e)}>TAP {(b.a_name || 'A').split(' ')[0].toUpperCase()}</button>
        <button className="uft-tap b" disabled={ph !== 'fight'} onPointerDown={(e) => tap('b', e)}>TAP {(b.b_name || 'B').split(' ')[0].toUpperCase()}</button>
      </div>
      {BOOSTS_ON && ph === 'fight' && (
        <div className="uft-boosts">{BOOSTS.map(x => <button key={x.n} className="uft-btn sm"><Zap size={13} /> +{x.n} taps · {x.price}</button>)}</div>
      )}
      {!compact && (
        <div className="uft-bottom">
          <div className="uft-me">
            <span>Teu apelido:</span><input value={nick} maxLength={24} placeholder={user?.firstName || 'Anônimo'} onChange={e => setNick(e.target.value)} />
            <button className="uft-btn ghost sm" onClick={share}><Share2 size={13} /> Chamar a galera</button>
            {err && <span style={{ color: '#fca5a5' }}>{err}</span>}
          </div>
          <div className="uft-feed">
            {feed.length === 0 && <span className="uft-muted">Quem votar aparece aqui ao vivo.</span>}
            {feed.map(f => <div key={f.k} className={f.side === 'a' ? 'ta' : 'tb'}><b>{f.voter}</b> mandou +{f.n} pra {(b[f.side + '_name'] || '').split(' ')[0]}</div>)}
          </div>
        </div>
      )}
    </div>
  );
}

// ============ CARDS / LISTAS ============
function MiniBattle({ b, score }) {
  const ph = phaseOf(b);
  const w = ph === 'over' && score ? (score.a === score.b ? null : score.a > score.b ? 'a' : 'b') : null;
  return (
    <Link className="uft-mini" to={`/uft/b/${b.id}`}>
      <div className={`p ${w === 'a' ? 'w' : ''}`} style={{ backgroundImage: `url("${b.a_photo || ''}")` }}><span>{b.a_name || '?'}</span></div>
      <div className="v">{b.theme}<b>{ph === 'over' && score ? `${score.a}x${score.b}` : ph === 'fight' ? 'AO VIVO' : ph === 'countdown' ? 'JÁ JÁ' : b.starts_at && ph !== 'over' ? new Date(b.starts_at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'VS'}</b></div>
      <div className={`p ${w === 'b' ? 'w' : ''}`} style={{ backgroundImage: `url("${b.b_photo || ''}")` }}><span>{b.b_name || 'aguardando'}</span></div>
    </Link>
  );
}

function useBattles() {
  const [list, setList] = useState(null);
  const [scores, setScores] = useState({});
  const [off, setOff] = useState(false);
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('uft_battles').select('*').in('status', ['live', 'ready', 'open']).order('starts_at', { ascending: false, nullsFirst: false }).limit(60);
    if (error) { setOff(true); setList([]); return; }
    setList(data || []);
    const ids = (data || []).map(x => x.id);
    if (ids.length) { const s = await supabase.from('uft_score').select('*').in('battle_id', ids); setScores(Object.fromEntries((s.data || []).map(x => [x.battle_id, x]))); }
  }, []);
  useEffect(() => {
    load();
    const ch = supabase.channel('uft-battles').on('postgres_changes', { event: '*', schema: 'public', table: 'uft_battles' }, () => load()).subscribe();
    const t = setInterval(load, 20000);
    return () => { supabase.removeChannel(ch); clearInterval(t); };
  }, [load]);
  return { list, scores, off, reload: load };
}

// ============ PÁGINA PRINCIPAL ============
export function UFTHome({ Header }) {
  const navigate = useNavigate();
  const { list, scores, off } = useBattles();
  const [fighters, setFighters] = useState([]);
  useTick(1000);
  useEffect(() => { supabase.from('uft_fighters').select('*').order('wins', { ascending: false }).order('taps', { ascending: false }).limit(15).then(({ data }) => setFighters(data || [])); }, []);
  const live = (list || []).filter(b => b.status === 'live');
  const current = live.filter(b => ['fight', 'countdown'].includes(phaseOf(b))).sort((x, y) => new Date(x.starts_at) - new Date(y.starts_at))[0]
    || live.filter(b => phaseOf(b) === 'over' && now() - new Date(b.ends_at) < 5 * 60000).sort((x, y) => new Date(y.ends_at) - new Date(x.ends_at))[0];
  const results = live.filter(b => phaseOf(b) === 'over' && b.id !== current?.id).sort((x, y) => new Date(y.ends_at) - new Date(x.ends_at)).slice(0, 12);
  const waiting = (list || []).filter(b => b.status === 'ready' || b.status === 'open');
  return (
    <Shell Header={Header}>
      <section className="uft-hero"><div className="uft-wrap">
        <span className="uft-kick">Mestres da Tattoo apresenta</span>
        <h1 className="uft-logo"><span className="r">ULTIMATE</span> FIGHT <span className="b">TATTOO</span></h1>
        <p className="uft-sub">Duas tattoos, um tema, <b>1 minuto</b>. Quem estiver assistindo decide no dedo: toca sem parar no teu favorito e vê o placar virar ao vivo.</p>
        <div style={{ display: 'flex', gap: '.7rem', justifyContent: 'center', flexWrap: 'wrap', marginTop: '1.4rem' }}>
          <button className="uft-btn red" onClick={() => { trackAction('uft_desafio_cta'); navigate('/uft/desafio'); }}><Swords size={16} /> Desafiar um tatuador</button>
          <a className="uft-btn ghost" href="#ranking"><Trophy size={16} /> Ranking dos lutadores</a>
        </div>
      </div></section>

      <div className="uft-wrap" style={{ paddingBottom: '5rem' }}>
        {off && <div className="uft-note" style={{ marginTop: '1rem' }}>O UFT abre em breve. Fica de olho no @mestresdatattoo.</div>}

        <section className="uft-sec">
          {current ? <><h2 className="uft-h2">{phaseOf(current) === 'over' ? 'Acabou de acontecer' : 'No ringue agora'}</h2><Arena id={current.id} /></>
            : list && <div className="uft-card" style={{ textAlign: 'center', padding: '2.5rem 1rem' }}>
              <Swords size={42} color="#ffcc0d" />
              <h2 className="uft-h2" style={{ marginTop: '.6rem' }}>Nenhuma luta rolando agora</h2>
              <p className="uft-muted">As batalhas são anunciadas nos stories do @mestresdatattoo. Quando começar, ela aparece aqui sozinha, sem precisar recarregar.</p>
            </div>}
        </section>

        {live.filter(b => phaseOf(b) === 'countdown' && b.id !== current?.id).length > 0 && (
          <section className="uft-sec">
            <h2 className="uft-h2">Próximas lutas</h2>
            <div className="uft-list">{live.filter(b => phaseOf(b) === 'countdown' && b.id !== current?.id).map(b => <MiniBattle key={b.id} b={b} />)}</div>
          </section>
        )}

        <section className="uft-sec">
          <h2 className="uft-h2">Como funciona</h2>
          <div className="uft-how">
            <div><b>1 · O tema</b>Toda semana sai um tema: Marvel, anime, old school, animais... Duas tattoos do mesmo tema se enfrentam.</div>
            <div><b>2 · 1 minuto</b>A luta começa ao vivo aqui no site. Cronômetro rodando, placar subindo na tela de todo mundo.</div>
            <div><b>3 · Tap tap</b>Toca quantas vezes quiser na tattoo que você quer ver vencer. Cada toque é um voto.</div>
            <div><b>4 · Desafie</b>Tatuador pode desafiar outro com a foto da própria tattoo. Aceitou, é luta.</div>
          </div>
        </section>

        {waiting.length > 0 && (
          <section className="uft-sec">
            <h2 className="uft-h2">Desafios na mesa</h2>
            <div className="uft-list">{waiting.map(b => <MiniBattle key={b.id} b={b} />)}</div>
          </section>
        )}

        {results.length > 0 && (
          <section className="uft-sec">
            <h2 className="uft-h2">Resultados</h2>
            <div className="uft-list">{results.map(b => <MiniBattle key={b.id} b={b} score={scores[b.id]} />)}</div>
          </section>
        )}

        <section className="uft-sec" id="ranking">
          <h2 className="uft-h2"><Crown size={24} style={{ verticalAlign: -3, color: '#ffcc0d' }} /> Ranking dos lutadores</h2>
          {fighters.length === 0 ? <p className="uft-muted">O ranking aparece depois da primeira luta.</p> : (
            <table className="uft-rank"><tbody>
              {fighters.map((f, i) => (
                <tr key={f.ig}><td style={{ width: 40, fontFamily: 'Anton,Impact', color: i < 3 ? '#ffcc0d' : '#888' }}>{i + 1}º</td>
                  <td><span className="uft-av" style={{ backgroundImage: `url("${f.photo || ''}")` }} /><b>{f.name}</b> <a href={`https://instagram.com/${f.ig}`} target="_blank" rel="noreferrer" style={{ color: '#ffcc0d', fontSize: '.8rem' }}>@{f.ig}</a></td>
                  <td style={{ textAlign: 'right', fontWeight: 900 }}>{f.wins}V · {f.losses}D</td>
                  <td style={{ textAlign: 'right' }} className="uft-muted">{f.taps} taps</td></tr>
              ))}
            </tbody></table>
          )}
        </section>
      </div>
    </Shell>
  );
}

export function UFTBattlePage({ Header }) {
  const { id } = useParams();
  return (
    <Shell Header={Header}>
      <section className="uft-hero" style={{ paddingBottom: '1rem' }}><div className="uft-wrap"><Link to="/uft" className="uft-kick" style={{ textDecoration: 'none' }}>← Ultimate Fight Tattoo</Link></div></section>
      <div className="uft-wrap" style={{ paddingBottom: '5rem' }}><Arena id={id} /><BattleActions id={id} /></div>
    </Shell>
  );
}

// Botão de começar para os dois lutadores de um desafio (ou admin)
function BattleActions({ id }) {
  const { user } = useUser();
  const [b, setB] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { supabase.from('uft_battles').select('*').eq('id', id).maybeSingle().then(({ data }) => setB(data)); }, [id]);
  if (!b || !user) return null;
  const isAdmin = ADMIN_EMAILS.includes(user.primaryEmailAddress?.emailAddress);
  const mine = b.created_by === user.id || b.accepted_by === user.id;
  if (b.status === 'open' && b.created_by === user.id) return <div className="uft-card" style={{ marginTop: '1rem' }}>Mande este link para o teu adversário aceitar: <b style={{ color: '#ffcc0d' }}>{window.location.origin}/uft/aceitar/{b.id}</b></div>;
  if (b.status !== 'ready' || !(mine || isAdmin)) return null;
  const start = async () => {
    setBusy(true);
    const st = new Date(Date.now() + COUNTDOWN_SEC * 1000);
    await supabase.from('uft_battles').update({ status: 'live', starts_at: st.toISOString(), ends_at: new Date(st.getTime() + (b.duration_sec || 60) * 1000).toISOString() }).eq('id', b.id);
    trackAction('uft_start', b.theme);
    window.location.reload();
  };
  return (
    <div className="uft-card" style={{ marginTop: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
      <span>Os dois lados estão prontos. Chama a galera no story e solta a luta: começa {COUNTDOWN_SEC}s depois do clique e dura {b.duration_sec || 60}s.</span>
      <button className="uft-btn red" disabled={busy} onClick={start}><Play size={15} /> Começar a luta</button>
    </div>
  );
}

// ============ FORM DE LADO (foto + dados) ============
function SideForm({ v, set, title }) {
  const [busy, setBusy] = useState(false);
  const up = async (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    setBusy(true);
    try { const r = await uploadMedia(f, 'uft'); set({ ...v, photo: r.url }); } catch (er) { alert(er.message); }
    setBusy(false);
  };
  return (
    <div style={{ display: 'grid', gap: '.8rem' }}>
      <b style={{ fontFamily: 'Anton,Impact', fontSize: '1.2rem', letterSpacing: '.03em' }}>{title}</b>
      <label className="uft-photo" style={{ backgroundImage: v.photo ? `url("${v.photo}")` : 'none' }}>
        {!v.photo && <span><Upload size={18} /> {busy ? 'Enviando...' : 'Foto da tattoo'}</span>}
        <input type="file" accept="image/*" onChange={up} />
      </label>
      <label className="uft-lab">NOME DO TATUADOR<input className="uft-in" value={v.name || ''} onChange={e => set({ ...v, name: e.target.value })} /></label>
      <label className="uft-lab">INSTAGRAM<input className="uft-in" placeholder="@perfil" value={v.ig || ''} onChange={e => set({ ...v, ig: e.target.value })} /></label>
      <label className="uft-lab">PERSONAGEM / NOME DA TATTOO<input className="uft-in" placeholder="Ex.: Homem-Aranha" value={v.label || ''} onChange={e => set({ ...v, label: e.target.value })} /></label>
    </div>
  );
}
const sideRow = (s, v) => ({ [s + '_name']: (v.name || '').trim(), [s + '_ig']: normIg(v.ig) || null, [s + '_photo']: v.photo || null, [s + '_label']: (v.label || '').trim() || null });
const sideOk = (v) => v.photo && (v.name || '').trim() && normIg(v.ig);

// ============ DESAFIO ============
export function UFTDesafio({ Header }) {
  const { user, isLoaded, isSignedIn } = useUser();
  const navigate = useNavigate();
  const [theme, setTheme] = useState('');
  const [me, setMe] = useState({});
  const [opp, setOpp] = useState('');
  const [msg, setMsg] = useState('');
  const [created, setCreated] = useState(null);
  const [mine, setMine] = useState([]);
  useEffect(() => { if (user) { setMe(m => ({ name: user.fullName || '', ...m })); supabase.from('uft_battles').select('*').or(`created_by.eq.${user.id},accepted_by.eq.${user.id}`).order('created_at', { ascending: false }).then(({ data }) => setMine(data || [])); } }, [user]);
  const send = async () => {
    if (!theme.trim()) return setMsg('Escolha o tema da luta.');
    if (!sideOk(me)) return setMsg('Coloque a foto da tua tattoo, teu nome e teu Instagram.');
    const { data, error } = await supabase.from('uft_battles').insert([{ theme: theme.trim(), kind: 'challenge', status: 'open', ...sideRow('a', me), b_ig: normIg(opp) || null, created_by: user.id }]).select().single();
    if (error) return setMsg(/relation|does not exist/i.test(error.message) ? SQL_MSG : error.message);
    trackAction('uft_desafio', theme); setCreated(data);
  };
  const link = created ? `${window.location.origin}/uft/aceitar/${created.id}` : '';
  let body;
  if (!isLoaded) body = <p>Carregando...</p>;
  else if (!isSignedIn) body = <div className="uft-card" style={{ maxWidth: 460 }}><h2 className="uft-h2" style={{ fontSize: '1.5rem' }}>Entre para desafiar</h2><p className="uft-muted">Crie sua conta em 30 segundos e monte teu desafio.</p><SignInButton mode="modal"><button className="uft-btn red">Entrar / criar conta</button></SignInButton></div>;
  else if (created) body = (
    <div className="uft-card" style={{ maxWidth: 640 }}>
      <h2 className="uft-h2" style={{ fontSize: '1.6rem' }}>Desafio lançado! 🥊</h2>
      <p>Manda este link para {opp ? <b>@{normIg(opp)}</b> : 'quem você quer enfrentar'}. Quando aceitar com a foto da tattoo dele, vocês dois podem soltar a luta.</p>
      <input className="uft-in" readOnly value={link} onFocus={e => e.target.select()} />
      <div style={{ display: 'flex', gap: '.6rem', marginTop: '.8rem', flexWrap: 'wrap' }}>
        <button className="uft-btn" onClick={() => navigator.clipboard?.writeText(link)}>Copiar link</button>
        <a className="uft-btn ghost" href={`https://wa.me/?text=${encodeURIComponent(`Te desafio no UFT (Ultimate Fight Tattoo), tema ${created.theme}. Aceita aqui: ${link}`)}`} target="_blank" rel="noreferrer">Mandar no WhatsApp</a>
        <button className="uft-btn ghost" onClick={() => navigate(`/uft/b/${created.id}`)}>Ver a luta</button>
      </div>
    </div>
  );
  else body = (
    <div className="uft-card" style={{ display: 'grid', gap: '1.2rem', maxWidth: 820 }}>
      <label className="uft-lab">TEMA DA LUTA<input className="uft-in" placeholder="Ex.: Marvel, Anime, Old School, Caveiras" value={theme} onChange={e => setTheme(e.target.value)} /></label>
      <div className="uft-form">
        <SideForm v={me} set={setMe} title="Tua tattoo" />
        <div style={{ display: 'grid', gap: '.8rem', alignContent: 'start' }}>
          <b style={{ fontFamily: 'Anton,Impact', fontSize: '1.2rem', letterSpacing: '.03em' }}>Quem você desafia?</b>
          <label className="uft-lab">INSTAGRAM DO ADVERSÁRIO (opcional)<input className="uft-in" placeholder="@adversario" value={opp} onChange={e => setOpp(e.target.value)} /></label>
          <p className="uft-muted" style={{ fontSize: '.88rem', lineHeight: 1.5 }}>Você recebe um link para mandar pra ele. Ele entra, coloca a foto da tattoo dele do mesmo tema e aceita. Aí qualquer um dos dois solta a luta de 1 minuto, ao vivo aqui no site.</p>
          <p className="uft-muted" style={{ fontSize: '.88rem', lineHeight: 1.5 }}>Use só foto de trabalho teu. Sem montagem, sem trampo dos outros.</p>
        </div>
      </div>
      <div style={{ display: 'flex', gap: '.8rem', alignItems: 'center', flexWrap: 'wrap' }}><button className="uft-btn red" onClick={send}><Swords size={15} /> Lançar desafio</button>{msg && <span style={{ color: '#fca5a5' }}>{msg}</span>}</div>
    </div>
  );
  return (
    <Shell Header={Header}>
      <section className="uft-hero" style={{ paddingBottom: '1rem' }}><div className="uft-wrap"><Link to="/uft" className="uft-kick" style={{ textDecoration: 'none' }}>← Ultimate Fight Tattoo</Link><h1 className="uft-logo" style={{ fontSize: 'clamp(2.4rem,7vw,4.5rem)' }}>DESAFIE <span className="r">UM</span> TATUADOR</h1></div></section>
      <div className="uft-wrap" style={{ paddingBottom: '4rem' }}>
        {body}
        {mine.length > 0 && !created && <section className="uft-sec"><h2 className="uft-h2" style={{ fontSize: '1.5rem' }}>Minhas lutas</h2><div className="uft-list">{mine.map(b => <MiniBattle key={b.id} b={b} />)}</div></section>}
      </div>
    </Shell>
  );
}

export function UFTAceitar({ Header }) {
  const { id } = useParams();
  const { user, isLoaded, isSignedIn } = useUser();
  const navigate = useNavigate();
  const [b, setB] = useState(undefined);
  const [v, setV] = useState({});
  const [msg, setMsg] = useState('');
  useEffect(() => { supabase.from('uft_battles').select('*').eq('id', id).maybeSingle().then(({ data }) => { setB(data || null); if (data?.b_ig) setV(x => ({ ...x, ig: data.b_ig })); }); }, [id]);
  useEffect(() => { if (user) setV(x => ({ name: user.fullName || '', ...x })); }, [user]);
  const accept = async () => {
    if (!sideOk(v)) return setMsg('Coloque a foto da tua tattoo, teu nome e teu Instagram.');
    if (b.created_by === user.id) return setMsg('Você não pode aceitar o próprio desafio.');
    const { error } = await supabase.from('uft_battles').update({ ...sideRow('b', v), status: 'ready', accepted_by: user.id }).eq('id', id).eq('status', 'open');
    if (error) return setMsg(error.message);
    trackAction('uft_aceite', b.theme); navigate(`/uft/b/${id}`);
  };
  let body;
  if (b === undefined || !isLoaded) body = <p>Carregando...</p>;
  else if (!b) body = <div className="uft-note">Desafio não encontrado.</div>;
  else if (b.status !== 'open') body = <div className="uft-card">Esse desafio já foi aceito. <Link to={`/uft/b/${id}`} style={{ color: '#ffcc0d' }}>Ver a luta</Link></div>;
  else if (!isSignedIn) body = <div className="uft-card" style={{ maxWidth: 460 }}><p><b>{b.a_name}</b> te desafiou no tema <b>{b.theme}</b>. Entre para aceitar.</p><SignInButton mode="modal"><button className="uft-btn red">Entrar / criar conta</button></SignInButton></div>;
  else body = (
    <div className="uft-card" style={{ display: 'grid', gap: '1.2rem', maxWidth: 820 }}>
      <p style={{ margin: 0, fontSize: '1.05rem' }}><b>{b.a_name}</b> (@{b.a_ig}) te desafiou. Tema: <b style={{ color: '#ffcc0d' }}>{b.theme}</b>{b.a_label ? `, com ${b.a_label}` : ''}.</p>
      <div className="uft-form">
        <div><b style={{ fontFamily: 'Anton,Impact', fontSize: '1.2rem' }}>A tattoo dele</b><div className="uft-photo" style={{ backgroundImage: `url("${b.a_photo}")`, marginTop: '.8rem' }} /></div>
        <SideForm v={v} set={setV} title="Tua tattoo" />
      </div>
      <div style={{ display: 'flex', gap: '.8rem', alignItems: 'center', flexWrap: 'wrap' }}><button className="uft-btn red" onClick={accept}><Swords size={15} /> Aceitar a luta</button>{msg && <span style={{ color: '#fca5a5' }}>{msg}</span>}</div>
    </div>
  );
  return (
    <Shell Header={Header}>
      <section className="uft-hero" style={{ paddingBottom: '1rem' }}><div className="uft-wrap"><Link to="/uft" className="uft-kick" style={{ textDecoration: 'none' }}>← Ultimate Fight Tattoo</Link><h1 className="uft-logo" style={{ fontSize: 'clamp(2.4rem,7vw,4.5rem)' }}>TE <span className="r">DESAFIARAM</span></h1></div></section>
      <div className="uft-wrap" style={{ paddingBottom: '4rem' }}>{body}</div>
    </Shell>
  );
}

// ============ ADMIN ============
export function UFTAdmin() {
  const [rows, setRows] = useState(null);
  const [scores, setScores] = useState({});
  const [err, setErr] = useState(false);
  const [theme, setTheme] = useState('');
  const [a, setA] = useState({});
  const [b, setB] = useState({});
  const [dur, setDur] = useState(60);
  const [msg, setMsg] = useState('');
  const [when, setWhen] = useState({});
  useTick(1000);
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('uft_battles').select('*').neq('status', 'canceled').order('created_at', { ascending: false }).limit(80);
    if (error) { setErr(true); return; }
    setRows(data || []);
    const ids = (data || []).map(x => x.id);
    if (ids.length) { const s = await supabase.from('uft_score').select('*').in('battle_id', ids); setScores(Object.fromEntries((s.data || []).map(x => [x.battle_id, x]))); }
  }, []);
  useEffect(() => { load(); const t = setInterval(load, 5000); return () => clearInterval(t); }, [load]);
  const create = async () => {
    if (!theme.trim() || !sideOk(a) || !sideOk(b)) return setMsg('Preencha o tema e os dois lados (foto, nome e Instagram).');
    const { error } = await supabase.from('uft_battles').insert([{ theme: theme.trim(), kind: 'official', status: 'ready', duration_sec: Number(dur) || 60, ...sideRow('a', a), ...sideRow('b', b) }]);
    if (error) return setMsg(error.message);
    setMsg('Batalha criada! Solte quando quiser.'); setA({}); setB({}); load();
  };
  const startAt = async (row, date) => {
    const st = date || new Date(Date.now() + COUNTDOWN_SEC * 1000);
    await supabase.from('uft_battles').update({ status: 'live', starts_at: st.toISOString(), ends_at: new Date(st.getTime() + (row.duration_sec || 60) * 1000).toISOString() }).eq('id', row.id);
    load();
  };
  const setStatus = async (row, status) => { await supabase.from('uft_battles').update({ status }).eq('id', row.id); load(); };
  const del = async (row) => { if (!window.confirm('Apagar essa batalha e todos os votos dela? Não dá para desfazer.')) return; await supabase.from('uft_battles').delete().eq('id', row.id); load(); };
  if (err) return <div className="uft"><style>{CSS}</style><div className="uft-note">{SQL_MSG}</div></div>;
  return (
    <div className="uft uft-adm" style={{ background: 'transparent', minHeight: 0 }}>
      <style>{CSS}</style>
      <div className="uft-card" style={{ display: 'grid', gap: '1rem', marginBottom: '1.5rem' }}>
        <h3 style={{ margin: 0 }}><Swords size={16} style={{ verticalAlign: -2, color: '#ffcc0d' }} /> Nova batalha UFT</h3>
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '1rem' }}>
          <label className="uft-lab">TEMA<input className="uft-in" placeholder="Ex.: Marvel" value={theme} onChange={e => setTheme(e.target.value)} /></label>
          <label className="uft-lab">DURAÇÃO (segundos)<input className="uft-in" type="number" min={20} max={600} value={dur} onChange={e => setDur(e.target.value)} /></label>
        </div>
        <div className="uft-form"><SideForm v={a} set={setA} title="Lado vermelho" /><SideForm v={b} set={setB} title="Lado azul" /></div>
        <div style={{ display: 'flex', gap: '.8rem', alignItems: 'center' }}><button className="uft-btn red" onClick={create}>Criar batalha</button>{msg && <span className="uft-muted">{msg}</span>}</div>
      </div>
      <div className="uft-card">
        <h3 style={{ marginTop: 0 }}>Batalhas</h3>
        {!rows ? <p>Carregando...</p> : !rows.length ? <p className="uft-muted">Nenhuma batalha ainda.</p> : (
          <table><tbody>
            {rows.map(r => {
              const ph = phaseOf(r); const s = scores[r.id] || { a: 0, b: 0, voters: 0 };
              return (
                <tr key={r.id}>
                  <td><b>{r.theme}</b><br /><span className="uft-muted">{r.kind === 'challenge' ? 'desafio' : 'oficial'}</span></td>
                  <td>{r.a_name || '?'} <span className="uft-muted">x</span> {r.b_name || 'aguardando'}</td>
                  <td style={{ whiteSpace: 'nowrap' }}><b>{s.a} x {s.b}</b><br /><span className="uft-muted">{s.voters} votantes</span></td>
                  <td style={{ whiteSpace: 'nowrap' }}>{{ draft: 'rascunho', open: 'esperando aceite', ready: 'pronta', countdown: `começa em ${Math.ceil((new Date(r.starts_at) - now()) / 1000)}s`, fight: 'AO VIVO', over: 'encerrada', canceled: 'cancelada' }[ph] || ph}</td>
                  <td style={{ display: 'flex', gap: '.35rem', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                    <Link className="uft-btn ghost sm" to={`/uft/b/${r.id}`} target="_blank">Ver</Link>
                    {r.status === 'ready' && r.b_photo && <button className="uft-btn red sm" onClick={() => startAt(r)}><Play size={12} /> Soltar agora</button>}
                    {r.status === 'ready' && <><input type="datetime-local" className="uft-in" style={{ width: 190, padding: '.35rem' }} value={when[r.id] || ''} onChange={e => setWhen({ ...when, [r.id]: e.target.value })} /><button className="uft-btn sm" disabled={!when[r.id]} onClick={() => startAt(r, new Date(when[r.id]))}><Clock size={12} /> Agendar</button></>}
                    {ph === 'countdown' && <button className="uft-btn ghost sm" onClick={() => setStatus(r, 'ready')}><X size={12} /> Segurar</button>}
                    <button className="uft-btn ghost sm" onClick={() => del(r)}><Trash2 size={12} /></button>
                  </td>
                </tr>
              );
            })}
          </tbody></table>
        )}
        <p className="uft-muted" style={{ fontSize: '.8rem', marginBottom: 0 }}>"Soltar agora" dá {COUNTDOWN_SEC}s de contagem na tela de todo mundo e a luta começa. Para revanche, crie outra batalha.</p>
      </div>
    </div>
  );
}
