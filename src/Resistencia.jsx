import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { useUser } from '@clerk/clerk-react';
import { SignInButton } from './AuthPage';
import { Flame, Trophy, Users, Check, X, ExternalLink, MessageCircle, AtSign, Send, Shield, Clock, Upload, Star } from 'lucide-react';
import { supabase } from './supabaseClient';
import { uploadMedia } from './tattooweek/twData';
import { trackAction } from './analytics';

// ================= REGRAS =================
export const ACTIONS = {
  follow: { pts: 2, label: 'Seguir o perfil' },
  like: { pts: 1, label: 'Curtir o post' },
  comment: { pts: 3, label: 'Comentar algo sobre o trabalho', proof: 'Cole aqui o comentário que você fez' },
  save: { pts: 2, label: 'Salvar o post' },
  share: { pts: 4, label: 'Compartilhar no seu story marcando o artista' },
  profile: { pts: 2, label: 'Curtir 2 posts antigos do perfil' },
  story_like: { pts: 1, label: 'Curtir o story' },
  story_reply: { pts: 3, label: 'Responder o story', proof: 'Cole aqui a resposta que você mandou' },
};
const POST_ACTIONS = { post: ['like', 'comment', 'save', 'share', 'profile'], story: ['story_like', 'story_reply'] };
const QUEUE_POSTS = 8;      // posts na fila do dia
const QUEUE_FOLLOWS = 10;   // perfis para seguir por dia
const REQUIRED = 0.7;       // % da fila que precisa cumprir para divulgar um post novo
const POST_BONUS = 2;       // pontos por dia em que divulga um post
const ADMIN_EMAILS = ['yurilojavirtual@gmail.com'];
export const PAGE_IG = 'mestresdatattoo'; // posts da página entram em 1º na fila de todos
const notPage = (r) => r.instagram !== PAGE_IG;
const disp = (m) => m?.instagram === PAGE_IG ? { ...m, name: 'Mestres da Tattoo', photo_url: '/fotos artistas/logo mestres.png' } : m;

// ================= UTILIDADES =================
export const normIg = (v) => (v || '').trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/[/?#].*$/, '').replace(/^@/, '').toLowerCase();
const igUrl = (h) => `https://instagram.com/${normIg(h)}`;
const waDigits = (v) => { const d = (v || '').replace(/\D/g, ''); return d.length === 10 || d.length === 11 ? '55' + d : d; };
const waUrl = (v, name) => `https://wa.me/${waDigits(v)}?text=${encodeURIComponent(`Oi ${name || ''}! Te encontrei na Resistência do Mestres da Tattoo.`)}`;
const daySP = (d = new Date()) => new Date(d).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const postKind = (url) => (/instagram\.com\/stories\//i.test(url) ? 'story' : 'post');
const isIgPost = (url) => /^https?:\/\/(www\.)?instagram\.com\/(p|reel|reels|tv|stories)\/[^\s]+/i.test((url || '').trim());
function weekEnd() {
  const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }));
  const daysLeft = (7 - ((now.getDay() + 6) % 7)) % 7 || 7;
  const end = new Date(now); end.setDate(now.getDate() + daysLeft); end.setHours(0, 0, 0, 0);
  return end - now;
}
function weekStartDate() {
  const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }));
  now.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  return now.toLocaleDateString('sv-SE');
}
const fmtLeft = (ms) => { const h = Math.floor(ms / 3600000); return h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : `${h}h ${Math.floor((ms % 3600000) / 60000)}min`; };
const words = (s) => (s || '').trim().split(/\s+/).filter(Boolean).length;
const ago = (d) => { const m = Math.max(0, Math.round((Date.now() - new Date(d)) / 60000)); if (m < 1) return 'agora'; if (m < 60) return `há ${m} min`; const h = Math.round(m / 60); if (h < 24) return `há ${h}h`; return `há ${Math.round(h / 24)}d`; };
const VERB = { like: 'curtiu o post de', comment: 'comentou no post de', save: 'salvou o post de', share: 'compartilhou o post de', profile: 'curtiu posts antigos de', follow: 'começou a seguir', story_like: 'curtiu o story de', story_reply: 'respondeu o story de' };
const ICON = { like: '♥', comment: '💬', save: '🔖', share: '↗', profile: '♥♥', follow: '+', story_like: '♥', story_reply: '💬' };
export const LEVELS = [
  { name: 'Recruta', min: 0, color: '#9ca3af' },
  { name: 'Resistente', min: 50, color: '#ff4d4d' },
  { name: 'Guerrilha', min: 150, color: '#f97316' },
  { name: 'Veterano', min: 400, color: '#ffcc0d' },
  { name: 'Lenda', min: 1000, color: '#fde68a' },
];
export function levelOf(pts = 0) {
  let i = 0; LEVELS.forEach((l, k) => { if (pts >= l.min) i = k; });
  const cur = LEVELS[i], next = LEVELS[i + 1];
  return { ...cur, idx: i, next, pct: next ? Math.min(1, (pts - cur.min) / (next.min - cur.min)) : 1, toNext: next ? next.min - pts : 0 };
}
const LevelBadge = ({ pts }) => { const l = levelOf(pts); return <span className="rs-lvl" style={{ '--c': l.color }}>{l.name}</span>; };
function streakOf(dates) {
  const days = new Set(dates.map(d => daySP(d)));
  let n = 0; const d = new Date();
  if (!days.has(daySP(d))) d.setDate(d.getDate() - 1); // ainda dá tempo de manter hoje
  while (days.has(daySP(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
function useTick(ms = 1000) { const [, set] = useState(0); useEffect(() => { const t = setInterval(() => set(x => x + 1), ms); return () => clearInterval(t); }, [ms]); }
const fmtClock = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), ss = s % 60; return [[d, 'd'], [h, 'h'], [m, 'min'], [ss, 's']]; };
async function countRows(table, f) { let q = supabase.from(table).select('id', { count: 'exact', head: true }); if (f) q = f(q); const { count } = await q; return count || 0; }
const SQL_MSG = 'A Resistência ainda não foi ativada no banco. Rode o arquivo resistencia.sql no Supabase.';

function useMember() {
  const { user, isLoaded, isSignedIn } = useUser();
  const [member, setMember] = useState(undefined);
  const [err, setErr] = useState(null);
  const reload = useCallback(async () => {
    if (!user) return;
    const { data, error } = await supabase.from('rs_members').select('*').eq('clerk_id', user.id).maybeSingle();
    if (error) setErr(error); setMember(data || null);
  }, [user]);
  useEffect(() => { if (isLoaded && isSignedIn) reload(); else if (isLoaded) setMember(null); }, [isLoaded, isSignedIn, reload]);
  return { user, isLoaded, isSignedIn, member, setMember, reload, err };
}

// ================= ESTILO =================
const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Anton&display=swap');
.rs-hud{display:grid;grid-template-columns:repeat(4,1fr);gap:.7rem;margin-top:1rem}
@media(max-width:900px){.rs-hud{grid-template-columns:repeat(2,1fr)}}
.rs-hcard{background:rgba(0,0,0,.45);border:1px solid rgba(255,255,255,.1);border-radius:14px;padding:.9rem 1rem;display:flex;flex-direction:column;gap:.3rem}
.rs-hcard small{font-size:.68rem;font-weight:900;letter-spacing:.14em;text-transform:uppercase;color:rgba(255,255,255,.55)}
.rs-hcard b{font-family:Anton,Impact,sans-serif;font-size:2rem;line-height:1;color:#ffcc0d}.rs-hcard b em{font-style:normal;font-size:1rem;color:rgba(255,255,255,.7)}
.rs-hcard span{font-size:.8rem;color:rgba(255,255,255,.7);line-height:1.35}
.rs-hcard.lvl{border-color:var(--c)}.rs-hcard.lvl b{color:var(--c);text-transform:uppercase}
.rs-hcard.got{border-color:rgba(220,38,38,.45);background:rgba(220,38,38,.1)}.rs-hcard.got b{color:#ff4d4d}
.rs-open{background:#dc2626;color:#fff;border:none}
.rs-steplbl{font-size:.72rem;font-weight:900;letter-spacing:.1em;color:#ffcc0d;text-transform:uppercase;margin:.8rem 0 .2rem}
.rs-locked{opacity:.4;pointer-events:none}
.rs-party{background:linear-gradient(90deg,#dc2626,#f97316);color:#fff;border-radius:14px;padding:1rem 1.2rem;font-weight:900;display:flex;justify-content:space-between;align-items:center;gap:1rem;flex-wrap:wrap;animation:rs-in .5s both;box-shadow:0 10px 40px rgba(220,38,38,.4)}
.rs-hero2{position:relative;overflow:hidden;padding-bottom:0;background:radial-gradient(ellipse at 20% 10%,rgba(220,38,38,.35),transparent 55%),radial-gradient(ellipse at 85% 20%,rgba(255,120,30,.16),transparent 50%),radial-gradient(ellipse at 50% 120%,rgba(220,38,38,.25),transparent 60%),#050608}
@media(max-width:900px){.rs-hero2{padding-top:11rem}}
.rs-hero2 .rs-herogrid{position:relative;z-index:1;padding-bottom:3rem}
.rs-embers{position:absolute;inset:0;pointer-events:none;z-index:0}
.rs-embers i{position:absolute;bottom:-20px;width:5px;height:5px;border-radius:50%;background:#ff7a1a;box-shadow:0 0 10px 2px rgba(255,90,20,.8);opacity:0;animation:rs-ember linear infinite}
@keyframes rs-ember{0%{transform:translate(0,0) scale(1);opacity:0}10%{opacity:1}100%{transform:translate(40px,-110vh) scale(.3);opacity:0}}
.rs-mega{font-family:Anton,Impact,'Arial Black',sans-serif;font-size:clamp(3.6rem,11vw,8.6rem);line-height:.9;margin:.4rem 0 .6rem;letter-spacing:.01em;color:#fff;text-shadow:0 0 40px rgba(220,38,38,.55)}
.rs-mega span{color:#ff3b3b;text-shadow:0 0 30px rgba(255,59,59,.8)}
.rs-punch{font-family:Anton,Impact,sans-serif;font-size:clamp(1.4rem,3vw,2.1rem);margin:0 0 1rem;letter-spacing:.02em;text-transform:uppercase}
.rs-punch b{color:#ffcc0d}
.rs-btn.big{padding:1.05rem 1.7rem;font-size:1rem;box-shadow:0 10px 40px rgba(220,38,38,.5);animation:rs-pulse 2.4s ease-in-out infinite}
@keyframes rs-pulse{50%{box-shadow:0 10px 60px rgba(220,38,38,.85)}}
.rs-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:.6rem;margin-top:2rem;max-width:640px}
.rs-stats div{background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08);border-radius:12px;padding:.8rem .7rem}
.rs-stats b{display:block;font-family:Anton,Impact,sans-serif;font-size:2rem;line-height:1;color:#ffcc0d}
.rs-stats span{font-size:.72rem;color:rgba(255,255,255,.6);font-weight:700;text-transform:uppercase;letter-spacing:.05em}
@media(max-width:600px){.rs-stats{grid-template-columns:repeat(2,1fr)}}
.rs-marquee{position:relative;z-index:1;border-top:1px solid rgba(255,255,255,.08);background:#dc2626;overflow:hidden;white-space:nowrap}
.rs-marquee div{display:inline-block;padding:.7rem 0;animation:rs-mq 30s linear infinite}
.rs-marquee span{font-family:Anton,Impact,sans-serif;font-size:1.1rem;letter-spacing:.06em;margin:0 1.2rem;display:inline-flex;gap:.6rem;align-items:center;color:#fff}
@keyframes rs-mq{to{transform:translateX(-50%)}}
.rs-split{display:grid;grid-template-columns:1.15fr 1fr;gap:1.4rem;align-items:start}
@media(max-width:900px){.rs-split{grid-template-columns:1fr}}
.rs-glow{border-color:rgba(220,38,38,.35);box-shadow:0 0 50px rgba(220,38,38,.12)}
.rs-sechead{display:flex;justify-content:space-between;align-items:center;gap:1rem;flex-wrap:wrap}
.rs-dot{display:inline-block;width:11px;height:11px;border-radius:50%;background:#ef4444;margin-right:.4rem;vertical-align:3px;animation:rs-blink 1.2s infinite}
@keyframes rs-blink{50%{opacity:.25}}
.rs-feed{display:flex;flex-direction:column;gap:.45rem;max-height:470px;overflow:auto;padding-right:.3rem}
.rs-fi{display:grid;grid-template-columns:34px 1fr auto;gap:.7rem;align-items:center;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.06);border-radius:10px;padding:.55rem .7rem;font-size:.86rem;animation:rs-in .5s both}
@keyframes rs-in{from{opacity:0;transform:translateY(8px)}}
.rs-fi .ic{width:34px;height:34px;border-radius:50%;display:grid;place-items:center;background:rgba(220,38,38,.18);color:#ff6b6b;font-weight:900;font-size:.85rem}
.rs-fi .k-comment,.rs-fi .k-story_reply{background:rgba(255,204,13,.15);color:#ffcc0d}.rs-fi .k-share{background:rgba(96,165,250,.15);color:#93c5fd}.rs-fi .k-save{background:rgba(255,255,255,.1);color:#fff}.rs-fi .k-follow{background:rgba(74,222,128,.15);color:#4ade80}
.rs-fi b{color:#fff}.rs-fi .tx{color:rgba(255,255,255,.75);line-height:1.35}
.rs-fi em{display:block;color:rgba(255,255,255,.55);font-size:.8rem;margin-top:.15rem}
.rs-fi .tm{font-size:.72rem;color:rgba(255,255,255,.45);white-space:nowrap}
.rs-clock{display:flex;gap:.5rem;margin-bottom:1.2rem}
.rs-clock div{flex:1;background:#050608;border:1px solid rgba(255,204,13,.3);border-radius:10px;text-align:center;padding:.5rem 0}
.rs-clock b{display:block;font-family:Anton,Impact,sans-serif;font-size:1.9rem;line-height:1;color:#ffcc0d}
.rs-clock span{font-size:.68rem;color:rgba(255,255,255,.55);text-transform:uppercase;font-weight:800}
.rs-podium{display:grid;grid-template-columns:1fr 1.15fr 1fr;align-items:end;gap:.5rem;margin:1rem 0 .6rem}
.rs-pod{display:flex;flex-direction:column;align-items:center;gap:.4rem;text-decoration:none;color:#fff;position:relative}
.rs-pod .rs-av{border:3px solid var(--pc);box-shadow:0 0 25px var(--pc)}
.rs-pod .nm{text-align:center;font-weight:900;font-size:.9rem;line-height:1.2;display:flex;flex-direction:column}
.rs-pod .nm .rs-ig{font-size:.7rem;max-width:120px;overflow:hidden;text-overflow:ellipsis}
.rs-pod .bar{width:100%;border-radius:10px 10px 0 0;background:linear-gradient(180deg,var(--pc),rgba(0,0,0,.3));display:flex;flex-direction:column;align-items:center;justify-content:center;color:#000}
.rs-pod .bar b{font-family:Anton,Impact,sans-serif;font-size:1.8rem;line-height:1}
.rs-pod .bar small{font-weight:900;font-size:.75rem}
.rs-pod.p1{--pc:#ffcc0d}.rs-pod.p1 .bar{height:110px}.rs-pod.p2{--pc:#d1d5db}.rs-pod.p2 .bar{height:80px}.rs-pod.p3{--pc:#d97706}.rs-pod.p3 .bar{height:60px}
.rs-pod.empty{opacity:.35}.rs-pod .ph{width:64px;height:64px;border-radius:50%;border:2px dashed rgba(255,255,255,.4);display:grid;place-items:center;font-weight:900}
.rs-pod .crown{position:absolute;top:-26px;font-size:1.6rem;animation:rs-bob 2s ease-in-out infinite}
@keyframes rs-bob{50%{transform:translateY(-5px)}}
.rs-posts{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:1rem;margin-top:1.2rem}
.rs-pc{background:linear-gradient(160deg,#16090a,#0b0b0e 60%);border:1px solid rgba(220,38,38,.3);border-radius:16px;padding:1.1rem;display:flex;flex-direction:column;gap:.7rem;color:#fff}
.rs-pc .top{display:grid;grid-template-columns:auto 1fr auto;gap:.7rem;align-items:center}.rs-pc .top div{display:flex;flex-direction:column}
.rs-pc .nt{margin:0;font-size:.85rem;color:rgba(255,255,255,.7);font-style:italic}
.rs-pc .big{display:flex;align-items:baseline;gap:.5rem}.rs-pc .big b{font-family:Anton,Impact,sans-serif;font-size:3rem;line-height:1;color:#ff4d4d}.rs-pc .big span{font-weight:800;color:rgba(255,255,255,.7);font-size:.85rem}
.rs-pc .ks{display:flex;gap:.5rem;flex-wrap:wrap}.rs-pc .ks span{background:rgba(255,255,255,.06);border-radius:999px;padding:.25rem .6rem;font-size:.8rem;font-weight:800}
.rs-pc .ft{display:flex;justify-content:space-between;align-items:center;gap:.6rem;margin-top:auto;font-size:.78rem}
.rs-pc.join{border-style:dashed;align-items:center;justify-content:center;text-align:center;cursor:pointer;font:inherit;color:#fff;min-height:220px}.rs-pc.join svg{color:#ff4d4d}.rs-pc.join b{font-family:Anton,Impact,sans-serif;font-size:1.5rem;letter-spacing:.03em}.rs-pc.join span{color:rgba(255,255,255,.6);font-size:.85rem}
.rs-pc.join:hover,.rs-joincard:hover{border-color:#ff4d4d;background:#1a0a0b}
.rs-steps2{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:1rem;margin-top:1.2rem}
.rs-step2{position:relative;background:#0b0b0e;border:1px solid rgba(255,255,255,.08);border-radius:16px;padding:1.3rem;overflow:hidden}
.rs-step2 b{font-family:Anton,Impact,sans-serif;font-size:4.2rem;line-height:1;color:transparent;-webkit-text-stroke:1.5px #ff4d4d;position:absolute;right:.8rem;top:.4rem;opacity:.7}
.rs-step2 h3{font-family:Anton,Impact,sans-serif;font-size:1.6rem;letter-spacing:.03em;text-transform:uppercase;margin:2.2rem 0 .4rem}
.rs-step2 p{margin:0;color:rgba(255,255,255,.65);font-size:.9rem;line-height:1.5}
.rs-why{display:flex;gap:1rem;align-items:flex-start;margin-top:1rem;background:rgba(255,204,13,.06);border:1px solid rgba(255,204,13,.25);border-radius:14px;padding:1rem 1.2rem}.rs-why svg{color:#ffcc0d;flex-shrink:0}.rs-why p{margin:0;line-height:1.55;font-size:.95rem}
.rs-levels{display:grid;grid-template-columns:repeat(5,1fr);gap:.6rem;margin-top:1rem}
.rs-levels div{border:1px solid var(--c);border-radius:12px;padding:.9rem;background:linear-gradient(180deg,color-mix(in srgb,var(--c) 14%,transparent),transparent)}
.rs-levels b{display:block;font-family:Anton,Impact,sans-serif;font-size:1.3rem;color:var(--c);letter-spacing:.03em;text-transform:uppercase}.rs-levels span{font-size:.8rem;color:rgba(255,255,255,.6);font-weight:700}
@media(max-width:700px){.rs-levels{grid-template-columns:repeat(2,1fr)}}
.rs-lvl{display:inline-block;font-size:.62rem;font-weight:900;letter-spacing:.12em;text-transform:uppercase;padding:.25rem .55rem;border-radius:999px;background:rgba(0,0,0,.75);color:var(--c);border:1px solid var(--c)}
.rs-mcard .im{position:relative}.rs-mcard .im .rs-lvl{position:absolute;left:.6rem;top:.6rem}
.rs-joincard{border-style:dashed;align-items:center;justify-content:center;gap:.4rem;cursor:pointer;font:inherit;min-height:260px;text-align:center}.rs-joincard svg{color:#ff4d4d}.rs-joincard b{font-family:Anton,Impact,sans-serif;font-size:1.5rem}.rs-joincard span{color:#ffcc0d;font-weight:800;font-size:.85rem}
.rs-final{text-align:center;padding:3rem 0 5rem}.rs-final h2{font-family:Anton,Impact,sans-serif;font-size:clamp(2.4rem,7vw,5rem);margin:0 0 1.2rem;text-shadow:0 0 40px rgba(220,38,38,.6)}
.rs{background:#050608;color:#fff;min-height:100vh}
.rs-wrap{max-width:1180px;margin:0 auto;padding:0 1.4rem}
.rs-herogrid{display:grid;grid-template-columns:1fr minmax(240px,330px);gap:2.5rem;align-items:center}.rs-video{display:flex;flex-direction:column;gap:.5rem;scroll-margin-top:7rem}.rs-video video{width:100%;aspect-ratio:9/16;border-radius:18px;background:#000;border:1px solid rgba(255,255,255,.1);box-shadow:0 20px 60px rgba(220,38,38,.25)}.rs-video small{font-size:.8rem;text-align:center}@media(max-width:820px){.rs-herogrid{grid-template-columns:1fr}.rs-video{max-width:340px;margin:0 auto;width:100%}}
.rs-hero{padding:8.5rem 0 3rem;background:radial-gradient(ellipse at 15% 0%,rgba(220,38,38,.22),transparent 55%),radial-gradient(ellipse at 90% 10%,rgba(255,204,13,.12),transparent 50%),#050608;border-bottom:1px solid rgba(255,255,255,.06)}
.rs-kick{color:#ff4d4d;font-weight:900;letter-spacing:.22em;font-size:.78rem;text-transform:uppercase;display:flex;gap:.5rem;align-items:center}
.rs-h1{font-family:Cinzel,serif;font-size:clamp(2.8rem,7vw,5.2rem);line-height:.95;margin:.5rem 0 1rem;text-transform:uppercase}
.rs-sub{color:rgba(255,255,255,.7);font-size:1.12rem;max-width:640px;line-height:1.55}
.rs-btn{display:inline-flex;align-items:center;gap:.5rem;background:var(--wte-gold,#ffcc0d);color:#000;font-weight:900;font-size:.85rem;padding:.85rem 1.3rem;border-radius:9px;border:none;cursor:pointer;text-decoration:none;letter-spacing:.03em}
.rs-btn.ghost{background:transparent;color:#fff;border:1px solid rgba(255,255,255,.25)}
.rs-btn.red{background:#dc2626;color:#fff}
.rs-btn.sm{padding:.5rem .8rem;font-size:.76rem}
.rs-btn:disabled{opacity:.45;cursor:not-allowed}.rs-task>.rs-btn,.rs-task>.rs-done{flex-shrink:0}.rs-btn.ghost.sm{min-width:64px;justify-content:center}
.rs-btn:disabled{opacity:.45;cursor:not-allowed}
.rs-sec{margin:3.2rem 0}
.rs-h2{font-family:Cinzel,serif;font-size:1.8rem;text-transform:uppercase;margin:0 0 .4rem}
.rs-muted{color:rgba(255,255,255,.6)}
.rs-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:1.1rem}
.rs-card{background:#0b0b0e;border:1px solid rgba(255,255,255,.08);border-radius:14px;padding:1.2rem}
.rs-steps{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:1rem}
.rs-step b{display:block;font-family:Cinzel,serif;font-size:2rem;color:#ff4d4d;line-height:1}
.rs-pts{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:.6rem}
.rs-pt{display:flex;justify-content:space-between;gap:.8rem;background:#0b0b0e;border:1px solid rgba(255,255,255,.08);border-radius:10px;padding:.75rem 1rem;font-size:.9rem}
.rs-pt span:last-child{color:var(--wte-gold,#ffcc0d);font-weight:900;white-space:nowrap}
.rs-rank{width:100%;border-collapse:collapse}
.rs-rank td{padding:.75rem .6rem;border-bottom:1px solid rgba(255,255,255,.06);font-size:.92rem}
.rs-pos{font-family:Cinzel,serif;font-weight:900;color:rgba(255,255,255,.5);width:2.5rem}
.rs-top .rs-pos{color:var(--wte-gold,#ffcc0d)}
.rs-av{width:40px;height:40px;border-radius:50%;object-fit:cover;background:#222;flex-shrink:0}
.rs-who{display:flex;align-items:center;gap:.7rem;color:#fff;text-decoration:none}
.rs-mcard{background:#0b0b0e;border:1px solid rgba(255,255,255,.08);border-radius:14px;overflow:hidden;color:#fff;text-decoration:none;display:flex;flex-direction:column;transition:transform .25s,border-color .25s}
.rs-mcard:hover{transform:translateY(-3px);border-color:rgba(255,77,77,.6)}
.rs-mcard .im{aspect-ratio:1/1;background:#111 center/cover}
.rs-mcard .tx{padding:.9rem 1rem 1.1rem;display:flex;flex-direction:column;gap:.25rem}
.rs-mcard h3{margin:0;font-size:1.05rem}
.rs-ig{color:var(--wte-gold,#ffcc0d);font-size:.82rem;font-weight:700}
.rs-tabs{display:flex;gap:.5rem;flex-wrap:wrap;margin:1.5rem 0}
.rs-tab{padding:.6rem 1rem;border-radius:999px;border:1px solid rgba(255,255,255,.15);background:transparent;color:rgba(255,255,255,.8);font-weight:800;font-size:.8rem;cursor:pointer}
.rs-tab.on{background:#dc2626;border-color:#dc2626;color:#fff}
.rs-in{width:100%;padding:.8rem .9rem;border-radius:9px;border:1px solid rgba(255,255,255,.15);background:rgba(255,255,255,.04);color:#fff;font-size:.95rem;box-sizing:border-box}
.rs-lab{display:flex;flex-direction:column;gap:.35rem;font-size:.78rem;font-weight:800;color:rgba(255,255,255,.7);letter-spacing:.04em}
.rs-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:1rem}
.rs-bar{height:10px;background:rgba(255,255,255,.08);border-radius:99px;overflow:hidden}
.rs-bar i{display:block;height:100%;background:linear-gradient(90deg,#dc2626,#ffcc0d)}
.rs-task{display:flex;justify-content:space-between;align-items:center;gap:.8rem;padding:.6rem 0;border-top:1px solid rgba(255,255,255,.06);font-size:.9rem}
.rs-done{color:#4ade80;font-weight:800;display:flex;gap:.3rem;align-items:center;font-size:.8rem}
.rs-note{background:rgba(220,38,38,.08);border:1px solid rgba(220,38,38,.35);border-radius:12px;padding:1rem 1.2rem;font-size:.9rem;line-height:1.5}
.rs-badge{display:inline-block;font-size:.66rem;font-weight:900;letter-spacing:.12em;text-transform:uppercase;padding:.22rem .5rem;border-radius:4px;background:rgba(255,204,13,.12);color:var(--wte-gold,#ffcc0d);border:1px solid rgba(255,204,13,.35)}
`;
const Shell = ({ Header, children }) => <div className="rs"><style>{CSS}</style>{Header && <Header />}{children}</div>;
const Avatar = ({ m, size = 40 }) => m?.photo_url ? <img className="rs-av" style={{ width: size, height: size }} src={m.photo_url} alt="" /> : <div className="rs-av" style={{ width: size, height: size, display: 'grid', placeItems: 'center', fontWeight: 900 }}>{(m?.name || '?')[0]}</div>;

function PointsTable() {
  return (
    <div className="rs-pts">
      {Object.entries(ACTIONS).map(([k, a]) => <div className="rs-pt" key={k}><span>{a.label}</span><span>+{a.pts}</span></div>)}
      <div className="rs-pt"><span>Divulgar um post seu (1 por dia)</span><span>+{POST_BONUS}</span></div>
    </div>
  );
}

function RankingTable({ rows, limit = 10, offset = 0 }) {
  if (!rows) return <p className="rs-muted">Carregando...</p>;
  if (!rows.length) return <p className="rs-muted">O ranking começa assim que a primeira ação da semana for registrada.</p>;
  return (
    <table className="rs-rank"><tbody>
      {rows.slice(0, limit).map((r, i) => (
        <tr key={r.member_id} className={i + offset < 3 ? 'rs-top' : ''}>
          <td className="rs-pos">{i + 1 + offset}º</td>
          <td><Link className="rs-who" to={`/resistencia/m/${r.instagram}`}><Avatar m={r} /><span><b>{r.name}</b><br /><span className="rs-ig">@{r.instagram}</span></span></Link></td>
          <td style={{ textAlign: 'right', fontWeight: 900, color: 'var(--wte-gold,#ffcc0d)' }}>{r.points} pts</td>
        </tr>
      ))}
    </tbody></table>
  );
}

// ================= PÁGINA PÚBLICA =================
function Countdown() {
  useTick(1000);
  return (
    <div className="rs-clock">
      {fmtClock(weekEnd()).map(([v, u]) => <div key={u}><b>{String(v).padStart(2, '0')}</b><span>{u}</span></div>)}
    </div>
  );
}

function Podium({ rows }) {
  const top = rows.slice(0, 3);
  const order = [top[1], top[0], top[2]];
  return (
    <div className="rs-podium">
      {order.map((r, i) => {
        const place = [2, 1, 3][i];
        if (!r) return <div key={place} className={`rs-pod p${place} empty`}><div className="ph">?</div><div className="bar"><b>{place}º</b><small>vaga aberta</small></div></div>;
        return (
          <Link key={r.member_id} to={`/resistencia/m/${r.instagram}`} className={`rs-pod p${place}`}>
            {place === 1 && <span className="crown">👑</span>}
            <Avatar m={r} size={place === 1 ? 96 : 76} />
            <div className="nm">{r.name.split(' ')[0]}<span className="rs-ig">@{r.instagram}</span></div>
            <div className="bar"><b>{place}º</b><small>{r.points} pts</small></div>
          </Link>
        );
      })}
    </div>
  );
}

function LiveFeed({ rows }) {
  if (!rows) return <p className="rs-muted">Carregando...</p>;
  if (!rows.length) return <p className="rs-muted">Assim que alguém apoiar um post, aparece aqui.</p>;
  return (
    <div className="rs-feed">
      {rows.map((a, i) => (
        <div className="rs-fi" key={a.id} style={{ animationDelay: `${i * 60}ms` }}>
          <span className={`ic k-${a.kind}`}>{ICON[a.kind]}</span>
          <span className="tx">
            <b>@{a.doer?.instagram}</b> {VERB[a.kind] || 'apoiou'} <b>@{a.target?.instagram}</b>
            {a.proof && <em>“{a.proof.length > 70 ? a.proof.slice(0, 70) + '…' : a.proof}”</em>}
          </span>
          <span className="tm">{ago(a.created_at)}</span>
        </div>
      ))}
    </div>
  );
}

function OpenPosts({ posts, onJoin }) {
  if (!posts || !posts.length) return null;
  return (
    <div className="rs-posts">
      {posts.map(p0 => {
        const p = { ...p0, owner: disp(p0.owner) };
        const c = p.counts || {};
        const total = Object.values(c).reduce((a, b) => a + b, 0);
        const hrs = Math.max(0, Math.round((new Date(p.expires_at) - Date.now()) / 3600000));
        return (
          <div className="rs-pc" key={p.id}>
            <div className="top"><Avatar m={p.owner} size={44} /><div><b>{p.owner?.name?.split(' ')[0]}</b><span className="rs-ig">@{p.owner?.instagram}</span></div><span className="rs-badge">{/\/reels?\//.test(p.url) ? 'reel' : p.kind}</span></div>
            {p.note && <p className="nt">“{p.note}”</p>}
            <div className="big"><b>{total}</b><span>apoios da rede</span></div>
            <div className="ks">
              <span>♥ {(c.like || 0) + (c.profile || 0) + (c.story_like || 0)}</span><span>💬 {(c.comment || 0) + (c.story_reply || 0)}</span><span>🔖 {c.save || 0}</span><span>↗ {c.share || 0}</span>
            </div>
            <div className="ft"><span className="rs-muted">{hrs}h restantes na rede</span>
              <a className="rs-btn sm" href={p.url} target="_blank" rel="noreferrer" onClick={() => trackAction('resistencia_post_open', p.owner?.instagram)}>Ver post</a>
            </div>
          </div>
        );
      })}
      <button className="rs-pc join" onClick={onJoin}><Flame size={30} /><b>O seu post aqui</b><span>Entre na rede e a galera vai até ele.</span></button>
    </div>
  );
}

export function ResistenciaHome({ Header }) {
  const navigate = useNavigate();
  const { member } = useMember();
  const [rank, setRank] = useState(null);
  const [members, setMembers] = useState([]);
  const [allPts, setAllPts] = useState({});
  const [winners, setWinners] = useState([]);
  const [feed, setFeed] = useState(null);
  const [posts, setPosts] = useState(null);
  const [stats, setStats] = useState(null);
  const [off, setOff] = useState(false);
  const loadFeed = useCallback(async () => {
    const f = await supabase.from('rs_actions').select('id,kind,proof,created_at, doer:rs_members!rs_actions_member_id_fkey(instagram), target:rs_members!rs_actions_target_member_id_fkey(instagram)').neq('status', 'rejected').order('created_at', { ascending: false }).limit(12);
    setFeed(f.data || []);
  }, []);
  useEffect(() => {
    (async () => {
      const r = await supabase.from('rs_ranking_week').select('*').order('points', { ascending: false }).limit(50);
      if (r.error) { setOff(true); setRank([]); setFeed([]); return; }
      setRank(r.data.filter(x => x.points > 0 && notPage(x)));
      const [m, a, w] = await Promise.all([
        supabase.from('rs_members').select('id,name,instagram,photo_url,city,state,styles').eq('status', 'active').order('approved_at', { ascending: false }),
        supabase.from('rs_ranking_all').select('member_id,points'),
        supabase.from('rs_winners').select('*, member:rs_members(name,instagram,photo_url,city)').order('week_start', { ascending: false }).order('position').limit(6),
      ]);
      setMembers((m.data || []).filter(notPage));
      setAllPts(Object.fromEntries((a.data || []).map(x => [x.member_id, x.points])));
      setWinners(w.data || []);
      loadFeed();
      const now = new Date().toISOString();
      const op = await supabase.from('rs_posts').select('*, owner:rs_members!inner(id,name,instagram,photo_url,status)').gt('expires_at', now).eq('owner.status', 'active').order('created_at', { ascending: false }).limit(9);
      const ids = (op.data || []).map(p => p.id);
      const acts = ids.length ? (await supabase.from('rs_actions').select('post_id,kind').in('post_id', ids).neq('status', 'rejected')).data || [] : [];
      setPosts((op.data || []).map(p => { const counts = {}; acts.filter(x => x.post_id === p.id).forEach(x => { counts[x.kind] = (counts[x.kind] || 0) + 1; }); return { ...p, counts }; }));
      const ws = new Date(weekStartDate() + 'T00:00:00-03:00').toISOString();
      const [tot, week, cm, ps] = await Promise.all([
        countRows('rs_actions', q => q.neq('status', 'rejected')),
        countRows('rs_actions', q => q.neq('status', 'rejected').gte('created_at', ws)),
        countRows('rs_actions', q => q.neq('status', 'rejected').in('kind', ['comment', 'story_reply'])),
        countRows('rs_posts'),
      ]);
      setStats({ tot, week, cm, ps });
    })();
    const t = setInterval(loadFeed, 30000);
    return () => clearInterval(t);
  }, [loadFeed]);
  const lastWeek = winners.length ? winners.filter(w => w.week_start === winners[0].week_start) : [];
  const cta = member?.status ? 'Abrir meu painel' : 'Entrar na Resistência';
  const go = () => { trackAction('resistencia_cta'); navigate('/resistencia/painel'); };
  const handles = members.map(m => '@' + m.instagram);
  return (
    <Shell Header={Header}>
      <section className="rs-hero rs-hero2">
        <div className="rs-embers" aria-hidden="true">{Array.from({ length: 18 }).map((_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i * 0.7) % 6}s`, animationDuration: `${6 + (i % 5)}s` }} />)}</div>
        <div className="rs-wrap rs-herogrid">
          <div>
            <span className="rs-kick"><Flame size={15} /> Mestres da Tattoo apresenta</span>
            <h1 className="rs-mega">RESIS<span>TÊN</span>CIA</h1>
            <p className="rs-punch">O algoritmo não vai te salvar. <b>A rede vai.</b></p>
            <p className="rs-sub">Tatuadores que se fortalecem no Instagram: cada post de quem tá na rede recebe curtida, comentário, salvamento e compartilhamento de gente de verdade. Toda semana o top 3 ganha <b>collab com a página do Mestres</b>.</p>
            <div style={{ display: 'flex', gap: '.7rem', flexWrap: 'wrap', marginTop: '1.6rem' }}>
              <button className="rs-btn red big" onClick={go}><Flame size={18} /> {cta}</button>
              <a className="rs-btn ghost" href="#tutorial" onClick={() => trackAction('resistencia_video')}>▶ Ver o tutorial</a>
            </div>
            {stats && (
              <div className="rs-stats">
                <div><b>{members.length}</b><span>tatuadores na rede</span></div>
                <div><b>{stats.tot}</b><span>apoios entregues</span></div>
                <div><b>{stats.cm}</b><span>comentários reais</span></div>
                <div><b>{stats.ps}</b><span>posts impulsionados</span></div>
              </div>
            )}
          </div>
          <div id="tutorial" className="rs-video">
            <video src="/resistencia/resistencia-tutorial.mp4" poster="/resistencia/resistencia-tutorial.jpg" controls playsInline preload="metadata" onPlay={() => trackAction('resistencia_video_play')} />
            <small className="rs-muted">Tutorial em 1min30: entrar, cumprir a fila e subir no ranking.</small>
          </div>
        </div>
        {handles.length > 0 && <div className="rs-marquee"><div>{[...handles, ...handles, ...handles, ...handles].map((h, i) => <span key={i}>{h} <Flame size={12} /></span>)}</div></div>}
      </section>

      <div className="rs-wrap">
        {off && <div className="rs-note" style={{ marginTop: '2rem' }}>A Resistência abre em breve. Volte logo para entrar na rede.</div>}

        <section className="rs-sec rs-split">
          <div className="rs-card rs-glow">
            <div className="rs-sechead"><h2 className="rs-h2"><span className="rs-dot" /> Ao vivo na rede</h2>{stats && <span className="rs-badge">{stats.week} apoios esta semana</span>}</div>
            <p className="rs-muted" style={{ marginTop: 0 }}>Cada linha é um tatuador fortalecendo outro, agora.</p>
            <LiveFeed rows={feed} />
          </div>
          <div className="rs-card">
            <div className="rs-sechead"><h2 className="rs-h2"><Trophy size={22} style={{ verticalAlign: -3, color: '#ffcc0d' }} /> Ranking da semana</h2></div>
            <p className="rs-muted" style={{ margin: '0 0 .4rem' }}>Fecha em:</p>
            <Countdown />
            {rank && <Podium rows={rank} />}
            {rank && rank.length > 3 && <RankingTable rows={rank.slice(3)} offset={3} limit={7} />}
            <p className="rs-muted" style={{ fontSize: '.85rem', marginBottom: 0 }}>Top 3 = collab com @{PAGE_IG} + destaque no site.</p>
          </div>
        </section>

        {posts && posts.length > 0 && (
          <section className="rs-sec">
            <div className="rs-sechead"><h2 className="rs-h2">Na rede agora</h2><span className="rs-muted">posts recebendo apoio neste momento</span></div>
            <OpenPosts posts={posts} onJoin={go} />
          </section>
        )}

        <section className="rs-sec">
          <h2 className="rs-h2">Como funciona</h2>
          <div className="rs-steps2">
            {[['01', 'Faz tua ficha', 'Nome, @, cidade, estilo e WhatsApp. Enviou, já entrou: teu perfil aparece aqui no site na hora.'],
              ['02', 'Cumpre a fila', 'Todo dia chegam os posts da rede. Abre, curte, comenta sobre o trampo, salva, compartilha. Cada ação vale ponto.'],
              ['03', 'Solta teu post', 'Cumpriu 70% da fila? Cola o link do teu post e ele vai pro topo da fila de todo mundo por 48h.'],
              ['04', 'Sobe de nível', 'Ranking fecha domingo. Top 3 ganha collab. E teus pontos te levam de Recruta a Lenda.']].map(([n, t, d]) => (
              <div className="rs-step2" key={n}><b>{n}</b><h3>{t}</h3><p>{d}</p></div>
            ))}
          </div>
          <div className="rs-why">
            <Flame size={26} />
            <p><b>Por que funciona:</b> o Instagram entrega mais o post que recebe interação nas primeiras horas, principalmente comentário, salvamento e compartilhamento. Sozinho você espera o alcance chegar. Na rede, ele chega junto com a galera.</p>
          </div>
        </section>

        <section className="rs-sec">
          <h2 className="rs-h2">Níveis</h2>
          <p className="rs-muted" style={{ marginTop: 0 }}>Seus pontos de todas as semanas somam e te levam pra cima. O nível aparece no seu perfil.</p>
          <div className="rs-levels">
            {LEVELS.map(l => <div key={l.name} style={{ '--c': l.color }}><b>{l.name}</b><span>{l.min}+ pts</span></div>)}
          </div>
        </section>

        <section className="rs-sec">
          <h2 className="rs-h2">Quanto vale cada ação</h2>
          <p className="rs-muted" style={{ marginTop: 0 }}>Interação de verdade: comente sobre o trabalho, nada de "top" e emoji solto.</p>
          <PointsTable />
        </section>

        {lastWeek.length > 0 && (
          <section className="rs-sec">
            <h2 className="rs-h2">Destaques da semana passada</h2>
            <div className="rs-grid" style={{ marginTop: '1.2rem' }}>
              {lastWeek.map(w => w.member && (
                <Link key={w.id} className="rs-mcard" to={`/resistencia/m/${w.member.instagram}`}>
                  <div className="im" style={{ backgroundImage: `url("${w.member.photo_url || ''}")` }} />
                  <div className="tx"><span className="rs-badge"><Trophy size={11} style={{ verticalAlign: -1 }} /> {w.position}º lugar · {w.points} pts</span><h3>{w.member.name}</h3><span className="rs-ig">@{w.member.instagram}</span></div>
                </Link>
              ))}
            </div>
          </section>
        )}

        <section className="rs-sec">
          <h2 className="rs-h2">Os resistentes</h2>
          <p className="rs-muted" style={{ marginTop: 0 }}>{members.length} {members.length === 1 ? 'tatuador' : 'tatuadores'} na rede. Conheça, siga e chame no WhatsApp.</p>
          <div className="rs-grid" style={{ marginTop: '1.2rem' }}>
            {members.map(m => (
              <Link key={m.id} className="rs-mcard" to={`/resistencia/m/${m.instagram}`}>
                <div className="im" style={{ backgroundImage: `url("${m.photo_url || ''}")` }}><LevelBadge pts={allPts[m.id] || 0} /></div>
                <div className="tx"><h3>{m.name}</h3><span className="rs-ig">@{m.instagram}</span><span className="rs-muted" style={{ fontSize: '.82rem' }}>{[m.city, m.state].filter(Boolean).join(' / ')}{m.styles ? ` · ${m.styles}` : ''}</span></div>
              </Link>
            ))}
            <button className="rs-mcard rs-joincard" onClick={go}><Flame size={34} /><b>Tua vaga tá aqui</b><span>Entrar na Resistência</span></button>
          </div>
        </section>

        <section className="rs-sec">
          <h2 className="rs-h2">Regras do jogo</h2>
          <div className="rs-card" style={{ lineHeight: 1.65, fontSize: '.95rem' }}>
            <p style={{ marginTop: 0 }}><Shield size={15} style={{ verticalAlign: -2, color: '#ff4d4d' }} /> <b>Tudo feito à mão, por gente de verdade.</b> Nada de robô, app de curtida ou conta fake. O Instagram derruba o alcance de quem usa automação, e quem for pego sai da rede.</p>
            <p>Marque só o que você fez. O dono do post vê quem marcou cada ação e pode contestar. Ação contestada e confirmada pela equipe vira advertência; 3 advertências e o perfil sai da rede.</p>
            <p>Comentário vale quando fala do trabalho ("que degradê limpo nesse rosto"). Comentário genérico pode ser recusado.</p>
            <p style={{ marginBottom: 0 }}>Para divulgar um post novo você precisa cumprir pelo menos {Math.round(REQUIRED * 100)}% da sua fila do dia. Cada membro divulga no máximo 1 post por dia, e cada post fica na rede por 48 horas (stories, 24 horas).</p>
          </div>
        </section>

        <section className="rs-final">
          <h2>RESISTE COM A GENTE</h2>
          <button className="rs-btn red big" onClick={go}><Flame size={18} /> {cta}</button>
        </section>
      </div>
    </Shell>
  );
}

// ================= PERFIL PÚBLICO DO MEMBRO =================
export function ResistenciaMember({ Header }) {
  const { ig } = useParams();
  const [m, setM] = useState(undefined);
  const [pos, setPos] = useState(null);
  useEffect(() => {
    (async () => {
      const { data } = await supabase.from('rs_members').select('*').eq('instagram', normIg(ig)).eq('status', 'active').maybeSingle();
      setM(data || null);
      if (data) {
        const r = await supabase.from('rs_ranking_week').select('member_id,points,instagram').order('points', { ascending: false });
        const list = (r.data || []).filter(x => x.points > 0 && notPage(x));
        const i = list.findIndex(x => x.member_id === data.id);
        const all = await supabase.from('rs_ranking_all').select('points').eq('member_id', data.id).maybeSingle();
        setPos(i >= 0 ? { pos: i + 1, points: list[i].points, all: all.data?.points || 0 } : { pos: null, points: 0, all: all.data?.points || 0 });
      }
    })();
  }, [ig]);
  if (m === undefined) return <Shell Header={Header}><div className="rs-wrap" style={{ paddingTop: '9rem' }}>Carregando...</div></Shell>;
  if (!m) return <Shell Header={Header}><div className="rs-wrap" style={{ paddingTop: '9rem' }}>Perfil não encontrado. <Link to="/resistencia" style={{ color: '#ffcc0d' }}>Ver a Resistência</Link></div></Shell>;
  return (
    <Shell Header={Header}>
      <section className="rs-hero"><div className="rs-wrap" style={{ display: 'grid', gridTemplateColumns: 'minmax(220px,320px) 1fr', gap: '2.5rem', alignItems: 'center' }}>
        <div style={{ aspectRatio: '1/1', borderRadius: 18, background: `#111 url("${m.photo_url || ''}") center/cover`, border: '1px solid rgba(255,255,255,.1)' }} />
        <div>
          <Link to="/resistencia" className="rs-kick" style={{ textDecoration: 'none' }}><Flame size={14} /> Resistência</Link>
          <h1 className="rs-h1" style={{ fontSize: 'clamp(2.2rem,5vw,3.8rem)' }}>{m.name}</h1>
          <p className="rs-muted" style={{ margin: '0 0 1rem' }}>{[m.studio, [m.city, m.state].filter(Boolean).join(' / ')].filter(Boolean).join(' · ')}</p>
          {m.styles && <p style={{ margin: '0 0 1rem' }}><span className="rs-badge">{m.styles}</span></p>}
          {pos && <p style={{ margin: '0 0 .8rem' }}><LevelBadge pts={pos.all} /> <span className="rs-muted" style={{ fontSize: '.85rem', marginLeft: '.4rem' }}>{pos.all} pts na Resistência</span></p>}
          {pos && <p style={{ margin: '0 0 1.2rem', fontWeight: 800 }}><Trophy size={15} style={{ verticalAlign: -2, color: '#ffcc0d' }} /> {pos.pos ? `${pos.pos}º no ranking da semana · ${pos.points} pts` : 'Ainda sem pontos nesta semana'}</p>}
          <div style={{ display: 'flex', gap: '.6rem', flexWrap: 'wrap' }}>
            <a className="rs-btn" href={igUrl(m.instagram)} target="_blank" rel="noreferrer" onClick={() => trackAction('resistencia_ig', m.instagram)}><AtSign size={16} /> @{m.instagram}</a>
            {m.show_whatsapp && m.whatsapp && <a className="rs-btn ghost" href={waUrl(m.whatsapp, m.name)} target="_blank" rel="noreferrer" onClick={() => trackAction('resistencia_wpp', m.instagram)}><MessageCircle size={16} /> Chamar no WhatsApp</a>}
          </div>
        </div>
      </div></section>
      <div className="rs-wrap">
        {m.bio && <section className="rs-sec"><h2 className="rs-h2">Sobre</h2><p style={{ fontSize: '1.05rem', lineHeight: 1.7, maxWidth: 760, whiteSpace: 'pre-line' }}>{m.bio}</p></section>}
      </div>
    </Shell>
  );
}

// ================= FICHA DO PERFIL =================
function MemberForm({ user, member, onSaved }) {
  const [f, setF] = useState(() => member || { name: user?.fullName || '', instagram: '', whatsapp: '', show_whatsapp: true, city: '', state: '', studio: '', styles: '', bio: '', photo_url: user?.imageUrl || '' });
  const [agree, setAgree] = useState(!!member);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const upload = async (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    setBusy(true); setMsg('Enviando foto...');
    try { const r = await uploadMedia(file, 'resistencia'); setF(x => ({ ...x, photo_url: r.url })); setMsg(''); } catch (er) { setMsg(er.message); }
    setBusy(false);
  };
  const save = async () => {
    const ig = normIg(f.instagram);
    if (!f.name.trim() || !ig) return setMsg('Preencha nome e Instagram.');
    if (!/^[a-z0-9._]{2,30}$/.test(ig)) return setMsg('Instagram inválido. Use só o @, sem espaços.');
    if (!agree) return setMsg('Aceite as regras para entrar.');
    if (ig === PAGE_IG && user.primaryEmailAddress?.emailAddress !== 'yurilojavirtual@gmail.com') return setMsg('Esse é o perfil oficial da página. Use o seu próprio Instagram.');
    setBusy(true); setMsg('');
    const row = { name: f.name.trim(), instagram: ig, whatsapp: (f.whatsapp || '').trim(), show_whatsapp: !!f.show_whatsapp, city: f.city, state: f.state, studio: f.studio, styles: f.styles, bio: f.bio, photo_url: f.photo_url };
    const res = member
      ? await supabase.from('rs_members').update(row).eq('id', member.id).select().single()
      : await supabase.from('rs_members').insert([{ ...row, clerk_id: user.id, email: user.primaryEmailAddress?.emailAddress || null, status: 'active', approved_at: new Date().toISOString() }]).select().single();
    setBusy(false);
    if (res.error) return setMsg(/duplicate|unique/i.test(res.error.message) ? 'Esse Instagram já está cadastrado na Resistência.' : res.error.message);
    if (!member) trackAction('resistencia_cadastro', ig);
    onSaved(res.data); setMsg('Salvo!');
  };
  return (
    <div className="rs-card">
      <div className="rs-form">
        <label className="rs-lab">NOME ARTÍSTICO *<input className="rs-in" value={f.name} onChange={set('name')} /></label>
        <label className="rs-lab">INSTAGRAM *<input className="rs-in" placeholder="@seuperfil" value={f.instagram} onChange={set('instagram')} /></label>
        <label className="rs-lab">WHATSAPP<input className="rs-in" placeholder="(11) 99999-9999" value={f.whatsapp || ''} onChange={set('whatsapp')} /></label>
        <label className="rs-lab">ESTÚDIO<input className="rs-in" value={f.studio || ''} onChange={set('studio')} /></label>
        <label className="rs-lab">CIDADE<input className="rs-in" value={f.city || ''} onChange={set('city')} /></label>
        <label className="rs-lab">ESTADO<input className="rs-in" maxLength={2} placeholder="SP" value={f.state || ''} onChange={e => setF({ ...f, state: e.target.value.toUpperCase() })} /></label>
        <label className="rs-lab">ESTILOS<input className="rs-in" placeholder="Realismo, fine line, blackwork..." value={f.styles || ''} onChange={set('styles')} /></label>
        <label className="rs-lab">FOTO DO PERFIL
          <span style={{ display: 'flex', gap: '.6rem', alignItems: 'center' }}>
            {f.photo_url && <img className="rs-av" src={f.photo_url} alt="" style={{ width: 44, height: 44 }} />}
            <span className="rs-btn ghost sm" style={{ position: 'relative' }}><Upload size={14} /> Enviar foto<input type="file" accept="image/*" onChange={upload} style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }} /></span>
          </span>
        </label>
      </div>
      <label className="rs-lab" style={{ marginTop: '1rem' }}>SUA HISTÓRIA (aparece no seu perfil do site)<textarea className="rs-in" rows={4} value={f.bio || ''} onChange={set('bio')} placeholder="Há quanto tempo tatua, onde começou, o que te move..." /></label>
      <label style={{ display: 'flex', gap: '.5rem', alignItems: 'center', marginTop: '1rem', fontSize: '.9rem' }}><input type="checkbox" checked={!!f.show_whatsapp} onChange={set('show_whatsapp')} /> Mostrar botão de WhatsApp no meu perfil público</label>
      {!member && <label style={{ display: 'flex', gap: '.5rem', alignItems: 'center', marginTop: '.6rem', fontSize: '.9rem' }}><input type="checkbox" checked={agree} onChange={e => setAgree(e.target.checked)} /> Li e aceito as regras: só marco o que fiz, sem robô nem conta fake.</label>}
      <div style={{ display: 'flex', gap: '.8rem', alignItems: 'center', marginTop: '1.2rem' }}>
        <button className="rs-btn red" disabled={busy} onClick={save}>{member ? 'Salvar perfil' : 'Enviar minha ficha'}</button>
        {msg && <span className="rs-muted">{msg}</span>}
      </div>
    </div>
  );
}

// ================= PAINEL DO MEMBRO =================
export function ResistenciaPainel({ Header }) {
  const { user, isLoaded, isSignedIn, member, setMember, err } = useMember();
  const [tab, setTab] = useState('fila');

  let body;
  if (!isLoaded || (isSignedIn && member === undefined)) body = <p>Carregando...</p>;
  else if (!isSignedIn) body = (
    <div className="rs-card" style={{ maxWidth: 460 }}>
      <h2 className="rs-h2" style={{ fontSize: '1.4rem' }}>Entre para participar</h2>
      <p className="rs-muted">Crie sua conta (leva 30 segundos) e preencha a ficha do seu perfil.</p>
      <SignInButton mode="modal"><button className="rs-btn red">Entrar / criar conta</button></SignInButton>
    </div>
  );
  else if (err) body = <div className="rs-note">{SQL_MSG}</div>;
  else if (!member) body = <><h2 className="rs-h2">Sua ficha</h2><p className="rs-muted">Enviou, já entrou: seu perfil vai pro site e sua fila do dia libera na hora.</p><MemberForm user={user} member={null} onSaved={setMember} /></>;
  else if (member.status === 'blocked') body = <div className="rs-note">Seu perfil foi removido da Resistência por descumprir as regras. Fale com a equipe do Mestres da Tattoo se achar que foi um engano.</div>;
  else if (member.status === 'pending') body = <><div className="rs-note" style={{ marginBottom: '1.5rem' }}><b>Ficha recebida!</b> A equipe está analisando seu perfil. Assim que for aprovado, sua fila de missões aparece aqui.</div><MemberForm user={user} member={member} onSaved={setMember} /></>;
  else body = (
    <>
      <div className="rs-tabs">
        {[['fila', 'Fila do dia'], ['divulgar', 'Divulgar post'], ['posts', 'Meus posts'], ['perfil', 'Meu perfil']].map(([id, l]) => <button key={id} className={`rs-tab ${tab === id ? 'on' : ''}`} onClick={() => setTab(id)}>{l}</button>)}
        <Link className="rs-tab" to={`/resistencia/m/${member.instagram}`} style={{ textDecoration: 'none' }}>Ver meu perfil público</Link>
      </div>
      {tab === 'fila' && <Queue member={member} goPost={() => setTab('divulgar')} />}
      {tab === 'divulgar' && <PostForm member={member} goQueue={() => setTab('fila')} />}
      {tab === 'posts' && <MyPosts member={member} />}
      {tab === 'perfil' && <MemberForm user={user} member={member} onSaved={setMember} />}
    </>
  );
  return (
    <Shell Header={Header}>
      <section className="rs-hero" style={{ paddingBottom: '2rem' }}><div className="rs-wrap">
        <Link to="/resistencia" className="rs-kick" style={{ textDecoration: 'none' }}><Flame size={14} /> Resistência</Link>
        <h1 className="rs-h1" style={{ fontSize: 'clamp(2.2rem,5vw,3.6rem)' }}>{member?.status === 'active' ? `Bora, ${member.name.split(' ')[0]}` : 'Meu painel'}</h1>
        {member?.status === 'active' && <WeekStats member={member} />}
      </div></section>
      <div className="rs-wrap" style={{ padding: '2rem 1.4rem 5rem' }}>{body}</div>
    </Shell>
  );
}

function WeekStats({ member }) {
  const [s, setS] = useState(null);
  useEffect(() => {
    (async () => {
      const [w, a, mine, recv] = await Promise.all([
        supabase.from('rs_ranking_week').select('member_id,points,instagram').order('points', { ascending: false }),
        supabase.from('rs_ranking_all').select('member_id,points').eq('member_id', member.id).maybeSingle(),
        supabase.from('rs_actions').select('created_at').eq('member_id', member.id).order('created_at', { ascending: false }).limit(400),
        supabase.from('rs_actions').select('kind').eq('target_member_id', member.id).neq('status', 'rejected'),
      ]);
      const list = (w.data || []).filter(x => x.points > 0 && notPage(x));
      const i = list.findIndex(x => x.member_id === member.id);
      const got = {}; (recv.data || []).forEach(x => { got[x.kind] = (got[x.kind] || 0) + 1; });
      setS({ points: i >= 0 ? list[i].points : 0, pos: i >= 0 ? i + 1 : null, gap: i > 0 ? list[i - 1].points - list[i].points + 1 : null, all: a.data?.points || 0, streak: streakOf((mine.data || []).map(x => x.created_at)), got, gotTotal: (recv.data || []).length });
    })();
  }, [member.id]);
  if (!s) return null;
  const l = levelOf(s.all);
  const g = s.got;
  return (
    <div className="rs-hud">
      <div className="rs-hcard lvl" style={{ '--c': l.color }}>
        <small>Seu nível</small>
        <b>{l.name}</b>
        <div className="rs-bar"><i style={{ width: `${Math.round(l.pct * 100)}%`, background: l.color }} /></div>
        <span>{l.next ? `${s.all} pts · faltam ${l.toNext} para ${l.next.name}` : `${s.all} pts · nível máximo`}</span>
      </div>
      <div className="rs-hcard">
        <small>Semana</small>
        <b>{s.points} <em>pts</em></b>
        <span>{s.pos ? `${s.pos}º lugar` : 'fora do ranking ainda'}{s.gap ? ` · ${s.gap} pts pra passar o ${s.pos - 1}º` : s.pos === 1 ? ' · você lidera!' : ''}</span>
      </div>
      <div className="rs-hcard">
        <small>Sequência</small>
        <b>{s.streak} <em>{s.streak === 1 ? 'dia' : 'dias'}</em> 🔥</b>
        <span>{s.streak ? 'Apoie hoje para não perder.' : 'Faça 1 ação hoje e comece.'}</span>
      </div>
      <div className="rs-hcard got">
        <small>A rede já te entregou</small>
        <b>{s.gotTotal} <em>apoios</em></b>
        <span>♥ {(g.like || 0) + (g.profile || 0) + (g.story_like || 0)} · 💬 {(g.comment || 0) + (g.story_reply || 0)} · 🔖 {g.save || 0} · ↗ {g.share || 0} · + {g.follow || 0} seguidores</span>
      </div>
    </div>
  );
}

// Carrega a fila do dia: posts abertos da rede (menos apoiados primeiro) + perfis para seguir
async function loadQueue(member) {
  const now = new Date().toISOString();
  const [posts, mine, members] = await Promise.all([
    supabase.from('rs_posts').select('*, owner:rs_members!inner(id,name,instagram,photo_url,status)').gt('expires_at', now).neq('member_id', member.id).eq('owner.status', 'active').order('created_at', { ascending: false }).limit(200),
    supabase.from('rs_actions').select('post_id,kind,target_member_id,created_at').eq('member_id', member.id),
    supabase.from('rs_members').select('id,name,instagram,photo_url').eq('status', 'active').neq('id', member.id),
  ]);
  const open = posts.data || [];
  const ids = open.map(p => p.id);
  const recv = ids.length ? (await supabase.from('rs_actions').select('post_id').in('post_id', ids)).data || [] : [];
  const count = {}; recv.forEach(r => { count[r.post_id] = (count[r.post_id] || 0) + 1; });
  const done = new Set((mine.data || []).filter(a => a.post_id).map(a => `${a.post_id}:${a.kind}`));
  const followed = new Set((mine.data || []).filter(a => a.kind === 'follow').map(a => a.target_member_id));
  const today = daySP();
  const followedToday = (mine.data || []).filter(a => a.kind === 'follow' && daySP(a.created_at) === today).map(a => a.target_member_id);
  // Posts: os que eu já mexi hoje ficam; completa com os menos apoiados
  const touched = open.filter(p => POST_ACTIONS[p.kind].some(k => done.has(`${p.id}:${k}`)));
  const isPage = (p) => p.owner.instagram === PAGE_IG;
  const fresh = open.filter(p => !touched.includes(p)).sort((a, b) => (isPage(b) - isPage(a)) || (count[a.id] || 0) - (count[b.id] || 0) || new Date(a.created_at) - new Date(b.created_at));
  const queuePosts = [...touched.filter(p => !POST_ACTIONS[p.kind].every(k => done.has(`${p.id}:${k}`))), ...fresh].slice(0, QUEUE_POSTS);
  const toFollow = (members.data || []).filter(m => !followed.has(m.id)).sort((a, b) => (b.instagram === PAGE_IG) - (a.instagram === PAGE_IG)).slice(0, Math.max(0, QUEUE_FOLLOWS - followedToday.length));
  const total = queuePosts.reduce((n, p) => n + POST_ACTIONS[p.kind].length, 0) + toFollow.length + followedToday.length;
  const doneCount = queuePosts.reduce((n, p) => n + POST_ACTIONS[p.kind].filter(k => done.has(`${p.id}:${k}`)).length, 0) + followedToday.length;
  return { queuePosts, toFollow, done, total, doneCount };
}

function Queue({ member, goPost }) {
  const [q, setQ] = useState(null);
  const [proofFor, setProofFor] = useState(null);
  const [proof, setProof] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(null);
  const [errs, setErrs] = useState({});
  const okey = `rs_opened_${member.id}_${daySP()}`;
  const [opened, setOpened] = useState(() => { try { return new Set(JSON.parse(sessionStorage.getItem(okey) || '[]')); } catch { return new Set(); } });
  const openPost = (id) => setOpened(o => { const n = new Set(o); n.add(id); try { sessionStorage.setItem(okey, JSON.stringify([...n])); } catch { /* sem storage */ } return n; });
  const markAll = async (post) => {
    const ks = POST_ACTIONS[post.kind].filter(k => !ACTIONS[k].proof && !q.done.has(`${post.id}:${k}`));
    if (!ks.length || busy) return;
    setBusy(`${post.id}:all`);
    const failed = [];
    for (const k of ks) {
      const row = { member_id: member.id, target_member_id: post.member_id, post_id: post.id, kind: k, points: ACTIONS[k].pts, proof: null };
      let error = null;
      try { ({ error } = await supabase.from('rs_actions').insert([row])); } catch (e) { error = e; }
      if (error && !/duplicate|unique/i.test(error.message || '')) failed.push(k);
    }
    setBusy(null);
    if (failed.length) setErrs(e => ({ ...e, [`${post.id}:${failed[0]}`]: 'Algumas ações não salvaram. Tente de novo.' }));
    reload();
  };
  const reload = useCallback(async () => setQ(await loadQueue(member)), [member]);
  useEffect(() => { reload(); }, [reload]);
  const mark = async (post, kind, proofText) => {
    const key = post ? `${post.id}:${kind}` : `follow:${kind.target}`;
    if (busy) return;
    setBusy(key); setErrs(e => ({ ...e, [key]: null }));
    const row = { member_id: member.id, target_member_id: post ? post.member_id : kind.target, post_id: post ? post.id : null, kind: post ? kind : 'follow', points: ACTIONS[post ? kind : 'follow'].pts, proof: proofText || null };
    let error = null;
    try { ({ error } = await supabase.from('rs_actions').insert([row])); } catch (e) { error = e; }
    setBusy(null);
    if (error && !/duplicate|unique/i.test(error.message || '')) {
      setErrs(e => ({ ...e, [key]: 'Não salvou (' + (error.message || 'sem conexão') + '). Tente de novo.' }));
      return;
    }
    // marca na hora, sem esperar recarregar a fila
    setQ(cur => cur && post ? { ...cur, done: new Set([...cur.done, key]), doneCount: cur.doneCount + (cur.done.has(key) ? 0 : 1) } : cur);
    setProofFor(null); setProof(''); reload();
  };
  if (!q) return <p>Montando sua fila...</p>;
  const pct = q.total ? Math.round((q.doneCount / q.total) * 100) : 100;
  return (
    <div style={{ display: 'grid', gap: '1.2rem' }}>
      <div className="rs-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '.6rem', fontWeight: 800 }}><span>Fila do dia</span><span>{q.doneCount}/{q.total} · {pct}%</span></div>
        <div className="rs-bar"><i style={{ width: `${pct}%` }} /></div>
        <p className="rs-muted" style={{ margin: '.7rem 0 0', fontSize: '.88rem' }}>
          {pct >= REQUIRED * 100 ? null : `Faltam ${Math.max(0, Math.ceil(REQUIRED * q.total) - q.doneCount)} ações para liberar a divulgação do seu post (${Math.round(REQUIRED * 100)}% da fila).`}
        </p>
        {pct >= REQUIRED * 100 && <div className="rs-party" style={{ marginTop: '.8rem' }}><span>🔥 Post liberado! A rede tá pronta pra ir até o teu.</span><button className="rs-btn sm" onClick={goPost}><Send size={13} /> Divulgar agora</button></div>}
        {msg && <p style={{ color: '#ff6b6b' }}>{msg}</p>}
      </div>

      {q.queuePosts.length === 0 && q.toFollow.length === 0 && <div className="rs-card">Nada na fila agora. Quando alguém da rede divulgar um post, ele aparece aqui.</div>}

      {q.queuePosts.map(p0 => { const p = { ...p0, owner: disp(p0.owner) }; return (
        <div className="rs-card" key={p.id}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
            <span className="rs-who"><Avatar m={p.owner} /><span><b>{p.owner.name}</b> <span className="rs-badge" style={{ marginLeft: '.3rem' }}>{p.owner.instagram === PAGE_IG ? 'página oficial' : p.kind === 'story' ? 'story' : 'post'}</span><br /><span className="rs-ig">@{p.owner.instagram}</span></span></span>
            <a className={`rs-btn sm ${opened.has(p.id) ? 'ghost' : 'rs-open'}`} href={p.url} target="_blank" rel="noreferrer" onClick={() => openPost(p.id)}><ExternalLink size={13} /> {opened.has(p.id) ? 'Abrir de novo' : 'Abrir no Instagram'}</a>
          </div>
          {p.note && <p className="rs-muted" style={{ fontSize: '.88rem' }}>"{p.note}"</p>}
          {!opened.has(p.id) && !POST_ACTIONS[p.kind].some(k => q.done.has(`${p.id}:${k}`)) && <p className="rs-steplbl">1. Abra o post no Instagram para liberar as ações</p>}
          {(opened.has(p.id) || POST_ACTIONS[p.kind].some(k => q.done.has(`${p.id}:${k}`))) && POST_ACTIONS[p.kind].some(k => !ACTIONS[k].proof && !q.done.has(`${p.id}:${k}`)) && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '.6rem', flexWrap: 'wrap', marginTop: '.6rem' }}>
              <p className="rs-steplbl" style={{ margin: 0 }}>2. Marque o que você fez</p>
              <button className="rs-btn sm" disabled={!!busy} onClick={() => markAll(p)}>{busy === `${p.id}:all` ? 'Salvando...' : <><Check size={13} /> Fiz tudo (menos o comentário)</>}</button>
            </div>
          )}
          <div style={{ marginTop: '.6rem' }} className={opened.has(p.id) || POST_ACTIONS[p.kind].some(k => q.done.has(`${p.id}:${k}`)) ? '' : 'rs-locked'}>
            {POST_ACTIONS[p.kind].map(k => {
              const ok = q.done.has(`${p.id}:${k}`);
              const open = proofFor === `${p.id}:${k}`;
              return (
                <div key={k}>
                  <div className="rs-task">
                    <span>{ACTIONS[k].label} <span style={{ color: '#ffcc0d', fontWeight: 800 }}>+{ACTIONS[k].pts}</span></span>
                    {ok ? <span className="rs-done"><Check size={14} /> Feito</span>
                      : <button className="rs-btn ghost sm" disabled={busy === `${p.id}:${k}`} onClick={() => ACTIONS[k].proof ? (setProof(''), setProofFor(open ? null : `${p.id}:${k}`)) : mark(p, k)}>{busy === `${p.id}:${k}` ? 'Salvando...' : 'Fiz'}</button>}
                  </div>
                  {errs[`${p.id}:${k}`] && <p style={{ color: '#ff6b6b', fontSize: '.85rem', margin: '0 0 .5rem' }}>{errs[`${p.id}:${k}`]}</p>}
                  {open && (() => {
                    const ok2 = proof.trim().length >= 4;
                    const send = () => ok2 && mark(p, k, proof.trim());
                    return (
                      <div style={{ paddingBottom: '.7rem' }}>
                        <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap' }}>
                          <input className="rs-in" style={{ flex: '1 1 200px', minWidth: 0 }} autoFocus placeholder={ACTIONS[k].proof} value={proof} onChange={e => setProof(e.target.value)} onKeyDown={e => e.key === 'Enter' && send()} />
                          <button className="rs-btn sm" disabled={!ok2 || busy === `${p.id}:${k}`} onClick={send}>{busy === `${p.id}:${k}` ? 'Salvando...' : 'Confirmar'}</button>
                        </div>
                        <small className="rs-muted" style={{ fontSize: '.78rem' }}>{ok2 ? 'Pronto, toque em Confirmar.' : 'Cole aqui o que você escreveu no Instagram (pode ser curtinho) para liberar o Confirmar.'}</small>
                      </div>
                    );
                  })()}
                </div>
              );
            })}
          </div>
        </div>
      ); })}

      {q.toFollow.length > 0 && (
        <div className="rs-card">
          <h3 style={{ marginTop: 0 }}><Users size={16} style={{ verticalAlign: -2 }} /> Siga quem ainda não segue <span style={{ color: '#ffcc0d' }}>+{ACTIONS.follow.pts} cada</span></h3>
          {q.toFollow.map(m => (
            <div className="rs-task" key={m.id}>
              <a className="rs-who" href={igUrl(m.instagram)} target="_blank" rel="noreferrer"><Avatar m={m} size={34} /><span><b>{m.name}</b> <span className="rs-ig">@{m.instagram}</span></span></a>
              <button className="rs-btn ghost sm" disabled={busy === `follow:${m.id}`} onClick={() => mark(null, { target: m.id })}>{busy === `follow:${m.id}` ? 'Salvando...' : 'Já sigo'}</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function PostForm({ member, goQueue }) {
  const [url, setUrl] = useState('');
  const [note, setNote] = useState('');
  const [state, setState] = useState(null);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    (async () => {
      const [q, p] = await Promise.all([loadQueue(member), supabase.from('rs_posts').select('created_at').eq('member_id', member.id).order('created_at', { ascending: false }).limit(1)]);
      const postedToday = (p.data || []).some(x => daySP(x.created_at) === daySP());
      setState({ pct: q.total ? q.doneCount / q.total : 1, postedToday });
    })();
  }, [member]);
  const send = async () => {
    if (!isIgPost(url)) return setMsg('Cole o link de um post, reel ou story do Instagram (instagram.com/p/..., /reel/... ou /stories/...).');
    const kind = postKind(url);
    const expires = new Date(Date.now() + (kind === 'story' ? 24 : 48) * 3600000).toISOString();
    const { error } = await supabase.from('rs_posts').insert([{ member_id: member.id, url: url.trim(), kind, note: note.trim() || null, expires_at: expires }]);
    if (error) return setMsg(error.message);
    trackAction('resistencia_post', member.instagram);
    setState(s => ({ ...s, postedToday: true })); setMsg('Post enviado para a rede! Ele vai aparecer na fila de todo mundo.');
  };
  if (!state) return <p>Carregando...</p>;
  if (state.postedToday) return <div className="rs-card">{msg || 'Você já divulgou um post hoje. Volte amanhã — e continue cumprindo a fila para subir no ranking.'}</div>;
  if (state.pct < REQUIRED) return <div className="rs-card">Você cumpriu {Math.round(state.pct * 100)}% da fila de hoje. Chegue a {Math.round(REQUIRED * 100)}% para divulgar seu post. <button className="rs-btn sm" onClick={goQueue} style={{ marginLeft: '.5rem' }}>Ir para a fila</button></div>;
  return (
    <div className="rs-card" style={{ display: 'grid', gap: '1rem', maxWidth: 680 }}>
      <label className="rs-lab">LINK DO POST, REEL OU STORY<input className="rs-in" placeholder="https://www.instagram.com/p/..." value={url} onChange={e => setUrl(e.target.value)} /></label>
      <label className="rs-lab">RECADO PARA A REDE (opcional)<input className="rs-in" maxLength={140} placeholder="Ex.: primeira sessão desse fechamento!" value={note} onChange={e => setNote(e.target.value)} /></label>
      <div style={{ display: 'flex', gap: '.8rem', alignItems: 'center', flexWrap: 'wrap' }}>
        <button className="rs-btn red" onClick={send}><Send size={15} /> Divulgar na rede (+{POST_BONUS})</button>
        {msg && <span className="rs-muted">{msg}</span>}
      </div>
      <p className="rs-muted" style={{ margin: 0, fontSize: '.85rem' }}>Posts ficam 48h na rede; stories, 24h. Para stories, copie o link pelo botão "Compartilhar" do story.</p>
    </div>
  );
}

function MyPosts({ member }) {
  const [rows, setRows] = useState(null);
  const load = useCallback(async () => {
    const { data: posts } = await supabase.from('rs_posts').select('*').eq('member_id', member.id).order('created_at', { ascending: false }).limit(10);
    const ids = (posts || []).map(p => p.id);
    const acts = ids.length ? (await supabase.from('rs_actions').select('*, doer:rs_members!rs_actions_member_id_fkey(name,instagram)').in('post_id', ids).order('created_at')).data || [] : [];
    setRows((posts || []).map(p => ({ ...p, acts: acts.filter(a => a.post_id === p.id) })));
  }, [member.id]);
  useEffect(() => { load(); }, [load]);
  const contest = async (a) => {
    if (!window.confirm(`Contestar: @${a.doer?.instagram} marcou "${ACTIONS[a.kind]?.label}" mas não fez? A equipe vai conferir.`)) return;
    await supabase.from('rs_actions').update({ status: 'contested' }).eq('id', a.id); load();
  };
  if (!rows) return <p>Carregando...</p>;
  if (!rows.length) return <div className="rs-card">Você ainda não divulgou nenhum post.</div>;
  return (
    <div style={{ display: 'grid', gap: '1rem' }}>
      <p className="rs-muted" style={{ margin: 0 }}>Aqui você vê quem marcou ação nos seus posts. Se alguém marcou e não fez, conteste.</p>
      {rows.map(p => (
        <div className="rs-card" key={p.id}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
            <a href={p.url} target="_blank" rel="noreferrer" style={{ color: '#ffcc0d', fontWeight: 800 }}>{p.kind === 'story' ? 'Story' : 'Post'} de {new Date(p.created_at).toLocaleDateString('pt-BR')}</a>
            <span className="rs-muted">{p.acts.length} ações · {new Date(p.expires_at) > new Date() ? 'na rede' : 'encerrado'}</span>
          </div>
          {p.acts.map(a => (
            <div className="rs-task" key={a.id}>
              <span><b>@{a.doer?.instagram}</b> · {ACTIONS[a.kind]?.label}{a.proof ? <span className="rs-muted"> — "{a.proof}"</span> : ''}</span>
              {a.status === 'claimed' ? <button className="rs-btn ghost sm" onClick={() => contest(a)}><X size={13} /> Não fez</button>
                : <span className="rs-muted" style={{ fontSize: '.8rem' }}>{{ confirmed: 'confirmado', contested: 'em análise', rejected: 'recusado' }[a.status]}</span>}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

// ================= ADMIN =================
const box = { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 14, padding: '1.2rem 1.4rem', marginBottom: '1.4rem' };
const abtn = { padding: '0.45rem 0.8rem', borderRadius: 8, border: '1px solid rgba(255,255,255,0.2)', background: 'transparent', color: '#fff', cursor: 'pointer', fontWeight: 700, fontSize: '0.8rem' };
export function ResistenciaAdmin() {
  const { user } = useUser();
  const [d, setD] = useState(null);
  const [err, setErr] = useState(false);
  const load = useCallback(async () => {
    const [m, c, r, w] = await Promise.all([
      supabase.from('rs_members').select('*').order('created_at', { ascending: false }),
      supabase.from('rs_actions').select('*, doer:rs_members!rs_actions_member_id_fkey(id,name,instagram,strikes), target:rs_members!rs_actions_target_member_id_fkey(name,instagram), post:rs_posts(url)').eq('status', 'contested').order('created_at'),
      supabase.from('rs_ranking_week').select('*').order('points', { ascending: false }).limit(20),
      supabase.from('rs_winners').select('*, member:rs_members(name,instagram)').order('week_start', { ascending: false }).limit(15),
    ]);
    if (m.error) { setErr(true); return; }
    setD({ members: m.data.filter(notPage), page: m.data.find(x => !notPage(x)), contested: c.data || [], rank: (r.data || []).filter(x => x.points > 0 && notPage(x)), winners: w.data || [] });
  }, []);
  useEffect(() => { load(); }, [load]);
  const counts = useMemo(() => d ? { pending: d.members.filter(x => x.status === 'pending').length, active: d.members.filter(x => x.status === 'active').length } : {}, [d]);
  if (!ADMIN_EMAILS.includes(user?.primaryEmailAddress?.emailAddress)) return null;
  if (err) return <div style={box}>{SQL_MSG}</div>;
  if (!d) return <p>Carregando...</p>;
  const setStatus = async (m, status) => { await supabase.from('rs_members').update({ status, approved_at: status === 'active' ? (m.approved_at || new Date().toISOString()) : m.approved_at }).eq('id', m.id); load(); };
  const judge = async (a, ok) => {
    await supabase.from('rs_actions').update({ status: ok ? 'confirmed' : 'rejected', points: ok ? a.points : 0 }).eq('id', a.id);
    if (!ok && a.doer) await supabase.from('rs_members').update({ strikes: (a.doer.strikes || 0) + 1 }).eq('id', a.doer.id);
    load();
  };
  const saveWinners = async () => {
    const week = weekStartDate();
    if (!window.confirm(`Registrar os 3 primeiros como vencedores da semana que começou em ${week}?`)) return;
    const rows = d.rank.slice(0, 3).map((r, i) => ({ week_start: week, member_id: r.member_id, position: i + 1, points: r.points }));
    const { error } = await supabase.from('rs_winners').upsert(rows, { onConflict: 'week_start,position' });
    if (error) alert(error.message); load();
  };
  const pending = d.members.filter(x => x.status === 'pending');
  return (
    <div>
      <h1 style={{ marginTop: 0 }}>Resistência</h1>
      <p style={{ color: 'rgba(255,255,255,.6)' }}>{counts.active} membros ativos · {counts.pending} fichas esperando · {d.contested.length} ações contestadas · <a href="/resistencia" target="_blank" rel="noreferrer" style={{ color: '#ffcc0d' }}>ver página</a></p>

      <PagePost page={d.page} reload={load} />

      <div style={box}>
        <h3 style={{ marginTop: 0 }}>Fichas para aprovar ({pending.length})</h3>
        {!pending.length && <p style={{ color: 'rgba(255,255,255,.5)' }}>Nenhuma ficha nova.</p>}
        {pending.map(m => (
          <div key={m.id} style={{ display: 'flex', gap: '1rem', alignItems: 'center', padding: '.7rem 0', borderTop: '1px solid rgba(255,255,255,.06)', flexWrap: 'wrap' }}>
            <Avatar m={m} />
            <div style={{ flex: 1, minWidth: 200 }}><b>{m.name}</b> · <a href={igUrl(m.instagram)} target="_blank" rel="noreferrer" style={{ color: '#ffcc0d' }}>@{m.instagram}</a><br /><span style={{ fontSize: '.82rem', color: 'rgba(255,255,255,.6)' }}>{[m.city, m.state, m.styles, m.whatsapp, m.email].filter(Boolean).join(' · ')}</span></div>
            <button style={{ ...abtn, background: '#16a34a', borderColor: '#16a34a' }} onClick={() => setStatus(m, 'active')}><Check size={13} /> Aprovar</button>
            <button style={abtn} onClick={() => setStatus(m, 'blocked')}><X size={13} /> Recusar</button>
          </div>
        ))}
      </div>

      <div style={box}>
        <h3 style={{ marginTop: 0 }}>Ações contestadas ({d.contested.length})</h3>
        <p style={{ fontSize: '.85rem', color: 'rgba(255,255,255,.55)', marginTop: 0 }}>Abra o post, confira e decida. Recusar tira os pontos e dá 1 advertência para quem marcou (3 advertências = bloquear).</p>
        {d.contested.map(a => (
          <div key={a.id} style={{ display: 'flex', gap: '.8rem', alignItems: 'center', padding: '.6rem 0', borderTop: '1px solid rgba(255,255,255,.06)', flexWrap: 'wrap' }}>
            <div style={{ flex: 1, minWidth: 240, fontSize: '.9rem' }}><b>@{a.doer?.instagram}</b> marcou "{ACTIONS[a.kind]?.label}" no post de <b>@{a.target?.instagram}</b>{a.proof && <> — "{a.proof}"</>} {a.post?.url && <a href={a.post.url} target="_blank" rel="noreferrer" style={{ color: '#ffcc0d' }}>abrir post</a>} <span style={{ color: 'rgba(255,255,255,.5)' }}>({a.doer?.strikes || 0} advertências)</span></div>
            <button style={abtn} onClick={() => judge(a, true)}>Fez (manter)</button>
            <button style={{ ...abtn, borderColor: '#dc2626', color: '#ff6b6b' }} onClick={() => judge(a, false)}>Não fez</button>
          </div>
        ))}
      </div>

      <div style={box}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
          <h3 style={{ margin: 0 }}>Ranking da semana (fecha em {fmtLeft(weekEnd())})</h3>
          <button style={{ ...abtn, background: '#ffcc0d', color: '#000', borderColor: '#ffcc0d' }} disabled={!d.rank.length} onClick={saveWinners}><Star size={13} /> Registrar top 3 como vencedores</button>
        </div>
        <p style={{ fontSize: '.85rem', color: 'rgba(255,255,255,.55)' }}>Registre no domingo à noite, antes do ranking zerar na segunda. Os vencedores aparecem em "Destaques da semana" na página.</p>
        <RankingTable rows={d.rank} limit={20} />
        {d.winners.length > 0 && <p style={{ fontSize: '.85rem', color: 'rgba(255,255,255,.6)' }}>Últimos vencedores: {d.winners.map(w => `${w.week_start} ${w.position}º @${w.member?.instagram}`).join(' · ')}</p>}
      </div>

      <div style={box}>
        <h3 style={{ marginTop: 0 }}>Todos os membros ({d.members.length})</h3>
        {d.members.filter(m => m.status !== 'pending').map(m => (
          <div key={m.id} style={{ display: 'flex', gap: '.8rem', alignItems: 'center', padding: '.5rem 0', borderTop: '1px solid rgba(255,255,255,.06)', flexWrap: 'wrap', fontSize: '.9rem' }}>
            <div style={{ flex: 1, minWidth: 220 }}><b>{m.name}</b> · @{m.instagram} · {m.status === 'active' ? 'ativo' : 'bloqueado'}{m.strikes ? ` · ${m.strikes} advertências` : ''}</div>
            {m.status === 'active' ? <button style={abtn} onClick={() => setStatus(m, 'blocked')}>Bloquear</button> : <button style={abtn} onClick={() => setStatus(m, 'active')}>Reativar</button>}
          </div>
        ))}
      </div>
    </div>
  );
}

function PagePost({ page, reload }) {
  const [url, setUrl] = useState('');
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState('');
  const send = async () => {
    if (!isIgPost(url)) return setMsg('Cole o link de um post, reel ou story do Instagram.');
    let owner = page;
    if (!owner) {
      const r = await supabase.from('rs_members').insert([{ clerk_id: 'page:' + PAGE_IG, name: 'Mestres da Tattoo', instagram: PAGE_IG, status: 'active', approved_at: new Date().toISOString(), photo_url: '/fotos artistas/logo mestres.png', show_whatsapp: false }]).select().single();
      if (r.error) return setMsg(r.error.message);
      owner = r.data;
    }
    const kind = postKind(url);
    const { error } = await supabase.from('rs_posts').insert([{ member_id: owner.id, url: url.trim(), kind, note: note.trim() || null, expires_at: new Date(Date.now() + (kind === 'story' ? 24 : 48) * 3600000).toISOString() }]);
    if (error) return setMsg(error.message);
    setUrl(''); setNote(''); setMsg('Enviado! O post da página já está em 1º lugar na fila de todos os membros.'); reload();
  };
  return (
    <div style={{ ...box, borderColor: 'rgba(220,38,38,.5)' }}>
      <h3 style={{ marginTop: 0 }}><Flame size={16} style={{ verticalAlign: -2, color: '#ff4d4d' }} /> Divulgar post da página (@{PAGE_IG})</h3>
      <p style={{ fontSize: '.85rem', color: 'rgba(255,255,255,.55)', marginTop: 0 }}>Postou algo novo na página? Cole o link aqui: ele entra em primeiro na fila do dia de toda a Resistência (curtir, comentar, salvar, compartilhar).</p>
      <div style={{ display: 'flex', gap: '.6rem', flexWrap: 'wrap' }}>
        <input className="rs-in" style={{ flex: 2, minWidth: 260 }} placeholder="https://www.instagram.com/p/..." value={url} onChange={e => setUrl(e.target.value)} />
        <input className="rs-in" style={{ flex: 1, minWidth: 180 }} placeholder="Recado (opcional)" value={note} onChange={e => setNote(e.target.value)} />
        <button style={{ ...abtn, background: '#dc2626', borderColor: '#dc2626' }} onClick={send}>Divulgar para a rede</button>
      </div>
      {msg && <p style={{ fontSize: '.85rem' }}>{msg}</p>}
    </div>
  );
}
