// UFT · ULTIMATE FIGHT TATTOO — batalhas de 1 minuto, votação tap-tap ao vivo
import { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useParams, useNavigate, useLocation } from 'react-router-dom';
import { useUser } from '@clerk/clerk-react';
import { SignInButton } from './AuthPage';
import { Swords, Share2, Upload, Clock, Play, Trash2, X, Users, Crown, Tv, Radio, User, BarChart3, Ticket, ScrollText, Lock, Skull, Handshake, TrendingUp, FlaskConical, Volume2, VolumeX } from 'lucide-react';
import { supabase } from './supabaseClient';
import { uploadMedia } from './tattooweek/twData';
import { trackAction } from './analytics';
import { Ic, ICON_OF, TarotCard, CardBack, MajorReveal, RARITY, TAROT_CSS } from './UFTTarot';
import { DECK, BY_RARITY, LEGENDS_BY_RARITY, LEGEND_CHANCE, rarityLabelOf } from './uftDeck';
const LEGEND_KEYS = Object.keys(DECK).filter(k => DECK[k].legend);
const isEpicDraw = (o) => { const c = DECK[o?.card_key]; return !!c && (c.major || c.legend || o.rarity === 'lendaria' || o.rarity === 'ultra'); };
const poolOf = (r) => (LEGENDS_BY_RARITY[r]?.length && Math.random() * 100 < (LEGEND_CHANCE[r] || 0) ? LEGENDS_BY_RARITY[r] : BY_RARITY[r]);
import { SEASON_ENTRY_CENTS as SEASON_ENTRY_CENTS_UI, roundStateAt, resultOf, effectsAt, tapMultiplier, skillOfCard, skillDurationFor, cardLevel, SKILLS, ROUNDS, skillEffectLabel, cardValue } from './uftRules';

const ADMIN_EMAILS = ['yurilojavirtual@gmail.com'];
const COUNTDOWN_SEC = 15;          // contagem antes da luta começar
const FLUSH_MS = 600;              // envia os taps em lotes
const MAX_TAPS_PER_SEC = 14;       // limite humano de taps por segundo
const SQL_MSG = 'O UFT ainda não foi ativado no banco. Rode o arquivo uft.sql no Supabase.';
// Upgrades pagos: estrutura pronta, liga quando o meio de pagamento estiver configurado
const BOOSTS = [
  { n: 25, cost: 50, price: 'R$ 0,50', name: 'SOCO TURBO', icon: '🔥', img: 'luva' },
  { n: 60, cost: 100, price: 'R$ 1,00', name: 'SUPER GOLPE', icon: '⚡', img: 'raio' },
  { n: 150, cost: 200, price: 'R$ 2,00', name: 'GOLPE FINAL', icon: '💀', img: 'x2' },
];
const DEMO = { id: 'demo', theme: 'Modo treino', status: 'live', a_name: 'Lutador Laranja', a_label: 'Realismo', a_photo: '/assets/artist-realism.png', b_name: 'Lutador Roxo', b_label: 'Neo tradicional', b_photo: '/assets/highlight-neto-tattoo.jpg', duration_sec: 60 };
const DEMO_NAMES = ['Ana', 'Léo', 'Carol', 'Mari', 'João', 'Duda', 'Gui', 'Paty', 'Rick', 'Bruna', 'Thiago', 'Lu'];
const tierOf = (n) => BOOSTS.slice().reverse().find(x => n >= x.n) || BOOSTS[0];
let boostPing = null;
const boostsOn = () => (boostPing ||= fetch('/api/uft-pay?ping=1').then(r => r.ok ? r.json() : { on: false }).then(j => !!j.on).catch(() => false));
// Carteira de Tinta: token secreto que fica só neste navegador (1 Tinta = R$ 0,01)
const walletToken = () => { try { let t = localStorage.getItem('uft_wallet'); if (!t) { t = (crypto.randomUUID() + crypto.randomUUID()).replace(/-/g, ''); localStorage.setItem('uft_wallet', t); } return t; } catch { return ''; } };
// link de convite: guarda o código de quem convidou (só o primeiro)
const REF_KEY = 'uft_ref';
try { const c = new URLSearchParams(window.location.search).get('c'); if (c && /^[a-z0-9]{6,12}$/.test(c) && !localStorage.getItem(REF_KEY)) localStorage.setItem(REF_KEY, c); } catch { /* sem storage */ }
const myRef = () => { try { return localStorage.getItem(REF_KEY) || undefined; } catch { return undefined; } };
const brl = (tinta) => (tinta / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const PACKS = [{ id: 'p5', value: 'R$ 5', credits: 500 }, { id: 'p10', value: 'R$ 10', credits: 1100, tag: '+10% bônus' }, { id: 'p20', value: 'R$ 20', credits: 2400, tag: '+20% bônus' }];
async function payApi(q, body) {
  const r = await fetch('/api/uft-pay' + (q || ''), body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ wallet: walletToken(), ...body }) } : undefined);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || 'Não deu certo.'); e.status = r.status; e.data = j; throw e; }
  return j;
}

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
/* ===== CARD DO LUTADOR — visual de luta ===== */
@property --fca{syntax:'<angle>';inherits:false;initial-value:0deg}
.fc-body{padding:4px!important;background:linear-gradient(160deg,#1b1410,#050304 55%,#1b1410)!important;border-radius:14px!important;clip-path:polygon(0 18px,18px 0,calc(100% - 18px) 0,100% 18px,100% calc(100% - 18px),calc(100% - 18px) 100%,18px 100%,0 calc(100% - 18px));box-shadow:0 34px 70px rgba(0,0,0,.8)!important}
.fc-ring{position:absolute;inset:0;padding:4px;border-radius:inherit;z-index:3;pointer-events:none;background:conic-gradient(from var(--fca),var(--k),#fff3c4 8%,transparent 20%,var(--k2) 45%,transparent 60%,#ffcc0d 78%,var(--k));-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0);animation:fc-spin 3.5s linear infinite;filter:drop-shadow(0 0 6px var(--k))}
@keyframes fc-spin{to{--fca:360deg}}
.fc-img{inset:4px!important;border-radius:10px!important;clip-path:polygon(0 15px,15px 0,calc(100% - 15px) 0,100% 15px,100% calc(100% - 15px),calc(100% - 15px) 100%,15px 100%,0 calc(100% - 15px));box-shadow:inset 0 0 0 1px rgba(255,255,255,.15),inset 0 -160px 90px -30px rgba(0,0,0,.97),inset 0 0 60px rgba(0,0,0,.6)!important;filter:contrast(1.12) saturate(1.15)}
/* fogo do canto subindo da base */
.fc-fire{position:absolute;left:4px;right:4px;bottom:4px;height:55%;z-index:1;pointer-events:none;border-radius:0 0 10px 10px;background:radial-gradient(60% 50% at 20% 100%,var(--k),transparent 70%),radial-gradient(50% 60% at 55% 100%,var(--k2),transparent 70%),radial-gradient(55% 45% at 85% 100%,var(--k),transparent 70%);mix-blend-mode:screen;opacity:.55;filter:blur(6px);transform-origin:50% 100%;animation:fc-fire 1.6s ease-in-out infinite alternate}
@keyframes fc-fire{0%{transform:scaleY(.85) skewX(-3deg);opacity:.45}100%{transform:scaleY(1.12) skewX(3deg);opacity:.7}}
.fc-embers{position:absolute;inset:4px;z-index:2;pointer-events:none;border-radius:10px;background-image:radial-gradient(circle,var(--k2) 0 1.5px,transparent 2.2px),radial-gradient(circle,#fff 0 1px,transparent 1.6px),radial-gradient(circle,var(--k) 0 2px,transparent 2.6px);background-size:38px 70px,61px 90px,83px 120px;background-position:0 100%,20px 60%,40px 20%;mix-blend-mode:screen;animation:fc-rise 3.2s linear infinite;-webkit-mask:linear-gradient(0deg,#000 30%,transparent 85%);mask:linear-gradient(0deg,#000 30%,transparent 85%)}
@keyframes fc-rise{to{background-position:0 -180px,20px -210px,40px -340px}}
/* linhas de velocidade */
.fc-speed{position:absolute;inset:4px;z-index:2;pointer-events:none;border-radius:10px;opacity:.18;background:repeating-linear-gradient(100deg,transparent 0 18px,rgba(255,255,255,.5) 18px 19px,transparent 19px 46px);mix-blend-mode:overlay;animation:fc-speed .9s linear infinite}
.fc.b .fc-speed{background:repeating-linear-gradient(80deg,transparent 0 18px,rgba(255,255,255,.5) 18px 19px,transparent 19px 46px)}
@keyframes fc-speed{to{background-position:92px 0}}
/* reflexo metálico varrendo */
.fc-shine{position:absolute;inset:0;z-index:4;pointer-events:none;background:linear-gradient(110deg,transparent 38%,rgba(255,255,255,.35) 48%,rgba(255,255,255,.05) 52%,transparent 60%);background-size:260% 100%;animation:fc-shine 3.8s ease-in-out infinite}
@keyframes fc-shine{0%,55%{background-position:120% 0}100%{background-position:-40% 0}}
.fc-holo{inset:4px!important;border-radius:10px!important;z-index:3}
/* selo do lado */
.fc-corner{z-index:5;top:12px!important;box-shadow:0 0 18px var(--k);text-shadow:none}
.fc-crest{position:absolute;right:12px;top:42px;z-index:5;width:38px;height:42px;display:grid;place-items:center;background:linear-gradient(160deg,#fff3c4,#c8961c 40%,#6b4a06);clip-path:polygon(50% 0,100% 22%,100% 70%,50% 100%,0 70%,0 22%);filter:drop-shadow(0 0 8px var(--k))}
.fc-crest b{font-family:Anton,Impact,sans-serif;font-size:.7rem;letter-spacing:.06em;color:#1a0f02}
.fc.sm .fc-crest{width:26px;height:29px;top:30px;right:8px}.fc.sm .fc-crest b{font-size:.5rem}
/* placa do nome */
.fc-plate{z-index:5;left:4px!important;right:4px!important;bottom:4px!important;padding:.55rem .8rem .9rem!important;background:linear-gradient(180deg,transparent,rgba(0,0,0,.65) 40%)}
.fc-plate small{display:inline-block!important;margin-bottom:.3rem;padding:.12rem .55rem;border:1px solid var(--k);border-radius:999px;background:rgba(0,0,0,.55);color:var(--k2)!important;box-shadow:0 0 10px color-mix(in srgb,var(--k) 50%,transparent)}
.fc-plate b{font-size:clamp(1.1rem,2.2vw,1.8rem)!important;color:#fff;text-shadow:0 0 14px var(--k),0 3px 0 #000,0 0 30px var(--k)!important;font-style:italic;transform:skewX(-6deg)}
.fc-bar{display:block;height:4px;margin:.45rem auto 0;width:70%;border-radius:4px;background:linear-gradient(90deg,transparent,var(--k),#fff3c4,var(--k),transparent);box-shadow:0 0 12px var(--k);animation:fc-bar 2s ease-in-out infinite}
@keyframes fc-bar{50%{width:92%;opacity:.8}}
.fc-c{z-index:6;width:26px!important;height:26px!important;border-color:var(--k2)!important;filter:drop-shadow(0 0 6px var(--k))!important}
.fc-c.tl{top:8px!important;left:8px!important}.fc-c.tr{top:8px!important;right:8px!important}.fc-c.bl{bottom:8px!important;left:8px!important}.fc-c.br{bottom:8px!important;right:8px!important}
.fc-glow{opacity:.6!important}
/* na luta: quando apanha pisca branco, quando ataca o fogo sobe */
.bf-f.atk .fc-fire,.bf-f.rage .fc-fire{opacity:.95;animation-duration:.4s}
.bf-f.rage .fc-ring{animation-duration:.8s}
.bf-f.hurt .fc-img{filter:brightness(2.2) saturate(0)}
.bf-f.won .fc-ring{background:conic-gradient(from var(--fca),#ffcc0d,#fff,transparent 25%,#ffcc0d 50%,#fff 60%,transparent 75%,#ffcc0d)}
@media (prefers-reduced-motion: reduce){.fc-ring,.fc-fire,.fc-embers,.fc-speed,.fc-shine,.fc-bar{animation:none!important}}

/* ===== ANIMAÇÕES ===== */
/* pacote: o envelope carrega energia antes de abrir */
.pk-pack{animation:pk-charge 2.4s ease-in-out infinite}
@keyframes pk-charge{0%,100%{transform:translateY(0) rotate(-1deg);filter:drop-shadow(0 0 12px rgba(255,204,13,.25))}50%{transform:translateY(-10px) rotate(1deg);filter:drop-shadow(0 0 34px rgba(255,204,13,.6))}}
.pk-pack.tear{animation:pk-rip .9s cubic-bezier(.5,0,.2,1) forwards}
@keyframes pk-rip{0%{transform:scale(1)}20%{transform:scale(1.08) rotate(-3deg)}35%{transform:scale(1.05) rotate(3deg)}50%{transform:scale(1.1) rotate(-2deg);filter:brightness(1.6) drop-shadow(0 0 40px #ffcc0d)}100%{transform:scale(1.6);opacity:0;filter:brightness(4) blur(6px)}}
/* carta virando: onda de choque e faíscas na cor da raridade */
.pk-slot{position:relative;--rc:#cbd5e1}
.pk-slot.r-rara{--rc:#38bdf8}.pk-slot.r-epica{--rc:#c084fc}.pk-slot.r-lendaria{--rc:#ffcc0d}.pk-slot.r-ultra{--rc:#ff2fd0}
.pk-slot::before,.pk-slot::after{content:'';position:absolute;left:50%;top:50%;width:100%;aspect-ratio:1;border-radius:50%;pointer-events:none;opacity:0;transform:translate(-50%,-50%) scale(.2)}
.pk-slot::before{border:3px solid var(--rc);box-shadow:0 0 30px var(--rc),inset 0 0 30px var(--rc)}
.pk-slot::after{background:radial-gradient(circle,var(--rc) 0 2px,transparent 3px) 0 0/22px 22px;mask:radial-gradient(circle,transparent 30%,#000 32%,transparent 70%);-webkit-mask:radial-gradient(circle,transparent 30%,#000 32%,transparent 70%)}
.pk-slot.on::before{animation:pk-wave .9s .35s ease-out both}
.pk-slot.on::after{animation:pk-sparks 1.1s .35s ease-out both}
@keyframes pk-wave{0%{opacity:1;transform:translate(-50%,-50%) scale(.3)}100%{opacity:0;transform:translate(-50%,-50%) scale(2.6)}}
@keyframes pk-sparks{0%{opacity:1;transform:translate(-50%,-50%) scale(.5) rotate(0)}100%{opacity:0;transform:translate(-50%,-50%) scale(2.2) rotate(40deg)}}
.pk-slot.on .pk-front{animation:pk-land .7s .3s cubic-bezier(.2,1.5,.4,1) both}
@keyframes pk-land{0%{filter:brightness(3)}100%{filter:none}}
/* álbum: cartas entram em cascata */
.alb-c,.alb-m{animation:alb-in .55s cubic-bezier(.2,1.2,.4,1) both}
.alb-c:nth-child(6n+2),.alb-m:nth-child(6n+2){animation-delay:.05s}.alb-c:nth-child(6n+3),.alb-m:nth-child(6n+3){animation-delay:.1s}.alb-c:nth-child(6n+4),.alb-m:nth-child(6n+4){animation-delay:.15s}.alb-c:nth-child(6n+5),.alb-m:nth-child(6n+5){animation-delay:.2s}.alb-c:nth-child(6n),.alb-m:nth-child(6n){animation-delay:.25s}
@keyframes alb-in{from{opacity:0;transform:translateY(28px) rotateX(25deg) scale(.92)}}
.alb-m.on{transition:transform .25s}.alb-m.on:hover{transform:translateY(-6px) scale(1.04)}
.alb-lock{transition:filter .3s}.alb-m:not(.on):hover .alb-lock{filter:grayscale(1) brightness(.55)}
/* mão de cartas: entra em leque, brilha pela raridade, voa ao jogar */
.hand-c{animation:hand-in .5s calc(var(--i,0) * 70ms) cubic-bezier(.2,1.4,.4,1) both;transition:transform .2s cubic-bezier(.2,1.4,.4,1),filter .2s}
@keyframes hand-in{from{opacity:0;transform:translateY(60px) rotate(-8deg)}}
.hand-c:hover{transform:translateY(-14px) scale(1.08) rotate(-1.5deg)}
.hand-c.r-lendaria:hover{filter:drop-shadow(0 0 16px rgba(255,204,13,.7))}.hand-c.r-ultra:hover{filter:drop-shadow(0 0 18px rgba(255,47,208,.75))}.hand-c.r-epica:hover{filter:drop-shadow(0 0 14px rgba(192,132,252,.65))}
.hand-c.go{animation:hand-cast .6s cubic-bezier(.5,-0.4,.6,1) forwards}
@keyframes hand-cast{0%{transform:translateY(-14px) scale(1.08)}35%{transform:translateY(-40px) scale(1.25) rotate(-4deg);filter:brightness(1.6)}100%{transform:translateY(-260px) scale(.4) rotate(12deg);opacity:0;filter:brightness(4) blur(3px)}}
@media (prefers-reduced-motion: reduce){.pk-pack,.alb-c,.alb-m,.hand-c,.pk-slot::before,.pk-slot::after{animation:none!important}}

/* TEMPORADA */
.ss-pool{margin:1.6rem auto 1rem;display:grid;gap:.2rem;justify-items:center}
.ss-pool small{font-family:Oswald,sans-serif;letter-spacing:.25em;color:#ffcc0d;font-size:.8rem}
.ss-pool b{font-family:Anton,Impact,sans-serif;font-size:clamp(3rem,10vw,6rem);color:#fff;text-shadow:0 0 40px rgba(255,204,13,.6);line-height:1}
.ss-pool span{color:rgba(255,255,255,.7);font-size:.9rem}
.ss-pod{display:grid;grid-template-columns:1fr 1.15fr 1fr;gap:1rem;align-items:end;margin-top:1.2rem}
.ss-pod .p1{order:2;transform:translateY(-14px);border-color:#ffcc0d;box-shadow:0 0 40px rgba(255,204,13,.3)}.ss-pod .p2{order:1}.ss-pod .p3{order:3}
.ss-pl{background:linear-gradient(180deg,#17120a,#0a0806);border:1px solid rgba(255,204,13,.3);border-radius:16px;padding:1.2rem 1rem;text-align:center}
.ss-pl .ic{font-size:2.6rem}.ss-pl h4{margin:.2rem 0;font-family:Oswald,sans-serif;letter-spacing:.1em;text-transform:uppercase}
.ss-pl b{display:block;font-family:Anton,Impact,sans-serif;font-size:2rem;color:#ffcc0d}.ss-pl small{color:rgba(255,255,255,.6)}
.ss-pl ul{list-style:none;padding:0;margin:.7rem 0 0;font-size:.82rem;color:rgba(255,255,255,.85);display:grid;gap:.25rem}
.ss-extra{margin-top:2.4rem;text-align:center}
.ss-extra h3{font-family:Anton,Impact,sans-serif;font-size:clamp(1.6rem,4vw,2.4rem);letter-spacing:.04em;margin:0 0 1rem;color:#fff}
.ss-extra h3 span{display:block;font-family:Oswald,sans-serif;font-size:.78rem;letter-spacing:.3em;color:#ffcc0d;text-transform:uppercase}
.ss-xg{display:grid;grid-template-columns:repeat(4,1fr);gap:1rem;text-align:left}
.ss-x{background:linear-gradient(180deg,#14100a,#090706);border:1px solid rgba(255,204,13,.25);border-radius:16px;padding:1.1rem 1rem;position:relative;overflow:hidden}
.ss-x::before{content:'';position:absolute;inset:-40% -40% auto auto;width:160px;height:160px;background:radial-gradient(circle,rgba(255,204,13,.16),transparent 70%)}
.ss-x .uic{width:64px;height:64px;display:block;margin-bottom:.4rem;filter:drop-shadow(0 4px 12px rgba(255,170,40,.35))}
.ss-x h4{margin:0 0 .35rem;font-family:Oswald,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#ffcc0d}
.ss-x p{margin:0;font-size:.85rem;line-height:1.45;color:rgba(255,255,255,.82)}
.ss-x ul{margin:.5rem 0 0;padding-left:1rem;font-size:.78rem;line-height:1.45;color:rgba(255,255,255,.75);display:grid;gap:.25rem}
@media(max-width:900px){.ss-xg{grid-template-columns:1fr 1fr}}@media(max-width:560px){.ss-xg{grid-template-columns:1fr}}
.ss-form{display:grid;grid-template-columns:1fr 1fr;gap:.8rem}
.ss-rules{margin:0;padding-left:1.1rem;display:grid;gap:.5rem;line-height:1.5}
.ss-rank>div{display:grid;grid-template-columns:36px 1fr 60px 70px 70px 60px;gap:.5rem;padding:.55rem .6rem;border-bottom:1px solid rgba(255,255,255,.07);align-items:center}
.ss-rank .hd{font-family:Oswald,sans-serif;font-size:.72rem;letter-spacing:.12em;color:#ffcc0d;text-transform:uppercase}
.ss-rank .top{background:rgba(255,204,13,.06)}.ss-rank .pts{font-family:Anton,Impact,sans-serif;color:#ffcc0d;font-size:1.2rem}
.ss-rank small{color:rgba(255,255,255,.5)}
@media(max-width:700px){.ss-pod{grid-template-columns:1fr}.ss-pod .p1,.ss-pod .p2,.ss-pod .p3{order:0;transform:none}.ss-form{grid-template-columns:1fr}.ss-rank>div{grid-template-columns:28px 1fr 44px 50px 44px;font-size:.85rem}.ss-rank>div>span:nth-child(5){display:none}}

/* ROUNDS + HABILIDADES */
.ar-timer{position:relative;line-height:1}
.ar-rnd{position:absolute;bottom:-1.35em;left:50%;transform:translateX(-50%);white-space:nowrap;font-family:Oswald,sans-serif;font-size:.62rem;letter-spacing:.14em;color:#fff;background:#000;border:1px solid #ffcc0d;border-radius:99px;padding:.15em .6em}
.ar-rw{display:flex;gap:4px;margin-top:3px}.ar-side.b .ar-rw{justify-content:flex-end}
.ar-rw i{width:12px;height:12px;border-radius:50%;border:2px solid rgba(255,204,13,.6);background:transparent}
.ar-rw i.on{background:#ffcc0d;box-shadow:0 0 10px #ffcc0d}
.sk-tag{position:absolute;top:10px;z-index:30;padding:.35rem .7rem;border-radius:99px;font-family:Oswald,sans-serif;font-weight:900;font-size:.8rem;letter-spacing:.08em;background:rgba(0,0,0,.75);border:1px solid #7dd3fc;color:#bae6fd;animation:skPulse .8s infinite alternate}
.sk-tag.a{left:10px}.sk-tag.b{right:10px}
.vfx{position:absolute;pointer-events:none}
.sk-vid{left:50%;top:50%;width:min(118%,1100px);aspect-ratio:1;transform:translate(-50%,-50%);z-index:-1;animation:vfxIn .25s ease-out both}
.sk-fx{isolation:isolate}
.vfx-side{top:50%;width:52%;aspect-ratio:1;transform:translateY(-50%);z-index:21;opacity:.55;animation:vfxIn .4s ease-out both}
.vfx-side.a{left:-1%}.vfx-side.b{right:-1%}
.lc{position:absolute;inset:0;z-index:38;pointer-events:none;overflow:hidden;--tx:24%;--hx:1;animation:lcLife 4.3s ease forwards;background:radial-gradient(circle at 50% 50%,transparent 40%,rgba(0,0,0,.35))}
.lc.to-a{--tx:-24%;--hx:-1}
.lc-aura{left:50%;top:50%;width:min(95%,900px);aspect-ratio:1;transform:translate(-50%,-50%);opacity:.95}
.lc.r-rara .lc-aura{filter:hue-rotate(185deg) saturate(1.3)}.lc.r-epica .lc-aura{filter:hue-rotate(250deg) saturate(1.4)}.lc.r-ultra .lc-aura{filter:hue-rotate(-35deg) saturate(1.7) brightness(1.1)}
.lc-fly{position:absolute;left:50%;top:50%;width:clamp(110px,20%,210px);transform:translate(-50%,-50%);perspective:900px;animation:lcFly 4.3s cubic-bezier(.2,.8,.2,1) forwards}
.lc-card{transform-style:preserve-3d;animation:lcSpin 4.3s cubic-bezier(.2,.8,.2,1) forwards;filter:drop-shadow(0 0 26px rgba(255,204,13,.85))}
.lc.r-ultra .lc-card{filter:drop-shadow(0 0 30px rgba(255,80,60,.9)) drop-shadow(0 0 60px rgba(255,204,13,.6))}
.lc.r-epica .lc-card{filter:drop-shadow(0 0 28px rgba(192,132,252,.9))}.lc.r-rara .lc-card{filter:drop-shadow(0 0 28px rgba(56,225,255,.9))}
@keyframes lcLife{0%{opacity:0}5%{opacity:1}88%{opacity:1}100%{opacity:0}}
@keyframes lcFly{0%{transform:translate(-50%,40%) scale(.3)}16%{transform:translate(-50%,-50%) scale(1.08)}22%,32%{transform:translate(-50%,-52%) scale(1)}
 35%{transform:translate(calc(-50% + var(--tx)*4),-50%) scale(.95)}40%{transform:translate(calc(-50% + var(--tx)*3),-50%) scale(1)}
 45%{transform:translate(calc(-50% + var(--tx)*4.2),-50%) scale(.95)}52%{transform:translate(calc(-50% + var(--tx)*2.6),-58%) scale(1.15)}
 59%{transform:translate(calc(-50% + var(--tx)*4.4),-50%) scale(1.25)}75%{transform:translate(calc(-50% + var(--tx)*3.6),-50%) scale(1.05)}100%{transform:translate(-50%,-50%) scale(.6)}}
@keyframes lcSpin{0%{transform:rotateY(-720deg) rotateZ(-20deg)}16%{transform:rotateY(0) rotateZ(0)}25%{transform:rotateY(0) rotateX(8deg)}32%{transform:rotateY(0) rotateX(-6deg)}
 35%{transform:rotateZ(calc(var(--sg,1)*14deg))}45%{transform:rotateZ(calc(var(--sg,1)*-14deg))}52%{transform:rotateY(180deg) rotateZ(0)}59%{transform:rotateY(360deg) rotateZ(calc(var(--sg,1)*10deg))}75%{transform:rotateY(360deg)}100%{transform:rotateY(540deg)}}
.lc.to-a{--sg:-1}
.lc-name{position:absolute;left:0;right:0;bottom:7%;text-align:center;font-family:Anton,Impact,sans-serif;font-size:clamp(1.2rem,3.4vw,2.4rem);letter-spacing:.05em;color:#fff;text-shadow:0 0 18px rgba(255,204,13,.9),0 3px 0 #000;animation:lcName 4.3s ease forwards}
.lc-name small{display:block;font-size:.45em;letter-spacing:.35em;color:#ffcc0d}
@keyframes lcName{0%,12%{opacity:0;transform:scale(1.6)}20%{opacity:1;transform:scale(1)}32%{opacity:1}36%,100%{opacity:0;transform:translateY(10px)}}
.lc-hit{position:absolute;top:50%;left:calc(50% + var(--hx)*24%);width:clamp(160px,34%,380px);aspect-ratio:1;transform:translate(-50%,-50%)}
.lc-hit .vfx{inset:0;width:100%;height:100%}
.lc-hit.k2{top:44%;left:calc(50% + var(--hx)*21%)}.lc-hit.k3{width:clamp(240px,55%,620px)}
.lc-slash{position:absolute;left:-10%;right:-10%;top:48%;height:6px;border-radius:99px;background:linear-gradient(90deg,transparent,#fff 30%,#ffe9a8 60%,transparent);box-shadow:0 0 18px #ffcc0d,0 0 40px #ff8a00;transform:rotate(-28deg) scaleX(0);animation:lcSlash .35s ease-out forwards}
.lc-hit.k2 .lc-slash{transform:rotate(24deg) scaleX(0);animation-name:lcSlash2}.lc-slash.b{transform:rotate(30deg) scaleX(0);animation-name:lcSlash2;animation-delay:.06s}
.lc.r-ultra .lc-slash{background:linear-gradient(90deg,transparent,#fff 30%,#ff7a59 60%,transparent);box-shadow:0 0 18px #ff3b30,0 0 40px #ffcc0d}
@keyframes lcSlash{0%{transform:rotate(-28deg) scaleX(0);opacity:1}60%{transform:rotate(-28deg) scaleX(1);opacity:1}100%{transform:rotate(-28deg) scaleX(1.1);opacity:0}}
@keyframes lcSlash2{0%{transform:rotate(28deg) scaleX(0);opacity:1}60%{transform:rotate(28deg) scaleX(1);opacity:1}100%{transform:rotate(28deg) scaleX(1.1);opacity:0}}
.lc-combo{position:absolute;top:9%;left:calc(50% + var(--hx)*22%);transform:translateX(-50%);font-family:Anton,Impact,sans-serif;font-size:clamp(1rem,2.6vw,1.8rem);color:#fff;text-align:center;letter-spacing:.06em;text-shadow:0 0 14px #ff8a00,0 3px 0 #000;animation:lcPop .35s cubic-bezier(.2,1.6,.4,1) both;white-space:nowrap}
.lc-combo b{font-size:1.9em;color:#ffcc0d;margin-left:.2em}.lc-combo em{display:block;font-style:normal;color:#ff5a3c;font-size:.9em;letter-spacing:.2em}
@keyframes lcPop{from{transform:translateX(-50%) scale(2.2);opacity:0}}
.lc.h1{animation:lcLife 4.3s ease forwards,lcShake .25s linear}
.lc.h2{animation:lcLife 4.3s ease forwards,lcShake2 .25s linear}
.lc.h3{animation:lcLife 4.3s ease forwards,lcShake3 .45s linear}
@keyframes lcShake{0%,100%{translate:0 0}20%{translate:-9px 5px}40%{translate:8px -6px}60%{translate:-6px -4px}80%{translate:5px 6px}}
@keyframes lcShake2{0%,100%{translate:0 0}20%{translate:9px -5px}40%{translate:-8px 6px}60%{translate:6px 4px}80%{translate:-5px -6px}}
@keyframes lcShake3{0%,100%{translate:0 0}15%{translate:-16px 9px}30%{translate:14px -10px}45%{translate:-12px -8px}60%{translate:10px 10px}80%{translate:-6px 4px}}
.lc.h3::after{content:'';position:absolute;inset:0;background:#fff;pointer-events:none;animation:lcFlash .3s ease-out forwards}
@keyframes lcFlash{from{opacity:.45}to{opacity:0}}
.sup-vid{left:50%;top:50%;width:min(100%,900px);aspect-ratio:1;transform:translate(-50%,-50%);z-index:-1}
.ar-super{isolation:isolate}
.ko-vid{left:50%;top:50%;width:min(120%,1200px);aspect-ratio:1;transform:translate(-50%,-50%);z-index:9}
@keyframes vfxIn{from{opacity:0;transform:translate(-50%,-50%) scale(.85)}}
.vfx-side{animation-name:vfxSideIn}@keyframes vfxSideIn{from{opacity:0}}
@media (prefers-reduced-motion: reduce){.vfx{display:none}}
@keyframes skPulse{to{box-shadow:0 0 18px currentColor}}
.ar-stage.fz-a::before,.ar-stage.fz-b::before{content:'';position:absolute;top:0;bottom:0;width:50%;z-index:20;pointer-events:none;background:linear-gradient(180deg,rgba(186,230,253,.35),rgba(56,189,248,.18));backdrop-filter:saturate(.3) hue-rotate(170deg);border:2px solid rgba(186,230,253,.7);box-shadow:inset 0 0 60px rgba(186,230,253,.8)}
.ar-stage.fz-a::before{left:0}.ar-stage.fz-b::before{right:0}
.ar-stage.sl-a::after,.ar-stage.sl-b::after{content:'';position:absolute;top:0;bottom:0;width:50%;z-index:19;pointer-events:none;background:repeating-linear-gradient(90deg,rgba(192,132,252,.12) 0 6px,transparent 6px 18px);filter:blur(1px);animation:slowMo 2.4s linear infinite}
.ar-stage.sl-a::after{left:0}.ar-stage.sl-b::after{right:0}
@keyframes slowMo{to{background-position:180px 0}}
.ar-stage.x2-a,.ar-stage.x2-b{box-shadow:inset 0 0 80px rgba(255,204,13,.45)}
.ar-tap.frozen{filter:grayscale(1) brightness(.7);background:linear-gradient(180deg,#bae6fd,#38bdf8)!important;color:#0c4a6e!important}
.sk-fx{position:absolute;inset:0;z-index:40;display:grid;place-content:center;text-align:center;pointer-events:none;background:radial-gradient(circle,color-mix(in srgb,var(--sc) 22%,transparent),transparent 65%);animation:skIn 2.6s ease forwards}
.sk-fx .ic{font-size:clamp(3.5rem,12vw,7rem);animation:skPop .5s cubic-bezier(.2,1.6,.4,1)}
.sk-fx .nm{font-family:Anton,Impact,sans-serif;font-size:clamp(2rem,7vw,4.2rem);color:var(--sc);text-shadow:0 0 30px var(--sc),0 4px 0 #000;letter-spacing:.04em;text-transform:uppercase}
.sk-fx .pl{font-family:Oswald,sans-serif;font-weight:900;font-size:clamp(1rem,3vw,1.5rem);color:#fff;text-transform:uppercase}
.sk-fx .by{font-size:.85rem;color:rgba(255,255,255,.75);margin-top:.3rem}
.sk-fx.tempo .ic{animation:skPop .5s cubic-bezier(.2,1.6,.4,1),skSpin 2s linear infinite}
@keyframes skIn{0%{opacity:0;transform:scale(1.4)}12%{opacity:1;transform:scale(1)}80%{opacity:1}100%{opacity:0}}
@keyframes skPop{from{transform:scale(0) rotate(-30deg)}}
@keyframes skSpin{to{transform:rotate(360deg)}}
.hand-row.locked .hand-c:not(.used){opacity:.45;filter:grayscale(.6)}
.hand-c.used{outline:2px solid #22c55e;border-radius:10px}
.xpb{position:relative;height:14px;margin-top:5px;border-radius:99px;background:rgba(255,255,255,.08);overflow:hidden;border:1px solid rgba(255,204,13,.25)}
.xpb i{position:absolute;inset:0 auto 0 0;background:linear-gradient(90deg,#b14bff,#ffcc0d)}
.xpb span{position:relative;display:block;text-align:center;font-family:Oswald,sans-serif;font-size:.6rem;font-weight:700;line-height:12px;color:#fff;text-shadow:0 1px 2px #000}
.alb-val{text-align:center;font-family:Oswald,sans-serif;font-size:.72rem;color:#9dffb0;margin-top:3px}

.uft{background:#030305;color:#fff;min-height:100vh;overflow-x:hidden}
.uft-wrap{max-width:1240px;margin:0 auto;padding:0 1.2rem}
.uic.md2{filter:grayscale(1) brightness(1.25) drop-shadow(0 2px 3px rgba(0,0,0,.6))}.uic.md3{filter:sepia(.6) hue-rotate(-18deg) saturate(1.4) brightness(.85) drop-shadow(0 2px 3px rgba(0,0,0,.6))}
.sk-fx .ic .uic,.ar-super .ic .uic{width:1.1em;height:1.1em;vertical-align:middle}
.uft-btn{display:inline-flex;align-items:center;gap:.5rem;background:#ffcc0d;color:#000;font-weight:900;font-size:.85rem;padding:.85rem 1.3rem;border-radius:10px;border:none;cursor:pointer;text-decoration:none;letter-spacing:.03em}
.uft-btn.red{background:#ff6a00;color:#fff}.uft-btn.blue{background:#9333ea;color:#fff}.uft-btn.ghost{background:rgba(0,0,0,.35);color:#fff;border:1px solid rgba(255,255,255,.3);backdrop-filter:blur(6px)}
.uft-btn.sm{padding:.5rem .8rem;font-size:.76rem}.uft-btn:disabled{opacity:.45;cursor:not-allowed}
.uft-btn.mega{font-family:Anton,Impact,sans-serif;font-size:1.25rem;letter-spacing:.08em;padding:1.05rem 2rem;border-radius:4px;clip-path:polygon(12px 0,100% 0,calc(100% - 12px) 100%,0 100%)}
.uft-btn.mega.red{background:linear-gradient(180deg,#ff9a3c,#c24d00);box-shadow:0 0 40px rgba(255,122,26,.6)}
.uft-btn.mega.blue{background:linear-gradient(180deg,#b14bff,#7e22ce);box-shadow:0 0 40px rgba(177,75,255,.6)}
.uft-sec{margin:4rem 0}
.uft-h2{font-family:Anton,Impact,sans-serif;font-size:clamp(2rem,4vw,3rem);letter-spacing:.04em;text-transform:uppercase;margin:0 0 1rem;line-height:1}
.uft-h2 .y{color:#ffcc0d}
.uft-muted{color:rgba(255,255,255,.6)}
.uft-card{background:#0b0b0f;border:1px solid rgba(255,255,255,.08);border-radius:16px;padding:1.2rem}
.uft-note{background:rgba(255,106,0,.08);border:1px solid rgba(255,106,0,.35);border-radius:12px;padding:1rem 1.2rem}
.uft-kick{font-weight:900;letter-spacing:.3em;font-size:.75rem;color:#ffcc0d;text-transform:uppercase}
.uft-logo{font-family:Anton,Impact,sans-serif;font-size:clamp(2.4rem,7vw,4.5rem);line-height:.9;margin:.4rem 0}
.uft-logo .r{color:#ff7a1a}.uft-logo .b{color:#b14bff}
.uft-hero{padding:8.5rem 0 2rem;background:radial-gradient(ellipse at 25% 0%,rgba(255,106,0,.35),transparent 55%),radial-gradient(ellipse at 75% 0%,rgba(147,51,234,.3),transparent 55%)}
@media(max-width:900px){.uft-hero{padding-top:11rem}}
.uft-live-grid{display:grid;grid-template-columns:minmax(0,2.1fr) minmax(270px,1fr);gap:1.2rem;align-items:start}
@media(max-width:900px){.uft-live-grid{grid-template-columns:1fr}}
.uft-live-frame{position:relative;border-radius:16px;overflow:hidden;border:2px solid rgba(255,204,13,.55);background:#000;aspect-ratio:16/9;box-shadow:0 0 40px rgba(255,204,13,.12)}
.uft-live-frame iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
/* ---------- HERO CINEMATOGRÁFICO ---------- */
.ux-hero{position:relative;min-height:100vh;display:flex;align-items:center;justify-content:center;overflow:hidden;isolation:isolate;padding:9rem 1rem 6rem}
.ux-half{position:absolute;inset:0;z-index:-3;background-size:cover;background-position:center}
.ux-half.a{clip-path:polygon(0 0,62% 0,38% 100%,0 100%);background-color:#2a1000;background-image:linear-gradient(120deg,rgba(255,106,0,.92),rgba(60,20,0,.75)),var(--img)}
.ux-half.b{clip-path:polygon(62% 0,100% 0,100% 100%,38% 100%);background-color:#1a0a2e;background-image:linear-gradient(300deg,rgba(147,51,234,.92),rgba(30,5,60,.75)),var(--img)}
.ux-half.a{animation:ux-breathA 6s ease-in-out infinite}.ux-half.b{animation:ux-breathB 6s ease-in-out infinite}
@keyframes ux-breathA{50%{filter:brightness(1.2) saturate(1.2)}}@keyframes ux-breathB{0%,100%{filter:brightness(1.15)}50%{filter:brightness(.9)}}
.ux-vign{position:absolute;inset:0;z-index:-2;background:radial-gradient(ellipse at center,transparent 30%,rgba(0,0,0,.85) 100%),linear-gradient(180deg,rgba(0,0,0,.5),transparent 30%,transparent 70%,#030305)}
.ux-scan{position:absolute;inset:0;z-index:-1;pointer-events:none;background:repeating-linear-gradient(0deg,rgba(255,255,255,.035) 0 1px,transparent 1px 3px);mix-blend-mode:overlay}
.ux-bolt{position:absolute;z-index:-1;inset:0;width:100%;height:100%;pointer-events:none;filter:drop-shadow(0 0 14px #fff) drop-shadow(0 0 40px #ffcc0d);animation:ux-flick 3.2s infinite}
@keyframes ux-flick{0%,100%{opacity:.95}4%{opacity:.2}6%{opacity:1}8%{opacity:.4}10%{opacity:1}60%{opacity:.85}62%{opacity:.3}63%{opacity:1}}
.ux-spark{position:absolute;inset:0;z-index:-1;pointer-events:none}
.ux-center{text-align:center;position:relative;z-index:2;max-width:1000px}
.ux-pill{display:inline-flex;gap:.55rem;align-items:center;font-weight:900;font-size:.78rem;letter-spacing:.2em;text-transform:uppercase;padding:.5rem .9rem;border-radius:999px;background:rgba(0,0,0,.6);border:1px solid rgba(255,255,255,.2);backdrop-filter:blur(8px)}
.ux-pill i{width:10px;height:10px;border-radius:50%;background:#ff7a1a;box-shadow:0 0 12px #ff7a1a;animation:uft-bl 1s infinite}
@keyframes uft-bl{50%{opacity:.2}}
.ux-title{margin:1.2rem 0 .4rem;line-height:.8;font-family:Anton,Impact,sans-serif;text-transform:uppercase}
.ux-title .t1{display:block;font-size:clamp(2rem,6vw,4.6rem);letter-spacing:.35em;color:transparent;-webkit-text-stroke:2px rgba(255,255,255,.9);margin-right:-.35em}
.ux-title .t2{display:block;font-size:clamp(6rem,22vw,17rem);letter-spacing:.02em;background:linear-gradient(180deg,#fff 0%,#fff 45%,#9ca3af 52%,#fff 60%,#d1d5db 100%);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 6px 0 #000) drop-shadow(0 0 30px rgba(255,255,255,.35));position:relative;animation:ux-glitch 5s infinite}
@keyframes ux-glitch{0%,92%,100%{transform:none}93%{transform:translate(-6px,2px) skewX(-8deg)}94%{transform:translate(5px,-2px) skewX(6deg)}95%{transform:none}}
.ux-title .t3{display:block;font-size:clamp(2.6rem,9vw,7rem);letter-spacing:.12em;color:#ffcc0d;text-shadow:0 0 30px rgba(255,204,13,.6),0 5px 0 #7c2d12;margin-top:.15em}
.ux-tag{font-family:'Bebas Neue',Anton,sans-serif;font-size:clamp(1.3rem,3vw,2rem);letter-spacing:.12em;margin:1.2rem 0 1.8rem;color:#fff;text-shadow:0 2px 10px #000}
.ux-tag b{color:#ffcc0d}
.ux-cta{display:flex;gap:1rem;justify-content:center;flex-wrap:wrap}
.ux-ticker{position:absolute;left:0;right:0;bottom:0;z-index:3;background:#ffcc0d;color:#000;overflow:hidden;white-space:nowrap;border-top:3px solid #000}
.ux-ticker div{display:inline-block;padding:.55rem 0;animation:ux-mq 40s linear infinite}
.ux-ticker span{font-family:Anton,Impact,sans-serif;font-size:1.05rem;letter-spacing:.08em;margin:0 1.5rem}
@keyframes ux-mq{to{transform:translateX(-50%)}}
/* ---------- ARENA ESTILO JOGO DE LUTA ---------- */
.ar{position:relative;border-radius:18px;overflow:hidden;background:#050507;border:2px solid rgba(255,204,13,.35);box-shadow:0 0 0 6px rgba(0,0,0,.6),0 40px 100px rgba(0,0,0,.7),0 0 80px rgba(255,204,13,.12)}
.ar.shake{animation:ar-shake .12s}
@keyframes ar-shake{25%{transform:translate(-4px,2px)}50%{transform:translate(3px,-3px)}75%{transform:translate(-2px,-1px)}}
.ar-hud{display:grid;grid-template-columns:64px 1fr 96px 1fr 64px;align-items:center;gap:.6rem;padding:.8rem .9rem;background:linear-gradient(180deg,#0d0d12,#050507);position:relative;z-index:4}
@media(max-width:640px){.ar-hud{grid-template-columns:42px 1fr 70px 1fr 42px;gap:.35rem;padding:.6rem}}
.ar-por{width:100%;aspect-ratio:1/1;border-radius:8px;background:#222 center/cover;border:2px solid var(--c);box-shadow:0 0 18px var(--c)}
.ar-side{display:flex;flex-direction:column;gap:.3rem;min-width:0}
.ar-side.b{align-items:flex-end}
.ar-nm{font-family:Anton,Impact,sans-serif;font-size:clamp(.85rem,2vw,1.25rem);letter-spacing:.05em;text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.ar-hp{position:relative;width:100%;height:clamp(14px,2.4vw,22px);background:#1a0c00;border:2px solid #000;outline:1px solid rgba(255,255,255,.25);transform:skewX(-18deg);overflow:hidden}
.ar-side.b .ar-hp{transform:skewX(18deg)}
.ar-hp .gh{position:absolute;top:0;bottom:0;background:#fff;transition:width 1.2s ease .35s}
.ar-hp .fl{position:absolute;top:0;bottom:0;transition:width .18s}
.ar-side.a .ar-hp .gh,.ar-side.a .ar-hp .fl{right:0}.ar-side.b .ar-hp .gh,.ar-side.b .ar-hp .fl{left:0}
.ar-side.a .fl{background:linear-gradient(180deg,#ffc08a,#ff7a1a 40%,#a33d00)}.ar-side.b .fl{background:linear-gradient(180deg,#ecd6ff,#b14bff 40%,#4c1d95)}
.ar-pts{font-family:Anton,Impact,sans-serif;font-size:clamp(1rem,2.6vw,1.6rem);line-height:1}
.ar-side.a .ar-pts{color:#ffc08a}.ar-side.b .ar-pts{color:#dcb3ff}
.ar-timer{justify-self:center;width:100%;aspect-ratio:1/1;border-radius:50%;display:grid;place-items:center;background:radial-gradient(circle,#1f1f27,#000);border:3px solid #ffcc0d;font-family:Anton,Impact,sans-serif;font-size:clamp(1.6rem,4vw,2.6rem);color:#ffcc0d;box-shadow:0 0 25px rgba(255,204,13,.35)}
.ar-timer.hot{color:#fff;background:radial-gradient(circle,#ff7a1a,#7a2e00);border-color:#fff;animation:ar-pulse .5s infinite}
@keyframes ar-pulse{50%{transform:scale(1.08)}}
.ar-meta{display:flex;justify-content:space-between;align-items:center;padding:.35rem .9rem;background:#000;font-size:.72rem;font-weight:900;letter-spacing:.18em;text-transform:uppercase;color:rgba(255,255,255,.7);position:relative;z-index:4}
.ar-meta .lv{color:#ff7a1a;display:flex;gap:.4rem;align-items:center}.ar-meta .lv i{width:8px;height:8px;border-radius:50%;background:#ff7a1a;animation:uft-bl 1s infinite}
.ar-stage{position:relative;aspect-ratio:16/9;background:#000;cursor:crosshair;user-select:none;-webkit-user-select:none;touch-action:manipulation;-webkit-tap-highlight-color:transparent;overflow:hidden}
@media(max-width:700px){.ar-stage{aspect-ratio:4/5}}
.ar-ph{position:absolute;inset:0;background-size:cover;background-position:center;transition:filter .4s,transform .4s}
.ar-ph.a{clip-path:polygon(0 0,58% 0,42% 100%,0 100%)}.ar-ph.b{clip-path:polygon(58% 0,100% 0,100% 100%,42% 100%)}
.ar-ph.a::after,.ar-ph.b::after{content:'';position:absolute;inset:0}
.ar-ph.a::after{background:linear-gradient(90deg,rgba(255,106,0,.35),transparent 60%),linear-gradient(0deg,rgba(0,0,0,.75),transparent 40%)}
.ar-ph.b::after{background:linear-gradient(270deg,rgba(147,51,234,.35),transparent 60%),linear-gradient(0deg,rgba(0,0,0,.75),transparent 40%)}
.ar-ph.lead{filter:brightness(1.15) saturate(1.25)}.ar-ph.lose{filter:grayscale(1) brightness(.35)}
.ar-ph.win{animation:ar-zoom 4s ease-out forwards}@keyframes ar-zoom{to{transform:scale(1.08)}}
.ar-split{position:absolute;inset:0;pointer-events:none;z-index:2}
.ar-lab{position:absolute;bottom:1rem;z-index:3;max-width:40%;pointer-events:none}
.ar-lab.a{left:1rem}.ar-lab.b{right:1rem;text-align:right}
.ar-lab small{display:block;font-size:.7rem;font-weight:900;letter-spacing:.2em;text-transform:uppercase;opacity:.85}
.ar-lab b{display:block;font-family:Anton,Impact,sans-serif;font-size:clamp(1.1rem,3vw,2.2rem);line-height:1;text-shadow:0 3px 12px #000}
.ar-lab a{color:#ffcc0d;font-weight:800;font-size:.8rem;pointer-events:auto}
.ar-combo{position:absolute;top:12%;z-index:5;font-family:Anton,Impact,sans-serif;pointer-events:none;line-height:.85;text-shadow:0 4px 0 #000,0 0 20px currentColor}
.ar-combo.a{left:6%;color:#ffc08a;transform:rotate(-8deg)}.ar-combo.b{right:6%;color:#dcb3ff;text-align:right;transform:rotate(8deg)}
.ar-combo b{display:block;font-size:clamp(2.6rem,8vw,5.5rem)}.ar-combo span{font-size:clamp(1rem,2.5vw,1.6rem);letter-spacing:.15em;color:#ffcc0d}
.ar-combo.bump b{animation:ar-bump .15s}@keyframes ar-bump{50%{transform:scale(1.25)}}
.ar-cv{position:absolute;inset:0;z-index:4;pointer-events:none}
.ar-ann{position:absolute;inset:0;z-index:7;display:grid;place-items:center;pointer-events:none;text-align:center}
.ar-ann .big{font-family:Anton,Impact,sans-serif;font-size:clamp(4rem,16vw,11rem);line-height:.9;color:#ffcc0d;-webkit-text-stroke:3px #000;text-shadow:0 8px 0 #7c2d12,0 0 60px rgba(255,204,13,.8);animation:ar-slam .45s cubic-bezier(.2,1.6,.4,1) both}
.ar-ann .big.red{color:#ff7a1a;text-shadow:0 8px 0 #3d1500,0 0 60px rgba(255,122,26,.9)}
.ar-ann .sub{font-family:'Bebas Neue',Anton,sans-serif;font-size:clamp(1.2rem,3vw,2rem);letter-spacing:.2em;margin-top:.4rem;text-shadow:0 2px 10px #000}
@keyframes ar-slam{from{transform:scale(3) rotate(-6deg);opacity:0}to{transform:none;opacity:1}}
.ar-dim{position:absolute;inset:0;z-index:6;background:rgba(0,0,0,.55)}
.ar-win{position:absolute;inset:0;z-index:8;display:flex;align-items:center;justify-content:center;flex-direction:column;text-align:center;gap:.6rem;background:radial-gradient(circle,rgba(0,0,0,.35),rgba(0,0,0,.85));padding:1rem;overflow-y:auto}
.ar-win .pic{width:clamp(110px,22vw,190px);aspect-ratio:1/1;border-radius:50%;background:#222 center/cover;border:5px solid #ffcc0d;box-shadow:0 0 60px rgba(255,204,13,.7);animation:ar-slam .6s both}
.ar-win h3{font-family:Anton,Impact,sans-serif;font-size:clamp(2rem,6vw,4rem);margin:0;line-height:1;color:#ffcc0d;text-shadow:0 5px 0 #7c2d12}
.ar-win p{margin:0;font-weight:800}
.ar-belt .uic{width:3.4rem;height:3.4rem}.ar-belt{font-size:2.2rem;animation:ar-bob 1.6s ease-in-out infinite}@keyframes ar-bob{50%{transform:translateY(-6px)}}
.ar-taps{display:grid;grid-template-columns:1fr 1fr;gap:.6rem;padding:.8rem;background:#050507}
.ar-tap{font-family:Anton,Impact,sans-serif;font-size:clamp(1rem,3vw,1.8rem);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-transform:none;letter-spacing:.06em;padding:1.1rem .5rem;border:none;color:#fff;cursor:pointer;touch-action:manipulation;user-select:none;-webkit-tap-highlight-color:transparent;transition:transform .05s;clip-path:polygon(14px 0,100% 0,calc(100% - 14px) 100%,0 100%)}
.ar-tap:active{transform:scale(.95) translateY(3px)}
.ar-tap.a{background:linear-gradient(180deg,#ff9a3c,#a33d00)}.ar-tap.b{background:linear-gradient(180deg,#c77dff,#4c1d95)}
.ar-tap:disabled{opacity:.3;cursor:not-allowed}
.ar-foot{display:grid;grid-template-columns:1fr 320px;border-top:1px solid rgba(255,255,255,.08);background:#08080b}
@media(max-width:800px){.ar-foot{grid-template-columns:1fr}}
.ar-me{padding:.8rem 1rem;display:flex;gap:.6rem;align-items:center;flex-wrap:wrap;font-size:.85rem}
.ar-me input{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.15);color:#fff;border-radius:8px;padding:.45rem .6rem;width:150px}
.ar-feed{border-left:1px solid rgba(255,255,255,.08);padding:.6rem .8rem;height:150px;overflow:hidden;display:flex;flex-direction:column;gap:.25rem;font-size:.8rem;mask-image:linear-gradient(180deg,#000 60%,transparent)}
.ar-feed div{flex-shrink:0;animation:uft-in .3s both;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}@keyframes uft-in{from{opacity:0;transform:translateX(-10px)}}
.ar-feed .ta{color:#ffc08a}.ar-feed .tb{color:#dcb3ff}
.uft-boosts{display:flex;gap:.5rem;flex-wrap:wrap;padding:0 1rem .9rem;background:#050507}
/* ---------- CAMPO DE BATALHA ---------- */
.bf{position:absolute;inset:0;overflow:hidden;perspective:900px;background:#05030a}
.bf-sky{position:absolute;inset:-20%;background:radial-gradient(ellipse at 25% 35%,rgba(255,106,0,.38),transparent 45%),radial-gradient(ellipse at 75% 35%,rgba(147,51,234,.42),transparent 45%),radial-gradient(ellipse at 50% 110%,rgba(255,204,13,.18),transparent 50%),conic-gradient(from 0deg at 50% 40%,#0b0614,#160a05,#0b0614,#12061f,#0b0614);animation:bf-sky 18s linear infinite;filter:blur(10px)}
@keyframes bf-sky{50%{transform:scale(1.12) rotate(3deg)}}
.bf-floor{position:absolute;left:-50%;right:-50%;bottom:-8%;height:58%;transform:rotateX(68deg);transform-origin:50% 100%}
.bf-floor .grid{position:absolute;inset:0;background-image:linear-gradient(rgba(255,204,13,.5) 2px,transparent 2px),linear-gradient(90deg,rgba(255,204,13,.35) 2px,transparent 2px);background-size:70px 70px;animation:bf-grid 1.6s linear infinite;mask-image:linear-gradient(0deg,#000 10%,transparent 85%);-webkit-mask-image:linear-gradient(0deg,#000 10%,transparent 85%)}
@keyframes bf-grid{to{background-position:0 70px}}
.bf-fog{position:absolute;left:-10%;right:-10%;bottom:0;height:45%;background:radial-gradient(ellipse at 30% 100%,rgba(255,122,26,.25),transparent 60%),radial-gradient(ellipse at 70% 100%,rgba(177,75,255,.28),transparent 60%);filter:blur(20px);animation:bf-fog 7s ease-in-out infinite alternate}
@keyframes bf-fog{to{transform:translateX(4%) scaleY(1.15)}}
.bf-cv{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:3}
.bf-slot{position:absolute;top:0;bottom:0;width:50%;z-index:2;cursor:crosshair;touch-action:manipulation;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none}
.bf-slot.a{left:0}.bf-slot.b{right:0}
.bf-f{position:absolute;top:12%;height:66%;aspect-ratio:3/4;transition:filter .5s,transform .5s}
.bf-slot.a .bf-f{left:50%;transform:translateX(-58%)}.bf-slot.b .bf-f{right:50%;transform:translateX(58%)}
.bf-f .card{position:absolute;inset:0;border-radius:14px;background:#111 center/cover;border:3px solid var(--fc);box-shadow:0 0 0 2px #000,0 0 40px var(--fc),inset 0 0 40px rgba(0,0,0,.6);animation:bf-idle 2.6s ease-in-out infinite;overflow:hidden}
.bf-f.a{--fc:#ff7a1a}.bf-f.b{--fc:#b14bff}
.bf-slot.a .card{transform:rotateY(14deg)}.bf-slot.b .card{transform:rotateY(-14deg);animation-delay:-1.3s}
@keyframes bf-idle{50%{translate:0 -10px}}
.bf-f .shine{position:absolute;inset:0;background:linear-gradient(115deg,transparent 35%,rgba(255,255,255,.35) 50%,transparent 65%);background-size:250% 100%;animation:bf-shine 3.5s infinite}
@keyframes bf-shine{0%{background-position:150% 0}60%,100%{background-position:-60% 0}}
.bf-f .aura{position:absolute;inset:-18%;border-radius:50%;background:conic-gradient(from 0deg,transparent,var(--fc),transparent 30%,var(--fc),transparent 60%,var(--fc),transparent);filter:blur(22px);opacity:.55;animation:bf-spin 4s linear infinite}
@keyframes bf-spin{to{transform:rotate(360deg)}}
.bf-f .shadow{position:absolute;left:5%;right:5%;bottom:-16%;height:12%;border-radius:50%;background:radial-gradient(rgba(0,0,0,.85),transparent 70%);animation:bf-sh 2.6s ease-in-out infinite}
@keyframes bf-sh{50%{transform:scale(.85);opacity:.7}}
.bf-f.lead .aura{opacity:.95;filter:blur(16px)}
.bf-f.atk .card{animation:none;translate:var(--lx) -6px;scale:1.06;transition:translate .1s,scale .1s}
.bf-f.a{--lx:28%}.bf-f.b{--lx:-28%}
.bf-f.hurt .card{animation:bf-hurt .3s}
@keyframes bf-hurt{0%{filter:brightness(3) saturate(0)}30%{translate:calc(var(--lx) * -.35) 0;rotate:-4deg}100%{filter:none}}
.bf-f.ko .card{animation:bf-ko .52s}
@keyframes bf-ko{0%{filter:brightness(4) saturate(0)}25%{translate:calc(var(--lx) * -.8) 8px;rotate:-10deg;scale:.92}60%{translate:calc(var(--lx) * -.3) 0;rotate:4deg}100%{filter:none}}
.bf-f.rage .aura{opacity:1;filter:blur(10px);animation-duration:.6s;inset:-30%}
.bf-f.rage .card{scale:1.12;box-shadow:0 0 0 2px #000,0 0 90px var(--fc),0 0 30px #fff}
.bf-f.won{z-index:3}.bf-f.won .card{scale:1.15;box-shadow:0 0 0 3px #ffcc0d,0 0 100px #ffcc0d}.bf-f.won .aura{--fc:#ffcc0d;opacity:1}
.bf-f.lost{filter:grayscale(1) brightness(.35);transform:translateY(14%) rotate(8deg) !important}
.bf-slot.b .bf-f.lost{transform:translateY(14%) rotate(-8deg) !important}
.ux-bg{position:absolute;inset:0;z-index:-3}
.ux-bg .bf-slot{pointer-events:none}
.ux-bg .bf-f{top:18%;height:58%}
@media(max-width:700px){.bf-f{height:38%;top:24%}.ux-bg .bf-f{height:40%;top:auto;bottom:14%}}
/* ---------- GOLPES ESPECIAIS ---------- */
.ar.mega{animation:ar-mega .7s}
@keyframes ar-mega{10%{transform:translate(-10px,6px) rotate(-.6deg)}25%{transform:translate(9px,-7px) rotate(.5deg)}40%{transform:translate(-7px,-4px)}55%{transform:translate(6px,5px)}70%{transform:translate(-3px,2px)}}
.ar-super{position:absolute;inset:0;z-index:9;pointer-events:none;display:grid;place-items:center;overflow:hidden}
.ar-super .fx{position:absolute;inset:0;animation:sp-flash 3.2s ease-out forwards}
.ar-super.a .fx{background:radial-gradient(circle at 30% 50%,rgba(255,255,255,.95),rgba(255,122,26,.75) 30%,rgba(0,0,0,.75) 75%)}
.ar-super.b .fx{background:radial-gradient(circle at 70% 50%,rgba(255,255,255,.95),rgba(177,75,255,.75) 30%,rgba(0,0,0,.75) 75%)}
.ar-super.l3 .fx{background:radial-gradient(circle at 50% 50%,#fff,#ffcc0d 25%,rgba(124,45,18,.85) 60%,rgba(0,0,0,.9))}
@keyframes sp-flash{0%{opacity:0}4%{opacity:1}10%{opacity:.4}14%{opacity:1}75%{opacity:.85}100%{opacity:0}}
.ar-super::before{content:'';position:absolute;left:50%;top:50%;width:260%;aspect-ratio:1;transform:translate(-50%,-50%);background:repeating-conic-gradient(rgba(255,255,255,.22) 0 4deg,transparent 4deg 14deg);animation:sp-rays 3.2s linear forwards;z-index:1}
@keyframes sp-rays{0%{opacity:0;transform:translate(-50%,-50%) rotate(0)}10%{opacity:1}80%{opacity:.8}100%{opacity:0;transform:translate(-50%,-50%) rotate(40deg)}}
.ar-super .tx{position:relative;z-index:2;text-align:center;animation:sp-out 3.2s forwards}
@keyframes sp-out{85%{opacity:1;transform:none}100%{opacity:0;transform:scale(1.4)}}
.ar-super .ic{font-size:clamp(3rem,10vw,6rem);animation:ar-slam .5s cubic-bezier(.2,1.6,.4,1) both;filter:drop-shadow(0 0 25px #fff)}
.ar-super .nm{font-family:Anton,Impact,sans-serif;font-size:clamp(3rem,12vw,8rem);line-height:.9;color:#fff;-webkit-text-stroke:3px #000;text-shadow:0 8px 0 #000,0 0 50px #ffcc0d;animation:ar-slam .55s .1s cubic-bezier(.2,1.6,.4,1) both;letter-spacing:.02em}
.ar-super.l3 .nm{color:#ffcc0d;animation:ar-slam .55s .1s cubic-bezier(.2,1.6,.4,1) both,sp-glitch .18s .7s 6}
@keyframes sp-glitch{50%{transform:translate(4px,-3px) skewX(-10deg);text-shadow:-6px 0 #ff7a1a,6px 0 #b14bff}}
.ar-super .pl{font-family:'Bebas Neue',Anton,sans-serif;font-size:clamp(1.6rem,4vw,2.6rem);letter-spacing:.1em;color:#ffcc0d;text-shadow:0 3px 0 #000;animation:ar-slam .5s .3s both}
.ar-super .by{font-weight:800;font-size:clamp(.95rem,2vw,1.2rem);margin-top:.3rem;text-shadow:0 2px 6px #000;animation:ar-slam .5s .45s both}
.ar-bbar{display:grid;grid-template-columns:auto repeat(3,1fr);gap:.5rem;padding:0 .8rem .8rem;background:#050507;align-items:stretch}
@media(max-width:640px){.ar-bbar{grid-template-columns:repeat(3,1fr)}.ar-bbar .lb{display:none}}
.ar-bbar .lb{font-family:Anton,Impact,sans-serif;font-size:.85rem;letter-spacing:.1em;color:#ffcc0d;align-self:center;line-height:1.05}
.ar-bb{position:relative;overflow:hidden;display:flex;flex-direction:column;align-items:center;gap:.1rem;padding:.6rem .4rem;border-radius:10px;cursor:pointer;color:#fff;border:1px solid rgba(255,204,13,.45);background:linear-gradient(180deg,#1c1607,#0b0903)}
.ar-bb::after{content:'';position:absolute;top:0;left:-60%;width:40%;height:100%;background:linear-gradient(90deg,transparent,rgba(255,255,255,.25),transparent);transform:skewX(-20deg);animation:bb-shine 2.6s infinite}
@keyframes bb-shine{60%,100%{left:130%}}
.ar-bb:hover{transform:translateY(-2px);box-shadow:0 0 25px rgba(255,204,13,.4)}
.ar-bb .i{font-size:1.4rem}.ar-bb b{font-family:Anton,Impact,sans-serif;font-size:.95rem;letter-spacing:.05em}.ar-bb small{font-size:.68rem;font-weight:800;color:#ffcc0d}
.ar-bb.l3{border-color:#ffcc0d;background:linear-gradient(180deg,#3d2a05,#120c02);box-shadow:0 0 18px rgba(255,204,13,.3)}
.ar-feed .bst{color:#ffcc0d;font-weight:800}
.po .po-sum{display:grid;grid-template-columns:1fr 1fr;gap:.6rem;margin:.4rem 0 .6rem}.po .po-sum>div{background:rgba(255,255,255,.04);border:1px solid rgba(255,204,13,.25);border-radius:12px;padding:.6rem}.po .po-sum small{display:block;font-size:.66rem;letter-spacing:.12em;text-transform:uppercase;color:rgba(255,255,255,.55);font-weight:800}.po .po-sum b{font-family:Anton,Impact,sans-serif;font-size:1.7rem;color:#5be38a}.po .po-sum span{font-family:Anton,Impact,sans-serif;font-size:1.3rem;color:#ffcc0d}
.po-note{font-size:.78rem;line-height:1.45;margin:0 0 .8rem}.po-wait{background:rgba(255,204,13,.08);border:1px solid rgba(255,204,13,.3);border-radius:10px;padding:.7rem;margin:0}
.po-form{display:grid;gap:.55rem;text-align:left}.po-form label{display:grid;gap:.25rem;font-size:.74rem;font-weight:800;color:rgba(255,255,255,.7)}.po-val{display:flex;gap:.4rem;align-items:center;flex-wrap:wrap}.po-val .uft-in{flex:1;min-width:120px}
.po-hist{margin-top:1rem;text-align:left;display:grid;gap:.35rem}.po-hist small{font-size:.66rem;letter-spacing:.12em;text-transform:uppercase;color:rgba(255,255,255,.5);font-weight:800}.po-hist>div{display:grid;grid-template-columns:1fr auto;gap:.1rem .6rem;font-size:.8rem;padding:.45rem .6rem;border-radius:8px;background:rgba(255,255,255,.04)}.po-hist em{grid-column:1/-1;font-style:normal;font-weight:800;font-size:.74rem}
.po-admin{margin-top:1rem;border-color:rgba(91,227,138,.35)}.po-ahead{display:flex;gap:.5rem;align-items:center;flex-wrap:wrap;margin-bottom:.7rem}.po-ahead b{margin-right:auto}.po-list{display:grid;gap:.5rem}.po-row{display:flex;gap:.7rem;justify-content:space-between;align-items:center;flex-wrap:wrap;padding:.7rem;border-radius:10px;background:rgba(255,255,255,.04);font-size:.84rem}.po-row em{font-style:normal;font-weight:800}.po-row span{color:rgba(255,255,255,.75);word-break:break-all}.po-row small{color:rgba(255,255,255,.45)}.po-btns{display:flex;gap:.4rem}.po-prize{margin-top:1rem;padding-top:.8rem;border-top:1px solid rgba(255,255,255,.1);display:grid;gap:.45rem}
.hand-st{margin-top:.3rem;text-align:center;font-size:.6rem;font-weight:900;letter-spacing:.12em;color:#ffcc0d}.hand-c.used .hand-st{color:rgba(255,255,255,.45)}.hand-c.used .tt{filter:grayscale(.9) brightness(.55)}
.alb-st{display:inline-block;margin-top:.35rem;padding:.18rem .55rem;border-radius:999px;font-size:.66rem;font-weight:900;letter-spacing:.06em;border:1px solid currentColor}.alb-st.st-hand{color:#7fd1ff}.alb-st.st-kept{color:#ffcc0d}.alb-st.st-used{color:rgba(255,255,255,.5)}
.alb-c.st-used .tt{filter:grayscale(.85) brightness(.6)}.alb-c{text-align:center}
.alb-act{margin-top:.8rem;display:flex;flex-wrap:wrap;gap:.5rem;justify-content:center;align-items:center;text-align:center}.alb-act small{width:100%;color:rgba(255,255,255,.65)}
.alb-rules{margin-top:2rem;display:grid;gap:.4rem;padding:1rem 1.2rem;border-radius:14px;background:rgba(255,255,255,.04);border:1px solid rgba(255,204,13,.2);font-size:.86rem}.alb-rules span{display:flex;gap:.55rem;align-items:center;color:rgba(255,255,255,.8)}.alb-rules i{width:10px;height:10px;border-radius:50%;flex-shrink:0}.alb-rules i.st-hand{background:#7fd1ff}.alb-rules i.st-kept{background:#ffcc0d}.alb-rules i.st-used{background:rgba(255,255,255,.4)}
.alb-founder{margin-top:2.5rem;display:flex;gap:1.5rem;align-items:center;justify-content:space-between;flex-wrap:wrap;padding:1.4rem;border-radius:18px;border:2px solid #ffcc0d;background:radial-gradient(circle at 80% 50%,rgba(255,204,13,.22),transparent 60%),linear-gradient(135deg,#1a1005,#060504);box-shadow:0 0 40px rgba(255,204,13,.18)}.alb-founder small{color:#ffcc0d;font-weight:900;letter-spacing:.16em;text-transform:uppercase;font-size:.7rem}.alb-founder h2{font-family:Anton,Impact,sans-serif;font-size:clamp(2rem,6vw,3.2rem);margin:.2rem 0;color:#fff}.alb-founder p{margin:0;color:rgba(255,255,255,.75);max-width:420px}
.inv{display:grid;gap:.8rem;border-color:rgba(255,204,13,.35)}.inv-h{display:flex;gap:.8rem;align-items:flex-start}.inv-h .uic{width:3rem;height:3rem;flex-shrink:0}.inv-h>div>b{display:block;font-family:Anton,Impact,sans-serif;font-size:1.5rem;letter-spacing:.02em}.inv-h small b{color:#ffcc0d}.inv-h small{color:rgba(255,255,255,.72);font-size:.85rem;line-height:1.45}.inv-btns{display:flex;gap:.5rem;flex-wrap:wrap}
.inv-st{display:grid;grid-template-columns:repeat(3,1fr);gap:.5rem}.inv-st div{text-align:center;padding:.6rem;border-radius:10px;background:rgba(255,255,255,.04)}.inv-st b{display:block;font-family:Anton,Impact,sans-serif;font-size:1.7rem;color:#ffcc0d}.inv-st small{font-size:.68rem;color:rgba(255,255,255,.6);text-transform:uppercase;letter-spacing:.1em;font-weight:800}
.inv-top{display:grid;gap:.3rem}.inv-top small{font-size:.68rem;letter-spacing:.12em;text-transform:uppercase;color:rgba(255,255,255,.55);font-weight:800}.inv-top div{display:flex;justify-content:space-between;gap:.6rem;padding:.45rem .7rem;border-radius:8px;background:rgba(255,255,255,.04);font-size:.86rem}.inv-top em{font-style:normal;color:rgba(255,255,255,.6)}
.ss-founder{display:flex;gap:.6rem;align-items:center;margin:0 0 1rem;padding:.7rem .9rem;border-radius:12px;background:rgba(255,204,13,.1);border:1px solid rgba(255,204,13,.35);font-size:.92rem}.ss-founder .uic{width:2.2rem;height:2.2rem;flex-shrink:0}
.tr-box{display:grid;gap:.8rem}.tr-box h3{font-family:Anton,Impact,sans-serif;font-size:1.5rem;margin:.4rem 0 0;letter-spacing:.02em}.tr-stat{display:inline-block;justify-self:start;padding:.3rem .8rem;border-radius:999px;background:rgba(255,204,13,.12);color:#ffcc0d;font-weight:900;font-size:.8rem}.tr-note{margin:0;font-style:italic;color:rgba(255,255,255,.8)}
.tr-pick,.tr-row{display:grid;grid-template-columns:repeat(auto-fill,minmax(118px,1fr));gap:.7rem}.tr-c{position:relative;cursor:pointer;border-radius:10px;padding:4px;border:2px solid transparent;transition:transform .15s,border-color .15s;text-align:center}.tr-pick .tr-c:hover{transform:translateY(-3px)}.tr-c.on{border-color:#ffcc0d;box-shadow:0 0 18px rgba(255,204,13,.4)}.tr-row .tr-c{cursor:default}.tr-st{display:block;font-size:.6rem;font-weight:800;color:rgba(255,255,255,.55);margin-top:.25rem}
.tr-item{display:flex;justify-content:space-between;gap:.6rem;padding:.7rem .9rem;border-radius:10px;background:rgba(255,255,255,.04);color:#fff;text-decoration:none}.tr-item em{font-style:normal;color:#ffcc0d;font-weight:800;font-size:.85rem}
.bm-bg{position:fixed;inset:0;z-index:10000;background:rgba(0,0,0,.8);backdrop-filter:blur(6px);display:grid;place-items:center;padding:1rem}
.bm{position:relative;width:min(440px,100%);max-height:92vh;overflow:auto;background:linear-gradient(180deg,#14141a,#08080b);border:2px solid #ffcc0d;border-radius:18px;padding:1.4rem;text-align:center;box-shadow:0 0 70px rgba(255,204,13,.25);animation:ar-slam .35s both}
.bm h3{font-family:Anton,Impact,sans-serif;font-size:2.2rem;margin:.2rem 0;letter-spacing:.03em;color:#ffcc0d}
.bm-ic{font-size:3rem}.bm-ic .uic{width:4.5rem;height:4.5rem}.bm-x{position:absolute;top:.7rem;right:.7rem;background:none;border:none;color:#fff;cursor:pointer}
.bm-sides{display:grid;grid-template-columns:1fr 1fr;gap:.6rem}
.bm-side{aspect-ratio:1;border-radius:12px;background:#222 center/cover;border:3px solid transparent;position:relative;cursor:pointer;overflow:hidden;opacity:.6}
.bm-side span{position:absolute;left:0;right:0;bottom:0;padding:.4rem;background:linear-gradient(0deg,#000,transparent);font-family:Anton,Impact,sans-serif;color:#fff;font-size:1rem}
.bm-side.on{opacity:1}.bm-side.a.on{border-color:#ff7a1a;box-shadow:0 0 25px #ff7a1a}.bm-side.b.on{border-color:#b14bff;box-shadow:0 0 25px #b14bff}
.bm-ok{font-family:Anton,Impact,sans-serif;font-size:1.6rem;color:#ffcc0d;padding:1rem 0}
.ar-bwrap{background:#050507;padding:0 .8rem .8rem}
.ar-bhead{display:flex;gap:.45rem;align-items:center;flex-wrap:wrap;margin-bottom:.5rem}
.ar-bhead .lb{font-family:Anton,Impact,sans-serif;font-size:.9rem;letter-spacing:.08em;color:#ffcc0d}
.ar-pick{border:1px solid rgba(255,255,255,.2);background:transparent;color:#fff;border-radius:999px;padding:.3rem .8rem;font-weight:900;font-size:.78rem;cursor:pointer}
.ar-pick.a.on{background:#ff7a1a;border-color:#ff7a1a;color:#000}.ar-pick.b.on{background:#b14bff;border-color:#b14bff}
.ar-wal{margin-left:auto;border:1px solid rgba(255,204,13,.5);background:rgba(255,204,13,.08);color:#ffcc0d;border-radius:8px;padding:.3rem .7rem;font-weight:900;font-size:.8rem;cursor:pointer}
.ar-berr{color:#ffc08a;font-size:.82rem;margin-top:.4rem}
.ar-bwrap .ar-bbar{grid-template-columns:repeat(3,1fr);padding:0}
.ar-bb:disabled{opacity:.5}
.bm-pack{display:flex;justify-content:space-between;align-items:center;gap:.6rem;padding:.9rem 1rem;border-radius:12px;border:1px solid rgba(255,204,13,.4);background:linear-gradient(90deg,rgba(255,204,13,.1),transparent);color:#fff;cursor:pointer;font-size:.95rem;text-align:left}
.bm-pack:hover{border-color:#ffcc0d;box-shadow:0 0 20px rgba(255,204,13,.25)}
.bm-pack b{font-family:Anton,Impact,sans-serif;font-size:1.4rem;letter-spacing:.03em}
.bm-pack em{display:block;font-style:normal;font-size:.68rem;font-weight:900;color:#000;background:#ffcc0d;border-radius:4px;padding:.05rem .35rem;margin-top:.15rem;width:max-content}
/* ================= V3: ARENA / CARTAS / HERO ================= */
.st{position:absolute;inset:0;overflow:hidden;background:#040305;isolation:isolate}
.st-back{position:absolute;inset:0;background:radial-gradient(ellipse 70% 55% at 50% 18%,rgba(255,196,80,.13),transparent 70%),radial-gradient(ellipse 45% 60% at 8% 70%,rgba(255,110,20,.22),transparent 70%),radial-gradient(ellipse 45% 60% at 92% 70%,rgba(150,60,255,.25),transparent 70%),linear-gradient(180deg,#020203,#0a070c 50%,#040305)}
.st-crowd{position:absolute;left:-2%;right:-2%;top:30%;height:30%;background:linear-gradient(180deg,transparent,rgba(0,0,0,.9) 70%);mask-image:linear-gradient(90deg,transparent,#000 15%,#000 85%,transparent);-webkit-mask-image:linear-gradient(90deg,transparent,#000 15%,#000 85%,transparent)}
.st-crowd i{position:absolute;inset:0;background-image:radial-gradient(circle,rgba(255,255,255,.85) 0 1px,transparent 1.6px),radial-gradient(circle,rgba(255,220,150,.7) 0 .8px,transparent 1.4px);background-size:53px 31px,37px 23px;background-position:0 0,19px 11px;animation:st-flash 2.3s steps(2) infinite;opacity:.35}
.st-crowd i:last-child{background-size:41px 27px,61px 19px;background-position:7px 5px,30px 3px;animation-duration:1.7s;animation-delay:-.6s}
@keyframes st-flash{50%{opacity:.08}}
.st-spot{position:absolute;top:-8%;width:34%;height:125%;clip-path:polygon(46% 0,54% 0,100% 100%,0 100%);transform-origin:50% 0;mix-blend-mode:screen;filter:blur(6px);opacity:.75}
.st-spot.s1{left:-6%;background:linear-gradient(180deg,rgba(255,150,60,.55),rgba(255,120,30,.08) 70%,transparent);animation:st-sway 9s ease-in-out infinite;--a:-22deg;--b:-4deg}
.st-spot.s2{left:14%;background:linear-gradient(180deg,rgba(255,236,190,.4),transparent 75%);animation:st-sway 11s ease-in-out infinite;--a:-8deg;--b:10deg}
.st-spot.s3{left:33%;background:linear-gradient(180deg,rgba(255,240,210,.5),transparent 80%);animation:st-sway 13s ease-in-out infinite;--a:-6deg;--b:6deg}
.st-spot.s4{left:52%;background:linear-gradient(180deg,rgba(220,190,255,.4),transparent 75%);animation:st-sway 10s ease-in-out infinite;--a:8deg;--b:-10deg}
.st-spot.s5{left:72%;background:linear-gradient(180deg,rgba(170,80,255,.6),rgba(140,60,255,.08) 70%,transparent);animation:st-sway 8s ease-in-out infinite;--a:22deg;--b:4deg}
@keyframes st-sway{0%,100%{transform:rotate(var(--a))}50%{transform:rotate(var(--b))}}
.st-smoke{position:absolute;border-radius:50%;filter:blur(40px);opacity:.5;mix-blend-mode:screen}
.st-smoke.m1{width:60%;height:30%;left:-10%;bottom:12%;background:rgba(255,120,40,.25);animation:st-drift 16s ease-in-out infinite alternate}
.st-smoke.m2{width:60%;height:30%;right:-10%;bottom:14%;background:rgba(160,80,255,.28);animation:st-drift 19s ease-in-out infinite alternate-reverse}
.st-smoke.m3{width:80%;height:22%;left:10%;bottom:-4%;background:rgba(255,230,200,.12);animation:st-drift 23s ease-in-out infinite alternate}
@keyframes st-drift{to{transform:translateX(12%) scale(1.15)}}
.st-floor{position:absolute;left:50%;bottom:-62%;width:min(130vw,1500px);aspect-ratio:1;transform:translateX(-50%) perspective(900px) rotateX(72deg);pointer-events:none}
.st-floor svg{width:100%;height:100%;overflow:visible}
.st-floor .o1{fill:rgba(255,204,13,.03);stroke:#ffcc0d;stroke-width:.9;filter:drop-shadow(0 0 3px #ffcc0d);animation:st-glow 3s ease-in-out infinite}
.st-floor .o2{fill:none;stroke:rgba(255,204,13,.35);stroke-width:.4;stroke-dasharray:3 2}
.st-floor .o3{fill:none;stroke:rgba(255,204,13,.5);stroke-width:.5}
.st-floor .o4{font-family:Anton,Impact,sans-serif;font-size:26px;fill:rgba(255,204,13,.22);letter-spacing:2px}
@keyframes st-glow{50%{opacity:.55}}
.st-cv{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.st-grain{position:absolute;inset:-50%;opacity:.09;mix-blend-mode:overlay;pointer-events:none;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");animation:st-grain .8s steps(4) infinite}
@keyframes st-grain{25%{transform:translate(-3%,2%)}50%{transform:translate(2%,-3%)}75%{transform:translate(-1%,3%)}}
.st-vig{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 45%,transparent 40%,rgba(0,0,0,.85) 100%);pointer-events:none}

/* carta do lutador */
.fc{position:relative;width:100%;aspect-ratio:3/4;perspective:900px;--rx:0deg;--ry:0deg;--mx:50%;--my:50%}
.fc.a{--k:#ff7a1a;--k2:#ffb36b}.fc.b{--k:#b14bff;--k2:#d9a8ff}
.fc-glow{position:absolute;inset:-12%;background:radial-gradient(closest-side,var(--k),transparent);opacity:.45;filter:blur(30px);animation:fc-pulse 3s ease-in-out infinite}
@keyframes fc-pulse{50%{opacity:.25;transform:scale(.92)}}
.fc-body{position:absolute;inset:0;border-radius:6px;transform:rotateX(var(--rx)) rotateY(var(--ry));transition:transform .25s ease-out;transform-style:preserve-3d;padding:7px;background:linear-gradient(145deg,#fff3c4,#c8961c 18%,#6b4a06 35%,#f5d36b 52%,#8a5d07 70%,#ffe9a3 85%,#a77a12);box-shadow:0 30px 60px rgba(0,0,0,.7),0 0 0 1px rgba(0,0,0,.8)}
.fc-img{position:absolute;inset:7px;border-radius:3px;background:#0c0a0e center/cover;box-shadow:inset 0 0 0 2px #000,inset 0 0 0 4px var(--k),inset 0 -120px 80px -20px rgba(0,0,0,.95)}
.fc-q{position:absolute;inset:0;display:grid;place-items:center;font-family:Anton,Impact,sans-serif;font-size:6rem;color:rgba(255,255,255,.12)}
.fc-holo{position:absolute;inset:7px;border-radius:3px;pointer-events:none;mix-blend-mode:color-dodge;opacity:.35;background:radial-gradient(circle at var(--mx) var(--my),rgba(255,255,255,.55),transparent 40%),linear-gradient(115deg,transparent 20%,rgba(255,0,180,.25) 35%,rgba(0,255,230,.25) 45%,rgba(255,230,0,.25) 55%,transparent 70%);background-size:100% 100%,250% 250%;animation:fc-holo 6s linear infinite}
@keyframes fc-holo{to{background-position:0 0,-250% 0}}
.fc-corner{position:absolute;top:16px;left:50%;transform:translateX(-50%);white-space:nowrap;font-family:Oswald,Anton,sans-serif;font-weight:700;font-size:.62rem;letter-spacing:.28em;padding:.25rem .7rem;background:var(--k);color:#000;clip-path:polygon(8px 0,calc(100% - 8px) 0,100% 50%,calc(100% - 8px) 100%,8px 100%,0 50%)}
.fc.b .fc-corner{color:#fff}
.fc-plate{position:absolute;left:7px;right:7px;bottom:7px;padding:.7rem .7rem .8rem;text-align:center}
.fc-plate small{display:block;font-family:Oswald,sans-serif;font-weight:500;font-size:.68rem;letter-spacing:.25em;text-transform:uppercase;color:var(--k2)}
.fc-plate b{display:block;font-family:Anton,Impact,sans-serif;font-size:clamp(1rem,2vw,1.6rem);letter-spacing:.04em;text-transform:uppercase;line-height:1.05;text-shadow:0 2px 10px #000;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fc-c{position:absolute;width:22px;height:22px;border:2px solid #fff3c4;filter:drop-shadow(0 0 4px #ffcc0d)}
.fc-c.tl{top:3px;left:3px;border-right:0;border-bottom:0}.fc-c.tr{top:3px;right:3px;border-left:0;border-bottom:0}
.fc-c.bl{bottom:3px;left:3px;border-right:0;border-top:0}.fc-c.br{bottom:3px;right:3px;border-left:0;border-top:0}
.fc.sm .fc-corner{font-size:.5rem;top:10px;letter-spacing:.2em}.fc.sm .fc-plate b{font-size:.95rem}.fc.sm .fc-plate small{font-size:.55rem}

/* hero v3 */
.h3{position:relative;min-height:100vh;padding:8.5rem 1.2rem 5rem;display:flex;align-items:center;overflow:hidden}
@media(max-width:900px){.h3{padding-top:11rem}}
.h3-grid{position:relative;z-index:2;width:100%;max-width:1320px;margin:0 auto;display:grid;grid-template-columns:minmax(180px,300px) 1fr minmax(180px,300px);gap:clamp(1rem,3vw,3rem);align-items:center}
.h3-side{animation:h3-in 1s cubic-bezier(.2,1,.3,1) both}
.h3-side.a{animation-name:h3-inA}.h3-side.b{animation-name:h3-inB}
@keyframes h3-inA{from{opacity:0;transform:translateX(-80px) rotate(-6deg)}}
@keyframes h3-inB{from{opacity:0;transform:translateX(80px) rotate(6deg)}}
.h3-side .fc{animation:h3-float 4s ease-in-out infinite}.h3-side.b .fc{animation-delay:-2s}
@keyframes h3-float{50%{transform:translateY(-12px)}}
.h3-c{text-align:center}
.h3-k{font-family:Oswald,sans-serif;font-weight:500;letter-spacing:.42em;font-size:.72rem;color:rgba(255,255,255,.75);text-transform:uppercase}
.h3-k b{color:#ffcc0d;font-weight:700}
.h3-logo{position:relative;font-family:Anton,Impact,sans-serif;font-size:clamp(6.5rem,17vw,15rem);line-height:.82;margin:.8rem 0 .3rem;letter-spacing:.02em;background:linear-gradient(180deg,#fffbe8 0%,#ffe08a 22%,#c8901a 46%,#5c3d04 50%,#e9b43a 56%,#fff0b8 78%,#b07a12 100%);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 2px 0 #3a2602) drop-shadow(0 10px 25px rgba(0,0,0,.8)) drop-shadow(0 0 40px rgba(255,190,40,.35))}
.h3-logo::after{content:'UFT';position:absolute;inset:0;background:linear-gradient(105deg,transparent 40%,rgba(255,255,255,.9) 50%,transparent 60%);background-size:250% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:h3-shine 4.5s ease-in-out infinite}
@keyframes h3-shine{0%,30%{background-position:150% 0}70%,100%{background-position:-60% 0}}
.h3-sub{font-family:Oswald,sans-serif;font-weight:300;font-size:clamp(.95rem,2.2vw,1.55rem);letter-spacing:.55em;margin-right:-.55em;text-transform:uppercase;color:#fff}
.h3-line{display:flex;align-items:center;gap:1rem;justify-content:center;margin:1.4rem auto 1.6rem;max-width:560px}
.h3-line::before,.h3-line::after{content:'';flex:1;height:1px;background:linear-gradient(90deg,transparent,#ffcc0d)}.h3-line::after{background:linear-gradient(270deg,transparent,#ffcc0d)}
.h3-line span{font-family:Oswald,sans-serif;font-weight:500;font-size:clamp(.8rem,1.6vw,1rem);letter-spacing:.2em;text-transform:uppercase;white-space:nowrap;color:rgba(255,255,255,.85)}
.h3-line b{color:#ffcc0d}
.h3-vs{display:none}
.h3-cta{display:flex;gap:.8rem;justify-content:center;flex-wrap:wrap}
.btn3{position:relative;display:inline-flex;align-items:center;gap:.6rem;font-family:Oswald,sans-serif;font-weight:700;font-size:.95rem;letter-spacing:.2em;text-transform:uppercase;padding:1.05rem 1.9rem;border:none;cursor:pointer;text-decoration:none;color:#000;background:linear-gradient(180deg,#ffe58a,#ffcc0d 45%,#c99700);clip-path:polygon(14px 0,100% 0,calc(100% - 14px) 100%,0 100%);transition:filter .2s,transform .2s}
.btn3:hover{filter:brightness(1.15);transform:translateY(-2px)}
.btn3.ghost{color:#fff;background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(255,255,255,.35);backdrop-filter:blur(6px)}
.h3-live{display:inline-flex;align-items:center;gap:.55rem;font-family:Oswald,sans-serif;font-weight:700;font-size:.72rem;letter-spacing:.3em;text-transform:uppercase;padding:.45rem .9rem .45rem .7rem;border:1px solid rgba(255,255,255,.18);background:rgba(0,0,0,.5);backdrop-filter:blur(8px);margin-bottom:1rem}
.h3-live i{width:9px;height:9px;border-radius:50%;background:#ff3b30;box-shadow:0 0 0 0 rgba(255,59,48,.7);animation:h3-ping 1.4s infinite}
@keyframes h3-ping{70%{box-shadow:0 0 0 10px rgba(255,59,48,0)}100%{box-shadow:0 0 0 0 rgba(255,59,48,0)}}
.h3-clash{position:absolute;left:50%;top:50%;width:40px;height:40px;margin:-20px;border-radius:50%;background:radial-gradient(#fff,#ffcc0d 40%,transparent 70%);opacity:0;z-index:1;animation:h3-clash 3.2s ease-out infinite;pointer-events:none}
@keyframes h3-clash{0%,46%{opacity:0;transform:scale(.2)}50%{opacity:1;transform:scale(14)}62%{opacity:0;transform:scale(22)}100%{opacity:0}}
@media(max-width:900px){
  .h3-grid{grid-template-columns:1fr 1fr;gap:1rem .9rem}
  .h3-c{grid-column:1/-1;order:-1}
  .h3-side{max-width:230px;justify-self:center;width:100%}
  .h3-sub{letter-spacing:.35em;margin-right:-.35em}
}
.h3-ticker{position:absolute;left:0;right:0;bottom:0;z-index:3;overflow:hidden;white-space:nowrap;background:linear-gradient(90deg,#c99700,#ffcc0d,#c99700);color:#000;border-top:1px solid #fff3c4}
.h3-ticker div{display:inline-block;padding:.6rem 0;animation:ux-mq 45s linear infinite}
.h3-ticker span{font-family:Oswald,sans-serif;font-weight:700;font-size:.85rem;letter-spacing:.22em;text-transform:uppercase;margin:0 1.6rem}

/* títulos de seção estilo transmissão */
.sx{display:flex;align-items:flex-end;justify-content:space-between;gap:1rem;margin-bottom:1.4rem;border-bottom:1px solid rgba(255,204,13,.25);padding-bottom:.8rem}
.sx small{display:block;font-family:Oswald,sans-serif;font-weight:500;letter-spacing:.38em;font-size:.7rem;color:#ffcc0d;text-transform:uppercase;margin-bottom:.35rem}
.sx h2{margin:0;font-family:Anton,Impact,sans-serif;font-size:clamp(2rem,4.4vw,3.4rem);letter-spacing:.03em;text-transform:uppercase;line-height:.95}
.rounds{display:grid;grid-template-columns:repeat(4,1fr);border:1px solid rgba(255,204,13,.2)}
@media(max-width:900px){.rounds{grid-template-columns:1fr 1fr}}
.rounds>div{position:relative;padding:1.6rem 1.3rem 1.4rem;border-right:1px solid rgba(255,204,13,.14);background:linear-gradient(180deg,rgba(255,204,13,.05),transparent 60%);overflow:hidden}
.rounds>div:last-child{border-right:0}
.rounds small{font-family:Oswald,sans-serif;font-weight:700;letter-spacing:.35em;font-size:.68rem;color:#ffcc0d}
.rounds h3{font-family:Anton,Impact,sans-serif;font-size:1.7rem;letter-spacing:.03em;text-transform:uppercase;margin:.45rem 0 .45rem}
.rounds p{margin:0;color:rgba(255,255,255,.65);font-size:.92rem;line-height:1.55}
.rounds b.n{position:absolute;right:-.3rem;top:-1.2rem;font-family:Anton,Impact,sans-serif;font-size:7rem;line-height:1;color:transparent;-webkit-text-stroke:1px rgba(255,204,13,.18)}
/* pôster do ringue vazio */
.poster{position:relative;min-height:520px;overflow:hidden;border:1px solid rgba(255,204,13,.3);display:grid;place-items:center;padding:2.5rem 1rem}
.poster-in{position:relative;z-index:2;display:grid;grid-template-columns:minmax(120px,220px) auto minmax(120px,220px);gap:clamp(1rem,4vw,3rem);align-items:center;text-align:center}
.poster-vs{font-family:Anton,Impact,sans-serif;font-size:clamp(3rem,8vw,6rem);line-height:1;background:linear-gradient(180deg,#fff7d6,#ffcc0d 50%,#8a6100);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 4px 20px rgba(0,0,0,.8))}
.poster-txt{position:relative;z-index:2;text-align:center;margin-top:1.6rem}
.poster-txt h3{font-family:Anton,Impact,sans-serif;font-size:clamp(1.6rem,3.5vw,2.6rem);letter-spacing:.03em;text-transform:uppercase;margin:0 0 .4rem}
.poster-txt p{color:rgba(255,255,255,.7);max-width:520px;margin:0 auto 1.3rem}
@media(max-width:640px){.poster-in{grid-template-columns:1fr auto 1fr;gap:.6rem}}
/* arena v3: cartas dentro do campo */
.bf .bf-f .fc{position:absolute;inset:0;width:100%}
.bf-f.atk .fc-body{transform:translateX(var(--lx)) scale(1.06);transition:transform .08s}
.bf-f.hurt .fc-body{animation:bf-hurt .3s}
.bf-f.ko .fc-body{animation:bf-ko .52s}
.bf-f.rage .fc-glow{opacity:1;inset:-30%;animation-duration:.5s}
.bf-f.rage .fc-body{transform:scale(1.1);box-shadow:0 0 60px var(--k),0 0 20px #fff}
.bf-f.won .fc-body{transform:scale(1.12);box-shadow:0 0 0 2px #fff3c4,0 0 90px #ffcc0d}
.bf-f .fc{animation:bf-idle 2.6s ease-in-out infinite}.bf-slot.b .bf-f .fc{animation-delay:-1.3s}
.bf-slot.a .bf-f .fc-body{--ry:12deg}.bf-slot.b .bf-f .fc-body{--ry:-12deg}

/* ---------- CARDS ---------- */
.tc{--c:#c0c4cc;--c2:#6b7280;--glow:rgba(192,196,204,.35);position:relative;width:100%;aspect-ratio:5/7;perspective:900px;cursor:pointer;--rx:0deg;--ry:0deg;--mx:50%;--my:50%;user-select:none}
.tc.r-rara{--c:#38e1ff;--c2:#0e7490;--glow:rgba(56,225,255,.45)}
.tc.r-epica{--c:#c77dff;--c2:#6b21a8;--glow:rgba(177,75,255,.55)}
.tc.r-lendaria{--c:#ffd54a;--c2:#a16207;--glow:rgba(255,204,13,.6)}
.tc.r-ultra{--c:#fff;--c2:#ff2fd0;--glow:rgba(255,90,230,.6)}
.tc-in{position:absolute;inset:0;border-radius:12px;padding:7px;display:flex;flex-direction:column;gap:4px;transform:rotateX(var(--rx)) rotateY(var(--ry));transition:transform .2s ease-out;background:linear-gradient(160deg,var(--c),var(--c2) 45%,#0b0b0f 46%,#0b0b0f 54%,var(--c2) 55%,var(--c));box-shadow:0 18px 40px rgba(0,0,0,.6),0 0 30px var(--glow);overflow:hidden}
.tc.r-ultra .tc-in{background:linear-gradient(135deg,#ff2fd0,#ffcc0d,#38e1ff,#7cff6b,#ff2fd0);background-size:300% 300%;animation:tc-rain 4s linear infinite}
@keyframes tc-rain{to{background-position:300% 0}}
.tc.r-lendaria .tc-in{animation:tc-pulse 2.4s ease-in-out infinite}@keyframes tc-pulse{50%{box-shadow:0 18px 40px rgba(0,0,0,.6),0 0 55px var(--glow)}}
.tc-in>*{position:relative;z-index:1}
.tc-top{display:flex;justify-content:space-between;align-items:center;background:#0b0b0f;border-radius:6px 6px 2px 2px;padding:.25rem .45rem}
.tc-rar{font-family:Oswald,sans-serif;font-weight:700;font-size:.62rem;letter-spacing:.18em;text-transform:uppercase;color:var(--c)}
.tc.r-ultra .tc-rar{background:linear-gradient(90deg,#ff2fd0,#ffcc0d,#38e1ff);-webkit-background-clip:text;background-clip:text;color:transparent}
.tc-pw{font-family:Anton,Impact,sans-serif;font-size:.95rem;color:#fff;background:var(--c2);border-radius:999px;padding:0 .45rem;line-height:1.35}
.tc-art{flex:1;min-height:0;border-radius:3px;background:#111 center/cover;box-shadow:inset 0 0 0 2px #000,inset 0 0 0 3px var(--c);position:relative}
.tc-belt{position:absolute;top:.35rem;left:.35rem;font-weight:900;font-size:.58rem;letter-spacing:.1em;text-transform:uppercase;background:#ffcc0d;color:#000;padding:.12rem .4rem;border-radius:3px}
.tc-name{background:#0b0b0f;padding:.3rem .45rem 0;font-family:Anton,Impact,sans-serif;font-size:1rem;letter-spacing:.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#fff}
.tc-meta{background:#0b0b0f;margin-top:-4px;padding:0 .45rem .25rem;font-size:.6rem;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--c);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tc-skill{background:rgba(11,11,15,.92);border:1px solid var(--c2);border-radius:4px;padding:.35rem .45rem;font-size:.66rem;line-height:1.35;color:rgba(255,255,255,.8)}
.tc-skill b{display:block;font-family:Oswald,sans-serif;font-size:.74rem;letter-spacing:.08em;text-transform:uppercase;color:var(--c)}
.tc-foot{display:flex;justify-content:space-between;background:#0b0b0f;border-radius:2px 2px 6px 6px;padding:.2rem .45rem;font-size:.6rem;font-weight:800;color:var(--c);letter-spacing:.05em}
.tc-holo{position:absolute;inset:0;z-index:2;pointer-events:none;mix-blend-mode:color-dodge;opacity:.0;background:radial-gradient(circle at var(--mx) var(--my),rgba(255,255,255,.6),transparent 40%),linear-gradient(115deg,transparent 25%,rgba(255,0,200,.35) 40%,rgba(0,255,230,.35) 50%,rgba(255,230,0,.35) 60%,transparent 75%);background-size:100% 100%,260% 260%;animation:fc-holo 5s linear infinite}
.tc.r-epica .tc-holo{opacity:.2}.tc.r-lendaria .tc-holo{opacity:.35}.tc.r-ultra .tc-holo{opacity:.6}
.tc.sm .tc-in{padding:4px;gap:2px;border-radius:8px}.tc.sm .tc-rar{font-size:.5rem;letter-spacing:.1em}.tc.sm .tc-pw{font-size:.75rem}
.tc.sm .tc-name{font-size:.72rem;padding:.15rem .3rem 0}.tc.sm .tc-meta{display:none}.tc.sm .tc-foot{font-size:.5rem;padding:.1rem .3rem}.tc.sm .tc-top{padding:.15rem .3rem}
.tc.dim{filter:grayscale(.85) brightness(.55)}
/* abertura do pacote */
.pk-bg{position:fixed;inset:0;z-index:10000;background:radial-gradient(circle at 50% 40%,rgba(40,20,60,.92),rgba(0,0,0,.96));backdrop-filter:blur(8px);display:grid;place-items:center;padding:1rem;overflow:auto}
.pk{position:relative;width:min(980px,100%);text-align:center;padding:1rem 0}
.pk .bm-x{top:0;right:0}
.pk-h{font-family:Anton,Impact,sans-serif;font-size:clamp(2rem,5vw,3.4rem);letter-spacing:.03em;text-transform:uppercase;margin:0 0 .4rem;background:linear-gradient(180deg,#fff7d6,#ffcc0d 55%,#a16207);-webkit-background-clip:text;background-clip:text;color:transparent}
.pk-pack{position:relative;width:min(230px,60vw);aspect-ratio:5/8;border:none;padding:0;cursor:pointer;background:none;animation:pk-idle 1.8s ease-in-out infinite;filter:drop-shadow(0 25px 40px rgba(0,0,0,.7)) drop-shadow(0 0 40px rgba(255,204,13,.35))}
@keyframes pk-idle{0%,100%{transform:rotate(-2deg) translateY(0)}50%{transform:rotate(2deg) translateY(-10px)}}
.pk-pack .pk-top,.pk-pack .pk-body{position:absolute;left:0;right:0;background:linear-gradient(135deg,#1a1208,#3a2706 30%,#0d0905 31%,#120c06 70%,#4a3208);border:2px solid #ffcc0d}
.pk-top{top:0;height:14%;border-radius:10px 10px 0 0;background-image:repeating-linear-gradient(90deg,#ffcc0d 0 6px,#a16207 6px 12px)!important}
.pk-body{top:14%;bottom:0;border-radius:0 0 10px 10px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.4rem;overflow:hidden}
.pk-body::after{content:'';position:absolute;inset:0;background:linear-gradient(110deg,transparent 35%,rgba(255,255,255,.35) 50%,transparent 65%);background-size:250% 100%;animation:h3-shine 2.6s ease-in-out infinite}
.pk-body b{font-family:Anton,Impact,sans-serif;font-size:4.4rem;line-height:.9;background:linear-gradient(180deg,#fffbe8,#ffcc0d 50%,#8a6100);-webkit-background-clip:text;background-clip:text;color:transparent}
.pk-body small{font-family:Oswald,sans-serif;font-weight:500;font-size:.58rem;letter-spacing:.3em;color:#ffcc0d}
.pk-body em{font-style:normal;font-weight:900;font-size:.72rem;letter-spacing:.15em;text-transform:uppercase;color:#000;background:#ffcc0d;padding:.15rem .5rem}
.pk-pack.tear{animation:pk-shake .12s 6}.pk-pack.tear .pk-top{animation:pk-rip .9s .5s forwards}
@keyframes pk-shake{25%{transform:translate(-6px,3px) rotate(-3deg)}75%{transform:translate(6px,-3px) rotate(3deg)}}
@keyframes pk-rip{to{transform:translate(60px,-120px) rotate(35deg);opacity:0}}
.pk-row{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:clamp(.5rem,1.6vw,1.1rem);justify-content:center;margin:1rem auto 0;max-width:980px}
@media(max-width:640px){.pk-row{grid-template-columns:repeat(auto-fit,minmax(92px,1fr))}.pk-row .tc-skill{display:none}}
.pk-slot{perspective:1200px;animation:pk-deal .5s cubic-bezier(.2,1.3,.4,1) both;cursor:pointer}
@keyframes pk-deal{from{opacity:0;transform:translateY(80px) scale(.6)}}
.pk-flip{position:relative;aspect-ratio:5/8.4;transform-style:preserve-3d;transition:transform .7s cubic-bezier(.3,1.4,.4,1)}
.pk-slot.on .pk-flip{transform:rotateY(180deg)}
.pk-slot.next .pk-back{animation:pk-call 1s ease-in-out infinite}
@keyframes pk-call{50%{box-shadow:0 0 0 3px #ffcc0d,0 0 45px rgba(255,204,13,.8)}}
.pk-back,.pk-front{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden}
.pk-front{transform:rotateY(180deg)}
.pk-back{border-radius:10px}
.pk-back b{font-family:Anton,Impact,sans-serif;font-size:2.6rem;color:#ffcc0d;text-shadow:0 0 20px rgba(255,204,13,.7)}
.pk-burst{position:fixed;inset:-20%;z-index:-1;pointer-events:none;background:repeating-conic-gradient(rgba(255,204,13,.22) 0 5deg,transparent 5deg 15deg);animation:pk-spin 8s linear infinite,pk-fade 1.2s ease-out both}
.pk-burst.r-ultra{background:repeating-conic-gradient(rgba(255,47,208,.25) 0 5deg,rgba(56,225,255,.2) 5deg 10deg,transparent 10deg 15deg)}
@keyframes pk-spin{to{transform:rotate(360deg)}}@keyframes pk-fade{from{opacity:0;transform:scale(.3)}}
.ar-pack{pointer-events:auto;font-family:Oswald,sans-serif;font-weight:700;letter-spacing:.2em;text-transform:uppercase;font-size:1rem;padding:1rem 1.8rem;border:none;cursor:pointer;color:#000;background:linear-gradient(180deg,#ffe58a,#ffcc0d 45%,#c99700);clip-path:polygon(14px 0,100% 0,calc(100% - 14px) 100%,0 100%);animation:pk-call 1.2s ease-in-out infinite,ar-slam .5s .4s both}
/* mão de cartas na luta */
.hand{background:#050507;padding:.2rem .8rem .9rem;border-top:1px solid rgba(255,204,13,.15)}
.hand-h{display:flex;align-items:baseline;gap:.6rem;flex-wrap:wrap;margin:.5rem 0}
.hand-h span{font-family:Anton,Impact,sans-serif;letter-spacing:.08em;color:#ffcc0d}
.hand-h small{color:rgba(255,255,255,.55);font-size:.75rem}.hand-h a{margin-left:auto;color:#ffcc0d;font-size:.78rem;font-weight:800}
.hand-row{display:flex;gap:.55rem;overflow-x:auto;padding:.4rem .1rem .3rem;scrollbar-width:thin}
.hand-c{flex:0 0 128px}
.tst-bar{display:flex;flex-wrap:wrap;align-items:center;gap:.4rem;margin:.2rem 0 .5rem;padding:.5rem .6rem;border:1px dashed rgba(56,225,255,.45);border-radius:10px;background:rgba(56,225,255,.06);font-size:.78rem}
.tst-bar b{color:#38e1ff;font-family:Anton,Impact,sans-serif;letter-spacing:.08em;margin-right:.3rem}
.tst-bar button{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.18);color:#fff;border-radius:999px;padding:.25rem .65rem;font-weight:800;cursor:pointer;font-size:.75rem}
.tst-bar button.on{background:#38e1ff;color:#03202a;border-color:#38e1ff}.tst-bar button span{opacity:.65;margin-left:.2rem}
.tst-bar label{display:flex;align-items:center;gap:.35rem;color:rgba(255,255,255,.75);font-weight:700}.tst-bar select{background:#0b0b10;color:#fff;border:1px solid rgba(255,255,255,.25);border-radius:6px;padding:.15rem .3rem}
.tst-bar small{color:rgba(255,255,255,.5);margin-left:auto}

/* álbum */
.alb-stats{display:flex;justify-content:center;gap:clamp(1.5rem,5vw,4rem);margin-top:1.6rem}
.alb-stats b{display:block;font-family:Anton,Impact,sans-serif;font-size:2.4rem;line-height:1}.alb-stats small{font-family:Oswald,sans-serif;letter-spacing:.25em;text-transform:uppercase;font-size:.68rem;color:rgba(255,255,255,.6)}
.alb-tabs{display:flex;gap:.4rem;flex-wrap:wrap;margin:2rem 0 1.4rem}
.alb-tab{border:1px solid rgba(255,255,255,.18);background:transparent;color:#fff;padding:.45rem .9rem;border-radius:999px;font-weight:800;font-size:.8rem;cursor:pointer}
.alb-tab span{opacity:.6;margin-left:.3rem}.alb-tab.on{background:#ffcc0d;color:#000;border-color:#ffcc0d}
.alb-majors{display:grid;grid-template-columns:repeat(11,1fr);gap:.5rem;margin-bottom:2rem}@media(max-width:800px){.alb-majors{grid-template-columns:repeat(6,1fr)}}
.alb-m{cursor:pointer}.alb-lock{aspect-ratio:5/8.4;filter:grayscale(1) brightness(.35);opacity:.7}
.alb-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:1.2rem}
@media(max-width:600px){.alb-grid{grid-template-columns:repeat(2,1fr);gap:.8rem}.alb-grid .tc-skill{display:none}}
/* ---------- SEÇÕES ---------- */
.ux-how{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:1rem}
.ux-how div{position:relative;background:linear-gradient(160deg,#121218,#07070a);border:1px solid rgba(255,255,255,.08);padding:1.4rem 1.2rem 1.2rem;clip-path:polygon(0 0,calc(100% - 22px) 0,100% 22px,100% 100%,0 100%);overflow:hidden}
.ux-how b{font-family:Anton,Impact,sans-serif;font-size:4.5rem;line-height:.8;position:absolute;right:.6rem;bottom:.3rem;color:transparent;-webkit-text-stroke:1.5px rgba(255,204,13,.5)}
.ux-how h3{font-family:Anton,Impact,sans-serif;font-size:1.6rem;letter-spacing:.04em;text-transform:uppercase;margin:0 0 .4rem;color:#ffcc0d}
.ux-how p{margin:0;color:rgba(255,255,255,.7);font-size:.92rem;line-height:1.5;max-width:85%}
.uft-in{width:100%;padding:.75rem .85rem;border-radius:9px;border:1px solid rgba(255,255,255,.15);background:rgba(255,255,255,.04);color:#fff;font-size:.95rem;box-sizing:border-box}
.uft-lab{display:flex;flex-direction:column;gap:.35rem;font-size:.76rem;font-weight:800;color:rgba(255,255,255,.7);letter-spacing:.04em}
.uft-form{display:grid;grid-template-columns:1fr 1fr;gap:1rem}@media(max-width:700px){.uft-form{grid-template-columns:1fr}}
.uft-photo{aspect-ratio:4/5;border-radius:12px;background:#111 center/cover;border:1px dashed rgba(255,255,255,.25);display:grid;place-items:center;color:rgba(255,255,255,.5);font-size:.85rem;cursor:pointer;position:relative;overflow:hidden}
.uft-photo input{position:absolute;inset:0;opacity:0;cursor:pointer}
.uft-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:1rem}
.uft-mini{position:relative;display:block;aspect-ratio:16/9;border-radius:14px;overflow:hidden;color:#fff;text-decoration:none;border:1px solid rgba(255,255,255,.1);background:#000;transition:transform .25s,border-color .25s}
.uft-mini:hover{transform:translateY(-4px);border-color:#ffcc0d}
.uft-mini .p{position:absolute;inset:0;background-size:cover;background-position:center}
.uft-mini .p.a{clip-path:polygon(0 0,56% 0,44% 100%,0 100%)}.uft-mini .p.b{clip-path:polygon(56% 0,100% 0,100% 100%,44% 100%)}
.uft-mini .p.l{filter:grayscale(1) brightness(.4)}
.uft-mini .sh{position:absolute;inset:0;background:linear-gradient(0deg,rgba(0,0,0,.9),transparent 55%)}
.uft-mini .v{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);font-family:Anton,Impact,sans-serif;font-size:1.4rem;background:#000;border:2px solid #ffcc0d;color:#ffcc0d;border-radius:50%;width:54px;height:54px;display:grid;place-items:center}
.uft-mini .nm{position:absolute;bottom:.6rem;font-family:Anton,Impact,sans-serif;font-size:1.05rem;max-width:45%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.uft-mini .nm.a{left:.7rem}.uft-mini .nm.b{right:.7rem;text-align:right}
.uft-mini .tg{position:absolute;top:.6rem;left:.6rem;font-weight:900;font-size:.68rem;letter-spacing:.15em;text-transform:uppercase;background:rgba(0,0,0,.75);padding:.25rem .5rem;border-radius:4px}
.uft-mini .sc{position:absolute;top:.6rem;right:.6rem;font-family:Anton,Impact,sans-serif;font-size:1rem;background:#ffcc0d;color:#000;padding:.15rem .5rem;border-radius:4px}
.ux-champs{display:grid;gap:.6rem}
.ux-ch{display:grid;grid-template-columns:56px 56px 1fr auto;gap:1rem;align-items:center;background:linear-gradient(90deg,#121218,#07070a);border:1px solid rgba(255,255,255,.07);padding:.7rem 1rem;clip-path:polygon(0 0,100% 0,calc(100% - 14px) 100%,0 100%)}
.ux-ch.top{border-color:rgba(255,204,13,.5);background:linear-gradient(90deg,rgba(255,204,13,.16),#07070a)}
.ux-ch .n{font-family:Anton,Impact,sans-serif;font-size:2rem;color:rgba(255,255,255,.4)}.ux-ch.top .n{color:#ffcc0d}
.ux-ch .av{width:56px;height:56px;border-radius:50%;background:#222 center/cover;border:2px solid rgba(255,255,255,.2)}
.ux-ch .rec{font-family:Anton,Impact,sans-serif;font-size:1.3rem;text-align:right}.ux-ch .rec small{display:block;font-family:inherit;font-size:.75rem;color:rgba(255,255,255,.55)}
.uft-adm table{width:100%;border-collapse:collapse;font-size:.85rem}.uft-adm td{padding:.55rem .4rem;border-bottom:1px solid rgba(255,255,255,.07);vertical-align:middle}
/* ===== ACABAMENTO · latão, rebite e tinta ===== */
.uft{--br:#d6a94c;--br-hi:#ffe7a3;--br-lo:#7a5718;--line:rgba(214,169,76,.22);--plate:#121015;--txt:#f4ead4;--mut:rgba(236,224,200,.62);
  background:radial-gradient(ellipse 90% 40% at 50% -5%,rgba(214,169,76,.08),transparent 70%),#050407;color:var(--txt);font-family:Roboto,system-ui,sans-serif;-webkit-font-smoothing:antialiased}
.uft::before{content:'';position:fixed;inset:0;pointer-events:none;z-index:0;opacity:.07;mix-blend-mode:overlay;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")}
.uft>*{position:relative;z-index:1}
.uft .uft-muted{color:var(--mut)}
.uft ::selection{background:var(--br);color:#140c00}

/* títulos */
.uft .uft-kick,.uft .sx small,.uft .dh small{font-family:Oswald,sans-serif;font-weight:500;font-size:.7rem;letter-spacing:.34em;color:var(--br);text-transform:uppercase;display:inline-flex;align-items:center;gap:.7em}
.uft .uft-kick::before,.uft .sx small::before,.uft .dh small::before{content:'';width:1.6em;height:1px;background:linear-gradient(90deg,transparent,var(--br))}
.uft .dh{display:flex;align-items:flex-end;justify-content:space-between;gap:1rem;flex-wrap:wrap;margin:0 0 1.3rem;padding-bottom:.9rem;position:relative}
.uft .dh::after,.uft .sx::after{content:'';position:absolute;left:0;right:0;bottom:-1px;height:1px;background:linear-gradient(90deg,var(--br) 0,rgba(214,169,76,.35) 30%,transparent 85%)}
.uft .sx{position:relative;border-bottom:0}
.uft .dh h2,.uft .sx h2,.uft .uft-h2{font-family:Anton,Impact,sans-serif;font-weight:400;font-size:clamp(1.9rem,4vw,3rem);letter-spacing:.025em;line-height:.95;margin:.35rem 0 0;text-transform:uppercase;color:#fff;text-shadow:0 2px 0 rgba(0,0,0,.6)}
.uft .uft-logo{font-weight:400;letter-spacing:.01em}
.uft .c-t,.uft .c-h,.uft .inv-h>div>b,.uft .tr-box h3{display:flex;align-items:center;gap:.55rem;font-family:Oswald,sans-serif;font-weight:600;font-size:1.02rem;letter-spacing:.09em;text-transform:uppercase;color:var(--txt);margin:0 0 .9rem}
.uft .c-h svg,.uft .c-h .uic{color:var(--br);flex-shrink:0}
.uft .c-h em{font-style:normal;margin-left:auto;font-family:Anton,Impact,sans-serif;font-weight:400;letter-spacing:.03em;font-size:1.25rem;color:var(--br-hi)}
.uft .inv-h>div>b{font-size:1.2rem;margin:0 0 .25rem}
.uft .c-big{font-family:Oswald,sans-serif;font-weight:600;font-size:1.35rem;letter-spacing:.08em;text-transform:uppercase;margin:.6rem 0 .4rem}

/* placas (cards) com rebite */
.uft .uft-card{position:relative;border-radius:10px;border:1px solid var(--line);
  background:radial-gradient(circle at 10px 10px,#e2b960 0 1.4px,#3b2a0e 1.9px,transparent 2.6px),radial-gradient(circle at calc(100% - 10px) 10px,#e2b960 0 1.4px,#3b2a0e 1.9px,transparent 2.6px),radial-gradient(circle at 10px calc(100% - 10px),#e2b960 0 1.4px,#3b2a0e 1.9px,transparent 2.6px),radial-gradient(circle at calc(100% - 10px) calc(100% - 10px),#e2b960 0 1.4px,#3b2a0e 1.9px,transparent 2.6px),linear-gradient(180deg,#151218 0%,#0b0a0d 100%);
  box-shadow:inset 0 1px 0 rgba(255,231,163,.07),inset 0 0 0 1px rgba(0,0,0,.55),0 22px 44px -26px rgba(0,0,0,.95);padding:1.35rem 1.4rem}
.uft .uft-note{border-radius:8px}

/* tiles de número */
.uft .d-tile{display:flex;align-items:center;gap:.85rem;padding:.95rem 1.05rem;transition:transform .18s ease,border-color .18s ease,box-shadow .18s ease}
.uft .d-tile.click{cursor:pointer}
.uft .d-tile.click:hover,.uft .d-tile.click:focus-visible{transform:translateY(-2px);border-color:rgba(214,169,76,.55);outline:none;box-shadow:inset 0 1px 0 rgba(255,231,163,.1),0 0 0 1px rgba(214,169,76,.25),0 18px 40px -20px rgba(214,169,76,.35)}
.uft .d-tile .so,.uft .so-big{flex-shrink:0;width:46px;height:46px;border-radius:50%;display:grid;place-items:center;color:var(--br-hi);font-size:1.4rem;background:radial-gradient(circle at 35% 30%,#2d2416,#0b0907 72%);box-shadow:inset 0 0 0 1.5px rgba(214,169,76,.6),inset 0 3px 8px rgba(0,0,0,.85),0 0 0 3px rgba(0,0,0,.5)}
.uft .so-big{width:64px;height:64px;margin:0 auto .6rem}
.uft .d-tile .so .uic{width:1.35em;height:1.35em}
.uft .d-tile .tx{min-width:0;display:grid}
.uft .d-tile small{font-family:Oswald,sans-serif;font-weight:500;font-size:.66rem;letter-spacing:.2em;text-transform:uppercase;color:var(--mut)}
.uft .d-tile b{font-family:Anton,Impact,sans-serif;font-weight:400;font-size:1.6rem;line-height:1.05;letter-spacing:.02em;color:#fff}
.uft .d-tile .tx>span{font-size:.72rem;color:var(--mut)}

/* atalhos do painel */
.uft .d-pill{display:inline-flex;align-items:center;gap:.4rem;padding:.45rem .9rem;border-radius:999px;text-decoration:none;font-family:Oswald,sans-serif;font-weight:500;font-size:.74rem;letter-spacing:.12em;text-transform:uppercase;color:rgba(244,234,212,.82);border:1px solid var(--line);background:rgba(10,8,12,.6);transition:color .15s,border-color .15s,background .15s}
.uft .d-pill:hover{color:#160d00;background:linear-gradient(180deg,var(--br-hi),var(--br));border-color:var(--br)}
.uft .dot-live{display:inline-block;width:.55rem;height:.55rem;border-radius:50%;background:#ff3b3b;box-shadow:0 0 0 0 rgba(255,59,59,.6);animation:dotLive 1.8s ease-out infinite}
.uft .dot-live.big{width:.8rem;height:.8rem}
@keyframes dotLive{0%{box-shadow:0 0 0 0 rgba(255,59,59,.6)}80%,100%{box-shadow:0 0 0 .6rem rgba(255,59,59,0)}}

/* botões de latão */
.uft .uft-btn{font-family:Oswald,sans-serif;font-weight:600;font-size:.8rem;letter-spacing:.1em;text-transform:uppercase;border-radius:6px;padding:.78rem 1.2rem;color:#1b1103;
  background:linear-gradient(180deg,#ffeab0 0%,#f2c24c 40%,#c38c1e 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.65),inset 0 -2px 0 rgba(95,58,0,.55),0 8px 20px -10px rgba(255,190,40,.6);transition:transform .15s ease,filter .15s ease,box-shadow .15s ease}
.uft .uft-btn:hover:not(:disabled){transform:translateY(-1px);filter:brightness(1.07)}
.uft .uft-btn:active:not(:disabled){transform:translateY(1px);filter:brightness(.95)}
.uft .uft-btn:focus-visible{outline:2px solid var(--br-hi);outline-offset:2px}
.uft .uft-btn.red{color:#fff;text-shadow:0 1px 0 rgba(0,0,0,.35);background:linear-gradient(180deg,#ffb067 0%,#ff6a00 45%,#b53b00 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.45),inset 0 -2px 0 rgba(90,25,0,.6),0 8px 22px -10px rgba(255,106,0,.7)}
.uft .uft-btn.blue{color:#fff;background:linear-gradient(180deg,#c68bff 0%,#9333ea 45%,#5b1a9e 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.4),inset 0 -2px 0 rgba(40,0,80,.6),0 8px 22px -10px rgba(147,51,234,.7)}
.uft .uft-btn.ghost{color:var(--txt);background:linear-gradient(180deg,rgba(255,255,255,.06),rgba(255,255,255,.015));box-shadow:inset 0 0 0 1px rgba(214,169,76,.38);backdrop-filter:blur(6px)}
.uft .uft-btn.ghost:hover:not(:disabled){filter:none;background:rgba(214,169,76,.1);box-shadow:inset 0 0 0 1px rgba(214,169,76,.8)}
.uft .uft-btn.sm{font-size:.7rem;padding:.5rem .8rem;letter-spacing:.09em}
.uft .uft-btn.mega{font-family:Anton,Impact,sans-serif;font-weight:400;font-size:1.25rem;letter-spacing:.08em;border-radius:4px}
.uft .uft-btn svg,.uft .uft-btn .uic{flex-shrink:0}

/* campos */
.uft .uft-lab{font-family:Oswald,sans-serif;font-weight:500;font-size:.68rem;letter-spacing:.2em;color:var(--br)}
.uft .uft-in{border-radius:6px;border:1px solid rgba(214,169,76,.22);background:#09080b;color:var(--txt);font-family:Roboto,sans-serif;letter-spacing:0;transition:border-color .15s,box-shadow .15s}
.uft .uft-in::placeholder{color:rgba(236,224,200,.32)}
.uft .uft-in:focus{outline:none;border-color:var(--br);box-shadow:0 0 0 3px rgba(214,169,76,.18)}

/* temporada */
.uft .ss-rules{list-style:none;padding:0;gap:.7rem}
.uft .ss-rules li{position:relative;padding-left:1.4rem;color:rgba(244,234,212,.85)}
.uft .ss-rules li::before{content:'';position:absolute;left:.15rem;top:.55em;width:6px;height:6px;background:var(--br);transform:rotate(45deg);box-shadow:0 0 8px rgba(214,169,76,.6)}
.uft .ss-rules b{color:#fff}
.uft .ss-founder{border-radius:8px;background:linear-gradient(90deg,rgba(214,169,76,.14),rgba(214,169,76,.03));border:1px solid rgba(214,169,76,.35)}
.uft .ss-pl,.uft .ss-x{border-radius:10px}

/* convite */
.uft .inv-st div{border-radius:8px;background:rgba(0,0,0,.35);box-shadow:inset 0 0 0 1px rgba(214,169,76,.14)}
.uft .inv-st b{background:none;padding:0;border-radius:0;font-weight:400;color:var(--br-hi);text-shadow:0 0 18px rgba(214,169,76,.35)}
.uft .inv-st small,.uft .inv-st span{font-family:Oswald,sans-serif;font-weight:500;letter-spacing:.18em}

.uft .d-price{margin-top:6px;text-align:center;padding:.3rem;border-radius:6px;font-family:Anton,Impact,sans-serif;font-size:1.05rem;letter-spacing:.03em;color:#1b1103;background:linear-gradient(180deg,#ffeab0,#e9b743 55%,#b9851c);box-shadow:inset 0 1px 0 rgba(255,255,255,.6),inset 0 -2px 0 rgba(95,58,0,.5)}
.uft .d-chip{display:inline-flex;align-items:center;gap:.45rem;padding:.32rem .75rem;border-radius:999px;font-family:Oswald,sans-serif;font-weight:500;font-size:.72rem;letter-spacing:.1em;text-transform:uppercase;color:rgba(244,234,212,.8);border:1px solid var(--line);background:rgba(10,8,12,.6)}
.uft .d-chip b{font-family:Anton,Impact,sans-serif;font-weight:400;font-size:.9rem;letter-spacing:.02em;color:#fff}
.uft .d-chip.hi{color:var(--br-hi);border-color:rgba(214,169,76,.5);background:rgba(214,169,76,.08)}.uft .d-chip.hi b{color:var(--br-hi)}
@media (prefers-reduced-motion:reduce){.uft .dot-live{animation:none}.uft .uft-btn,.uft .d-tile{transition:none}}
`;
const BADGE_CSS = `@keyframes uft-bl{50%{opacity:.2}}
/* ---------- SELO AO VIVO (site inteiro) ---------- */
.ux-float{position:fixed;right:1rem;bottom:1rem;z-index:9999;display:flex;align-items:center;gap:.7rem;background:#0a0a0d;border:2px solid #ff7a1a;border-radius:14px;padding:.6rem .8rem .6rem .6rem;color:#fff;text-decoration:none;box-shadow:0 10px 40px rgba(255,122,26,.45);animation:ux-in .5s cubic-bezier(.2,1.4,.4,1) both;max-width:calc(100vw - 2rem)}
@keyframes ux-in{from{transform:translateY(120%)}}
.ux-float .ph{display:flex;width:70px;height:44px;border-radius:8px;overflow:hidden;flex-shrink:0}
.ux-float .ph span{flex:1;background:#222 center/cover}
.ux-float .tx{display:flex;flex-direction:column;line-height:1.15;min-width:0}
.ux-float .tx small{font-weight:900;font-size:.65rem;letter-spacing:.18em;color:#ff7a1a;display:flex;gap:.35rem;align-items:center}
.ux-float .tx small i{width:7px;height:7px;border-radius:50%;background:#ff7a1a;animation:uft-bl 1s infinite}
.ux-float .tx b{font-family:Anton,Impact,sans-serif;font-size:1rem;letter-spacing:.04em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ux-float .tm{font-family:Anton,Impact,sans-serif;font-size:1.5rem;color:#ffcc0d;min-width:48px;text-align:center}
.ux-float .x{background:none;border:none;color:rgba(255,255,255,.5);cursor:pointer;padding:0 .2rem;font-size:1rem}
`;
const Shell = ({ Header, children }) => <div className="uft"><style>{CSS + TAROT_CSS}</style>{Header && <Header />}{children}</div>;

// ============ DADOS ============
async function fetchScore(id) {
  const { data } = await supabase.from('uft_score').select('*').eq('battle_id', id).maybeSingle();
  return data || { a: 0, b: 0, voters: 0 };
}

function useBattle(id) {
  const [b, setB] = useState(undefined);
  const [score, setScore] = useState({ a: 0, b: 0, voters: 0 });
  const [feed, setFeed] = useState([]);
  const [uses, setUses] = useState([]);       // cartas jogadas na luta (rounds + habilidades)
  const [rounds, setRounds] = useState(null); // placar de cada round [{a,b},{a,b},{a,b}]
  const mine = useRef({ a: 0, b: 0 }); // taps meus ainda não confirmados pelo servidor
  const usesRef = useRef([]); usesRef.current = uses;
  const bRef = useRef(null); bRef.current = b;
  // soma pontos no round que está rolando agora (treino e resposta instantânea na tela)
  const bump = useCallback((side, n) => {
    const st = roundStateAt(bRef.current, usesRef.current);
    if (st.phase !== 'fight' || !st.round) return;
    setRounds(r => { const x = (r || Array.from({ length: ROUNDS }, () => ({ a: 0, b: 0 }))).map(o => ({ ...o })); x[st.round - 1][side] += n; return x; });
  }, []);
  const load = useCallback(async () => {
    if (!id) return;
    if (id === 'demo') { const st = Date.now() + 6000; setB({ ...DEMO, starts_at: new Date(st).toISOString(), ends_at: new Date(st + 60000).toISOString() }); setUses([]); setRounds(null); return; }
    const { data, error } = await supabase.from('uft_battles').select('*').eq('id', id).maybeSingle();
    if (error) { setB(null); return; }
    setB(data || null);
    if (data) {
      setScore(await fetchScore(id));
      const u = await supabase.from('uft_card_uses').select('id,side,round,skill,skill_ms,created_at,sid,voter,power,owned_id').eq('battle_id', id).order('created_at');
      if (!u.error) setUses(u.data || []);
    }
  }, [id]);
  useEffect(() => { load(); }, [load]);
  // modo treino: bots batendo pra você sentir a luta (não grava nada)
  useEffect(() => {
    if (id !== 'demo' || !b) return;
    let k = 0; const fired = new Set();
    const t = setInterval(() => {
      const st = roundStateAt(b, usesRef.current); if (st.phase !== 'fight') return;
      const into = (Date.now() - st.roundStart) / 1000;
      const side = Math.random() < .5 ? 'a' : 'b', n = 1 + Math.floor(Math.random() * 6);
      const push = (side, n, voter, boost) => { setScore(s => ({ ...s, [side]: s[side] + n, voters: Math.min(48, s.voters + (Math.random() < .3 ? 1 : 0)) })); bump(side, n); setFeed(f => [{ k: 'd' + (++k), voter, side, n, boost }, ...f].slice(0, 12)); };
      push(side, n, DEMO_NAMES[Math.floor(Math.random() * DEMO_NAMES.length)], false);
      // os bots também jogam cartas: uma por round
      const r = st.round;
      if (into > 6 && !fired.has(r)) {
        fired.add(r);
        const plan = [{ side: 'b', skill: null, n: 25, voter: 'Bia' }, { side: 'b', skill: 'lock', n: 150, voter: 'Dudu' }, { side: 'a', skill: 'dobro', n: 60, voter: 'Rafa' }][r - 1];
        const ms = plan.skill ? skillDurationFor(plan.skill, 'lendaria', 1) * 1000 : 0;
        setUses(u => [...u, { id: 'bot' + r, side: plan.side, round: r, skill: plan.skill, skill_ms: ms, created_at: new Date().toISOString(), sid: 'bot', voter: plan.voter, power: plan.n }]);
        push(plan.side, plan.n, plan.voter, true);
      }
    }, 650);
    return () => clearInterval(t);
  }, [id, b, bump]);
  useEffect(() => {
    if (!id || id === 'demo') return;
    const ch = supabase.channel('uft-' + id)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'uft_taps', filter: `battle_id=eq.${id}` }, (p) => {
        const r = p.new;
        if (r.sid === sid && !r.boost) { mine.current[r.side] = Math.max(0, mine.current[r.side] - r.n); }
        else { setScore(s => ({ ...s, [r.side]: s[r.side] + r.n })); bump(r.side, r.n); }
        setFeed(f => [{ k: r.id, voter: r.voter || 'Anônimo', side: r.side, n: r.n, boost: !!r.boost }, ...f].slice(0, 12));
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'uft_card_uses', filter: `battle_id=eq.${id}` }, (p) => setUses(u => u.some(x => x.id === p.new.id) ? u : [...u, p.new]))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'uft_battles', filter: `id=eq.${id}` }, (p) => setB(p.new))
      .subscribe();
    // reforço: confere o placar real a cada 3s (se o tempo real falhar, continua funcionando)
    const t = setInterval(async () => {
      const s = await fetchScore(id);
      setScore(cur => ({ a: Math.max(s.a + mine.current.a, cur.a - 0), b: Math.max(s.b + mine.current.b, cur.b - 0), voters: s.voters }));
      const rs = await supabase.from('uft_round_score').select('round,side,pts').eq('battle_id', id);
      if (!rs.error && rs.data) {
        const srv = Array.from({ length: ROUNDS }, () => ({ a: 0, b: 0 }));
        for (const x of rs.data) if (x.round >= 1 && x.round <= ROUNDS) srv[x.round - 1][x.side] = Number(x.pts) || 0;
        setRounds(cur => srv.map((o, i) => ({ a: Math.max(o.a, cur?.[i]?.a || 0), b: Math.max(o.b, cur?.[i]?.b || 0) })));
      }
      const u = await supabase.from('uft_card_uses').select('id,side,round,skill,skill_ms,created_at,sid,voter,power,owned_id').eq('battle_id', id).order('created_at');
      if (!u.error && u.data && u.data.length !== usesRef.current.length) setUses(u.data);
    }, 3000);
    return () => { supabase.removeChannel(ch); clearInterval(t); };
  }, [id, bump]);
  return { b, setB, score, setScore, feed, setFeed, mine, reload: load, uses, setUses, rounds, bump };
}

// ============ SOM (sintetizado, sem arquivo) ============
let AC = null;
// saída geral do som (vai pra caixa de som e, na live, pro vídeo)
let MASTER = null, STREAM_DEST = null;
const OUT = (c) => { if (!MASTER || MASTER.context !== c) { MASTER = c.createGain(); MASTER.connect(c.destination); STREAM_DEST = null; } return MASTER; };
function audioStream() {
  const c = ac(); if (!c) return null;
  OUT(c);
  const cur = STREAM_DEST && STREAM_DEST.stream.getAudioTracks()[0];
  // se a track anterior morreu (ex.: depois de parar/recomeçar a live), cria outra saída de áudio
  if (!STREAM_DEST || !cur || cur.readyState === 'ended') {
    STREAM_DEST = c.createMediaStreamDestination();
    MASTER.connect(STREAM_DEST);
  }
  return STREAM_DEST.stream;
}
const soundOn = () => { try { return localStorage.getItem('uft_mute') !== '1'; } catch { return true; } };
function ac() { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); return AC; } catch { return null; } }
function sfxPunch(side, power = 1) {
  if (!soundOn()) return; const c = ac(); if (!c) return; const t = c.currentTime;
  const o = c.createOscillator(), g = c.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime((side === 'a' ? 190 : 160) * (1 + Math.random() * .15), t); o.frequency.exponentialRampToValueAtTime(42, t + .13);
  g.gain.setValueAtTime(.45 * power, t); g.gain.exponentialRampToValueAtTime(.001, t + .16);
  o.connect(g).connect(OUT(c)); o.start(t); o.stop(t + .17);
  const len = Math.floor(c.sampleRate * .06), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
  const n = c.createBufferSource(), ng = c.createGain(); n.buffer = buf; ng.gain.value = .22 * power; n.connect(ng).connect(OUT(c)); n.start(t);
}
function sfxBell() {
  if (!soundOn() || !AC) return; const c = AC, t = c.currentTime;
  [523, 1046, 1568, 2093].forEach((f, i) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; g.gain.setValueAtTime(.18 / (i + 1), t); g.gain.exponentialRampToValueAtTime(.001, t + 1.8); o.connect(g).connect(OUT(c)); o.start(t); o.stop(t + 1.9); });
}

function sfxBoom(tier = 1) {
  if (!soundOn()) return; const c = ac(); if (!c) return; const t = c.currentTime;
  const o = c.createOscillator(), g = c.createGain();
  o.type = 'sawtooth'; o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(30, t + .9);
  g.gain.setValueAtTime(.35, t); g.gain.exponentialRampToValueAtTime(.001, t + 1);
  o.connect(g).connect(OUT(c)); o.start(t); o.stop(t + 1.05);
  const len = Math.floor(c.sampleRate * (.4 + tier * .3)), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.5);
  const n = c.createBufferSource(), ng = c.createGain(), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
  n.buffer = buf; ng.gain.value = .5; n.connect(f).connect(ng).connect(OUT(c)); n.start(t);
}
const fmtLeft = (s) => { s = Math.max(0, s); if (s >= 3600) return `${Math.floor(s / 3600)}h${String(Math.floor(s % 3600 / 60)).padStart(2, '0')}`; if (s >= 60) return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; return String(s); };
const first = (s) => (s || '').trim().split(/\s+/)[0] || '';

// ============ CENÁRIO: arena de luta (holofotes, fumaça, octógono, plateia) ============
function Stage({ embers = true }) {
  const cv = useRef(null);
  useEffect(() => {
    if (!embers) return;
    const c = cv.current, ctx = c.getContext('2d'); let raf, P = [];
    const fit = () => { c.width = c.offsetWidth; c.height = c.offsetHeight; };
    fit(); window.addEventListener('resize', fit);
    const loop = () => {
      ctx.clearRect(0, 0, c.width, c.height);
      if (P.length < 60) P.push({ x: Math.random() * c.width, y: c.height + 5, vy: -(.3 + Math.random() * 1.2), vx: (Math.random() - .5) * .4, r: Math.random() * 1.8 + .3, l: 1, c: Math.random() < .45 ? '255,140,40' : Math.random() < .5 ? '190,110,255' : '255,214,90' });
      ctx.globalCompositeOperation = 'lighter';
      for (const p of P) { p.x += p.vx + Math.sin(p.y / 35) * .25; p.y += p.vy; p.l -= .004; ctx.fillStyle = `rgba(${p.c},${Math.max(0, p.l) * .9})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.28); ctx.fill(); }
      P = P.filter(p => p.l > 0 && p.y > -5); raf = requestAnimationFrame(loop);
    };
    loop();
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', fit); };
  }, [embers]);
  return (
    <div className="st" aria-hidden="true">
      <div className="st-back" />
      <div className="st-crowd"><i /><i /></div>
      <div className="st-spot s1" /><div className="st-spot s2" /><div className="st-spot s3" /><div className="st-spot s4" /><div className="st-spot s5" />
      <div className="st-smoke m1" /><div className="st-smoke m2" /><div className="st-smoke m3" />
      <div className="st-floor">
        <svg viewBox="-110 -110 220 220">
          <polygon points="-41,-100 41,-100 100,-41 100,41 41,100 -41,100 -100,41 -100,-41" className="o1" />
          <polygon points="-33,-80 33,-80 80,-33 80,33 33,80 -33,80 -80,33 -80,-33" className="o2" />
          <circle r="26" className="o3" />
          <text y="9" textAnchor="middle" className="o4">UFT</text>
        </svg>
      </div>
      {embers && <canvas ref={cv} className="st-cv" />}
      <div className="st-grain" />
      <div className="st-vig" />
    </div>
  );
}

// ============ CARTA DO LUTADOR ============
function FighterCard({ side, img, name, label, tilt, small }) {
  const ref = useRef(null);
  const move = (e) => {
    if (!tilt || !ref.current) return;
    const r = ref.current.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    ref.current.style.setProperty('--rx', `${(.5 - y) * 16}deg`); ref.current.style.setProperty('--ry', `${(x - .5) * 18}deg`);
    ref.current.style.setProperty('--mx', `${x * 100}%`); ref.current.style.setProperty('--my', `${y * 100}%`);
  };
  const leave = () => { if (!ref.current) return; ['--rx', '--ry'].forEach(v => ref.current.style.setProperty(v, '0deg')); };
  return (
    <div ref={ref} className={`fc ${side} ${small ? 'sm' : ''}`} onPointerMove={move} onPointerLeave={leave}>
      <div className="fc-glow" />
      <div className="fc-body">
        <i className="fc-ring" />
        <div className="fc-img" style={{ backgroundImage: img ? `url("${img}")` : 'none' }}>{!img && <span className="fc-q">?</span>}</div>
        <i className="fc-fire" /><i className="fc-embers" /><i className="fc-speed" />
        <i className="fc-holo" /><i className="fc-shine" />
        <span className="fc-corner">{side === 'a' ? 'CANTO LARANJA' : 'CANTO ROXO'}</span>
        <span className="fc-crest"><b>UFT</b></span>
        <div className="fc-plate">
          {label && <small>{label}</small>}
          <b>{name || 'Desafiante'}</b>
          <i className="fc-bar" />
        </div>
        <i className="fc-c tl" /><i className="fc-c tr" /><i className="fc-c bl" /><i className="fc-c br" />
      </div>
    </div>
  );
}

// ============ CAMPO DE BATALHA (as tattoos ganham vida e brigam) ============
const COL = { a: ['#ff7a1a', '#ffc08a', '#ffcc0d'], b: ['#b14bff', '#dcb3ff', '#7df9ff'] };
function Battlefield({ ref, a, b, an, bn, al, bl, auto, winner, onTapSide, lead }) {
  const box = useRef(null), cv = useRef(null), fa = useRef(null), fb = useRef(null);
  const st = useRef({ P: [], S: [], E: [] });
  const anim = (el, cls, ms) => { if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); clearTimeout(el['_' + cls]); el['_' + cls] = setTimeout(() => el.classList.remove(cls), ms); };
  const center = (el) => { const r = el.getBoundingClientRect(), c = box.current.getBoundingClientRect(); return { x: r.left - c.left + r.width / 2, y: r.top - c.top + r.height * .45 }; };
  const hit = useCallback((side, big = false, x0, y0) => {
    const at = side === 'a' ? fa.current : fb.current, df = side === 'a' ? fb.current : fa.current;
    if (!at || !df || !box.current) return;
    anim(at, 'atk', 260);
    const s = center(at), t = center(df);
    st.current.S.push({ x: x0 ?? s.x, y: y0 ?? s.y, sx: x0 ?? s.x, sy: y0 ?? s.y, tx: t.x + (Math.random() - .5) * 60, ty: t.y + (Math.random() - .5) * 80, p: 0, sp: big ? .045 : .07 + Math.random() * .03, side, big, arc: (Math.random() - .5) * 140, df });
  }, []);
  const rage = useCallback((side) => { const el = side === 'a' ? fa.current : fb.current; anim(el, 'rage', 3000); }, []);
  useEffect(() => { if (ref) ref.current = { hit, rage }; }, [ref, hit, rage]);
  useEffect(() => {
    const c = cv.current, ctx = c.getContext('2d'); let raf;
    const fit = () => { const r = c.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1); c.width = r.width * d; c.height = r.height * d; ctx.setTransform(d, 0, 0, d, 0, 0); };
    fit(); window.addEventListener('resize', fit);
    const loop = () => {
      const W = c.width / Math.min(2, window.devicePixelRatio || 1), H = c.height / Math.min(2, window.devicePixelRatio || 1), S = st.current;
      ctx.clearRect(0, 0, W, H);
      // brasas subindo
      if (S.E.length < 70) S.E.push({ x: Math.random() * W, y: H + 5, vy: -(.4 + Math.random() * 1.6), vx: (Math.random() - .5) * .5, r: Math.random() * 2 + .4, l: 1, c: Math.random() < .5 ? COL.a[0] : Math.random() < .6 ? COL.b[0] : '#ffcc0d' });
      ctx.globalCompositeOperation = 'lighter';
      for (const e of S.E) { e.x += e.vx + Math.sin(e.y / 30) * .25; e.y += e.vy; e.l -= .005; ctx.globalAlpha = Math.max(0, e.l) * .8; ctx.fillStyle = e.c; ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, 6.28); ctx.fill(); }
      S.E = S.E.filter(e => e.l > 0 && e.y > -10);
      // golpes voando (cometa de tinta com rastro)
      for (const s of S.S) {
        s.p = Math.min(1, s.p + s.sp);
        const q = s.p, mx = (s.sx + s.tx) / 2, my = Math.min(s.sy, s.ty) - 40 + s.arc * .3;
        const x = (1 - q) * (1 - q) * s.sx + 2 * (1 - q) * q * mx + q * q * s.tx, y = (1 - q) * (1 - q) * s.sy + 2 * (1 - q) * q * my + q * q * s.ty;
        for (let i = 0; i < (s.big ? 5 : 2); i++) S.P.push({ x, y, vx: (Math.random() - .5) * 1.5, vy: (Math.random() - .5) * 1.5, g: 0, r: (s.big ? 7 : 4) * Math.random() + 2, c: COL[s.side][i % 2], l: .9, d: .05 });
        const g = ctx.createRadialGradient(x, y, 0, x, y, s.big ? 34 : 18); g.addColorStop(0, '#fff'); g.addColorStop(.35, COL[s.side][0]); g.addColorStop(1, 'transparent');
        ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, s.big ? 34 : 18, 0, 6.28); ctx.fill();
        if (q >= 1) {
          s.done = true; anim(s.df, s.big ? 'ko' : 'hurt', s.big ? 520 : 300);
          const n = s.big ? 40 : 16;
          for (let i = 0; i < n; i++) { const an = Math.random() * 6.28, sp = 2 + Math.random() * (s.big ? 10 : 6); S.P.push({ x: s.tx, y: s.ty, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp - 1.5, g: .22, r: 1.5 + Math.random() * (s.big ? 6 : 4), c: COL[s.side][i % 3], l: 1, d: .018 + Math.random() * .02 }); }
          S.P.push({ x: s.tx, y: s.ty, ring: 1, r: 6, c: '#fff', l: 1, d: s.big ? .03 : .06, big: s.big });
        }
      }
      S.S = S.S.filter(s => !s.done);
      for (const p of S.P) {
        p.l -= p.d; ctx.globalAlpha = Math.max(0, p.l);
        if (p.ring) { ctx.strokeStyle = p.c; ctx.lineWidth = 4 * p.l; ctx.beginPath(); ctx.arc(p.x, p.y, p.r + (1 - p.l) * (p.big ? 160 : 70), 0, 6.28); ctx.stroke(); continue; }
        p.x += p.vx; p.y += p.vy; p.vy += p.g; p.vx *= .97;
        ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (.3 + p.l * .7), 0, 6.28); ctx.fill();
      }
      S.P = S.P.filter(p => p.l > 0); if (S.P.length > 900) S.P.splice(0, S.P.length - 900);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', fit); };
  }, []);
  // modo "vídeo": as duas tattoos trocam golpes sozinhas
  useEffect(() => {
    if (!auto) return;
    let alive = true, combo = 0, side = 'a';
    const go = () => {
      if (!alive) return;
      if (combo <= 0) { side = Math.random() < .5 ? 'a' : 'b'; combo = 2 + Math.floor(Math.random() * 5); }
      combo--; const big = combo === 0 && Math.random() < .45;
      hit(side, big); if (big && Math.random() < .5) rage(side);
      setTimeout(go, combo === 0 ? 900 + Math.random() * 700 : 170 + Math.random() * 160);
    };
    const t = setTimeout(go, 600);
    return () => { alive = false; clearTimeout(t); };
  }, [auto, hit, rage]);
  const F = (s, img, r) => (
    <div className={`bf-slot ${s}`} onPointerDown={onTapSide ? (e) => onTapSide(s, e) : undefined}>
      <div ref={r} className={`bf-f ${s} ${winner === s ? 'won' : ''} ${winner && winner !== s ? 'lost' : ''} ${lead === s ? 'lead' : ''}`}>
        <FighterCard side={s} img={img} name={s === 'a' ? an : bn} label={s === 'a' ? al : bl} small />
        <div className="shadow" />
      </div>
    </div>
  );
  return (
    <div className="bf" ref={box}>
      <Stage embers={false} />
      {F('a', a, fa)}
      {F('b', b, fb)}
      <canvas ref={cv} className="bf-cv" />
    </div>
  );
}

// ============ ARENA ============
export function Arena({ id, compact }) {
  const { user } = useUser();
  const { b, score, setScore, feed, setFeed, mine, uses, setUses, rounds, bump } = useBattle(id);
  useTick(200);
  const frac = useRef({ a: 0, b: 0 });
  const [skillFx, setSkillFx] = useState(null);
  const [divine, setDivine] = useState(null);
  const castEnd = useRef(0);
  useEffect(() => { preloadVfx(); }, []);
  useEffect(() => { const h = (e) => { const k = now(); castEnd.current = Date.now() + 4000; setDivine({ k, o: e.detail?.card || e.detail, side: e.detail?.side || 'a' }); }; window.addEventListener('uft-divine', h); return () => window.removeEventListener('uft-divine', h); }, []);
  const seenUse = useRef(new Set());
  const lastRound = useRef(0);
  const [roundAnn, setRoundAnn] = useState(null);
  const [nick, setNick] = useState(() => { try { return localStorage.getItem('uft_nick') || ''; } catch { return ''; } });
  const [mute, setMute] = useState(() => !soundOn());
  const [combo, setCombo] = useState({ side: null, n: 0, k: 0 });
  const pend = useRef({ a: 0, b: 0 });
  const rate = useRef([]);
  const lastTap = useRef(0);
  const arenaRef = useRef(null);
  const stageRef = useRef(null);
  const tracked = useRef(false);
  const lastPh = useRef(null);
  const ghost = useRef({ a: 50, b: 50 });
  const [err, setErr] = useState('');
  const bf = useRef(null);
  const [bOn, setBOn] = useState(false);
  const [wal, setWal] = useState(null);
  const [packOpen, setPackOpen] = useState(false);
  const [major, setMajor] = useState(null);
  useEffect(() => { const h = (e) => { setMajor(e.detail); sfxBoom(3); setTimeout(sfxBell, 1500); }; window.addEventListener('uft-major', h); return () => window.removeEventListener('uft-major', h); }, []);
  const [cOn, setCOn] = useState(id === 'demo' ? true : null);
  useEffect(() => { if (id !== 'demo') cardsOn().then(v => setCOn(v)); }, [id]);
  const [bal, setBal] = useState(null);
  const [pick, setPick] = useState('a');
  const [sending, setSending] = useState(false);
  const [bErr, setBErr] = useState('');
  useEffect(() => { if (bOn && id !== 'demo') payApi(`?wallet=${walletToken()}`).then(j => j.balance != null && setBal(j.balance)).catch(() => {}); }, [bOn, id]);
  const [superHit, setSuperHit] = useState(null);
  const seenBoost = useRef(new Set());
  useEffect(() => { if (id === 'demo') setBOn(true); else boostsOn().then(setBOn); }, [id]);
  // golpe especial chegou (de qualquer pessoa): animação pra todo mundo
  useEffect(() => {
    const f = feed[0];
    if (!f || !f.boost || seenBoost.current.has(f.k)) return;
    seenBoost.current.add(f.k);
    const tier = tierOf(f.n), lvl = BOOSTS.indexOf(tier) + 1;
    setSuperHit({ ...f, tier, lvl, k: f.k });
    sfxBoom(lvl);
    bf.current?.rage(f.side);
    for (let i = 0; i < 3 + lvl * 3; i++) setTimeout(() => bf.current?.hit(f.side, true), i * 140);
    const el = arenaRef.current; if (el) { el.classList.remove('mega'); void el.offsetWidth; el.classList.add('mega'); }
    if (navigator.vibrate) navigator.vibrate([60, 40, 120]);
    const t = setTimeout(() => setSuperHit(h => (h && h.k === f.k ? null : h)), 3200);
    return () => clearTimeout(t);
  }, [feed]);
  const myNick = (nick || user?.firstName || 'Anônimo').slice(0, 24);
  // modo treino: carta usada vira golpe especial na hora
  useEffect(() => {
    if (id !== 'demo') return;
    const h = (e) => { const { n, side } = e.detail; setScore(sc => ({ ...sc, [side]: sc[side] + n })); bump(side, n); setFeed(f => [{ k: 'c' + now(), voter: myNick, side, n, boost: true }, ...f].slice(0, 12)); };
    window.addEventListener('uft-demo-card', h); return () => window.removeEventListener('uft-demo-card', h);
  }, [id, myNick, setScore, setFeed, bump]);
  useEffect(() => { try { if (nick) localStorage.setItem('uft_nick', nick); } catch { /* sem storage */ } }, [nick]);
  useEffect(() => {
    const t = setInterval(async () => {
      for (const side of ['a', 'b']) {
        let n = pend.current[side]; if (!n) continue;
        n = Math.min(40, n); pend.current[side] -= n;
        if (id === 'demo') { mine.current[side] = 0; continue; }
        const { error } = await supabase.from('uft_taps').insert([{ battle_id: id, side, n, voter: myNick, sid }]);
        if (error) { mine.current[side] = Math.max(0, mine.current[side] - n); setScore(s => ({ ...s, [side]: Math.max(0, s[side] - n) })); if (!/row-level|policy/i.test(error.message)) setErr('Conexão instável, alguns golpes não entraram.'); }
      }
    }, FLUSH_MS);
    return () => clearInterval(t);
  }, [id, myNick, mine, setScore]);
  const rs = b ? roundStateAt(b, uses) : null;
  const ph = b ? (b.status === 'live' && b.starts_at ? rs.phase : phaseOf(b)) : null;
  const eff = effectsAt(uses);
  // habilidade nova entrou na luta: efeito grande pra todo mundo
  useEffect(() => {
    const u = uses[uses.length - 1];
    if (!u || seenUse.current.has(u.id)) return;
    seenUse.current.add(u.id);
    if (!u.skill || Date.now() - new Date(u.created_at).getTime() > 8000) return;
    // se a carta divina tá fazendo o combo, a habilidade entra logo depois dele
    const wait = Math.max(0, castEnd.current - Date.now());
    const t1 = setTimeout(() => { setSkillFx({ ...u, k: u.id }); sfxBoom(3); }, wait);
    const t = setTimeout(() => setSkillFx(f => (f && f.k === u.id ? null : f)), wait + 2600);
    void t1; void t; // sem cleanup: outra carta jogada no meio não pode cancelar este efeito
  }, [uses]);
  // ROUND 2, ROUND 3: anúncio e gongo na virada
  useEffect(() => {
    if (ph !== 'fight' || !rs?.round || rs.round === lastRound.current) return;
    const prev = lastRound.current; lastRound.current = rs.round;
    if (prev) { sfxBell(); setRoundAnn({ n: rs.round, k: now() }); setTimeout(() => setRoundAnn(null), 1600); }
  }, [ph, rs?.round]);
  // gongo no começo e no fim
  useEffect(() => { if (lastPh.current && lastPh.current !== ph && (ph === 'fight' || ph === 'over')) sfxBell(); lastPh.current = ph; }, [ph]);
  // pacote no fim da luta: abre sozinho pra quem bateu (uma vez por luta)
  const packAuto = useRef(false);
  useEffect(() => {
    if (ph !== 'over' || !b || b.id !== id || packAuto.current) return;
    if (!(id === 'demo' || didTap(b.id))) return;
    try { if ((localStorage.getItem('uft_pk_' + b.id) === '1' && b.id !== 'demo') || packTaken(b)) return; } catch { /* sem storage */ }
    packAuto.current = true;
    try { localStorage.setItem('uft_pk_' + b.id, '1');  } catch { /* sem storage */ }
    setTimeout(() => setPackOpen(true), 1600);
  }, [ph, b, id]);
  if (b === undefined) return <div className="uft-card">Carregando batalha...</div>;
  if (b === null) return <div className="uft-note">{SQL_MSG}</div>;
  const total = score.a + score.b;
  const pa = total ? Math.round(score.a / total * 100) : 50;
  setTimeout(() => { ghost.current = { a: pa, b: 100 - pa }; }, 0);
  const left = ph === 'countdown' ? Math.ceil((new Date(b.starts_at) - now()) / 1000) : ph === 'fight' ? Math.ceil(rs.left) : 0;
  const sinceStart = ph === 'fight' ? (now() - new Date(b.starts_at)) / 1000 : 99;
  const match = resultOf({ a: score.a, b: score.b, rounds });
  const winner = ph === 'over' ? match.winner : null;
  const liveRound = ph === 'fight' ? rs.round : ph === 'over' ? ROUNDS : 0;
  const fxOn = (side, k) => eff[side][k] > now();
  const nm = (s) => (b[s + '_ig'] ? '@' + b[s + '_ig'] : b[s + '_name']) || (s === 'b' ? 'Aguardando' : '?');
  const tap = (side, e) => {
    if (ph !== 'fight') return;
    const t = now(); rate.current = rate.current.filter(x => t - x < 1000);
    if (rate.current.length >= MAX_TAPS_PER_SEC) return;
    rate.current.push(t);
    // habilidades: congelado não bate, câmera lenta vale metade, golpe dobrado vale 2
    const mult = tapMultiplier(eff, side);
    if (mult === 0) { const el = arenaRef.current; if (el) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); } return; }
    frac.current[side] += mult;
    const n = Math.floor(frac.current[side]); frac.current[side] -= n;
    if (!tracked.current) markTapped(b.id);
    if (n > 0) { pend.current[side] += n; mine.current[side] += n; setScore(s => ({ ...s, [side]: s[side] + n })); bump(side, n); }
    const nextN = combo.side === side && t - lastTap.current < 700 ? combo.n + 1 : 1;
    lastTap.current = t;
    if (side !== pick) setPick(side);
    setCombo({ side, n: nextN, k: t });
    const big = nextN % 10 === 0;
    bf.current?.hit(side, big);
    sfxPunch(side, big ? 1.6 : 1);
    const el = arenaRef.current; if (el) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
    if (navigator.vibrate && big) navigator.vibrate(30);
    if (!tracked.current) { tracked.current = true; trackAction('uft_tap', b.theme); }
  };
  const fireBoost = async (x) => {
    setBErr('');
    if (id === 'demo') { setScore(sc => ({ ...sc, [pick]: sc[pick] + x.n })); setFeed(f => [{ k: 'me' + now(), voter: myNick, side: pick, n: x.n, boost: true }, ...f].slice(0, 12)); return; }
    if (bal != null && bal < x.cost) return setWal({ need: x });
    setSending(true);
    try { const j = await payApi('', { action: 'boost', battle_id: b.id, side: pick, n: x.n, voter: myNick, sid }); setBal(j.balance); trackAction('uft_boost', String(x.n)); }
    catch (e) { if (e.status === 402) { setBal(e.data?.balance ?? 0); setWal({ need: x }); } else setBErr(e.message); }
    setSending(false);
  };
  const share = async () => {
    const url = `${window.location.origin}/uft/b/${b.id}`;
    const text = `UFT ao vivo: ${b.a_label || b.a_name} x ${b.b_label || b.b_name} (${b.theme}). Entra e soca o dedo no teu favorito!`;
    try { if (navigator.share) await navigator.share({ title: 'UFT · Ultimate Fight Tattoo', text, url }); else { await navigator.clipboard.writeText(`${text} ${url}`); alert('Link copiado!'); } } catch { /* cancelado */ }
  };
  const toggleMute = () => { const m = !mute; setMute(m); try { localStorage.setItem('uft_mute', m ? '1' : '0'); } catch { /* */ } if (!m) ac(); };
  const comboShow = combo.n >= 3 && now() - combo.k < 900;
  const HudSide = ({ s }) => (
    <div className={`ar-side ${s}`}>
      <span className="ar-nm">{nm(s)}</span>
      <div className="ar-hp">
        <div className="gh" style={{ width: `${ghost.current[s]}%` }} />
        <div className="fl" style={{ width: `${s === 'a' ? pa : 100 - pa}%` }} />
      </div>
      <span className="ar-pts">{score[s].toLocaleString('pt-BR')}</span>
      <span className="ar-rw">{Array.from({ length: ROUNDS }, (_, i) => <i key={i} className={match.roundWinners[i] === s && (ph === 'over' || i + 1 < liveRound) ? 'on' : ''} />)}</span>
    </div>
  );
  return (
    <div className="ar" ref={arenaRef}>
      <div className="ar-hud">
        <div className="ar-por" style={{ '--c': '#ff7a1a', backgroundImage: `url("${b.a_photo || ''}")` }} />
        {HudSide({ s: 'a' })}
        <div className={`ar-timer ${ph === 'fight' && left <= 5 ? 'hot' : ''}`}>{ph === 'fight' ? left : ph === 'countdown' ? <span style={{ fontSize: '.5em' }}>{fmtLeft(left)}</span> : ph === 'over' ? 'KO' : '∞'}{liveRound > 0 && <small className="ar-rnd">ROUND {liveRound}/{ROUNDS}</small>}</div>
        {HudSide({ s: 'b' })}
        <div className="ar-por" style={{ '--c': '#b14bff', backgroundImage: `url("${b.b_photo || ''}")` }} />
      </div>
      <div className="ar-meta">
        <span className="lv">{ph === 'fight' ? <><i /> AO VIVO</> : ph === 'countdown' ? <span style={{ color: '#ffcc0d' }}>VAI COMEÇAR</span> : ph === 'over' ? <span style={{ color: '#9ca3af' }}>ENCERRADA</span> : <span style={{ color: '#9ca3af' }}>AGUARDANDO</span>}</span>
        <span style={{ color: '#ffcc0d' }}>{b.theme}</span>
        <span><Users size={12} style={{ verticalAlign: -2 }} /> {score.voters} na luta</span>
      </div>
      <div className={`ar-stage ${['a', 'b'].map(x => `${fxOn(x, 'lockUntil') ? 'fz-' + x : ''} ${fxOn(x, 'slowUntil') ? 'sl-' + x : ''} ${fxOn(x, 'doubleUntil') ? 'x2-' + x : ''}`).join(' ')}`} ref={stageRef}>
        {['a', 'b'].map(x => (fxOn(x, 'lockUntil') || fxOn(x, 'slowUntil') || fxOn(x, 'doubleUntil')) && (
          <Vfx key={'v' + x + (fxOn(x, 'lockUntil') ? 'l' : fxOn(x, 'slowUntil') ? 's' : 'd')} name={fxOn(x, 'lockUntil') ? VFX.lock : fxOn(x, 'slowUntil') ? VFX.slow : VFX.dobro} loop className={`vfx-side ${x}`} />
        ))}
        {['a', 'b'].map(x => (fxOn(x, 'lockUntil') || fxOn(x, 'slowUntil') || fxOn(x, 'doubleUntil')) && (
          <div key={x} className={`sk-tag ${x}`}>{fxOn(x, 'lockUntil') ? `🧊 CONGELADO ${Math.ceil((eff[x].lockUntil - now()) / 1000)}s` : fxOn(x, 'slowUntil') ? `🐌 CÂMERA LENTA ${Math.ceil((eff[x].slowUntil - now()) / 1000)}s` : `✖️ GOLPES x2 ${Math.ceil((eff[x].doubleUntil - now()) / 1000)}s`}</div>
        ))}
        {skillFx && SKILLS[skillFx.skill] && (
          <div key={skillFx.k} className={`sk-fx ${skillFx.skill} ${skillFx.side}`} style={{ '--sc': SKILLS[skillFx.skill].color }}>
            <Vfx name={VFX[skillFx.skill]} className="sk-vid" />
            <div className="ic"><Ic n={ICON_OF[skillFx.skill]} /></div>
            <div className="nm">{SKILLS[skillFx.skill].name}</div>
            <div className="pl">{skillEffectLabel(skillFx.skill, skillFx.skill_ms)}</div>
            <div className="by">carta de <b>{skillFx.voter || 'Anônimo'}</b> pro {nm(skillFx.side)}</div>
          </div>
        )}
        {divine && <LegendCast key={divine.k} o={divine.o} side={divine.side} onDone={() => setDivine(d => (d && d.k === divine.k ? null : d))} />}
        {roundAnn && <div className="ar-ann" key={roundAnn.k}><div className="big">ROUND {roundAnn.n}</div></div>}
        <Battlefield ref={bf} a={b.a_photo} b={b.b_photo} an={nm('a')} bn={nm('b')} al={b.a_label} bl={b.b_label} winner={winner} lead={ph === 'fight' ? (pa > 50 ? 'a' : pa < 50 ? 'b' : null) : null} onTapSide={tap} />
        {comboShow && <div key={combo.k} className={`ar-combo ${combo.side} bump`}><b>{combo.n}x</b><span>{combo.n >= 30 ? 'INSANO' : combo.n >= 20 ? 'BRUTAL' : combo.n >= 10 ? 'COMBO!' : 'HITS'}</span></div>}
        {major && <MajorReveal key={major.id} o={major} who={myNick} compact onDone={() => setMajor(null)} />}
        {superHit && (
          <div key={superHit.k} className={`ar-super ${superHit.side} l${superHit.lvl}`}>
            <Vfx name={VFX.hit} className="sup-vid" />
            <div className="fx" />
            <div className="tx">
              <div className="ic"><Ic n={superHit.tier.img} /></div>
              <div className="nm">{superHit.tier.name}</div>
              <div className="pl">+{superHit.n} golpes pro {nm(superHit.side)}</div>
              <div className="by">mandado por <b>{superHit.voter}</b></div>
            </div>
          </div>
        )}
        {ph === 'countdown' && <><div className="ar-dim" /><div className="ar-ann"><div><div className="big" key={left}>{left <= 3 ? (left || 'FIGHT') : fmtLeft(left)}</div><div className="sub">{left > 60 ? 'Próxima luta. Volta aqui na hora!' : 'Prepara o dedo. Escolhe teu lado.'}</div></div></div></>}
        {ph === 'fight' && sinceStart < 1.3 && <div className="ar-ann"><div className="big red">FIGHT!</div></div>}
        {ph === 'fight' && left <= 5 && left > 0 && <div className="ar-ann" style={{ alignItems: 'start', paddingTop: '6%' }}><div className="sub" style={{ color: '#ff7a1a', fontWeight: 900 }}>{rs.round < ROUNDS ? `FIM DO ROUND ${rs.round} EM ${left}` : `ÚLTIMOS ${left} SEGUNDOS`}</div></div>}
        {ph === 'over' && <Vfx name={VFX.ko} className="ko-vid" />}
        {ph === 'over' && (
          <div className="ar-win">
            {winner ? <>
              <div className="ar-belt"><Ic n="trofeu" /></div>
              <div className="pic" style={{ backgroundImage: `url("${b[winner + '_photo'] || ''}")` }} />
              <h3>{nm(winner)} VENCEU</h3>
            </> : <h3>EMPATE TÉCNICO</h3>}
            <p>{rounds ? `Rounds ${match.roundWins.a} x ${match.roundWins.b} · ` : ''}{score.a.toLocaleString('pt-BR')} x {score.b.toLocaleString('pt-BR')} golpes · {score.voters} pessoas na luta</p>
            <button className="ar-pack" onClick={() => setPackOpen(true)}><Ic n="cartas" /> {packTaken(b) ? 'Ver a carta que tirei' : 'Abrir meu pacote de cartas'}</button>
            <button className="uft-btn ghost sm" onClick={share} style={{ pointerEvents: 'auto' }}><Share2 size={13} /> Compartilhar resultado</button>
            <button className="uft-btn sm" style={{ pointerEvents: 'auto' }} onClick={() => shareStory({ kicker: b.theme, title: winner ? `${nm(winner)} VENCEU` : 'EMPATE TÉCNICO', sub: `${score.a.toLocaleString('pt-BR')} x ${score.b.toLocaleString('pt-BR')} golpes · ${score.voters} pessoas na luta`, photos: [b.a_photo, b.b_photo], names: [nm('a'), nm('b')], win: winner, foot: winner ? 'QUERO REVANCHE' : 'VEM DESEMPATAR', link: `${window.location.origin}/uft/b/${b.id}` }, `Resultado da luta no UFT: ${window.location.origin}/uft/b/${b.id}`)}>Imagem pros Stories</button>
          </div>
        )}
        {(ph === 'draft' || ph === 'open' || ph === 'ready') && <><div className="ar-dim" /><div className="ar-ann"><div><Swords size={48} color="#ffcc0d" /><div className="sub">{ph === 'open' ? 'Esperando o desafiante aceitar' : 'Na fila do ringue'}</div></div></div></>}
      </div>
      <div className="ar-taps">
        <button className={`ar-tap a ${fxOn('a', 'lockUntil') ? 'frozen' : ''}`} disabled={ph !== 'fight'} onPointerDown={(e) => tap('a', e)}>{fxOn('a', 'lockUntil') ? '🧊' : fxOn('a', 'doubleUntil') ? '✖️2' : '👊'} {nm('a')}</button>
        <button className={`ar-tap b ${fxOn('b', 'lockUntil') ? 'frozen' : ''}`} disabled={ph !== 'fight'} onPointerDown={(e) => tap('b', e)}>{nm('b')} {fxOn('b', 'lockUntil') ? '🧊' : fxOn('b', 'doubleUntil') ? '✖️2' : '👊'}</button>
      </div>
      {bOn && ph === 'fight' && left > 3 && (
        <div className="ar-bwrap">
          <div className="ar-bhead">
            <span className="lb"><Ic n="raio" /> GOLPES ESPECIAIS pro</span>
            {['a', 'b'].map(s2 => <button key={s2} className={`ar-pick ${s2} ${pick === s2 ? 'on' : ''}`} onClick={() => setPick(s2)}>{nm(s2)}</button>)}
            <button className="ar-wal" onClick={() => setWal({ need: null })}><Ic n="tinta" /> {id === 'demo' ? 'Treino' : bal == null ? '...' : brl(bal)}</button>
          </div>
          <div className="ar-bbar">
            {BOOSTS.map(x => <button key={x.n} disabled={sending} className={`ar-bb l${BOOSTS.indexOf(x) + 1}`} onClick={() => fireBoost(x)}><span className="i"><Ic n={x.img} /></span><b>{x.name}</b><small>+{x.n} golpes · {x.price}</small></button>)}
          </div>
          {bErr && <div className="ar-berr">{bErr}</div>}
        </div>
      )}
      {wal && <WalletModal need={wal.need} bal={bal} onBal={setBal} onClose={() => setWal(null)} onReady={(tier) => { setWal(null); if (tier) fireBoost(tier); }} />}
      {ph === 'fight' && <HandBar battle={b} side={pick} voter={myNick} demo={id === 'demo'} round={rs.round} uses={uses} onDemoUse={(u) => setUses(x => [...x, u])} />}
      {packOpen && <PackModal battle={b} demo={id === 'demo' || cOn === false} onClose={() => setPackOpen(false)} />}
      {!compact && (
        <div className="ar-foot">
          <div className="ar-me">
            <span>Teu nome na luta:</span><input value={nick} maxLength={24} placeholder={user?.firstName || 'Anônimo'} onChange={e => setNick(e.target.value)} />
            <button className="uft-btn ghost sm" onClick={share}><Share2 size={13} /> Chamar a galera</button>
            <button className="uft-btn ghost sm" onClick={toggleMute}>{mute ? <><VolumeX size={14} /> Som off</> : <><Volume2 size={14} /> Som on</>}</button>
            {err && <span style={{ color: '#ffc08a' }}>{err}</span>}
          </div>
          <div className="ar-feed">
            {feed.length === 0 && <span className="uft-muted">Quem bater aparece aqui ao vivo.</span>}
                {feed.map(f => <div key={f.k} className={`${f.side === 'a' ? 'ta' : 'tb'} ${f.boost ? 'bst' : ''}`}>{f.boost && `${tierOf(f.n).icon} `}<b>{f.voter}</b> {f.boost ? `soltou ${tierOf(f.n).name} (+${f.n})` : `mandou ${f.n} golpes`} pro {first(b[f.side + '_name'])}</div>)}
          </div>
        </div>
      )}
    </div>
  );
}

// ============ CARTEIRA DE TINTA (recarga por PIX no Asaas) ============
function WalletModal({ need, bal, onBal, onClose, onReady }) {
  const [pix, setPix] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState(false);
  const ready = useRef(onReady); ready.current = onReady;
  useEffect(() => {
    if (!pix?.id || done) return;
    const t = setInterval(async () => {
      try {
        const j = await payApi(`?wallet=${walletToken()}&topup=${pix.id}`);
        if (j.status === 'credited') { onBal(j.balance); setDone(true); }
      } catch { /* tenta de novo */ }
    }, 3000);
    return () => clearInterval(t);
  }, [pix, done, onBal]);
  useEffect(() => { if (done) { const t = setTimeout(() => ready.current(need), 1500); return () => clearTimeout(t); } }, [done, need]);
  const buy = async (pk) => {
    setBusy(true); setErr('');
    try { const j = await payApi('', { action: 'topup', pack: pk.id }); setPix({ ...j, pk }); trackAction('uft_recarga', pk.id); }
    catch (e) { setErr(e.message); }
    setBusy(false);
  };
  return (
    <div className="bm-bg" onClick={onClose}>
      <div className="bm" onClick={e => e.stopPropagation()}>
        <button className="bm-x" onClick={onClose}><X size={18} /></button>
        <div className="bm-ic"><Ic n="tinta" /></div>
        <h3>CARTEIRA DE TINTA</h3>
        <p style={{ margin: '0 0 .3rem', fontSize: '1.05rem' }}>Saldo: <b style={{ color: '#ffcc0d' }}>{bal == null ? '...' : brl(bal)}</b></p>
        {need && !done && <p className="uft-muted" style={{ margin: '0 0 1rem' }}>Pro <b>{need.name}</b> ({need.price}) falta Tinta. Recarrega uma vez e solta vários golpes sem PIX novo.</p>}
        {done ? <div className="bm-ok">💥 TINTA NA CONTA!{need ? ' Soltando teu golpe...' : ''}</div>
          : pix ? (
            <div style={{ display: 'grid', gap: '.7rem', justifyItems: 'center' }}>
              <b>PIX de {pix.pk.value} · {brl(pix.pk.credits)} em Tinta</b>
              {pix.qr64 && <img src={`data:image/png;base64,${pix.qr64}`} alt="QR Code PIX" style={{ width: 210, height: 210, background: '#fff', borderRadius: 10, padding: 6 }} />}
              <input className="uft-in" readOnly value={pix.qr || ''} onFocus={e => e.target.select()} />
              <button className="uft-btn" onClick={() => navigator.clipboard?.writeText(pix.qr || '')}>Copiar PIX copia e cola</button>
              <span className="uft-muted" style={{ fontSize: '.82rem' }}>Esperando o pagamento... a Tinta cai sozinha assim que o PIX for confirmado.</span>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: '.6rem' }}>
              {PACKS.map(pk => (
                <button key={pk.id} className="bm-pack" disabled={busy} onClick={() => buy(pk)}>
                  <span><b>{pk.value}</b>{pk.tag && <em>{pk.tag}</em>}</span>
                  <span>vira <b style={{ color: '#ffcc0d' }}>{brl(pk.credits)}</b> em Tinta</span>
                </button>
              ))}
              {busy && <span className="uft-muted">Gerando PIX...</span>}
              {err && <span style={{ color: '#ffc08a' }}>{err}</span>}
              <span className="uft-muted" style={{ fontSize: '.75rem', lineHeight: 1.45 }}>A Tinta fica guardada neste aparelho e serve pra soltar golpes especiais em qualquer luta. É apoio ao lutador, não aposta: não tem prêmio em dinheiro e não é reembolsável.</span>
            </div>
          )}
      </div>
    </div>
  );
}

// ============ SAQUE POR PIX ============
// Só a Tinta que veio de venda de carta ou prêmio vira PIX. Tinta comprada fica no jogo.
async function payoutApi(q, body, adminKey) {
  const headers = { 'Content-Type': 'application/json', ...(adminKey ? { 'x-uft-admin': adminKey } : {}) };
  const r = await fetch('/api/uft-payout' + (q || ''), body ? { method: 'POST', headers, body: JSON.stringify({ wallet: walletToken(), ...body }) } : { headers });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || 'Não deu certo.'); e.status = r.status; throw e; }
  return j;
}
const PIX_TYPES = [['CPF', 'CPF'], ['EMAIL', 'E-mail'], ['PHONE', 'Celular'], ['EVP', 'Chave aleatória'], ['CNPJ', 'CNPJ']];
const PAYOUT_ST = { requested: ['Esperando aprovação', '#ffcc0d'], sending: ['Enviando PIX', '#7fd1ff'], sent: ['PIX enviado', '#7fd1ff'], paid: ['Pago', '#5be38a'], rejected: ['Recusado (Tinta voltou)', '#ff8a7a'], failed: ['Falhou (Tinta voltou)', '#ff8a7a'] };
const toCents = (v) => Math.round(Number(String(v || '').replace(/[^\d,.]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')) * 100) || 0;

function PayoutModal({ onClose, onBal }) {
  const [info, setInfo] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [ok, setOk] = useState(false);
  const [f, setF] = useState({ pix_type: 'CPF', pix_key: '', holder: '', doc: '', valor: '' });
  const load = useCallback(() => payoutApi(`?wallet=${walletToken()}`).then(setInfo).catch(e => setErr(e.message)), []);
  useEffect(() => { load(); }, [load]);
  const set = (k) => (e) => setF(s => ({ ...s, [k]: e.target.value }));
  const open = (info?.payouts || []).find(p => ['requested', 'sending', 'sent'].includes(p.status));
  const send = async () => {
    setErr(''); const amount = toCents(f.valor);
    if (!amount) return setErr('Coloca o valor do saque.');
    setBusy(true);
    try {
      const j = await payoutApi('', { action: 'request', amount, pix_type: f.pix_type, pix_key: f.pix_key, holder: f.holder, doc: f.doc || (f.pix_type === 'CPF' || f.pix_type === 'CNPJ' ? f.pix_key : '') });
      onBal?.(j.balance); setOk(true); trackAction('uft_saque', String(amount)); load();
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  const min = info?.min || 2000;
  return (
    <div className="bm-bg" onClick={onClose}>
      <div className="bm po" onClick={e => e.stopPropagation()}>
        <button className="bm-x" onClick={onClose}><X size={18} /></button>
        <div className="bm-ic"><Ic n="moedas" /></div>
        <h3>SACAR POR PIX</h3>
        {!info && !err && <p className="uft-muted">Carregando...</p>}
        {info && <>
          <div className="po-sum">
            <div><small>Pode sacar</small><b>{brl(info.payable)}</b></div>
            <div><small>Saldo total</small><span>{brl(info.balance)}</span></div>
          </div>
          <p className="uft-muted po-note">Só vira PIX a Tinta que tu ganhou vendendo carta no mercado ou em prêmio. Tinta comprada na recarga fica no jogo. Mínimo {brl(min)}. Cada saque passa por aprovação e cai em até 2 dias úteis.</p>
          {ok ? <div className="bm-ok">Pedido enviado! Tu vê o andamento aqui embaixo.</div>
            : open ? <p className="po-wait">Tu já tem um saque de <b>{brl(open.amount)}</b> em andamento.</p>
            : info.payable < min ? <p className="po-wait">Ainda não dá pra sacar: falta {brl(min - info.payable)} pra chegar no mínimo.</p>
            : (
              <div className="po-form">
                <label>Tipo da chave PIX
                  <select className="uft-in" value={f.pix_type} onChange={set('pix_type')}>{PIX_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                </label>
                <label>Chave PIX<input className="uft-in" value={f.pix_key} onChange={set('pix_key')} placeholder={f.pix_type === 'EMAIL' ? 'voce@email.com' : f.pix_type === 'PHONE' ? '(11) 99999-9999' : ''} /></label>
                <label>Nome completo do titular<input className="uft-in" value={f.holder} onChange={set('holder')} autoComplete="name" /></label>
                {f.pix_type !== 'CPF' && f.pix_type !== 'CNPJ' && <label>CPF ou CNPJ do titular<input className="uft-in" value={f.doc} onChange={set('doc')} inputMode="numeric" /></label>}
                <label>Valor (R$)
                  <div className="po-val"><input className="uft-in" value={f.valor} onChange={set('valor')} inputMode="decimal" placeholder={(min / 100).toFixed(2).replace('.', ',')} />
                    <button type="button" className="uft-btn ghost sm" onClick={() => setF(s => ({ ...s, valor: (info.payable / 100).toFixed(2).replace('.', ',') }))}>Tudo</button></div>
                </label>
                <button className="uft-btn" disabled={busy} onClick={send}>{busy ? 'Enviando...' : 'Pedir saque'}</button>
              </div>
            )}
          {err && <p style={{ color: '#ffc08a', margin: '.6rem 0 0' }}>{err}</p>}
          {info.payouts?.length > 0 && (
            <div className="po-hist">
              <small>Teus saques</small>
              {info.payouts.map(p => { const [l, c] = PAYOUT_ST[p.status] || [p.status, '#fff']; return (
                <div key={p.id}><span>{new Date(p.created_at).toLocaleDateString('pt-BR')} · {p.pix_key}</span><b>{brl(p.amount)}</b><em style={{ color: c }}>{l}</em></div>
              ); })}
            </div>
          )}
        </>}
        {err && !info && <p style={{ color: '#ffc08a' }}>{err}</p>}
      </div>
    </div>
  );
}

// Painel do admin: aprova (manda o PIX pelo Asaas), recusa (a Tinta volta) e lança prêmio
function AdminPayouts() {
  const [key, setKey] = useState(() => { try { return localStorage.getItem('uft_admin_key') || ''; } catch { return ''; } });
  const [draft, setDraft] = useState('');
  const [data, setData] = useState(null);
  const [st, setSt] = useState('open');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(0);
  const [prize, setPrize] = useState({ entry_id: '', valor: '' });
  const load = useCallback(() => {
    if (!key) return;
    payoutApi(`?admin=1&status=${st}`, null, key).then(setData).catch(e => { setMsg(e.message); if (e.status === 401) { setKey(''); try { localStorage.removeItem('uft_admin_key'); } catch { /* ok */ } } });
  }, [key, st]);
  useEffect(() => { load(); }, [load]);
  const act = async (id, action, extra) => {
    if (action === 'approve' && !window.confirm('Mandar esse PIX agora pelo Asaas? O dinheiro sai da conta na hora.')) return;
    let note;
    if (action === 'reject') { note = window.prompt('Motivo da recusa (o jogador vê):', 'Dados do PIX não conferem'); if (note == null) return; }
    setBusy(id || 1); setMsg('');
    try { const j = await payoutApi('', { admin: 1, action, id, note, ...extra }, key); setMsg(action === 'prize' ? `Prêmio lançado pra ${j.nick || 'o inscrito'}.` : `Feito: ${PAYOUT_ST[j.status]?.[0] || 'ok'}`); load(); }
    catch (e) { setMsg(e.message); }
    setBusy(0);
  };
  if (!key) return (
    <div className="uft-card po-admin">
      <b>Saques (admin)</b>
      <p className="uft-muted" style={{ margin: '.3rem 0 .6rem', fontSize: '.85rem' }}>Cola a chave UFT_ADMIN_KEY que tu colocou na Vercel. Ela fica só neste navegador.</p>
      <div className="po-val"><input className="uft-in" type="password" value={draft} onChange={e => setDraft(e.target.value)} placeholder="Chave de admin" />
        <button className="uft-btn sm" onClick={() => { try { localStorage.setItem('uft_admin_key', draft.trim()); } catch { /* ok */ } setKey(draft.trim()); }}>Entrar</button></div>
      {msg && <p style={{ color: '#ffc08a' }}>{msg}</p>}
    </div>
  );
  const rows = data?.payouts || [];
  return (
    <div className="uft-card po-admin">
      <div className="po-ahead">
        <b>Saques (admin)</b>
        <select className="uft-in" value={st} onChange={e => setSt(e.target.value)} style={{ width: 'auto' }}>
          <option value="open">Abertos</option><option value="paid">Pagos</option><option value="rejected">Recusados</option><option value="failed">Falhos</option><option value="all">Todos</option>
        </select>
        <button className="uft-btn ghost sm" onClick={load}>Atualizar</button>
      </div>
      {data && !data.asaas && <p style={{ color: '#ffc08a' }}>A chave do Asaas não está na Vercel: aprovar não vai funcionar.</p>}
      {!data ? <p className="uft-muted">Carregando...</p> : rows.length === 0 ? <p className="uft-muted">Nenhum saque aqui.</p> : (
        <div className="po-list">
          {rows.map(p => { const [l, c] = PAYOUT_ST[p.status] || [p.status, '#fff']; return (
            <div key={p.id} className="po-row">
              <div><b>{brl(p.amount)}</b> <em style={{ color: c }}>{l}</em><br />
                <span>{p.holder} · doc {p.doc} · {p.pix_type} {p.pix_key}</span><br />
                <small>#{p.id} · {new Date(p.created_at).toLocaleString('pt-BR')}{p.note ? ` · ${p.note}` : ''}</small></div>
              <div className="po-btns">
                {p.status === 'requested' && <><button className="uft-btn sm" disabled={!!busy} onClick={() => act(p.id, 'approve')}>Pagar PIX</button>
                  <button className="uft-btn ghost sm" disabled={!!busy} onClick={() => act(p.id, 'reject')}>Recusar</button></>}
                {p.status === 'sent' && <button className="uft-btn ghost sm" disabled={!!busy} onClick={() => act(p.id, 'check')}>Conferir no Asaas</button>}
              </div>
            </div>
          ); })}
        </div>
      )}
      <div className="po-prize">
        <b>Lançar prêmio (vira saldo sacável)</b>
        <div className="po-val">
          <select className="uft-in" value={prize.entry_id} onChange={e => setPrize(s => ({ ...s, entry_id: e.target.value }))}>
            <option value="">Escolhe o inscrito...</option>
            {(data?.entries || []).map(e => <option key={e.id} value={e.id}>{e.nick || 'sem nick'}{e.ig ? ` (@${e.ig})` : ''} · {e.season_id}</option>)}
          </select>
          <input className="uft-in" value={prize.valor} onChange={e => setPrize(s => ({ ...s, valor: e.target.value }))} placeholder="R$" inputMode="decimal" style={{ maxWidth: 110 }} />
          <button className="uft-btn sm" disabled={!!busy || !prize.entry_id || !toCents(prize.valor)} onClick={() => {
            const cents = toCents(prize.valor);
            if (window.confirm(`Lançar ${brl(cents)} de prêmio sacável? Não dá pra desfazer pelo site.`)) act(0, 'prize', { entry_id: Number(prize.entry_id), cents });
          }}>Lançar</button>
        </div>
      </div>
      {msg && <p style={{ color: '#ffcc0d', margin: '.6rem 0 0' }}>{msg}</p>}
    </div>
  );
}

// ============ CARDS DOS TATUADORES ============
const RAR_ORDER = ['ultra', 'lendaria', 'epica', 'rara', 'comum'];
let cardsPing = null;
const cardsOn = () => (cardsPing ||= fetch('/api/uft-cards?ping=1').then(r => r.ok ? r.json() : { on: false }).then(j => !!j.on).catch(() => false));
async function cardsApi(q, body) {
  const r = await fetch('/api/uft-cards' + (q || ''), body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ wallet: walletToken(), ...body }) } : undefined);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || 'Não deu certo.'); e.status = r.status; throw e; }
  return j;
}
const todayBR = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const markTapped = (id) => { try { localStorage.setItem('uft_t_' + id, '1'); } catch { /* */ } };
const didTap = (id) => { try { return localStorage.getItem('uft_t_' + id) === '1'; } catch { return false; } };
// cartas do modo treino ficam salvas neste aparelho
const DEMO_KEY = 'uft_demo_cards';
const demoCards = () => { try { return JSON.parse(localStorage.getItem(DEMO_KEY) || '[]'); } catch { return []; } };
const saveDemo = (cs) => { try { localStorage.setItem(DEMO_KEY, JSON.stringify([...cs.map(c => ({ ...c, demo: true, created_at: new Date().toISOString() })), ...demoCards()].slice(0, 300))); } catch { /* sem espaço */ } };
// mão do modo treino: mostra as habilidades especiais logo de cara
// ---- ANIMAÇÕES DE EFEITO (vídeos gerados com fundo preto, misturados em "screen" por cima da luta) ----
const VFX = { tempo: 'tempo', lock: 'gelo', slow: 'lenta', dobro: 'x2', hit: 'impacto', divina: 'divina', ko: 'ko' };
// spritesheet webp com alfa (8 colunas, 256px, 12fps) — sem fundo preto nem borda quadrada, funciona em qualquer navegador
const VFX_N = { impacto: 28 };
const VFX_IMG = {};
const vfxImg = (n) => { if (!VFX_IMG[n]) { const im = new Image(); im.decoding = 'async'; im.src = `/assets/vfx/${n}.webp`; VFX_IMG[n] = im; } return VFX_IMG[n]; };
const ICN_IMG = {};
const icn = (n) => { if (!ICN_IMG[n]) { const im = new Image(); im.src = `/assets/icons/${n}.webp`; ICN_IMG[n] = im; } return ICN_IMG[n]; };
const drawIcn = (ctx, n, x, y, sz) => { const im = icn(n); if (im.complete && im.naturalWidth) ctx.drawImage(im, x - sz / 2, y - sz / 2, sz, sz); };
export const preloadVfx = () => Object.values(VFX).forEach(vfxImg);
function Vfx({ name, className = '', loop = false, style }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!name) return;
    const cv = ref.current; const ctx = cv?.getContext('2d'); if (!ctx) return;
    const im = vfxImg(name); const N = VFX_N[name] || 48; const S = 256; let raf = 0; let t0 = 0;
    const draw = (t) => {
      if (!im.complete || !im.naturalWidth) { raf = requestAnimationFrame(draw); return; }
      if (!t0) t0 = t;
      let f = Math.floor((t - t0) / (1000 / 12));
      if (f >= N) { if (!loop) { ctx.clearRect(0, 0, S, S); return; } f %= N; }
      ctx.clearRect(0, 0, S, S);
      ctx.drawImage(im, (f % 8) * S, Math.floor(f / 8) * S, S, S, 0, 0, S, S);
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [name, loop]);
  if (!name) return null;
  return <canvas ref={ref} width={256} height={256} className={`vfx ${className}`} style={style} aria-hidden="true" />;
}

// ---- COMBO DA CARTA DIVINA: a carta entra girando, avança no rival e solta 3 golpes ----
const LC_HITS = [1500, 1950, 2550];
function LegendCast({ o, side, onDone }) {
  const [hit, setHit] = useState(0);
  const target = side === 'b' ? 'a' : 'b';
  const big = o.rarity === 'ultra' || !!DECK[o.card_key]?.major;
  useEffect(() => {
    const ts = LC_HITS.map((ms, i) => setTimeout(() => { setHit(i + 1); sfxPunch(target, i === 2 ? 1.4 : 1); if (i === 2) sfxBoom(big ? 3 : 2); }, ms));
    ts.push(setTimeout(() => onDone?.(), 4300));
    return () => ts.forEach(clearTimeout);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const d = DECK[o.card_key] || {};
  const name = d.name || d.nick || rarityLabelOf(o.card_key, o.rarity);
  return (
    <div className={`lc to-${target} r-${o.rarity} ${hit ? 'h' + hit : ''}`} aria-hidden="true">
      <Vfx name={VFX.divina} className="lc-aura" />
      <div className="lc-fly"><div className="lc-card"><TarotCard o={o} /></div></div>
      <div className="lc-name"><small>{rarityLabelOf(o.card_key, o.rarity)}</small>{name}</div>
      {hit >= 1 && <div className="lc-hit k1"><Vfx name={VFX.hit} /><i className="lc-slash" /></div>}
      {hit >= 2 && <div className="lc-hit k2"><Vfx name={VFX.hit} /><i className="lc-slash" /></div>}
      {hit >= 3 && <div className="lc-hit k3"><Vfx name={big ? VFX.ko : VFX.dobro} /><i className="lc-slash" /><i className="lc-slash b" /></div>}
      {hit >= 1 && <div key={hit} className="lc-combo">COMBO <b>x{hit}</b>{hit === 3 && <em>FINALIZAÇÃO!</em>}</div>}
    </div>
  );
}

// ---- MODO TESTE (só o e-mail admin): todas as cartas na mão e no álbum, sem limite de 1 por round ----
const TEST_KEY = 'uft_testall';
function useTestAll() {
  const { user } = useUser();
  const email = user?.primaryEmailAddress?.emailAddress;
  let devAdmin = false;
  if (import.meta.env.DEV) { try { devAdmin = localStorage.getItem('uft_testdev') === '1'; } catch { /* sem storage */ } }
  const admin = (!!email && ADMIN_EMAILS.includes(email)) || devAdmin;
  const [pref, setPref] = useState(() => { try { return localStorage.getItem(TEST_KEY) !== '0'; } catch { return true; } });
  const toggle = () => setPref(v => { const n = !v; try { localStorage.setItem(TEST_KEY, n ? '1' : '0'); } catch { /* sem storage */ } return n; });
  return { admin, on: admin && pref, toggle };
}
const allTestCards = (legendTier = 'ultra') => Object.keys(DECK).map(k => {
  const d = DECK[k]; const r = d.legend ? legendTier : d.rarity;
  return { id: 'tst-' + k + '-' + r, card_key: k, rarity: r, power: d.power, serial: 1, xp: 0, test: true };
});
const TEST_FILTERS = [['skill', 'Com habilidade'], ['major', 'Arcanos Maiores'], ['legend', 'Lendas'], ['suit', 'Naipes'], ['exp', 'Expansão'], ['all', 'Todas']];
const testFilter = (f) => (c) => {
  const d = DECK[c.card_key] || {};
  return f === 'all' ? true : f === 'skill' ? !!skillOfCard(c) : f === 'major' ? !!d.major : f === 'legend' ? !!d.legend : f === 'suit' ? !!d.suit : f === 'exp' ? !!d.exp : true;
};

const demoHand = () => ['ultra', 'lendaria', 'epica', 'rara', 'comum', 'comum'].map((r, i) => {
  const keys = poolOf(r); const k = keys[Math.floor(Math.random() * keys.length)];
  return { id: 'h' + i, card_key: k, rarity: r, power: DECK[k].power, serial: 1 + i, xp: [520, 180, 90, 0, 0, 0][i] };
});
const fakeCards = () => {
  const W = [['comum', 640], ['rara', 240], ['epica', 85], ['lendaria', 30], ['ultra', 5]];
  const pick = () => { let x = Math.random() * 1000; for (const [r, w] of W) { if (x < w) return r; x -= w; } return 'comum'; };
  return [0].map((i) => {
    const r = pick();
    const keys = poolOf(r); const k = keys[Math.floor(Math.random() * keys.length)];
    return { id: 'demo' + i + Math.random().toString(36).slice(2, 6), card_key: k, rarity: r, power: DECK[k].power, serial: 1 + Math.floor(Math.random() * 40) };
  });
};

// Abertura do pacote no fim da luta
// pacote já aberto nessa luta: guarda as cartas pra não abrir de novo (o servidor também trava)
const packKeyOf = (b) => (b ? `uft_pkc_${b.id}_${b.starts_at || ''}` : '');
const packTaken = (b) => { try { return JSON.parse(localStorage.getItem(packKeyOf(b)) || 'null'); } catch { return null; } };
const packStore = (b, cs) => { try { localStorage.setItem(packKeyOf(b), JSON.stringify(cs)); } catch { /* sem storage */ } };
function PackModal({ battle, demo, onClose }) {
  const prev = packTaken(battle);
  const [st, setSt] = useState(prev?.length ? 'reveal' : 'idle');
  const [cards, setCards] = useState(prev || []);
  const [shown, setShown] = useState(prev?.length || 0);
  const [err, setErr] = useState('');
  const [local, setLocal] = useState(false);
  const open = async (useLocal) => {
    if (st === 'tear' || st === 'reveal' || packTaken(battle)) return;
    setSt('tear'); setErr(''); ac(); sfxPunch('a', 1.4);
    try {
      const j = (demo || useLocal) ? { cards: (() => { const cs = fakeCards(); saveDemo(cs); return cs; })() } : await cardsApi('', { action: 'open', battle_id: battle.id, sid, ref: myRef() });
      const sorted = [...(j.cards || [])].sort((x, y) => RAR_ORDER.indexOf(y.rarity) - RAR_ORDER.indexOf(x.rarity));
      if (!sorted.length) throw new Error('O pacote veio vazio. Tenta de novo.');
      packStore(battle, sorted);
      setTimeout(() => { setCards(sorted); setShown(0); setSt('reveal'); trackAction('uft_pacote', battle.theme); }, 900);
    } catch (e) { setErr(e.message || 'Não deu certo agora.'); setLocal(useLocal); setSt('error'); }
  };
  const [reveal, setReveal] = useState(null);
  const flip = (i) => {
    if (i !== shown) return;
    const o = cards[i]; setShown(i + 1);
    if (isEpicDraw(o)) { sfxBoom(o.rarity === 'ultra' ? 3 : 2); setTimeout(sfxBell, 1500); setTimeout(() => setReveal(o), 350); } else sfxPunch('b', .8);
  };
  // vira sozinho as cartas normais; Arcano Maior espera o toque por causa da revelação
  useEffect(() => {
    if (st !== 'reveal' || shown >= cards.length) return;
    if (isEpicDraw(cards[shown])) return;
    const t = setTimeout(() => flip(shown), 650);
    return () => clearTimeout(t);
  }, [st, shown, cards]);
  const best = cards.slice(0, shown).find(c => c.rarity === 'ultra' || c.rarity === 'lendaria');
  return (
    <div className="pk-bg" onClick={st === 'reveal' && shown >= cards.length ? onClose : undefined}>
      {best && <div className={`pk-burst r-${best.rarity}`} key={best.id} />}
      <div className="pk" onClick={e => e.stopPropagation()}>
        <button className="bm-x" onClick={onClose}><X size={20} /></button>
        {(st === 'idle' || st === 'tear') && (
          <>
            <h3 className="pk-h">Pacote da luta</h3>
            <p className="uft-muted" style={{ margin: '0 0 1.2rem' }}>1 carta de tarô (+1 bônus se tu apoiou quem venceu) · quanto mais tu bate, mais chance de Lendária ou Ultra</p>
            <button className={`pk-pack ${st === 'tear' ? 'tear' : ''}`} onClick={() => open(false)}>
              <span className="pk-top" /><span className="pk-body"><b>UFT</b><small>ARCANOS DA TINTA</small><em>{battle.theme}</em></span>
            </button>
            <p style={{ marginTop: '1.2rem', fontWeight: 900, letterSpacing: '.2em', fontSize: '.8rem', color: '#ffcc0d' }}>{st === 'tear' ? 'RASGANDO...' : 'TOCA PRA ABRIR'}</p>
          </>
        )}
        {st === 'reveal' && (
          <>
            <h3 className="pk-h">{shown >= cards.length ? (best ? `${rarityLabelOf(best).toUpperCase()}!` : 'Tua carta') : 'Vira a carta'}</h3>
            {reveal && <MajorReveal o={reveal} onDone={() => setReveal(null)} />}
            <div className="pk-row">
              {cards.map((c, i) => (
                <div key={c.id} className={`pk-slot r-${c.rarity} ${i < shown ? 'on' : ''} ${i === shown ? 'next' : ''}`} onClick={() => flip(i)} style={{ animationDelay: `${i * .12}s` }}>
                  <div className="pk-flip">
                    <div className="pk-back"><CardBack /></div>
                    <div className="pk-front"><TarotCard o={c} /></div>
                  </div>
                </div>
              ))}
            </div>
            {shown >= cards.length && (
              <div style={{ display: 'flex', gap: '.7rem', justifyContent: 'center', flexWrap: 'wrap', marginTop: '1.2rem' }}>
                <Link className="btn3" to="/uft/album" onClick={onClose}>Ver meu álbum</Link>
                <Link className="btn3 ghost" to="/uft/market" onClick={onClose}><Ic n="moedas" /> Vender no mercado</Link>
                <button className="btn3 ghost" onClick={onClose}>Fechar</button>
              </div>
            )}
          </>
        )}
        {st === 'error' && (
          <div style={{ padding: '2rem 0' }}>
            <h3 className="pk-h">Ops</h3>
            <p>{err}</p>
            <div style={{ display: 'flex', gap: '.7rem', justifyContent: 'center', flexWrap: 'wrap' }}>
              <button className="btn3" onClick={() => open(local)}>Tentar de novo</button>
              {!local && !demo && <button className="btn3 ghost" onClick={() => open(true)}>Abrir pacote do treino</button>}
              <button className="btn3 ghost" onClick={onClose}>Fechar</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// Cartas na mão durante a luta: 1 carta por round, cada uso dá XP e a carta sobe de nível
function HandBar({ battle, side, voter, demo, round, uses, onDemoUse }) {
  const [cards, setCards] = useState(null);
  const [busy, setBusy] = useState(null);
  const [msg, setMsg] = useState('');
  const [on, setOn] = useState(demo);
  const tst = useTestAll();
  const test = demo && tst.on;
  const [flt, setFlt] = useState('skill');
  const [ltier, setLtier] = useState('ultra');
  useEffect(() => { if (!demo) cardsOn().then(setOn); }, [demo]);
  useEffect(() => {
    if (!on) return;
    if (test) { setCards(allTestCards(ltier)); return; }
    if (demo) { setCards(demoHand()); return; }
    cardsApi(`?wallet=${walletToken()}`).then(j => setCards((j.cards || []).filter(canUse))).catch(() => setCards([]));
  }, [on, demo, test, ltier, battle?.id]);
  if (!on || !cards) return null;
  const mineUses = (uses || []).filter(u => u.sid === sid);
  const usedNow = !test && mineUses.some(u => u.round === round);
  const usedIds = new Set(test ? [] : mineUses.map(u => u.owned_id).filter(Boolean));
  const sorted = [...cards].sort((x, y) => (RAR_ORDER.indexOf(x.rarity) - RAR_ORDER.indexOf(y.rarity)) || ((y.xp || 0) - (x.xp || 0)));
  const hand = test ? sorted.filter(testFilter(flt)) : sorted.filter(c => stOf(c) === 'hand' || usedIds.has(c.id)).slice(0, 10);
  const use = async (c) => {
    if (usedNow) { setMsg(`Tu já jogou tua carta do round ${round}. Espera o próximo!`); return; }
    setBusy(c.id); setMsg('');
    try {
      const sk = skillOfCard(c);
      if (demo) {
        const lvl = cardLevel(c);
        const ms = sk ? (sk === 'tempo' ? 10000 : skillDurationFor(sk, c.rarity, lvl) * 1000) : 0;
        onDemoUse?.({ id: 'me' + now(), side, round, skill: sk, skill_ms: ms, created_at: new Date().toISOString(), sid, voter, power: c.power, owned_id: c.id });
        window.dispatchEvent(new CustomEvent('uft-demo-card', { detail: { n: c.power, side, card: c.card_key } }));
      } else {
        await cardsApi('', { action: 'use', owned_id: c.id, battle_id: battle.id, side, voter, sid });
      }
      if (!test) setCards(cs => cs.map(x => x.id === c.id ? { ...x, state: 'used' } : x));
      if (DECK[c.card_key]?.major) window.dispatchEvent(new CustomEvent('uft-major', { detail: c }));
      else if (DECK[c.card_key]?.legend || c.rarity === 'ultra' || c.rarity === 'lendaria') window.dispatchEvent(new CustomEvent('uft-divine', { detail: { card: c, side } }));
      trackAction('uft_card_use', c.rarity);
    } catch (e) { setMsg(e.message); }
    setBusy(null);
  };
  return (
    <div className="hand">
      <div className="hand-h">
        <span>🔮 TEUS ARCANOS · ROUND {round}/{ROUNDS}</span>
        <small>{usedNow ? `✔ carta do round ${round} jogada · a próxima libera no round ${Math.min(ROUNDS, round + 1)}` : '1 carta por round · cada carta vale 1 uso e depois fica no álbum como obtida'}</small>
        <Link to="/uft/album">álbum</Link>
      </div>
      {test && (
        <div className="tst-bar">
          <b>🧪 MODO TESTE</b>
          {TEST_FILTERS.map(([k, l]) => <button key={k} className={flt === k ? 'on' : ''} onClick={() => setFlt(k)}>{l} <span>{cards.filter(testFilter(k)).length}</span></button>)}
          <label>Lendas como <select value={ltier} onChange={e => setLtier(e.target.value)}>{['rara', 'epica', 'lendaria', 'ultra'].map(t => <option key={t} value={t}>{rarityLabelOf('l-x', t)}</option>)}</select></label>
          <small>sem limite de carta por round · só tu vê isso</small>
        </div>
      )}
      {hand.length === 0 ? <p className="uft-muted" style={{ margin: 0, fontSize: '.85rem' }}>Tu ainda não tem cartas. Bate nessa luta e abre o pacote no final!</p> : (
        <div className={`hand-row ${usedNow ? 'locked' : ''}`}>
          {hand.map((c, i) => {
            const gone = !test && (usedIds.has(c.id) || stOf(c) === 'used');
            return (
              <div key={c.id} className={`hand-c r-${c.rarity} ${busy === c.id ? 'go' : ''} ${gone ? 'used' : ''}`} style={{ '--i': i }}>
                <TarotCard o={c} small onClick={() => !busy && !gone && use(c)} />
                <div className="hand-st">{gone ? 'USADA · NO ÁLBUM' : test ? 'TESTE' : '1 USO'}</div>
              </div>
            );
          })}
        </div>
      )}
      {msg && <div className="ar-berr">{msg}</div>}
    </div>
  );
}

// ============ ESTADO DA CARTA ============
// hand = na mão (usa 1 vez numa luta ou guarda) · kept = guardada (vende e troca) · used = usada (fica no álbum como obtida)
const stOf = (c) => (c?.test ? 'hand' : c?.state || 'hand');
const ST_LABEL = { hand: 'Na mão', kept: 'Na coleção', used: 'Obtida · usada' };
const canUse = (c) => stOf(c) === 'hand' && !c.market_listing_id && !c.trade_id;
const canTrade = (c) => !c.test && stOf(c) !== 'used' && !c.market_listing_id && !c.trade_id;

// ============ IMAGEM PROS STORIES (1080x1920) ============
const storyImg = (src) => new Promise((ok) => { if (!src) return ok(null); const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });
function wrapText(ctx, text, x, y, maxW, lh) {
  const words = String(text).split(' '); let line = ''; const lines = [];
  for (const w of words) { const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
  if (line) lines.push(line);
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * lh));
  return lines.length * lh;
}
async function makeStory({ kicker, title, sub, photos = [], names = [], win = null, icon = 'trofeu', foot, link }) {
  try { await document.fonts?.load('120px Anton'); } catch { /* segue */ }
  const W = 1080, H = 1920, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#1a0f05'); g.addColorStop(.45, '#0a0806'); g.addColorStop(1, '#000');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const rg = ctx.createRadialGradient(W / 2, 760, 50, W / 2, 760, 900); rg.addColorStop(0, 'rgba(255,170,40,.35)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 90; i++) { ctx.fillStyle = `rgba(255,${120 + (i * 37) % 100},30,${.15 + ((i * 13) % 50) / 100})`; ctx.beginPath(); ctx.arc((i * 263) % W, (i * 547) % H, 1 + (i % 4), 0, 7); ctx.fill(); }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffcc0d'; ctx.font = '900 44px Anton, Impact, sans-serif'; ctx.letterSpacing = '8px';
  ctx.fillText('ULTIMATE FIGHT TATTOO', W / 2, 150);
  ctx.letterSpacing = '0px';
  if (kicker) { ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.font = '700 38px system-ui, sans-serif'; ctx.fillText(kicker.toUpperCase(), W / 2, 215); }
  const [pa, pb] = await Promise.all(photos.map(storyImg));
  if (photos.length === 2) {
    const box = (im, x, on, nm) => {
      ctx.save(); ctx.translate(x, 470); ctx.rotate(x < W / 2 ? -.05 : .05);
      ctx.fillStyle = on ? '#ffcc0d' : '#3a2a14'; ctx.fillRect(-215, -10, 430, 560);
      ctx.fillStyle = '#111'; ctx.fillRect(-200, 5, 400, 530);
      if (im) { const s = Math.max(400 / im.width, 530 / im.height); ctx.save(); ctx.beginPath(); ctx.rect(-200, 5, 400, 530); ctx.clip(); ctx.drawImage(im, -im.width * s / 2, 5 + 265 - im.height * s / 2, im.width * s, im.height * s); ctx.restore(); }
      if (!on && win) { ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(-200, 5, 400, 530); }
      ctx.fillStyle = on ? '#ffcc0d' : '#fff'; ctx.font = '900 50px Anton, Impact, sans-serif';
      ctx.fillText(String(nm || '').toUpperCase().slice(0, 16), 0, 620);
      ctx.restore();
    };
    box(pa, 285, win === 'a', names[0]); box(pb, 795, win === 'b', names[1]);
    ctx.fillStyle = '#ff3b30'; ctx.font = '900 120px Anton, Impact, sans-serif'; ctx.fillText('VS', W / 2, 800);
  } else {
    const ic = await storyImg(`/assets/icons/${icon}.webp`);
    if (ic) ctx.drawImage(ic, W / 2 - 230, 330, 460, 460);
  }
  ctx.fillStyle = '#fff'; ctx.font = '900 118px Anton, Impact, sans-serif';
  ctx.shadowColor = 'rgba(255,140,0,.8)'; ctx.shadowBlur = 40;
  const ty = photos.length === 2 ? 1250 : 1000;
  const th = wrapText(ctx, title, W / 2, ty, 960, 128);
  ctx.shadowBlur = 0;
  if (sub) { ctx.fillStyle = '#ffcc0d'; ctx.font = '700 50px system-ui, sans-serif'; wrapText(ctx, sub, W / 2, ty + th + 30, 940, 64); }
  ctx.fillStyle = 'rgba(255,204,13,.95)'; ctx.fillRect(140, 1640, 800, 120);
  ctx.fillStyle = '#111'; ctx.font = '900 54px Anton, Impact, sans-serif'; ctx.fillText(foot || 'VEM BATER NA PRÓXIMA', W / 2, 1720);
  ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.font = '700 36px system-ui, sans-serif'; ctx.fillText((link || 'mestresdatattoo.com/uft').replace(/^https?:\/\/(www\.)?/, ''), W / 2, 1840);
  return new Promise((ok) => cv.toBlob(ok, 'image/png'));
}
async function shareStory(opts, text) {
  const blob = await makeStory(opts);
  if (!blob) return;
  const file = new File([blob], 'uft-story.png', { type: 'image/png' });
  try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text }); trackAction('uft_story', opts.kicker || ''); return; } } catch (e) { if (e?.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'uft-story.png'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  trackAction('uft_story_dl', opts.kicker || '');
}

// ============ CONVITES ============
function InviteBox({ compact }) {
  const [me, setMe] = useState(null);
  const [top, setTop] = useState(null);
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    cardsApi(`?ref=1&wallet=${walletToken()}`).then(setMe).catch(e => setErr(e.message));
    cardsApi('?reftop=1').then(j => setTop(j.top || [])).catch(() => setTop([]));
  }, []);
  const link = me ? `${window.location.origin}/uft/temporada?c=${me.code}` : '';
  const msg = `Bora pro UFT, a luta de tatuadores ao vivo onde a torcida decide no tap. Entra pelo meu link: ${link}`;
  return (
    <div className="uft-card inv">
      <div className="inv-h"><Ic n="medalha" /><div><b>Convida e ganha carta</b><small>Tatuador que se inscrever pelo teu link: <b>1 carta Épica</b> pra ti. A cada <b>3 torcedores</b> que abrirem o primeiro pacote: <b>1 carta Rara</b>.</small></div></div>
      {err ? <p className="uft-muted">{/off|ativad/i.test(err) ? 'Os convites abrem quando as cartas estiverem ativas.' : err}</p> : !me ? <p className="uft-muted">Gerando teu link...</p> : (
        <>
          <div className="po-val"><input className="uft-in" readOnly value={link} onFocus={e => e.target.select()} />
            <button className="uft-btn sm" onClick={() => { navigator.clipboard?.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1800); }}>{copied ? 'Copiado!' : 'Copiar'}</button></div>
          <div className="inv-btns">
            <a className="uft-btn ghost sm" href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer">Mandar no WhatsApp</a>
            <button className="uft-btn ghost sm" onClick={() => shareStory({ kicker: 'Temporada 1 · inscrições abertas', title: 'VEM LUTAR COMIGO NO UFT', sub: 'Tatuadores no ringue, a torcida decide no tap. Os 100 primeiros ganham a carta Fundador.', icon: 'luva', foot: 'ENTRA PELO MEU LINK', link }, msg)}>Imagem pros Stories</button>
          </div>
          <div className="inv-st"><div><b>{me.artists}</b><small>tatuadores</small></div><div><b>{me.fans}</b><small>torcedores</small></div><div><b>{me.cards_won}</b><small>cartas ganhas</small></div></div>
          {me.new_rewards?.length > 0 && <p className="bm-ok" style={{ fontSize: '1rem' }}>Tu ganhou {me.new_rewards.length} carta{me.new_rewards.length > 1 ? 's' : ''} nova{me.new_rewards.length > 1 ? 's' : ''} por convite! Olha no álbum.</p>}
        </>
      )}
      {!compact && top?.length > 0 && (
        <div className="inv-top"><small>Quem mais trouxe gente</small>
          {top.map((t, i) => <div key={i}><span>{i + 1}º {t.name}</span><em>{t.artists} tatuador{t.artists === 1 ? '' : 'es'} · {t.fans} torcedor{t.fans === 1 ? '' : 'es'}</em></div>)}
        </div>
      )}
    </div>
  );
}

// ============ TROCAS ============
async function tradeApi(q, body) {
  const r = await fetch('/api/uft-trade' + (q || ''), body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ wallet: walletToken(), ...body }) } : undefined);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || 'Não deu certo.'); e.status = r.status; throw e; }
  return j;
}
function CardPicker({ cards, sel, onToggle, max = 10 }) {
  if (!cards) return <p className="uft-muted">Carregando tuas cartas...</p>;
  if (!cards.length) return <p className="uft-muted">Tu não tem carta livre pra trocar. Carta usada fica só no álbum, e carta à venda precisa sair do mercado antes.</p>;
  return (
    <div className="tr-pick">
      {cards.map(c => <div key={c.id} className={`tr-c ${sel.includes(c.id) ? 'on' : ''}`} onClick={() => (sel.includes(c.id) || sel.length < max) && onToggle(c.id)}><TarotCard o={c} small /><span className="tr-st">{ST_LABEL[stOf(c)]}</span></div>)}
    </div>
  );
}
const CardRow = ({ cards }) => <div className="tr-row">{(cards || []).map(c => <div key={c.id} className="tr-c"><TarotCard o={c} small /></div>)}</div>;

export function UFTTrade({ Header }) {
  const { code } = useParams();
  const navigate = useNavigate();
  const [mine, setMine] = useState(null);
  const [trades, setTrades] = useState(null);
  const [t, setT] = useState(null);
  const [sel, setSel] = useState([]);
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const loadMine = useCallback(() => cardsApi(`?wallet=${walletToken()}`).then(j => setMine((j.cards || []).filter(canTrade))).catch(() => setMine([])), []);
  const load = useCallback(() => {
    setMsg('');
    if (code) tradeApi(`?code=${code}&wallet=${walletToken()}`).then(j => setT(j.trade)).catch(e => { setT(false); setMsg(e.message); });
    else tradeApi(`?wallet=${walletToken()}`).then(j => setTrades(j.trades || [])).catch(e => { setTrades([]); setMsg(e.message); });
    loadMine();
  }, [code, loadMine]);
  useEffect(() => { setSel([]); load(); }, [load]);
  const toggle = (id) => setSel(s => s.includes(id) ? s.filter(x => x !== id) : [...s, id]);
  const run = async (fn) => { setBusy(true); setMsg(''); try { await fn(); } catch (e) { setMsg(e.message); } setBusy(false); };
  const create = () => run(async () => {
    if (!sel.length) throw new Error('Escolhe pelo menos 1 carta pra oferecer.');
    if (!window.confirm('As cartas da troca vão pra tua coleção: não dá mais pra usar elas em luta. Continuar?')) return;
    const j = await tradeApi('', { action: 'create', owned_ids: sel, note });
    trackAction('uft_troca_criar', String(sel.length));
    navigate(`/uft/troca/${j.code}`);
  });
  const propose = () => run(async () => {
    if (!sel.length) throw new Error('Escolhe as cartas que tu dá em troca.');
    if (!window.confirm('Tuas cartas ficam guardadas na coleção e presas nessa troca até o dono responder. Continuar?')) return;
    await tradeApi('', { action: 'propose', code, owned_ids: sel }); setSel([]); trackAction('uft_troca_oferta'); load();
  });
  const act = (action, ask) => run(async () => { if (ask && !window.confirm(ask)) return; await tradeApi('', { action, code }); trackAction('uft_troca_' + action); load(); });
  const link = code ? `${window.location.origin}/uft/troca/${code}` : '';
  let body;
  if (code) {
    if (t === null) body = <p>Carregando a troca...</p>;
    else if (t === false) body = <div className="uft-card"><p>{msg || 'Troca não encontrada.'}</p><Link className="uft-btn" to="/uft/troca">Minhas trocas</Link></div>;
    else body = (
      <div className="uft-card tr-box">
        <div className="tr-stat">{{ open: 'Aberta: esperando oferta', proposed: 'Oferta feita: esperando o dono', done: 'Troca feita!', canceled: 'Troca cancelada' }[t.status]}</div>
        {t.note && <p className="tr-note">“{t.note}”</p>}
        <h3>{t.role === 'owner' ? 'Tu oferece' : 'Oferecido'}</h3>
        <CardRow cards={t.give} />
        {t.get?.length > 0 && <><h3>{t.role === 'proposer' ? 'Tu dá em troca' : 'Em troca, oferecem'}</h3><CardRow cards={t.get} /></>}
        {t.role === 'owner' && t.status === 'open' && <>
          <p className="uft-muted">Manda o link pra quem tu quer trocar. A pessoa escolhe o que dá e tu decide se aceita.</p>
          <div className="po-val"><input className="uft-in" readOnly value={link} onFocus={e => e.target.select()} /><button className="uft-btn sm" onClick={() => navigator.clipboard?.writeText(link)}>Copiar</button></div>
          <div className="inv-btns"><a className="uft-btn ghost sm" href={`https://wa.me/?text=${encodeURIComponent(`Bora trocar carta no UFT? Vê minha oferta: ${link}`)}`} target="_blank" rel="noreferrer">Mandar no WhatsApp</a>
            <button className="uft-btn ghost sm" disabled={busy} onClick={() => act('cancel', 'Cancelar a troca? Tuas cartas voltam livres (continuam na coleção).')}>Cancelar troca</button></div>
        </>}
        {t.role === 'owner' && t.status === 'proposed' && <div className="inv-btns">
          <button className="uft-btn" disabled={busy} onClick={() => act('accept', 'Aceitar? As cartas trocam de dono agora e não dá pra desfazer.')}>Aceitar troca</button>
          <button className="uft-btn ghost" disabled={busy} onClick={() => act('reject')}>Recusar oferta</button>
          <button className="uft-btn ghost" disabled={busy} onClick={() => act('cancel', 'Cancelar a troca toda?')}>Cancelar troca</button>
        </div>}
        {t.role === 'proposer' && t.status === 'proposed' && <button className="uft-btn ghost" disabled={busy} onClick={() => act('withdraw')}>Desistir da oferta</button>}
        {t.role === 'visitor' && t.status === 'open' && <>
          <h3>Escolhe o que tu dá em troca</h3>
          <CardPicker cards={mine} sel={sel} onToggle={toggle} />
          <button className="uft-btn" disabled={busy || !sel.length} onClick={propose}>Oferecer {sel.length || ''} carta{sel.length === 1 ? '' : 's'}</button>
        </>}
        {t.role === 'visitor' && t.status === 'proposed' && <p className="uft-muted">Alguém já fez uma oferta nessa troca.</p>}
      </div>
    );
  } else body = (
    <>
      <div className="uft-card tr-box">
        <h3>Nova troca</h3>
        <p className="uft-muted">Escolhe até 10 cartas que tu oferece. Tu recebe um link pra mandar; a pessoa escolhe o que dá e tu aceita ou não. Carta usada não troca.</p>
        <CardPicker cards={mine} sel={sel} onToggle={toggle} />
        <label className="uft-lab">O QUE TU QUER EM TROCA? (opcional)<input className="uft-in" value={note} maxLength={200} onChange={e => setNote(e.target.value)} placeholder="Ex.: quero uma Lendária de Agulhas" /></label>
        <button className="uft-btn" disabled={busy || !sel.length} onClick={create}>Criar troca com {sel.length || 0} carta{sel.length === 1 ? '' : 's'}</button>
      </div>
      {trades?.length > 0 && <div className="uft-card tr-box"><h3>Minhas trocas abertas</h3>
        {trades.map(x => <Link key={x.code} className="tr-item" to={`/uft/troca/${x.code}`}><span>{x.give.length} carta{x.give.length === 1 ? '' : 's'} {x.role === 'owner' ? 'oferecida' : 'pedida'}{x.give.length === 1 ? '' : 's'}</span><em>{x.status === 'proposed' ? (x.role === 'owner' ? 'Tem oferta pra ti!' : 'Esperando resposta') : 'Esperando oferta'}</em></Link>)}
      </div>}
    </>
  );
  return (
    <Shell Header={Header}>
      <section className="uft-hero" style={{ paddingBottom: '1rem' }}><div className="uft-wrap"><Link to="/uft/album" className="uft-kick" style={{ textDecoration: 'none' }}>← Álbum</Link><h1 className="uft-logo" style={{ fontSize: 'clamp(2.6rem,8vw,5rem)' }}>TROCA DE CARTAS</h1></div></section>
      <div className="uft-wrap" style={{ paddingBottom: '4rem', display: 'grid', gap: '1rem' }}>
        {body}
        {msg && t !== false && <p style={{ color: '#ffc08a' }}>{msg}</p>}
      </div>
    </Shell>
  );
}

// ============ ÁLBUM ============
export function UFTAlbum({ Header }) {
  const [cards, setCards] = useState(null);
  const [on, setOn] = useState(null);
  const [f, setF] = useState('todas');
  const [sel, setSel] = useState(null);
  const tst = useTestAll();
  const [amsg, setAmsg] = useState('');
  const real = (c) => c && !c.test && !String(c.id).startsWith('demo') && !String(c.id).startsWith('tst');
  const keep = async (c) => {
    if (!window.confirm('Guardar na coleção? Ela não vai mais poder ser usada em luta, mas tu pode vender e trocar.')) return;
    setAmsg('');
    try { await cardsApi('', { action: 'keep', owned_ids: [c.id] }); setCards(cs => cs.map(x => x.id === c.id ? { ...x, state: 'kept' } : x)); setSel(s => s && s.id === c.id ? { ...s, state: 'kept' } : s); trackAction('uft_guardar', c.rarity); }
    catch (e) { setAmsg(e.message); }
  };
  useEffect(() => { cardsOn().then(o => { setOn(o); const d = demoCards(); if (o) cardsApi(`?wallet=${walletToken()}`).then(j => setCards([...(j.cards || []), ...d])).catch(() => setCards(d)); else setCards(d); }); }, []);
  const view = cards && tst.on ? [...cards, ...allTestCards('ultra')] : cards;
  const list = (view || []).filter(c => f === 'todas' || c.rarity === f).sort((x, y) => RAR_ORDER.indexOf(x.rarity) - RAR_ORDER.indexOf(y.rarity));
  const cnt = (r) => (view || []).filter(c => c.rarity === r).length;
  const majors = new Set((view || []).filter(c => DECK[c.card_key]?.major).map(c => c.card_key));
  return (
    <Shell Header={Header}>
      <section className="h3" style={{ minHeight: 'auto', paddingBottom: '3rem' }}>
        <Stage />
        <div style={{ position: 'relative', zIndex: 2, width: '100%', maxWidth: 1200, margin: '0 auto', textAlign: 'center' }}>
          <Link to="/uft" className="h3-k" style={{ textDecoration: 'none' }}>← Ultimate Fight Tattoo</Link>
          <h1 className="h3-logo" style={{ fontSize: 'clamp(3.5rem,10vw,7rem)' }}>ÁLBUM</h1>
          <div className="h3-sub" style={{ fontSize: 'clamp(.8rem,1.8vw,1.1rem)' }}>Arcanos da Tinta</div>
          <div className="alb-stats">
            <div><b>{(view || []).length}</b><small>cartas</small></div>
            <div><b>{majors.size}/22</b><small>arcanos maiores</small></div>
            <div><b style={{ color: '#ffcc0d' }}>{cnt('lendaria') + cnt('ultra')}</b><small>lendárias+</small></div>
          </div>
          <div style={{ marginTop: '1rem', display: 'flex', gap: '.6rem', justifyContent: 'center', flexWrap: 'wrap' }}><Link className="btn3" to="/uft/market"><Ic n="moedas" /> Vender minhas cartas</Link><Link className="btn3 ghost" to="/uft/troca"><Ic n="cartas" /> Trocar cartas</Link>{tst.admin && <><button className="btn3 ghost" onClick={tst.toggle}>🧪 Modo teste: {tst.on ? 'LIGADO' : 'desligado'}</button>{tst.on && <Link className="btn3 ghost" to="/uft/b/demo">⚔️ Testar efeitos na luta treino</Link>}</>}</div>
        </div>
      </section>
      <div className="uft-wrap" style={{ paddingBottom: '5rem' }}>
        {on === false && <div className="uft-note" style={{ marginTop: '1.5rem' }}>As cartas do modo treino ficam salvas só neste aparelho. Os pacotes valendo abrem em breve: cada luta ao vivo que você bater rende um pacote.</div>}
        {(view || []).some(c => c.card_key === 'f-t1') && <div className="alb-founder"><div><small>Edição única · Temporada 1</small><h2>Tu é Fundador</h2><p>Estava aqui quando o ringue abriu. Essa carta nunca mais sai em pacote.</p></div>{(view || []).filter(c => c.card_key === 'f-t1').slice(0, 1).map(c => <div key={c.id} style={{ width: 200 }}><TarotCard o={c} small onClick={() => setSel(c)} /></div>)}</div>}
        <div className="sx" style={{ marginTop: '2.5rem' }}><div><small>Coleção · 100 arcanos + {LEGEND_KEYS.length} lendas da tinta</small><h2>Os 22 Arcanos Maiores</h2></div></div>
        <div className="alb-majors">
          {Array.from({ length: 22 }, (_, n) => { const k = 'm' + n, own = (view || []).find(c => c.card_key === k); return <div key={k} className={`alb-m ${own ? 'on' : ''}`} onClick={() => own && setSel(own)}>{own ? <TarotCard o={own} small /> : <div className="alb-lock"><CardBack label={DECK[k].num} /></div>}</div>; })}
        </div>
        <div className="sx" style={{ marginTop: '2.5rem' }}><div><small>Raras · tatuadores do portal Mestres da Tattoo</small><h2>Lendas da Tinta <span style={{ color: '#ffcc0d', fontSize: '.6em' }}>{LEGEND_KEYS.filter(k => (view || []).some(c => c.card_key === k)).length}/{LEGEND_KEYS.length}</span></h2></div></div>
        <div className="alb-majors alb-legends">
          {LEGEND_KEYS.map(k => { const own = (view || []).find(c => c.card_key === k); return <div key={k} className={`alb-m ${own ? 'on' : ''}`} onClick={() => own && setSel(own)} title={own ? DECK[k].name : '???'}>{own ? <TarotCard o={own} small /> : <div className="alb-lock"><CardBack label="★" /></div>}</div>; })}
        </div>
        <div className="alb-tabs">
          {['todas', ...RAR_ORDER].map(r => <button key={r} className={`alb-tab ${f === r ? 'on' : ''} ${r !== 'todas' ? 'r-' + r : ''}`} onClick={() => setF(r)}>{r === 'todas' ? 'Todas' : RARITY[r].label} <span>{r === 'todas' ? (view || []).length : cnt(r)}</span></button>)}
        </div>
        {cards === null ? <p>Carregando...</p> : list.length === 0 ? (
          <div className="poster" style={{ minHeight: 360 }}>
            <Stage />
            <div className="poster-txt" style={{ marginTop: 0 }}>
              <h3>{view.length ? 'Nenhuma carta dessa raridade ainda' : 'Teu álbum tá vazio'}</h3>
              <p>Cada luta que você bate rende um pacote com 5 cartas de tarô. Quanto mais você bate, e se apoiar quem vence, mais chance de vir um Arcano Maior.</p>
              <Link className="btn3" to="/uft">Ir pro ringue</Link>
            </div>
          </div>
        ) : (
          <div className="alb-grid">{list.map(c => { const st = stOf(c); return <div key={c.id} className={`alb-c st-${st}`}><TarotCard o={c} onClick={() => setSel(c)} /><div className={`alb-st st-${st}`}>{c.market_listing_id ? 'À venda' : c.trade_id ? 'Em troca' : ST_LABEL[st]}</div><div className="alb-val">valor {(cardValue(c.card_key, c.rarity) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</div></div>; })}</div>
        )}
        <div className="alb-rules"><b>Como funcionam as cartas</b><span><i className="st-hand" />Na mão: usa 1 vez numa luta ou guarda na coleção.</span><span><i className="st-kept" />Na coleção: não usa mais em luta, mas vende no mercado e troca.</span><span><i className="st-used" />Usada: fica no álbum como obtida e não vende nem troca.</span></div>
        <div style={{ marginTop: '1.5rem' }}><InviteBox /></div>
        <p className="uft-muted" style={{ fontSize: '.8rem', marginTop: '2rem' }}>As cartas ficam ligadas a este navegador.</p>
      </div>
      {sel && <div className="pk-bg" onClick={() => { setSel(null); setAmsg(''); }}><div style={{ width: 'min(340px,86vw)' }} onClick={e => e.stopPropagation()}><TarotCard o={sel} />
        {real(sel) && <div className="alb-act">
          <span className={`alb-st st-${stOf(sel)}`}>{sel.market_listing_id ? 'À venda no mercado' : sel.trade_id ? 'Presa numa troca' : ST_LABEL[stOf(sel)]}</span>
          {canUse(sel) && <button className="uft-btn sm" onClick={() => keep(sel)}>Guardar na coleção</button>}
          {canTrade(sel) && <><Link className="uft-btn ghost sm" to="/uft/market"><Ic n="moedas" /> Vender</Link><Link className="uft-btn ghost sm" to="/uft/troca"><Ic n="cartas" /> Trocar</Link></>}
          {stOf(sel) === 'used' && <small>Essa carta já foi usada numa luta. Fica aqui como obtida.</small>}
          {amsg && <small style={{ color: '#ffc08a' }}>{amsg}</small>}
        </div>}
      </div></div>}
    </Shell>
  );
}

// ============ CARDS / LISTAS ============
function MiniBattle({ b, score }) {
  const ph = phaseOf(b);
  const w = ph === 'over' && score ? (score.a === score.b ? null : score.a > score.b ? 'a' : 'b') : null;
  const tag = ph === 'fight' ? '🔴 Ao vivo' : ph === 'countdown' ? `Em ${fmtLeft(Math.ceil((new Date(b.starts_at) - now()) / 1000))}` : ph === 'over' ? b.theme : ph === 'open' ? 'Esperando aceite' : 'Na fila';
  return (
    <Link className="uft-mini" to={`/uft/b/${b.id}`}>
      <div className={`p a ${w === 'b' ? 'l' : ''}`} style={{ backgroundImage: `url("${b.a_photo || ''}")`, backgroundColor: '#2a1000' }} />
      <div className={`p b ${w === 'a' ? 'l' : ''}`} style={{ backgroundImage: `url("${b.b_photo || ''}")`, backgroundColor: '#1a0a2e' }} />
      <div className="sh" />
      <span className="tg">{tag}</span>
      {ph === 'over' && score && <span className="sc">{score.a} x {score.b}</span>}
      <span className="v">VS</span>
      <span className="nm a">{w === 'a' && <><Ic n="trofeu" /> </>}{b.a_name || '?'}</span>
      <span className="nm b">{b.b_name || 'aguardando'}{w === 'b' && <> <Ic n="trofeu" /></>}</span>
    </Link>
  );
}

function useBattles() {
  const [list, setList] = useState(null);
  const [scores, setScores] = useState({});
  const [off, setOff] = useState(false);
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('uft_battles').select('*').in('status', ['live', 'ready', 'open']).order('created_at', { ascending: false }).limit(80);
    if (error) { setOff(true); setList([]); return; }
    setList(data || []);
    const ids = (data || []).map(x => x.id);
    if (ids.length) { const s = await supabase.from('uft_score').select('*').in('battle_id', ids); setScores(Object.fromEntries((s.data || []).map(x => [x.battle_id, x]))); }
  }, []);
  useEffect(() => {
    load();
    const ch = supabase.channel('uft-battles-' + Math.random().toString(36).slice(2, 7)).on('postgres_changes', { event: '*', schema: 'public', table: 'uft_battles' }, () => load()).subscribe();
    const t = setInterval(load, 15000);
    return () => { supabase.removeChannel(ch); clearInterval(t); };
  }, [load]);
  return { list, scores, off, reload: load };
}

// Escolhe o que mostrar no ringue: luta rolando > contagem > resultado recente
function pickCurrent(list) {
  const live = (list || []).filter(b => b.status === 'live');
  return live.filter(b => phaseOf(b) === 'fight')[0]
    || live.filter(b => phaseOf(b) === 'countdown').sort((x, y) => new Date(x.starts_at) - new Date(y.starts_at))[0]
    || live.filter(b => phaseOf(b) === 'over' && now() - new Date(b.ends_at) < 10 * 60000).sort((x, y) => new Date(y.ends_at) - new Date(x.ends_at))[0];
}

// ============ PILOTO AUTOMÁTICO 24H ============
// Sem luta rolando, o próximo da fila entra sozinho. Quem estiver no site (em qualquer página) puxa a fila.
const GAP_SEC = 25;
let autoBusy = false;
async function autopilot() {
  if (autoBusy) return; autoBusy = true;
  try {
    const t = now();
    const { data: live } = await supabase.from('uft_battles').select('id,starts_at,ends_at').eq('status', 'live').gte('ends_at', new Date(t - GAP_SEC * 1000).toISOString());
    // luta rolando, contagem perto ou intervalo depois de uma luta: espera
    if ((live || []).some(x => new Date(x.starts_at) - t < 3 * 60000)) return;
    // solta TODAS as lutas prontas juntas: se tiver 3 na fila, as 3 vão ao vivo ao mesmo tempo
    const { data: q } = await supabase.from('uft_battles').select('id,duration_sec').eq('status', 'ready').not('a_photo', 'is', null).not('b_photo', 'is', null).order('created_at', { ascending: true }).limit(12);
    if (!q || !q.length) return;
    const st = new Date(t + COUNTDOWN_SEC * 1000);
    await Promise.all(q.map(nx => supabase.from('uft_battles').update({ status: 'live', starts_at: st.toISOString(), ends_at: new Date(st.getTime() + (nx.duration_sec || 60) * 1000).toISOString() }).eq('id', nx.id).eq('status', 'ready')));
  } catch { /* tenta de novo no próximo ciclo */ } finally { autoBusy = false; }
}

// ============ ESTÚDIO DA LIVE 24H (transmite direto do navegador, sem OBS) ============
const W = 1280, H = 720;
const OUT_SCALE = 2; // canvas da live em 1440p (2560x1440): o encoder VP9 do Chrome sustenta 30fps; o relay amplia pra 4K (3840x2160) na placa de vídeo
const REPLAY_SEC = 18; // quando não tem luta ao vivo, cada batalha que já rolou fica no ar em reprise por 18s
const imgCache = {};
const loadImg = (src) => {
  if (!src) return null;
  if (imgCache[src]) return imgCache[src];
  const im = new Image(); im.crossOrigin = 'anonymous'; im.src = src; imgCache[src] = im; return im;
};
const okImg = (im) => im && im.complete && im.naturalWidth > 0;
function cover(ctx, im, x, y, w, h) {
  const r = Math.max(w / im.naturalWidth, h / im.naturalHeight), iw = im.naturalWidth * r, ih = im.naturalHeight * r;
  ctx.drawImage(im, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
}
function rrect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
const nmOf = (b, s) => (b?.[s + '_ig'] ? '@' + b[s + '_ig'] : b?.[s + '_name'] || (s === 'a' ? 'Canto laranja' : 'Canto roxo'));

// desenha um quadro da transmissão
if (import.meta.env.DEV && typeof window !== 'undefined') setTimeout(() => { window.__uftDraw = drawFrame; window.__uftDemo = DEMO; }, 0);
function drawFrame(ctx, st) {
  const t = performance.now() / 1000, { feed, queue, fx } = st;
  ctx.setTransform(OUT_SCALE, 0, 0, OUT_SCALE, 0, 0); // renderiza em 1440p
  // modo do ar: luta ao vivo > reprise de luta que já rolou > tela de espera
  const rep = !st.b && st.replay ? st.replay : null;
  const b = st.b || rep?.b || null;
  const mode = st.b ? 'live' : rep ? 'replay' : 'idle';
  const rsx = mode === 'live' ? roundStateAt(b, st.uses || []) : null;
  const ph = mode === 'live' ? (b.status === 'live' && b.starts_at ? rsx.phase : phaseOf(b)) : mode === 'replay' ? 'over' : 'idle';
  const finalScore = rep ? (rep.score || { a: 0, b: 0, voters: 0 }) : st.score;
  // na reprise o placar sobe do zero até o resultado final que aconteceu na luta
  let score = finalScore;
  let rp = 1;
  if (rep) {
    rp = Math.max(0, Math.min(1, (t - rep.startedAt) / 7));
    const k = 1 - Math.pow(1 - rp, 3);
    score = { a: Math.round(finalScore.a * k), b: Math.round(finalScore.b * k), voters: Math.round((finalScore.voters || 0) * k) };
  }
  const repSide = finalScore.a === finalScore.b ? ((Math.floor(t * 2) % 2) ? 'a' : 'b') : (finalScore.a > finalScore.b ? 'a' : 'b');
  // fundo de arena
  const g = ctx.createRadialGradient(W / 2, H * .45, 40, W / 2, H * .5, W * .75);
  g.addColorStop(0, '#2a1606'); g.addColorStop(.5, '#0d0805'); g.addColorStop(1, '#000');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // holofotes
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  [[-.35, '#ff7a1a'], [.35, '#b14bff']].forEach(([o, c], i) => {
    const sw = Math.sin(t * .6 + i * 2) * 120;
    const lg = ctx.createLinearGradient(W / 2 + o * W, 0, W / 2 + sw, H);
    lg.addColorStop(0, c + '55'); lg.addColorStop(1, 'transparent');
    ctx.fillStyle = lg; ctx.beginPath(); ctx.moveTo(W / 2 + o * W - 40, 0); ctx.lineTo(W / 2 + o * W + 40, 0); ctx.lineTo(W / 2 + sw + 260, H); ctx.lineTo(W / 2 + sw - 260, H); ctx.fill();
  });
  // brasas
  for (let i = 0; i < 40; i++) { const x = (i * 97 + t * 20 * (1 + i % 3)) % W, y = H - ((t * 30 * (1 + i % 4) + i * 53) % H); ctx.fillStyle = i % 2 ? '#ffb347' : '#b14bff'; ctx.globalAlpha = .25 + (i % 5) * .08; ctx.beginPath(); ctx.arc(x, y, 1 + i % 3, 0, 6.28); ctx.fill(); }
  ctx.restore(); ctx.globalAlpha = 1;
  // octógono no chão
  ctx.save(); ctx.translate(W / 2, H * .9); ctx.scale(1, .28); ctx.strokeStyle = 'rgba(255,204,13,.35)'; ctx.lineWidth = 4; ctx.beginPath();
  for (let i = 0; i <= 8; i++) { const a = Math.PI / 4 * i + Math.PI / 8; ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 520, Math.sin(a) * 520); } ctx.stroke(); ctx.restore();

  // marca
  ctx.textAlign = 'left'; ctx.fillStyle = '#ffcc0d'; ctx.font = '900 34px Anton, Impact, sans-serif'; ctx.fillText('UFT', 36, 58);
  ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.font = '600 14px Oswald, sans-serif'; ctx.fillText('ULTIMATE FIGHT TATTOO · MESTRES DA TATTOO', 100, 52);
  // selo AO VIVO (luta rolando/espera) ou REPRISE (luta que já rolou)
  if (mode === 'replay') {
    ctx.fillStyle = '#ffcc0d'; rrect(ctx, W - 170, 26, 134, 38, 19); ctx.fill();
    ctx.fillStyle = '#111'; ctx.beginPath(); ctx.moveTo(W - 150, 36); ctx.lineTo(W - 137, 45); ctx.lineTo(W - 150, 54); ctx.closePath(); ctx.fill();
    ctx.font = '700 18px Oswald, sans-serif'; ctx.fillText('REPRISE', W - 130, 52);
  } else {
    ctx.fillStyle = '#e11d48'; rrect(ctx, W - 170, 26, 134, 38, 19); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.globalAlpha = .5 + .5 * Math.abs(Math.sin(t * 3)); ctx.beginPath(); ctx.arc(W - 148, 45, 7, 0, 6.28); ctx.fill(); ctx.globalAlpha = 1;
    ctx.font = '700 18px Oswald, sans-serif'; ctx.fillText('AO VIVO 24H', W - 134, 52);
  }

  if (!b) {
    ctx.textAlign = 'center'; ctx.fillStyle = '#ffcc0d'; ctx.font = '900 76px Anton, Impact, sans-serif'; ctx.fillText('PRÓXIMA LUTA EM BREVE', W / 2, H * .38);
    ctx.fillStyle = '#fff'; ctx.font = '600 26px Oswald, sans-serif';
    ctx.fillText(queue.length ? `${queue.length} luta${queue.length > 1 ? 's' : ''} na fila do ringue` : 'Tatuador: desafie alguém em mestresdatattoo.com/uft', W / 2, H * .38 + 56);
    queue.slice(0, 3).forEach((q, i) => { ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.font = '500 22px Oswald, sans-serif'; ctx.fillText(`${nmOf(q, 'a')}  ×  ${nmOf(q, 'b')}`, W / 2, H * .58 + i * 36); });
  } else {
    // lutadores
    const left = mode === 'replay'
      ? Math.max(0, REPLAY_SEC - (t - rep.startedAt))
      : ph === 'fight' ? rsx.left : Math.max(0, (new Date(ph === 'countdown' ? b.starts_at : b.ends_at) - Date.now()) / 1000);
    const mres = mode === 'live' ? resultOf({ a: score.a, b: score.b, rounds: st.rounds }) : null;
    const effx = mode === 'live' ? effectsAt(st.uses || []) : null;
    const tot = Math.max(1, score.a + score.b), pa = score.a / tot;
    const finalLead = finalScore.a === finalScore.b ? null : finalScore.a > finalScore.b ? 'a' : 'b';
    const lead = mode === 'replay' ? finalLead : (score.a === score.b ? null : score.a > score.b ? 'a' : 'b');
    const winner = mode === 'replay' ? finalLead : (ph === 'over' ? (mres?.winner ?? lead) : null);
    [['a', 150, '#ff7a1a'], ['b', W - 150 - 300, '#b14bff']].forEach(([s, x, c]) => {
      const im = loadImg(b[s + '_photo']);
      const pulse = mode === 'replay' && rp < 1 && s === repSide && (Math.floor(t * 6) % 2 === 0);
      const hit = mode === 'live' ? fx.hit[s] > t - .18 : pulse;
      const y = 150 + Math.sin(t * 1.4 + (s === 'a' ? 0 : 2)) * 6 + (hit ? 6 : 0), w = 300, h = 400;
      ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.rotate((s === 'a' ? -1 : 1) * .03 + (hit ? (Math.random() - .5) * .05 : 0)); ctx.translate(-w / 2, -h / 2);
      if (winner && winner !== s) ctx.globalAlpha = .35;
      ctx.shadowColor = c; ctx.shadowBlur = lead === s ? 50 : 20;
      ctx.fillStyle = '#ffcc0d'; rrect(ctx, -6, -6, w + 12, h + 12, 16); ctx.fill(); ctx.shadowBlur = 0;
      ctx.save(); rrect(ctx, 0, 0, w, h, 12); ctx.clip(); ctx.fillStyle = '#111'; ctx.fillRect(0, 0, w, h);
      if (okImg(im)) cover(ctx, im, 0, 0, w, h);
      const sh = ctx.createLinearGradient(0, h * .55, 0, h); sh.addColorStop(0, 'transparent'); sh.addColorStop(1, 'rgba(0,0,0,.9)'); ctx.fillStyle = sh; ctx.fillRect(0, 0, w, h);
      if (hit) { ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(0, 0, w, h); }
      // habilidade ativa nesse lutador
      if (effx) {
        const nowMs = Date.now(), e = effx[s];
        const tag = e.lockUntil > nowMs ? ['CONGELADO', '#7dd3fc', e.lockUntil, 'gelo'] : e.slowUntil > nowMs ? ['CÂMERA LENTA', '#c084fc', e.slowUntil, 'lenta'] : e.doubleUntil > nowMs ? ['GOLPES x2', '#ffcc0d', e.doubleUntil, 'x2'] : null;
        if (tag) {
          if (tag[0].includes('CONGELADO')) { ctx.fillStyle = 'rgba(125,211,252,.35)'; ctx.fillRect(0, 0, w, h); }
          ctx.fillStyle = 'rgba(0,0,0,.75)'; rrect(ctx, 10, 10, w - 20, 34, 17); ctx.fill();
          ctx.fillStyle = tag[1]; ctx.font = '700 17px Oswald, sans-serif'; ctx.textAlign = 'center'; const tt = `${tag[0]} ${Math.ceil((tag[2] - nowMs) / 1000)}s`; ctx.fillText(tt, w / 2 + 14, 33); drawIcn(ctx, tag[3], w / 2 - ctx.measureText(tt).width / 2 - 6, 27, 28);
        }
      }
      ctx.restore();
      ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.font = '900 28px Anton, Impact, sans-serif'; ctx.fillText(nmOf(b, s).slice(0, 20).toUpperCase(), w / 2, h - 46);
      ctx.fillStyle = c; ctx.font = '700 15px Oswald, sans-serif'; ctx.fillText((b[s + '_label'] || '').toUpperCase(), w / 2, h - 20);
      ctx.restore(); ctx.globalAlpha = 1;
    });
    // barra de força
    const bx = 150, bw = W - 300, by = 96;
    ctx.fillStyle = 'rgba(255,255,255,.08)'; rrect(ctx, bx, by, bw, 26, 13); ctx.fill();
    const ga = ctx.createLinearGradient(bx, 0, bx + bw * pa, 0); ga.addColorStop(0, '#ff5a00'); ga.addColorStop(1, '#ffb347');
    ctx.fillStyle = ga; rrect(ctx, bx, by, Math.max(26, bw * pa), 26, 13); ctx.fill();
    const gb = ctx.createLinearGradient(bx + bw * pa, 0, bx + bw, 0); gb.addColorStop(0, '#d29bff'); gb.addColorStop(1, '#8b2cff');
    ctx.fillStyle = gb; rrect(ctx, bx + bw * pa, by, Math.max(26, bw * (1 - pa)), 26, 13); ctx.fill();
    ctx.font = '900 30px Anton, Impact, sans-serif'; ctx.fillStyle = '#fff';
    ctx.textAlign = 'left'; ctx.fillText(String(score.a), bx, by - 10); ctx.textAlign = 'right'; ctx.fillText(String(score.b), bx + bw, by - 10);
    // relógio (ou ícone de reprise)
    ctx.textAlign = 'center';
    ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(W / 2, 112, 46, 0, 6.28); ctx.fill(); ctx.strokeStyle = '#ffcc0d'; ctx.lineWidth = 4; ctx.stroke();
    if (mode === 'replay') {
      ctx.fillStyle = '#ffcc0d'; ctx.beginPath(); ctx.moveTo(W / 2 - 11, 96); ctx.lineTo(W / 2 + 15, 112); ctx.lineTo(W / 2 - 11, 128); ctx.closePath(); ctx.fill();
    } else {
      ctx.fillStyle = left < 10 && ph === 'fight' ? '#ff4d4d' : '#ffcc0d'; ctx.font = '900 40px Anton, Impact, sans-serif';
      ctx.fillText(ph === 'over' ? 'FIM' : String(Math.ceil(left)), W / 2, 127);
      if (mode === 'live' && rsx && (ph === 'fight' || ph === 'over')) {
        ctx.fillStyle = '#ffcc0d'; ctx.font = '700 14px Oswald, sans-serif';
        ctx.fillText(ph === 'over' ? `ROUNDS ${mres.roundWins.a} × ${mres.roundWins.b}` : `ROUND ${rsx.round}/${ROUNDS}`, W / 2, 172);
      }
    }
    // efeito grande quando alguém solta uma habilidade
    const skf = mode === 'live' ? st.fx.skill : null;
    if (skf && t - skf.t < 2.6 && SKILLS[skf.skill]) {
      const S2 = SKILLS[skf.skill], a = Math.min(1, (t - skf.t) * 5) * (1 - Math.max(0, (t - skf.t - 2.1) / .5));
      ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(0, 0, W, H);
      { const vi = vfxImg(VFX[skf.skill]); const fr = Math.floor((t - skf.t) * 12); if (vi.complete && vi.naturalWidth && fr < 48) { const sz = H * 1.05; ctx.drawImage(vi, (fr % 8) * 256, Math.floor(fr / 8) * 256, 256, 256, W / 2 - sz / 2, H / 2 - sz / 2, sz, sz); } }
      drawIcn(ctx, ICON_OF[skf.skill], W / 2, H * .5 - 135, 120);
      ctx.textAlign = 'center'; ctx.shadowColor = S2.color; ctx.shadowBlur = 50; ctx.fillStyle = S2.color; ctx.font = '900 96px Anton, Impact, sans-serif';
      ctx.fillText(S2.name.toUpperCase(), W / 2, H * .5); ctx.shadowBlur = 0; ctx.fillStyle = '#fff'; ctx.font = '700 30px Oswald, sans-serif';
      ctx.fillText(`${skillEffectLabel(skf.skill, skf.skill_ms)} · carta de ${skf.voter || 'Anônimo'}`, W / 2, H * .5 + 50); ctx.restore();
    }
    ctx.fillStyle = '#fff'; ctx.font = '600 16px Oswald, sans-serif'; ctx.fillText(`${score.voters || 0} NA LUTA · ${mode === 'replay' ? 'REPRISE · ' : ''}${b.theme || ''}`.toUpperCase(), W / 2, 186);
    // centro
    if (mode === 'replay') {
      const k = 1 - Math.pow(1 - rp, 3);
      ctx.save(); ctx.shadowColor = '#ffcc0d'; ctx.shadowBlur = 34; ctx.fillStyle = '#ffcc0d'; ctx.font = '900 88px Anton, Impact, sans-serif';
      ctx.fillText('REPRISE', W / 2, H * .55); ctx.restore();
      ctx.fillStyle = '#fff'; ctx.font = '900 34px Anton, Impact, sans-serif';
      ctx.fillText(winner ? `${nmOf(b, winner).toUpperCase()} VENCEU` : 'EMPATE', W / 2, H * .55 + 50);
      ctx.fillStyle = 'rgba(255,255,255,.82)'; ctx.font = '600 21px Oswald, sans-serif';
      ctx.fillText(k < 1 ? `${Math.round(finalScore.a * k)} × ${Math.round(finalScore.b * k)} golpes · contando os votos da luta` : `${finalScore.a} × ${finalScore.b} golpes · luta que já aconteceu no ringue`, W / 2, H * .55 + 86);
    } else if (ph === 'countdown') { const n = Math.ceil(left); const sc = 1 + (left % 1) * .5; ctx.save(); ctx.translate(W / 2, H * .55); ctx.scale(sc, sc); ctx.fillStyle = '#ffcc0d'; ctx.shadowColor = '#ffcc0d'; ctx.shadowBlur = 40; ctx.font = '900 180px Anton, Impact, sans-serif'; ctx.fillText(String(n), 0, 60); ctx.restore(); ctx.fillStyle = '#fff'; ctx.font = '700 26px Oswald, sans-serif'; ctx.fillText('ESCOLHE TEU LADO E BATE!', W / 2, H * .55 + 120); }
    else if (ph === 'fight') { ctx.fillStyle = '#ffcc0d'; ctx.shadowColor = '#ff7a1a'; ctx.shadowBlur = 30; ctx.font = '900 110px Anton, Impact, sans-serif'; ctx.fillText('VS', W / 2, H * .6); ctx.shadowBlur = 0; }
    else if (ph === 'over') {
      ctx.save(); ctx.shadowColor = '#ffcc0d'; ctx.shadowBlur = 40; ctx.fillStyle = '#ffcc0d'; ctx.font = '900 74px Anton, Impact, sans-serif';
      ctx.fillText(winner ? `${nmOf(b, winner).toUpperCase()} VENCEU` : 'EMPATE', W / 2, H * .55); ctx.restore();
      ctx.fillStyle = '#fff'; ctx.font = '600 22px Oswald, sans-serif'; ctx.fillText(`${score.a} × ${score.b} golpes`, W / 2, H * .55 + 44);
    }
    // golpe especial na tela
    if (mode === 'live' && fx.boost && fx.boost.t > t - 2.4) {
      const k = Math.min(1, (t - fx.boost.t) * 4), c = fx.boost.side === 'a' ? '#ff7a1a' : '#b14bff';
      ctx.save(); ctx.globalAlpha = 1 - Math.max(0, (t - fx.boost.t - 1.8) / .6); ctx.translate(W / 2, H * .42); ctx.scale(2 - k, 2 - k); ctx.rotate(-.06);
      ctx.fillStyle = c; ctx.shadowColor = c; ctx.shadowBlur = 50; ctx.font = '900 64px Anton, Impact, sans-serif'; ctx.fillText(`+${fx.boost.n} GOLPE ESPECIAL`, 0, 0);
      ctx.shadowBlur = 0; ctx.fillStyle = '#fff'; ctx.font = '700 26px Oswald, sans-serif'; ctx.fillText(`por ${fx.boost.voter}`, 0, 40); ctx.restore();
    }
    // feed (só na luta ao vivo)
    if (mode === 'live') {
      ctx.textAlign = 'left';
      feed.slice(0, 6).forEach((f, i) => { ctx.globalAlpha = 1 - i * .14; ctx.fillStyle = f.side === 'a' ? '#ffb347' : '#d29bff'; ctx.font = (f.boost ? '700 ' : '500 ') + '17px Oswald, sans-serif'; if (f.boost) drawIcn(ctx, 'raio', 484, 574 + i * 22, 20); ctx.fillText(`${f.voter} +${f.n}`, f.boost ? 498 : 476, 580 + i * 22); });
      ctx.globalAlpha = 1;
    }
  }
  // faixa de chamada
  ctx.fillStyle = '#ffcc0d'; ctx.fillRect(0, H - 48, W, 48);
  ctx.fillStyle = '#111'; ctx.font = '900 24px Anton, Impact, sans-serif'; ctx.textAlign = 'left';
  const msg = '  VOTE AO VIVO EM MESTRESDATATTOO.COM/UFT  ·  TOCA NO TEU LADO PRA BATER  ·  ABRE TEU PACOTE DE ARCANOS NO FIM DA LUTA  ·  TATUADOR: DESAFIE QUEM VOCÊ QUISER  ·';
  const mw = ctx.measureText(msg).width, off = (t * 90) % mw;
  ctx.fillText(msg, -off, H - 15); ctx.fillText(msg, mw - off, H - 15);
}

// manda o vídeo pro servidor de live (protocolo WHIP)
// O canvas é 2560x1440 e aqui a gente prefere VP9 (o encoder do Chrome sustenta 1440p a 30fps;
// 4K nativo no VP9 cai pra ~15fps e VP8/H264 ficam piores). O relay amplia pra 4K na placa de vídeo.
// Também sobe o bitrate inicial pelo SDP, senão o Chrome começa lá embaixo (~300 kbps) e o
// YouTube recebe/reproduz em 240p.
async function whipPublish(url, stream, onState) {
  const local = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i.test(url);
  const START_KBPS = 16000, MAX_KBPS = 20000, MIN_KBPS = 8000;
  // no MediaMTX local não precisa de STUN: conexão direta em loopback, sem passar pelo candidato público
  const pc = new RTCPeerConnection({ iceServers: local ? [] : [{ urls: 'stun:stun.l.google.com:19302' }], bundlePolicy: 'max-bundle' });
  const videos = [];
  let videoTr = null;
  stream.getTracks().forEach(tr => {
    if (tr.kind === 'video') {
      try { tr.contentHint = 'detail'; } catch { /* ok */ }
      const t = pc.addTransceiver(tr, { direction: 'sendonly', sendEncodings: [{ maxBitrate: MAX_KBPS * 1000, maxFramerate: 30, scaleResolutionDownBy: 1 }] });
      videos.push(t.sender); videoTr = t;
    } else {
      pc.addTransceiver(tr, { direction: 'sendonly' });
    }
  });
  // prefere VP9; se o navegador não aceitar, segue com o codec padrão (VP8)
  try {
    const caps = typeof RTCRtpSender !== 'undefined' && RTCRtpSender.getCapabilities ? RTCRtpSender.getCapabilities('video') : null;
    const vp9 = ((caps && caps.codecs) || []).filter(c => /vp9/i.test(c.mimeType));
    if (videoTr && vp9.length && videoTr.setCodecPreferences) videoTr.setCodecPreferences(vp9);
  } catch { /* segue com o codec padrão */ }
  pc.onconnectionstatechange = () => onState(pc.connectionState);
  await pc.setLocalDescription(await pc.createOffer());
  await new Promise(res => { if (pc.iceGatheringState === 'complete') return res(); const t = setTimeout(res, 2500); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); res(); } }); });
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/sdp' }, body: pc.localDescription.sdp });
  if (!r.ok) { pc.close(); throw new Error(`O servidor da live recusou (${r.status}). Confere a URL WHIP.`); }
  let answer = await r.text();
  // acelera o bitrate inicial do codec de vídeo negociado
  try {
    const m = answer.match(/a=rtpmap:(\d+) (?:VP9|VP8|H264)\/90000/i);
    if (m) {
      const pt = m[1];
      const extra = `x-google-start-bitrate=${START_KBPS};x-google-max-bitrate=${MAX_KBPS};x-google-min-bitrate=${MIN_KBPS}`;
      const re = new RegExp(`a=fmtp:${pt} ([^\\r\\n]*)`);
      if (re.test(answer)) answer = answer.replace(re, `a=fmtp:${pt} $1;${extra}`);
      else answer = answer.replace(new RegExp(`(a=rtpmap:${pt} (?:VP9|VP8|H264)\\/90000\\r?\\n)`, 'i'), `$1a=fmtp:${pt} ${extra}\r\n`);
    }
  } catch { /* segue sem o ajuste */ }
  await pc.setRemoteDescription({ type: 'answer', sdp: answer });
  for (const s of videos) {
    try {
      const p = s.getParameters();
      if (p.encodings && p.encodings.length) {
        p.encodings[0].maxBitrate = MAX_KBPS * 1000;
        p.encodings[0].maxFramerate = 30;
        p.encodings[0].scaleResolutionDownBy = 1;
      }
      try { p.degradationPreference = 'maintain-resolution'; } catch { /* ok */ }
      await s.setParameters(p);
    } catch { /* navegador não aceitou: segue com o padrão */ }
  }
  const loc = r.headers.get('Location');
  return { pc, stop: async () => { pc.close(); if (loc) fetch(new URL(loc, url), { method: 'DELETE' }).catch(() => {}); } };
}

function StudioFeed({ id, onData }) {
  const { b, score, feed, uses, rounds } = useBattle(id);
  useEffect(() => { onData({ b, score, feed, uses, rounds }); }, [b, score, feed, uses, rounds, onData]);
  return null;
}

function UFTStudioInner({ Header }) {
  const { list, scores } = useBattles();
  const cvRef = useRef(null);
  const st = useRef({ b: null, replay: null, score: { a: 0, b: 0, voters: 0 }, feed: [], queue: [], fx: { hit: { a: 0, b: 0 }, boost: null } });
  const [url, setUrl] = useState(() => { try { return localStorage.getItem('uft_whip') || ''; } catch { return ''; } });
  const [live, setLive] = useState(false);
  const [state, setState] = useState('parado');
  const [err, setErr] = useState('');
  const [qos, setQos] = useState(null);
  const [soundOff, setSoundOff] = useState(false);
  const conn = useRef(null); const lastFeed = useRef(null); const wake = useRef(null); const statsT = useRef(null);
  const trackRef = useRef(null); const capRef = useRef(null); const wantRef = useRef(false);
  const demo = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('demo');
  const [rot, setRot] = useState(0);
  useEffect(() => { const t = setInterval(() => setRot(r => r + 1), REPLAY_SEC * 1000); return () => clearInterval(t); }, []);
  // se tiver mais de uma luta ao vivo ao mesmo tempo, o estúdio reveza entre todas
  const liveOnAir = (list || []).filter(b => b.status === 'live' && ['fight', 'countdown'].includes(phaseOf(b))).sort((x, y) => (new Date(x.starts_at) - new Date(y.starts_at)) || String(x.id).localeCompare(String(y.id)));
  const cur = demo ? st.current.b : (liveOnAir.length ? liveOnAir[rot % liveOnAir.length] : null);
  const curId = demo ? 'demo' : cur?.id || null;
  // sem luta ao vivo, entram as batalhas que já rolaram: reprises com o placar final, revezando a cada 18s
  const ended = demo ? [] : (list || []).filter(b => b.status === 'live' && phaseOf(b) === 'over' && scores[b.id]).sort((x, y) => new Date(y.ends_at) - new Date(x.ends_at));
  const withVotes = ended.filter(b => (scores[b.id].a + scores[b.id].b) > 0);
  const replays = (withVotes.length ? withVotes : ended).slice(0, 16);
  const rep = !curId && replays.length ? replays[rot % replays.length] : null;
  st.current.queue = (list || []).filter(x => x.status === 'ready');
  if (!curId) st.current.b = null;
  if (rep) {
    const prev = st.current.replay;
    st.current.replay = prev && prev.b.id === rep.id && prev.rot === rot
      ? { ...prev, b: rep, score: scores[rep.id] }
      : { b: rep, score: scores[rep.id], startedAt: performance.now() / 1000, rot };
  } else st.current.replay = null;

  // mantém o ringue andando sozinho enquanto o estúdio estiver aberto
  useEffect(() => { autopilot(); const t = setInterval(autopilot, 10000); return () => clearInterval(t); }, []);

  const onData = useCallback(({ b, score, feed, uses, rounds }) => {
    const S = st.current; S.b = b || null; S.score = score; S.feed = feed; S.uses = uses || []; S.rounds = rounds || null;
    const lu = (uses || [])[(uses || []).length - 1];
    if (lu && lu.skill && lu.id !== S.lastUse) { S.lastUse = lu.id; S.fx.skill = { ...lu, t: performance.now() / 1000 }; sfxBoom(3); }
    const top = feed[0];
    if (top && top.k !== lastFeed.current) {
      lastFeed.current = top.k; const t = performance.now() / 1000;
      S.fx.hit[top.side] = t;
      if (top.boost) { S.fx.boost = { ...top, t }; sfxBoom(top.n >= 150 ? 3 : 2); } else sfxPunch(top.side, .6);
    }
  }, []);

  // desenha a 30 quadros por segundo e empurra cada quadro pro WebRTC (requestFrame).
  // Um Web Worker dispara o relógio: quando a aba fica em segundo plano/minimizada o Chrome corta o
  // requestAnimationFrame e os timers da página pra ~1x por segundo (era isso que travava a live).
  // Timers de Worker não sofrem esse corte, então o desenho continua a 30fps em qualquer aba.
  useEffect(() => {
    const ctx = cvRef.current.getContext('2d'); let raf = 0, last = 0, dead = false;
    const tick = () => {
      if (dead) return;
      const ms = performance.now();
      if (ms - last < 32) return; // ~30fps (a 60Hz pula um frame)
      last = ms;
      drawFrame(ctx, st.current);
      try { trackRef.current?.requestFrame(); } catch { /* sem track ainda */ }
    };
    const loop = () => { raf = requestAnimationFrame(loop); tick(); };
    raf = requestAnimationFrame(loop);
    let wk = null, wurl = '';
    try {
      wurl = URL.createObjectURL(new Blob(['let id;onmessage=e=>{clearInterval(id);if(e.data==="go")id=setInterval(()=>postMessage(1),8);};'], { type: 'text/javascript' }));
      wk = new Worker(wurl);
      wk.onmessage = tick;
      wk.postMessage('go');
    } catch { /* sem worker: cai no timer normal */ }
    const bg = wk ? 0 : setInterval(tick, 33);
    return () => { dead = true; cancelAnimationFrame(raf); clearInterval(bg); if (wk) wk.terminate(); if (wurl) URL.revokeObjectURL(wurl); };
  }, []);

  // sino quando a luta começa
  const ph = cur ? phaseOf(cur) : 'idle';
  const lastPh = useRef(ph);
  useEffect(() => { if (lastPh.current !== ph && (ph === 'fight' || ph === 'over')) sfxBell(); lastPh.current = ph; }, [ph]);
  useTick(1000);

  const start = async () => {
    setErr('');
    if (!/^https?:\/\//.test(url)) { setErr('Cola a URL WHIP do MediaMTX (ex: http://localhost:8888/uft/whip).'); return; }
    try { localStorage.setItem('uft_whip', url); } catch { /* ok */ }
    // se já existir uma captura antiga, encerra antes de abrir outra
    trackRef.current = null;
    try { capRef.current?.getTracks().forEach(t => t.stop()); } catch { /* ok */ }
    capRef.current = null;
    wantRef.current = true;
    try {
      // recarregar a página zera a "permissão de som" do Chrome: se o áudio estiver bloqueado,
      // o relay entra com silêncio (a live não cai) e no primeiro clique/servidor o som é religado
      const acx = ac();
      if (acx && acx.state !== 'running') { try { await acx.resume(); } catch { /* bloqueado */ } }
      setSoundOff(!!acx && acx.state !== 'running');
      // captureStream(0) + track.requestFrame(): cada quadro desenhado vira exatamente um quadro enviado,
      // mesmo com a aba escondida (o captureStream(30) dependia do compositor e sumia em segundo plano)
      const cv = cvRef.current;
      let v = cv.captureStream(0); let vt = v.getVideoTracks()[0];
      if (!vt || typeof vt.requestFrame !== 'function') { try { v.getTracks().forEach(t => t.stop()); } catch { /* ok */ } v = cv.captureStream(30); vt = v.getVideoTracks()[0]; }
      capRef.current = v; trackRef.current = vt && typeof vt.requestFrame === 'function' ? vt : null;
      try { trackRef.current?.requestFrame(); } catch { /* ok */ }
      const a = audioStream(); a?.getAudioTracks().forEach(tr => v.addTrack(tr));
      setState('conectando');
      const pub = await whipPublish(url, v, (s) => {
        setState(s);
        if ((s === 'failed' || s === 'disconnected') && conn.current) setTimeout(() => { if (conn.current) { conn.current.stop(); conn.current = null; start(); } }, 5000);
      });
      conn.current = pub;
      setLive(true);
      // mostra a qualidade real que está saindo do navegador (resolução, fps, bitrate)
      clearInterval(statsT.current);
      let last = { t: performance.now(), bytes: 0 };
      statsT.current = setInterval(async () => {
        if (!conn.current || conn.current.pc !== pub.pc) return;
        try {
          const rep = await pub.pc.getStats(); let vstat = null;
          rep.forEach(r => { if (r.type === 'outbound-rtp' && r.kind === 'video') vstat = r; });
          if (!vstat) return;
          const nt = performance.now(), db = (vstat.bytesSent || 0) - last.bytes, dt = (nt - last.t) / 1000;
          if (dt <= 0) return;
          last = { t: nt, bytes: vstat.bytesSent || 0 };
          setQos({ w: vstat.frameWidth || 0, h: vstat.frameHeight || 0, fps: Math.round(vstat.framesPerSecond || 0), kbps: Math.round(db * 8 / dt / 1000) });
        } catch { /* ignora */ }
      }, 3000);
      try { wake.current = await navigator.wakeLock?.request('screen'); } catch { /* sem trava de tela */ }
      trackAction('uft_live_start');
    } catch (e) { setErr(e.message || 'Não conectou.'); setState('parado'); }
  };
  const stop = async () => {
    wantRef.current = false;
    clearInterval(statsT.current); setQos(null); trackRef.current = null;
    try { capRef.current?.getTracks().forEach(t => t.stop()); } catch { /* ok */ }
    capRef.current = null;
    const c = conn.current; conn.current = null; await c?.stop(); setLive(false); setState('parado'); wake.current?.release?.();
  };
  useEffect(() => () => {
    clearInterval(statsT.current); trackRef.current = null;
    try { capRef.current?.getTracks().forEach(t => t.stop()); } catch { /* ok */ }
    capRef.current = null; conn.current?.stop();
  }, []);
  // som bloqueado pelo navegador (página recarregada sem clique): no primeiro toque, libera o áudio e reconecta
  useEffect(() => {
    if (!soundOff) return;
    const wakeSound = () => {
      const c = ac(); if (!c) return;
      c.resume().then(() => {
        if (c.state !== 'running') return;
        setSoundOff(false);
        if (wantRef.current && conn.current) {
          const old = conn.current; conn.current = null; old.stop();
          setTimeout(() => { if (wantRef.current && !conn.current) start(); }, 350);
        }
      }).catch(() => {});
    };
    window.addEventListener('pointerdown', wakeSound, true);
    window.addEventListener('keydown', wakeSound, true);
    return () => { window.removeEventListener('pointerdown', wakeSound, true); window.removeEventListener('keydown', wakeSound, true); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soundOff]);
  // liga sozinho ao abrir a página (se já tiver URL WHIP salva)
  const [auto, setAuto] = useState(() => { try { return localStorage.getItem('uft_auto') !== '0'; } catch { return true; } });
  const autoRef = useRef(false);
  useEffect(() => {
    if (autoRef.current || !auto || live || !/^https?:\/\//.test(url)) return;
    autoRef.current = true;
    const t = setTimeout(() => { if (!conn.current) start(); }, 1200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, url, live]);

  return (
    <Shell Header={Header}>
      {curId && <StudioFeed key={curId} id={curId} onData={onData} />}
      <div className="uft-wrap" style={{ maxWidth: 1100, margin: '0 auto', padding: '2rem 1rem 4rem' }}>
        <Link to="/uft" className="h3-k" style={{ textDecoration: 'none' }}>← UFT</Link>
        <h1 className="h3-logo" style={{ fontSize: 'clamp(2.4rem,6vw,4rem)', margin: '.3rem 0' }}>ESTÚDIO DA LIVE</h1>
        <p className="uft-muted">Esta aba manda as lutas pro YouTube em <b style={{ color: '#ffcc0d' }}>4K (3840×2160, 30fps)</b>, sem OBS. Pra segurar 30fps redondos neste PC, a captura sai em 2560×1440 e a placa de vídeo (QSV) amplia pra 4K no relay. Pode deixar em outra aba ou minimizada num computador ligado na tomada (Chrome) — continua transmitindo. Quando não tem luta ao vivo, entram as reprises das batalhas que já rolaram. O público assiste em <b>/live</b> — esta página do estúdio é só sua.</p>
        <canvas ref={cvRef} width={W * OUT_SCALE} height={H * OUT_SCALE} style={{ width: '100%', aspectRatio: '16/9', borderRadius: 14, border: '2px solid #ffcc0d', background: '#000', display: 'block', margin: '1rem 0' }} />
        <div style={{ display: 'flex', gap: '.6rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <input type="password" value={url} onChange={e => setUrl(e.target.value.trim())} placeholder="http://localhost:8888/uft/whip" disabled={live}
            style={{ flex: '1 1 340px', padding: '.8rem 1rem', borderRadius: 10, border: '1px solid rgba(255,255,255,.2)', background: '#0d0d0d', color: '#fff' }} />
          {!live ? <button className="btn3" onClick={start}>📡 Começar a live</button> : <button className="btn3 ghost" onClick={stop}>■ Parar</button>}
          <span style={{ fontWeight: 800, color: live && state === 'connected' ? '#22c55e' : '#ffcc0d' }}>{live && state === 'connected' ? '● NO AR' : state}</span>
          {qos && qos.w > 0 && <span className="uft-muted" style={{ fontSize: '.78rem', fontWeight: 800 }}>· captura {qos.w}x{qos.h} · {qos.fps}fps · {qos.kbps} kbps → YouTube 4K</span>}
        </div>
        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center', marginTop: '.7rem' }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '.4rem', fontSize: '.78rem', fontWeight: 800, color: 'rgba(255,255,255,.75)', cursor: 'pointer' }}>
            <input type="checkbox" checked={auto} onChange={e => { const v = e.target.checked; setAuto(v); try { localStorage.setItem('uft_auto', v ? '1' : '0'); } catch { /* ok */ } }} /> Iniciar sozinho ao abrir
          </label>
          <span className="uft-muted" style={{ fontSize: '.76rem' }}>{liveOnAir.length > 1 ? `● ${liveOnAir.length} lutas ao vivo — o estúdio reveza entre elas a cada 18s` : rep ? `Sem luta ao vivo — no ar a reprise de ${rep.a_name || '?'} × ${rep.b_name || '?'} (troca a cada ${REPLAY_SEC}s)` : 'As lutas entram sozinhas no ar, uma atrás da outra (ou várias juntas). Sem luta ao vivo, rodam as reprises das que já rolaram.'}</span>
        </div>
        {err && <p style={{ color: '#ff6b6b', fontWeight: 700 }}>{err}</p>}
        {soundOff && live && <p style={{ color: '#ffcc0d', fontWeight: 800, fontSize: '.86rem', margin: '.6rem 0 0' }}>🔇 O Chrome bloqueou o som porque a página foi recarregada sem clique. Clica em qualquer lugar desta página que o áudio entra na live na hora.</p>}
        <div className="uft-note" style={{ marginTop: '1.5rem', lineHeight: 1.7 }}>
          <b>Como funciona (sem OBS e sem Cloudflare):</b><br />
          1. No computador, rode o <code>mediamtx.exe</code> (pasta do MediaMTX). Deixe a janela aberta.<br />
          2. No <code>mediamtx.yml</code>, o MediaMTX recebe o vídeo daqui, a placa de vídeo amplia pra 4K e converte pra H.264/AAC, repassando pro YouTube (RTMP com a chave da live).<br />
          3. Cole aqui a URL WHIP do MediaMTX: <code>http://localhost:8888/uft/whip</code> (fica salva neste navegador).<br />
          4. Clique em <b>Começar a live</b>. Quando ficar <b>● NO AR</b> e aparecer <b>30fps · ~10.000 kbps → YouTube 4K</b> do lado, abre o YouTube Studio e confere a prévia em 10-30 segundos.<br />
          5. Pode trocar de aba ou minimizar — o estúdio continua transmitindo em segundo plano. O público assiste em <b>/live</b>.
        </div>
      </div>
    </Shell>
  );
}

// ============ LIVE PÚBLICA (página de quem está assistindo) ============
// O canal do YouTube onde a transmissão vai ao ar (embed da live atual, sem expor chave/WHIP)
const YT_CHANNEL = 'UC0mveXA8BJgaZMa6A5BdZ4g';
const YT_EMBED = `https://www.youtube.com/embed/live_stream?channel=${YT_CHANNEL}`;
const YT_LIVE_PAGE = 'https://www.youtube.com/@mestresdatattoo/live';

const LiveFighter = ({ b, s, win }) => (
  <div style={{ textAlign: 'center', minWidth: 0 }}>
    <div style={{ width: 88, height: 88, borderRadius: 14, margin: '0 auto .45rem', background: `#140b22 center/cover url("${b?.[s + '_photo'] || ''}")`, border: `2px solid ${win ? '#ffcc0d' : s === 'a' ? '#ff7a1a' : '#b14bff'}`, boxShadow: win ? '0 0 22px rgba(255,204,13,.45)' : 'none' }} />
    <b style={{ display: 'block', fontFamily: 'Anton,Impact,sans-serif', letterSpacing: '.03em', fontSize: '.95rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{b?.[s + '_ig'] ? '@' + b[s + '_ig'] : b?.[s + '_name'] || '?'}</b>
    <small style={{ color: 'rgba(255,255,255,.55)', fontSize: '.66rem', textTransform: 'uppercase', fontWeight: 800 }}>{b?.[s + '_label'] || ''}</small>
  </div>
);

export function UFTLive({ Header }) {
  const { user } = useUser();
  const { list, scores, off } = useBattles();
  useTick(1000);
  useEffect(() => { autopilot(); const t = setInterval(autopilot, 10000); return () => clearInterval(t); }, []);
  const email = user?.primaryEmailAddress?.emailAddress;
  const isAdmin = !!email && ADMIN_EMAILS.includes(email);
  const live = (list || []).filter(b => b.status === 'live');
  const onAir = live.filter(b => phaseOf(b) === 'fight' || phaseOf(b) === 'countdown').sort((x, y) => new Date(x.starts_at) - new Date(y.starts_at));
  const current = pickCurrent(list);
  const others = onAir.filter(b => b.id !== current?.id);
  const queue = (list || []).filter(b => b.status === 'ready' && b.b_photo).sort((x, y) => new Date(x.created_at) - new Date(y.created_at));
  // batalhas que já rolaram: quando não tem luta ao vivo, a transmissão mostra as reprises delas
  const past = (list || []).filter(b => b.status === 'live' && phaseOf(b) === 'over' && scores[b.id] && (scores[b.id].a + scores[b.id].b) > 0).sort((x, y) => new Date(y.ends_at) - new Date(x.ends_at)).slice(0, 6);
  const curPh = current ? phaseOf(current) : 'idle';
  const curLive = current && (curPh === 'fight' || curPh === 'countdown');
  const sc = current && scores[current.id] ? scores[current.id] : { a: 0, b: 0, voters: 0 };
  const left = current && curLive ? Math.max(0, Math.ceil((new Date(curPh === 'countdown' ? current.starts_at : current.ends_at) - now()) / 1000)) : 0;
  const winner = curPh === 'over' && current ? (sc.a === sc.b ? null : sc.a > sc.b ? 'a' : 'b') : null;
  const statusTxt = curPh === 'countdown' ? `Começa em ${fmtLeft(left)}` : curPh === 'fight' ? `No ar · ${fmtLeft(left)} restantes` : curPh === 'over' ? 'Luta encerrada' : 'Intervalo';
  return (
    <Shell Header={Header}>
      <section className="uft-hero" style={{ paddingBottom: '1.2rem' }}>
        <div className="uft-wrap" style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
          <div>
            <span className="uft-kick">Transmissão 24h · Mestres da Tattoo</span>
            <h1 className="uft-logo" style={{ fontSize: 'clamp(2.2rem,6vw,4rem)', margin: '.15rem 0 .2rem' }}>UFT <span className="r">AO VIVO</span></h1>
            <p className="uft-muted" style={{ margin: 0, maxWidth: 640 }}>Assiste à transmissão no player abaixo, entra na luta e bate pelo teu lado. O ringue roda 24 horas direto do canal Mestres da Tattoo.</p>
          </div>
          <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '.45rem', fontWeight: 900, fontSize: '.8rem', color: onAir.length ? '#ff6b6b' : 'rgba(255,255,255,.65)' }}>
              <i style={{ width: 9, height: 9, borderRadius: '50%', background: onAir.length ? '#ff3b30' : '#666', display: 'inline-block', boxShadow: onAir.length ? '0 0 0 4px rgba(255,59,48,.2)' : 'none' }} />
              {onAir.length ? `${onAir.length} luta${onAir.length > 1 ? 's' : ''} ao vivo agora` : 'Aguardando a próxima luta'}
            </span>
            {isAdmin && <Link className="uft-btn ghost sm" to="/uft/estudio"><Radio size={13} /> Estúdio</Link>}
            {isAdmin && <Link className="uft-btn ghost sm" to="/uft/b/demo"><FlaskConical size={13} /> Testar todas as cartas</Link>}
          </div>
        </div>
      </section>

      <div className="uft-wrap" style={{ paddingBottom: '5rem' }}>
        {off && <div className="uft-note" style={{ marginBottom: '1rem' }}>O UFT está com dificuldade de conectar no banco agora. Tenta recarregar em instantes.</div>}
        <div className="uft-live-grid">
          <div>
            <div className="uft-live-frame">
              <iframe
                src={YT_EMBED}
                title="UFT ao vivo no YouTube"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
              />
            </div>
            <div style={{ display: 'flex', gap: '.55rem', flexWrap: 'wrap', alignItems: 'center', marginTop: '.9rem' }}>
              {current && <Link className="uft-btn red" to={`/uft/b/${current.id}`}><Swords size={15} /> Entrar na luta e bater</Link>}
              <a className="uft-btn ghost" href={YT_LIVE_PAGE} target="_blank" rel="noreferrer">▶ Abrir no YouTube</a>
              <Link className="uft-btn ghost" to="/uft"><Swords size={15} /> Ver o ringue</Link>
            </div>
            <p className="uft-muted" style={{ fontSize: '.78rem', margin: '.7rem 0 0' }}>
              O player mostra a transmissão ao vivo do canal. Quando não tem luta rolando, a transmissão passa as reprises das batalhas que já aconteceram. Se aparecer que a live está offline, o ringue entra no ar de novo em instantes — deixa essa página aberta.
            </p>
          </div>

          <aside style={{ display: 'grid', gap: '1rem' }}>
            <div className="uft-card" style={{ borderColor: 'rgba(255,204,13,.3)' }}>
              <small style={{ color: '#ffcc0d', fontWeight: 900, letterSpacing: '.18em', fontSize: '.64rem', textTransform: 'uppercase' }}>{curLive ? 'Agora no ringue' : curPh === 'over' ? 'Acabou de acontecer' : 'Ringue'}</small>
              {current ? (
                <>
                  <h3 style={{ fontFamily: 'Anton,Impact,sans-serif', fontSize: '1.4rem', margin: '.25rem 0 .8rem', letterSpacing: '.02em' }}>{current.theme}</h3>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', gap: '.5rem', alignItems: 'center' }}>
                    <LiveFighter b={current} s="a" win={winner === 'a'} />
                    <div style={{ textAlign: 'center' }}>
                      <b style={{ fontFamily: 'Anton,Impact,sans-serif', fontSize: '1.1rem', color: '#ffcc0d' }}>VS</b>
                      <div style={{ fontFamily: 'Anton,Impact,sans-serif', fontSize: '1.05rem', marginTop: '.2rem' }}>{sc.a} <span style={{ opacity: .5 }}>×</span> {sc.b}</div>
                    </div>
                    <LiveFighter b={current} s="b" win={winner === 'b'} />
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '.6rem', flexWrap: 'wrap', margin: '.85rem 0' }}>
                    <span style={{ fontWeight: 900, fontSize: '.78rem', color: curLive ? '#ff6b6b' : 'rgba(255,255,255,.7)' }}>{curLive ? '● ' : ''}{statusTxt}</span>
                    <span className="uft-muted" style={{ fontSize: '.75rem' }}>{sc.voters || 0} na luta</span>
                  </div>
                  <Link className="uft-btn red" to={`/uft/b/${current.id}`} style={{ width: '100%', justifyContent: 'center' }}><Swords size={15} /> Entrar na luta e bater</Link>
                </>
              ) : (
                <>
                  <h3 style={{ fontFamily: 'Anton,Impact,sans-serif', fontSize: '1.3rem', margin: '.3rem 0 .4rem' }}>O ringue já volta</h3>
                  <p className="uft-muted" style={{ margin: '0 0 .8rem', fontSize: '.85rem' }}>{queue.length ? `Tem ${queue.length} luta${queue.length > 1 ? 's' : ''} na fila. A próxima entra no ar em instantes.` : 'Chama um tatuador pro desafio e coloca a próxima luta no ar.'}</p>
                  <Link className="uft-btn ghost sm" to="/uft/desafio"><Swords size={13} /> Lançar desafio</Link>
                </>
              )}
            </div>

            {others.length > 0 && (
              <div className="uft-card">
                <b style={{ display: 'block', fontFamily: 'Anton,Impact,sans-serif', fontSize: '1.05rem', letterSpacing: '.04em', marginBottom: '.6rem' }}>Outras lutas ao vivo</b>
                <div className="uft-list">{others.map(b => <MiniBattle key={b.id} b={b} score={scores[b.id]} />)}</div>
              </div>
            )}

            {queue.length > 0 && (
              <div className="uft-card">
                <b style={{ display: 'block', fontFamily: 'Anton,Impact,sans-serif', fontSize: '1.05rem', letterSpacing: '.04em', marginBottom: '.6rem' }}>Próximas na fila</b>
                <div className="uft-list">{queue.slice(0, 4).map(b => <MiniBattle key={b.id} b={b} />)}</div>
              </div>
            )}

            {past.length > 0 && (
              <div className="uft-card">
                <b style={{ display: 'block', fontFamily: 'Anton,Impact,sans-serif', fontSize: '1.05rem', letterSpacing: '.04em', marginBottom: '.15rem' }}>Já rolaram no ringue</b>
                <span className="uft-muted" style={{ display: 'block', fontSize: '.72rem', marginBottom: '.6rem' }}>Entram no ar em reprise quando não tem luta ao vivo</span>
                <div className="uft-list">{past.map(b => <MiniBattle key={b.id} b={b} score={scores[b.id]} />)}</div>
              </div>
            )}

            <div className="uft-card">
              <b style={{ display: 'block', fontFamily: 'Anton,Impact,sans-serif', fontSize: '1.05rem', letterSpacing: '.04em', marginBottom: '.35rem' }}>Tá assistindo? Entra na luta</b>
              <p className="uft-muted" style={{ margin: '0 0 .7rem', fontSize: '.84rem' }}>Toca no teu lado e bate pra somar golpes. No fim da luta você abre um pacote de 5 cartas de tarô.</p>
              <div style={{ display: 'flex', gap: '.45rem', flexWrap: 'wrap' }}>
                <Link className="uft-btn sm" to="/uft/desafio">Desafiar alguém</Link>
                <Link className="uft-btn ghost sm" to="/uft/market"><Ic n="moedas" /> Mercado</Link>
                <Link className="uft-btn ghost sm" to="/uft/album"><Ic n="cartas" /> Álbum</Link>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </Shell>
  );
}

// ============ ESTÚDIO DA LIVE (só admin) ============
// O público assiste em /live (ou /uft/live). O estúdio com a URL WHIP e os controles fica aqui,
// em /uft/estudio, e só abre para o e-mail admin — visitante nenhum consegue mexer na transmissão.
export function UFTStudio({ Header }) {
  const { isLoaded, isSignedIn, user } = useUser();
  if (!isLoaded) return <Shell Header={Header}><div className="uft-wrap" style={{ padding: '10rem 1.2rem', textAlign: 'center' }}><p className="uft-muted">Carregando...</p></div></Shell>;
  const email = user?.primaryEmailAddress?.emailAddress;
  const isAdmin = isSignedIn && ADMIN_EMAILS.includes(email);
  if (!isAdmin) {
    return (
      <Shell Header={Header}>
        <div className="uft-wrap" style={{ maxWidth: 560, margin: '0 auto', padding: '8rem 1.2rem 5rem', textAlign: 'center' }}>
          <div className="uft-card">
            <div className="so-big"><Lock size={30} /></div>
            <h1 style={{ fontFamily: 'Anton,Impact,sans-serif', fontSize: '2rem', margin: '.5rem 0' }}>ESTÚDIO RESTRITO</h1>
            <p className="uft-muted">O estúdio é só do operador da live. Pra assistir à transmissão, abre a página ao vivo.</p>
            <Link className="uft-btn red" to="/uft/live"><Tv size={15} /> Assistir ao vivo</Link>
          </div>
        </div>
      </Shell>
    );
  }
  return <UFTStudioInner Header={Header} />;
}

// Selo flutuante "AO VIVO" em todas as páginas do site
export function UFTLiveBadge() {
  const { pathname } = useLocation();
  const [b, setB] = useState(null);
  const [hide, setHide] = useState(null);
  useTick(1000);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      autopilot();
      const { data } = await supabase.from('uft_battles').select('id,theme,a_name,b_name,a_photo,b_photo,status,starts_at,ends_at').eq('status', 'live').gte('ends_at', new Date().toISOString()).order('starts_at', { ascending: true }).limit(3);
      if (alive) setB((data || []).find(x => new Date(x.starts_at) - now() < 5 * 60000) || null);
    };
    load();
    const ch = supabase.channel('uft-badge').on('postgres_changes', { event: '*', schema: 'public', table: 'uft_battles' }, load).subscribe();
    const t = setInterval(load, 12000);
    return () => { alive = false; supabase.removeChannel(ch); clearInterval(t); };
  }, []);
  if (!b || hide === b.id || pathname.startsWith('/uft') || pathname.startsWith('/admin')) return null;
  const ph = phaseOf(b); if (ph !== 'fight' && ph !== 'countdown') return null;
  const left = Math.ceil((new Date(ph === 'fight' ? b.ends_at : b.starts_at) - now()) / 1000);
  return (
    <>
      <style>{BADGE_CSS}</style>
      <Link className="ux-float" to={`/uft/b/${b.id}`} onClick={() => trackAction('uft_badge', b.theme)}>
        <span className="ph"><span style={{ backgroundImage: `url("${b.a_photo}")` }} /><span style={{ backgroundImage: `url("${b.b_photo}")` }} /></span>
        <span className="tx"><small><i /> {ph === 'fight' ? 'UFT AO VIVO' : 'UFT VAI COMEÇAR'}</small><b>{first(b.a_name)} x {first(b.b_name)}</b><span style={{ fontSize: '.72rem', opacity: .7 }}>Toca pra entrar na luta</span></span>
        <span className="tm">{ph === 'fight' ? left : `${fmtLeft(left)}`}</span>
        <button className="x" aria-label="Fechar" onClick={(e) => { e.preventDefault(); e.stopPropagation(); setHide(b.id); }}>✕</button>
      </Link>
    </>
  );
}

// ============ PAINEL DO JOGADOR (logado) ============
const scrollToSec = (id) => { try { document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch { /* ok */ } };
const fmtDate = (d) => { try { return new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }); } catch { return ''; } };

const DashTile = ({ ic, label, value, sub, onClick }) => (
  <div className={'uft-card d-tile' + (onClick ? ' click' : '')} onClick={onClick} role={onClick ? 'button' : undefined} tabIndex={onClick ? 0 : undefined} onKeyDown={onClick ? (e) => { if (e.key === 'Enter') onClick(); } : undefined}>
    <span className="so">{ic}</span>
    <span className="tx">
      <small>{label}</small>
      <b>{value}</b>
      {sub && <span>{sub}</span>}
    </span>
  </div>
);

const DashHead = ({ kicker, title, action }) => (
  <div className="dh">
    <div>
      <small>{kicker}</small>
      <h2>{title}</h2>
    </div>
    {action}
  </div>
);

export function UFTDashboard({ Header }) {
  const { user } = useUser();
  const navigate = useNavigate();
  const { list, scores, off } = useBattles();
  useTick(1000);
  const [bal, setBal] = useState(null);
  const [walOk, setWalOk] = useState(true);
  const [walOpen, setWalOpen] = useState(false);
  const [poOpen, setPoOpen] = useState(false);
  const [cards, setCards] = useState(null);
  const [listings, setListings] = useState([]);
  const [mktReady, setMktReady] = useState(true);
  const [myBattles, setMyBattles] = useState([]);
  const [myScores, setMyScores] = useState({});
  const [fighters, setFighters] = useState([]);

  useEffect(() => { autopilot(); const t = setInterval(autopilot, 8000); return () => clearInterval(t); }, []);

  const loadWallet = useCallback(() => {
    payApi(`?wallet=${encodeURIComponent(walletToken())}`)
      .then(j => { if (j.balance != null) { setBal(j.balance); setWalOk(true); } })
      .catch(() => setWalOk(false));
  }, []);
  useEffect(() => { loadWallet(); }, [loadWallet]);

  useEffect(() => {
    let alive = true;
    const d = demoCards();
    cardsOn().then(async (o) => {
      if (!alive) return;
      if (!o) { setCards(d); return; }
      try {
        const j = await cardsApi(`?wallet=${encodeURIComponent(walletToken())}`);
        if (alive) setCards([...(j.cards || []), ...d]);
      } catch { if (alive) setCards(d); }
    });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    let alive = true;
    fetch('/api/uft-market?list=1').then(r => r.json()).then(j => {
      if (!alive) return;
      setListings(j.listings || []);
      setMktReady(j.ready !== false);
    }).catch(() => { if (alive) setMktReady(false); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!user?.id) return undefined;
    let alive = true;
    supabase.from('uft_battles').select('*').or(`created_by.eq.${user.id},accepted_by.eq.${user.id}`).order('created_at', { ascending: false }).limit(30).then(async ({ data }) => {
      if (!alive) return;
      const rows = data || []; setMyBattles(rows);
      const ids = rows.map(r => r.id);
      if (!ids.length) { setMyScores({}); return; }
      const s = await supabase.from('uft_score').select('*').in('battle_id', ids);
      if (alive) setMyScores(Object.fromEntries((s.data || []).map(x => [x.battle_id, x])));
    });
    return () => { alive = false; };
  }, [user?.id]);

  useEffect(() => { supabase.from('uft_fighters').select('*').order('wins', { ascending: false }).order('taps', { ascending: false }).limit(5).then(({ data }) => setFighters(data || [])); }, []);

  const live = (list || []).filter(b => b.status === 'live');
  const current = pickCurrent(list);
  const liveNow = live.filter(b => phaseOf(b) !== 'over').sort((x, y) => new Date(x.starts_at) - new Date(y.starts_at));
  const otherLive = liveNow.filter(b => b.id !== current?.id);
  const queue = (list || []).filter(b => b.status === 'ready' && b.b_photo).sort((x, y) => new Date(x.created_at) - new Date(y.created_at));
  const scheduled = live.filter(b => phaseOf(b) === 'countdown' && b.id !== current?.id);
  const open = (list || []).filter(b => b.status === 'open');
  const finished = myBattles.filter(b => phaseOf(b) === 'over');
  let wins = 0, draws = 0;
  for (const b of finished) {
    const s = myScores[b.id]; if (!s) continue;
    if (s.a === s.b) { draws++; continue; }
    const side = b.created_by === user?.id ? 'a' : 'b';
    if ((side === 'a' && s.a > s.b) || (side === 'b' && s.b > s.a)) wins++;
  }
  const losses = Math.max(0, finished.length - wins - draws);
  const pct = finished.length ? Math.round((wins / finished.length) * 100) + '%' : '—';
  const nome = user?.firstName || (user?.fullName || '').split(' ')[0] || 'Tatuador';
  const email = user?.primaryEmailAddress?.emailAddress || '';
  const isAdmin = ADMIN_EMAILS.includes(email);
  const cardList = cards || [];
  const cntRar = (r) => cardList.filter(c => c.rarity === r).length;
  const topCards = [...cardList].sort((x, y) => RAR_ORDER.indexOf(x.rarity) - RAR_ORDER.indexOf(y.rarity)).slice(0, 6);
  const pills = [
    ['d-live', 'Ao vivo', 'live'], ['d-ring', 'Entrar na luta', 'luva'], ['d-market', 'Mercado', 'moedas'], ['d-wallet', 'Carteira', 'tinta'], ['d-invite', 'Convidar', 'medalha'],
    ['d-cards', 'Minhas cartas', 'cartas'], ['d-profile', 'Perfil', <User key="u" size={13} />], ['d-score', 'Placar', <BarChart3 key="p" size={13} />],
  ];

  return (
    <Shell Header={Header}>
      <section className="uft-hero" style={{ paddingBottom: '1.4rem' }}>
        <div className="uft-wrap" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1.2rem', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
            {user?.imageUrl
              ? <img src={user.imageUrl} alt="" style={{ width: 72, height: 72, borderRadius: '50%', objectFit: 'cover', border: '2px solid #ffcc0d', boxShadow: '0 0 24px rgba(255,204,13,.35)' }} />
              : <span style={{ width: 72, height: 72, borderRadius: '50%', display: 'grid', placeItems: 'center', background: '#ffcc0d', color: '#000', fontFamily: 'Anton,Impact,sans-serif', fontSize: '2rem' }}>{nome[0]?.toUpperCase()}</span>}
            <div>
              <span className="uft-kick">Painel do jogador · UFT</span>
              <h1 className="uft-logo" style={{ fontSize: 'clamp(2rem,5.5vw,3.6rem)', margin: '.15rem 0 .1rem' }}>E AÍ, <span className="r">{nome.toUpperCase()}</span></h1>
              <p className="uft-muted" style={{ margin: 0, fontSize: '.9rem' }}>Tuas lutas, tuas cartas, tua carteira e o ringue 24h em um lugar só.</p>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap' }}>
            <button className="uft-btn red" onClick={() => navigate('/uft/desafio')}><Swords size={15} /> Lançar desafio</button>
            <Link className="uft-btn" to="/uft/temporada"><Ic n="trofeu" /> Temporada 1</Link>
            <Link className="uft-btn ghost" to="/uft/album"><Ic n="cartas" /> Álbum</Link>
            <Link className="uft-btn ghost" to="/uft/market"><Ic n="moedas" /> Mercado</Link>
            <Link className="uft-btn ghost" to="/uft/live"><Tv size={15} /> Live 24h</Link>
            {isAdmin && <Link className="uft-btn ghost" to="/uft/estudio"><Radio size={15} /> Estúdio</Link>}
          </div>
        </div>
        <div className="uft-wrap" style={{ display: 'flex', gap: '.4rem', flexWrap: 'wrap', marginTop: '1.3rem' }}>
          {pills.map(([id, lb, ic]) => (
            <a key={id} href={'#' + id} onClick={(e) => { e.preventDefault(); scrollToSec(id); }}
              className="d-pill">{ic === 'live' ? <i className="dot-live" /> : typeof ic === 'string' ? <Ic n={ic} /> : ic} {lb}</a>
          ))}
        </div>
      </section>

      <div className="uft-wrap" style={{ paddingBottom: '5rem' }}>
        {off && <div className="uft-note" style={{ marginBottom: '1rem' }}>O UFT está com dificuldade de conectar no banco agora. Tenta recarregar em instantes.</div>}

        <div id="d-live" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: '.7rem', margin: '1rem 0 2.6rem', scrollMarginTop: '6.5rem' }}>
          <DashTile ic={<Ic n="tinta" />} label="Carteira" value={bal == null ? (walOk ? '...' : 'off') : brl(bal)} sub="em Tinta" onClick={() => scrollToSec('d-wallet')} />
          <DashTile ic={<Ic n="cartas" />} label="Cartas" value={cards === null ? '...' : cardList.length} sub={`${cntRar('lendaria') + cntRar('ultra')} lendária+`} onClick={() => scrollToSec('d-cards')} />
          <DashTile ic={<Ic n="luva" />} label="Minhas lutas" value={myBattles.length} sub={`${finished.length} encerradas`} onClick={() => scrollToSec('d-score')} />
          <DashTile ic={<Ic n="trofeu" />} label="Vitórias" value={wins} sub={finished.length ? `${pct} de aproveitamento` : 'bora pra primeira'} onClick={() => scrollToSec('d-score')} />
          <DashTile ic={<i className="dot-live big" />} label="Ao vivo agora" value={liveNow.length} sub={liveNow.length === 1 ? 'luta rolando' : 'lutas rolando'} onClick={() => scrollToSec('d-live')} />
        </div>

        {/* AO VIVO */}
        <section className="uft-sec" style={{ marginTop: 0 }}>
          <DashHead kicker="Transmissão 24h" title="Ao vivo agora" action={liveNow.length > 0 ? <span style={{ fontWeight: 900, color: '#ff6b6b', fontSize: '.85rem' }}>● {liveNow.length} luta{liveNow.length > 1 ? 's' : ''} no ar</span> : null} />
          {current ? <Arena id={current.id} />
            : list && (
              <div className="uft-card" style={{ textAlign: 'center', padding: '2.4rem 1.2rem' }}>
                <div style={{ fontSize: '2.6rem' }}><Ic n="luva" size="1.3em" /></div>
                <h3 className="c-big">Ringue vazio por enquanto</h3>
                <p className="uft-muted" style={{ maxWidth: 460, margin: '0 auto 1rem' }}>{queue.length ? `Tem ${queue.length} luta${queue.length > 1 ? 's' : ''} na fila. A próxima entra no ar em segundos — fica aqui.` : 'Chama um tatuador pro desafio e coloca a próxima luta no ar.'}</p>
                <button className="uft-btn red" onClick={() => navigate('/uft/desafio')}><Swords size={15} /> Lançar desafio</button>
              </div>
            )}
          {otherLive.length > 0 && (
            <>
              <p className="uft-muted" style={{ margin: '1.2rem 0 .6rem', fontWeight: 800, fontSize: '.82rem' }}>Outras lutas ao vivo agora — toca pra entrar e bater:</p>
              <div className="uft-list">{otherLive.map(b => <MiniBattle key={b.id} b={b} score={scores[b.id]} />)}</div>
            </>
          )}
        </section>

        {/* ENTRAR NA LUTA */}
        <section className="uft-sec" id="d-ring" style={{ scrollMarginTop: '6.5rem' }}>
          <DashHead kicker="Ringue" title="Entrar na luta" action={<button className="uft-btn red sm" onClick={() => navigate('/uft/desafio')}><Swords size={13} /> Lançar meu desafio</button>} />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', gap: '1rem' }}>
            <div className="uft-card">
              <h3 style={{ fontFamily: 'Anton,Impact,sans-serif', fontSize: '1.25rem', margin: '0 0 .7rem', letterSpacing: '.03em' }}>Na fila do ringue</h3>
              {(scheduled.length + queue.length) === 0
                ? <p className="uft-muted" style={{ margin: 0, fontSize: '.86rem' }}>Nenhuma luta na fila agora. Lança um desafio ou aceita um dos desafios abertos ao lado.</p>
                : <div className="uft-list">{[...scheduled, ...queue].slice(0, 6).map(b => <MiniBattle key={b.id} b={b} score={scores[b.id]} />)}</div>}
            </div>
            <div className="uft-card">
              <h3 style={{ fontFamily: 'Anton,Impact,sans-serif', fontSize: '1.25rem', margin: '0 0 .7rem', letterSpacing: '.03em' }}>Desafios pra aceitar</h3>
              {open.length === 0
                ? <p className="uft-muted" style={{ margin: 0, fontSize: '.86rem' }}>Nenhum desafio aberto esperando adversário. Chama alguém no Instagram e manda teu link de desafio.</p>
                : <div style={{ display: 'grid', gap: '.6rem' }}>
                  {open.slice(0, 6).map(b => (
                    <div key={b.id} style={{ display: 'flex', alignItems: 'center', gap: '.75rem', flexWrap: 'wrap', background: '#08080b', border: '1px solid rgba(255,255,255,.08)', borderRadius: 12, padding: '.6rem .7rem' }}>
                      <span style={{ width: 46, height: 46, borderRadius: 10, flex: '0 0 auto', border: '1px solid rgba(255,204,13,.5)', background: `#2a1000 center/cover url("${b.a_photo || ''}")` }} />
                      <span style={{ flex: '1 1 140px', minWidth: 0 }}>
                        <b style={{ display: 'block', fontFamily: 'Anton,Impact,sans-serif', letterSpacing: '.03em' }}>{b.theme}</b>
                        <small style={{ color: 'rgba(255,255,255,.6)' }}>{b.a_name}{b.a_ig ? ' · @' + b.a_ig : ''}{b.b_ig ? ` desafiou @${b.b_ig}` : ''}</small>
                      </span>
                      {b.created_by === user?.id
                        ? <span style={{ color: '#ffcc0d', fontWeight: 800, fontSize: '.76rem' }}>Teu desafio · aguardando aceite</span>
                        : <Link className="uft-btn red sm" to={`/uft/aceitar/${b.id}`}><Swords size={13} /> Aceitar</Link>}
                    </div>
                  ))}
                </div>}
            </div>
          </div>
        </section>

        {/* MERCADO */}
        <section className="uft-sec" id="d-market" style={{ scrollMarginTop: '6.5rem' }}>
          <DashHead kicker="Cartas dos jogadores" title="Mercado" action={<div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap' }}><Link className="uft-btn sm" to="/uft/market">Abrir mercado</Link><Link className="uft-btn ghost sm" to="/uft/market">Vender cartas</Link></div>} />
          {!mktReady && <div className="uft-note" style={{ marginBottom: '1rem' }}>O mercado está temporariamente desligado. Tenta de novo em instantes.</div>}
          {listings.length === 0 ? (
            <div className="uft-card" style={{ textAlign: 'center', padding: '1.8rem 1.2rem' }}>
              <p className="uft-muted" style={{ margin: '0 0 .9rem' }}>Nenhuma carta à venda agora. Abre teu pacote no fim da luta e sê o primeiro a anunciar.</p>
              <Link className="uft-btn ghost sm" to="/uft/market">Ver o mercado</Link>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(140px,1fr))', gap: '1.1rem' }}>
              {listings.slice(0, 8).map(l => {
                const primeira = (l.cards && l.cards[0]) || {};
                const qtd = l.cards_count || (l.cards ? l.cards.length : 1) || 1;
                return (
                  <Link key={l.id} to="/uft/market" style={{ textDecoration: 'none', color: '#fff' }}>
                    <div style={{ maxWidth: 180, margin: '0 auto', position: 'relative' }}>
                      <TarotCard o={{ card_key: primeira.card_key || l.card_key, rarity: l.rarity, power: primeira.power || 0, id: primeira.id || ('dl' + l.id) }} small />
                      <div className="d-price">{brl(l.price_brl_cents)}</div>
                      {qtd > 1 && <span style={{ position: 'absolute', top: 6, left: 6, background: '#ffcc0d', color: '#000', borderRadius: 4, padding: '.1rem .35rem', fontSize: '.55rem', fontWeight: 900 }}>lote de {qtd}</span>}
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        {/* CARTEIRA */}
        <section className="uft-sec" id="d-wallet" style={{ scrollMarginTop: '6.5rem' }}>
          <DashHead kicker="Tinta" title="Carteira" />
          <div className="uft-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap', borderColor: 'rgba(255,204,13,.3)', background: 'linear-gradient(135deg,rgba(255,204,13,.08),#0b0b0f 55%)' }}>
            <div>
              <small style={{ color: 'rgba(255,255,255,.55)', fontWeight: 800, letterSpacing: '.14em', fontSize: '.66rem', textTransform: 'uppercase' }}>Saldo em Tinta</small>
              <div style={{ fontFamily: 'Anton,Impact,sans-serif', fontSize: 'clamp(2rem,5vw,3rem)', color: '#ffcc0d', lineHeight: 1.05 }}>{!walOk ? 'indisponível' : bal == null ? '...' : brl(bal)}</div>
              <small style={{ color: 'rgba(255,255,255,.6)', fontSize: '.78rem' }}>1 Tinta = R$ 0,01 · 70% de cada venda no mercado e os prêmios caem aqui e podem virar PIX · Tinta da recarga serve pros golpes especiais</small>
            </div>
            <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap' }}>
              <button className="uft-btn" onClick={() => setWalOpen(true)}><Ic n="tinta" /> Recarregar com PIX</button>
              <button className="uft-btn ghost" onClick={() => setPoOpen(true)}><Ic n="moedas" /> Sacar por PIX</button>
              <Link className="uft-btn ghost" to="/uft/market"><Ic n="moedas" /> Ver mercado</Link>
            </div>
          </div>
          {isAdmin && <AdminPayouts />}
        </section>

        <section className="uft-sec" id="d-invite" style={{ scrollMarginTop: '6.5rem' }}>
          <DashHead kicker="Convites" title="Traz tua galera" />
          <InviteBox />
        </section>

        {/* MINHAS CARTAS */}
        <section className="uft-sec" id="d-cards" style={{ scrollMarginTop: '6.5rem' }}>
          <DashHead kicker="Arcanos da Tinta" title="Minhas cartas" action={<div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap' }}><Link className="uft-btn sm" to="/uft/album">Ver álbum</Link><Link className="uft-btn ghost sm" to="/uft/market">Vender cartas</Link></div>} />
          <div style={{ display: 'flex', gap: '.45rem', flexWrap: 'wrap', marginBottom: '1.1rem' }}>
            {RAR_ORDER.map(r => (
              <span key={r} className={'d-chip' + (r === 'lendaria' || r === 'ultra' ? ' hi' : '')}>
                {RARITY[r].label} <b>{cards === null ? '…' : cntRar(r)}</b>
              </span>
            ))}
          </div>
          {cards === null ? <p className="uft-muted">Carregando cartas...</p>
            : topCards.length === 0 ? (
              <div className="uft-card" style={{ textAlign: 'center', padding: '1.8rem 1.2rem' }}>
                <p className="uft-muted" style={{ margin: '0 0 .9rem' }}>Tu ainda não tem cartas. Entra numa luta ao vivo, bate no teu lado e abre o pacote de 5 cartas no fim — ou treina no ringue de treino.</p>
                <button className="uft-btn red sm" onClick={() => scrollToSec('d-live')}>Ir pro ringue</button>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(135px,1fr))', gap: '1rem' }}>
                {topCards.map(c => (
                  <Link key={c.id} to="/uft/album" style={{ textDecoration: 'none', color: '#fff', maxWidth: 170, width: '100%', margin: '0 auto', display: 'block' }}>
                    <TarotCard o={c} small />
                  </Link>
                ))}
              </div>
            )}
        </section>

        {/* PERFIL */}
        <section className="uft-sec" id="d-profile" style={{ scrollMarginTop: '6.5rem' }}>
          <DashHead kicker="Conta" title="Meu perfil" />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))', gap: '1rem' }}>
            <div className="uft-card" style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
              {user?.imageUrl
                ? <img src={user.imageUrl} alt="" style={{ width: 64, height: 64, borderRadius: '50%', objectFit: 'cover', border: '2px solid #ffcc0d', flex: '0 0 auto' }} />
                : <span style={{ width: 64, height: 64, borderRadius: '50%', display: 'grid', placeItems: 'center', background: '#ffcc0d', color: '#000', fontFamily: 'Anton,Impact,sans-serif', fontSize: '1.8rem', flex: '0 0 auto' }}>{nome[0]?.toUpperCase()}</span>}
              <div style={{ minWidth: 0 }}>
                <b style={{ display: 'block', fontFamily: 'Anton,Impact,sans-serif', fontSize: '1.3rem', letterSpacing: '.03em' }}>{user?.fullName || nome}</b>
                {email && <span style={{ display: 'block', color: 'rgba(255,255,255,.6)', fontSize: '.82rem', wordBreak: 'break-all' }}>{email}</span>}
                <small style={{ color: 'rgba(255,255,255,.45)', fontSize: '.74rem' }}>No UFT desde {fmtDate(user?.createdAt)}</small>
              </div>
            </div>
            <div className="uft-card">
              <b className="c-t">Atalhos</b>
              <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap' }}>
                <button className="uft-btn red sm" onClick={() => navigate('/uft/desafio')}><Swords size={13} /> Desafiar</button>
                <Link className="uft-btn ghost sm" to="/uft/album"><Ic n="cartas" /> Álbum</Link>
                <Link className="uft-btn ghost sm" to="/uft/market"><Ic n="moedas" /> Mercado</Link>
                <Link className="uft-btn ghost sm" to="/uft/live"><Tv size={13} /> Página da live</Link>
                {isAdmin && <Link className="uft-btn ghost sm" to="/uft/estudio"><Radio size={13} /> Estúdio da live</Link>}
              </div>
            </div>
          </div>
          {myBattles.length > 0 && (
            <>
              <p className="uft-muted" style={{ margin: '1.2rem 0 .6rem', fontWeight: 800, fontSize: '.82rem' }}>Minhas últimas lutas</p>
              <div className="uft-list">{myBattles.slice(0, 6).map(b => <MiniBattle key={b.id} b={b} score={myScores[b.id] || scores[b.id]} />)}</div>
            </>
          )}
        </section>

        {/* PLACAR */}
        <section className="uft-sec" id="d-score" style={{ scrollMarginTop: '6.5rem' }}>
          <DashHead kicker="Desempenho" title="Meu placar" />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(140px,1fr))', gap: '.7rem', marginBottom: '1.4rem' }}>
            <DashTile ic={<Ic n="luva" />} label="Lutas" value={myBattles.length} />
            <DashTile ic={<Ic n="trofeu" />} label="Vitórias" value={wins} />
            <DashTile ic={<Skull size={20} />} label="Derrotas" value={losses} />
            <DashTile ic={<Handshake size={20} />} label="Empates" value={draws} />
            <DashTile ic={<TrendingUp size={20} />} label="Aproveitamento" value={pct} />
            <DashTile ic={<Ic n="cartas" />} label="Cartas" value={cards === null ? '...' : cardList.length} />
          </div>
          <div className="uft-card">
            <b style={{ display: 'block', fontFamily: 'Anton,Impact,sans-serif', fontSize: '1.2rem', letterSpacing: '.04em', marginBottom: '.8rem' }}><Crown size={20} style={{ verticalAlign: -3, color: '#ffcc0d' }} /> Cinturão UFT</b>
            {fighters.length === 0 ? <p className="uft-muted" style={{ margin: 0 }}>O ranking aparece depois da primeira luta.</p> : (
              <div className="ux-champs">
                {fighters.map((f, i) => (
                  <div key={f.ig} className={`ux-ch ${i === 0 ? 'top' : ''}`}>
                    <span className="n">{i === 0 ? <Ic n="coroa" /> : `${i + 1}º`}</span>
                    <span className="av" style={{ backgroundImage: `url("${f.photo || ''}")` }} />
                    <span><b style={{ fontFamily: 'Anton,Impact', fontSize: '1.1rem', letterSpacing: '.03em' }}>{f.name}</b><br /><a href={`https://instagram.com/${f.ig}`} target="_blank" rel="noreferrer" style={{ color: '#ffcc0d', fontSize: '.8rem' }}>@{f.ig}</a></span>
                    <span className="rec">{f.wins}V · {f.losses}D<small>{(f.taps || 0).toLocaleString('pt-BR')} golpes</small></span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
      {walOpen && <WalletModal need={null} bal={bal} onBal={setBal} onClose={() => setWalOpen(false)} onReady={() => setWalOpen(false)} />}
      {poOpen && <PayoutModal onBal={setBal} onClose={() => setPoOpen(false)} />}
    </Shell>
  );
}

// rota /uft: logado entra no painel; deslogado vê a home normal do UFT
export function UFTRoot({ Header }) {
  const { isLoaded, isSignedIn } = useUser();
  if (!isLoaded) return <Shell Header={Header}><div className="uft-wrap" style={{ padding: '10rem 1.2rem', textAlign: 'center' }}><p className="uft-muted">Carregando o ringue...</p></div></Shell>;
  return isSignedIn ? <UFTDashboard Header={Header} /> : <UFTHome Header={Header} />;
}

// ============ PÁGINA PRINCIPAL ============
export function UFTHome({ Header }) {
  const navigate = useNavigate();
  const { list, scores, off } = useBattles();
  const [fighters, setFighters] = useState([]);
  useTick(1000);
  useEffect(() => { autopilot(); const t = setInterval(autopilot, 8000); return () => clearInterval(t); }, []);
  useEffect(() => { supabase.from('uft_fighters').select('*').order('wins', { ascending: false }).order('taps', { ascending: false }).limit(10).then(({ data }) => setFighters(data || [])); }, []);
  const live = (list || []).filter(b => b.status === 'live');
  const current = pickCurrent(list);
  const results = live.filter(b => phaseOf(b) === 'over' && b.id !== current?.id).sort((x, y) => new Date(y.ends_at) - new Date(x.ends_at)).slice(0, 9);
  const queue = (list || []).filter(b => b.status === 'ready' && b.b_photo).sort((x, y) => new Date(x.created_at) - new Date(y.created_at));
  const scheduled = live.filter(b => phaseOf(b) === 'countdown' && b.id !== current?.id);
  const open = (list || []).filter(b => b.status === 'open');
  const heroB = current || results[0] || queue[0];
  const isLive = current && ['fight', 'countdown'].includes(phaseOf(current));
  const ticker = [
    isLive ? `🔴 AO VIVO AGORA: ${current.a_name} x ${current.b_name}` : 'RINGUE ABERTO 24 HORAS',
    ...results.slice(0, 5).map(b => { const s = scores[b.id] || { a: 0, b: 0 }; return `${b.theme.toUpperCase()}: ${first(b.a_name)} ${s.a} x ${s.b} ${first(b.b_name)}`; }),
    queue[0] ? `PRÓXIMA: ${first(queue[0].a_name)} x ${first(queue[0].b_name)}` : 'DESAFIE UM TATUADOR',
    'CADA TOQUE É UM GOLPE', 'MESTRES DA TATTOO',
  ];
  return (
    <Shell Header={Header}>
      <section className="h3">
        <Stage />
        <div className="h3-clash" />
        <div className="h3-grid">
          <div className="h3-side a"><FighterCard side="a" img={heroB?.a_photo || DEMO.a_photo} name={heroB?.a_ig ? '@' + heroB.a_ig : heroB?.a_name || 'Canto laranja'} label={heroB?.a_label || heroB?.theme} tilt /></div>
          <div className="h3-c">
            <span className="h3-live"><i /> {isLive ? 'Luta ao vivo agora' : 'Ringue aberto 24 horas'}</span>
            <div className="h3-k">Mestres da Tattoo apresenta · <b>Temporada 01</b></div>
            <h1 className="h3-logo">UFT</h1>
            <div className="h3-sub">Ultimate Fight Tattoo</div>
            <div className="h3-line"><span>2 tattoos · 1 tema · <b>60 segundos</b></span></div>
            <div className="h3-cta">
              <a className="btn3" href="#ringue" onClick={() => ac()}>{isLive ? 'Entrar na luta' : 'Ver o ringue'}</a>
              <button className="btn3 ghost" onClick={() => { trackAction('uft_desafio_cta'); navigate('/uft/desafio'); }}><Swords size={16} /> Desafiar</button>
              <Link className="btn3" to="/uft/temporada"><Ic n="trofeu" /> Temporada 1</Link>
              <Link className="btn3 ghost" to="/uft/album"><Ic n="cartas" /> Meus cards</Link>
              <Link className="btn3 ghost" to="/uft/market"><Ic n="moedas" /> Mercado de cartas</Link>
            </div>
          </div>
          <div className="h3-side b"><FighterCard side="b" img={heroB?.b_photo || DEMO.b_photo} name={heroB?.b_ig ? '@' + heroB.b_ig : heroB?.b_name || 'Canto roxo'} label={heroB?.b_label || heroB?.theme} tilt /></div>
        </div>
        <div className="h3-ticker"><div>{[...ticker, ...ticker].map((t, i) => <span key={i}>{t} &nbsp;✦</span>)}</div></div>
      </section>

      <div className="uft-wrap" style={{ paddingBottom: '5rem' }}>
        {off && <div className="uft-note" style={{ marginTop: '2rem' }}>O UFT abre em breve. Fica de olho no @mestresdatattoo.</div>}

        <section className="uft-sec" id="ringue" style={{ scrollMarginTop: '7rem' }}>
          <div className="sx"><div><small>{current && phaseOf(current) !== 'over' ? 'Transmissão ao vivo' : 'Main event'}</small><h2>{current ? (phaseOf(current) === 'over' ? 'Acabou de acontecer' : 'No ringue agora') : 'O ringue'}</h2></div></div>
          {current ? <Arena id={current.id} />
            : list && (
              <div className="poster">
                <Stage />
                <div style={{ position: 'relative', zIndex: 2 }}>
                  <div className="poster-in">
                    <FighterCard side="a" img={queue[0]?.a_photo} name={queue[0]?.a_ig ? '@' + queue[0].a_ig : 'Teu @ aqui'} label={queue[0]?.theme} tilt small />
                    <span className="poster-vs">VS</span>
                    <FighterCard side="b" img={queue[0]?.b_photo} name={queue[0]?.b_ig ? '@' + queue[0].b_ig : '@teu.rival'} label={queue[0]?.theme} tilt small />
                  </div>
                  <div className="poster-txt">
                    <h3>{queue.length ? 'Próxima luta já vai entrar' : 'O ringue espera o primeiro desafio'}</h3>
                    <p>{queue.length ? 'O ringue roda sozinho, 24 horas. Fica nessa tela que a luta começa aqui, sem recarregar.' : 'Sobe a foto da tua tattoo, chama outro tatuador e coloca teu trampo na frente de todo mundo.'}</p>
                    <button className="btn3" onClick={() => navigate('/uft/desafio')}><Swords size={16} /> Lançar desafio</button>
                  </div>
                </div>
              </div>
            )}
        </section>

        {(queue.length > 0 || scheduled.length > 0) && (
          <section className="uft-sec">
            <div className="sx"><div><small>Fight card</small><h2>Na fila do ringue</h2></div></div>
            <div className="uft-list">{[...scheduled, ...queue].slice(0, 9).map(b => <MiniBattle key={b.id} b={b} />)}</div>
          </section>
        )}

        <section className="uft-sec">
          <div className="sx"><div><small>Regras da casa</small><h2>Como funciona</h2></div></div>
          <div className="rounds">
            <div><b className="n">1</b><small>ROUND 1</small><h3>O tema</h3><p>Duas tattoos do mesmo tema sobem no ringue: Marvel, anime, old school, caveira.</p></div>
            <div><b className="n">2</b><small>ROUND 2</small><h3>60 segundos</h3><p>Cronômetro na tela de todo mundo. O placar vira ao vivo, golpe a golpe.</p></div>
            <div><b className="n">3</b><small>ROUND 3</small><h3>Tap tap</h3><p>Cada toque é um golpe. Soca o dedo no teu favorito e faz combo.</p></div>
            <div><b className="n">4</b><small>ROUND 4</small><h3>24 horas</h3><p>Acabou uma, entra a próxima. O ringue não fecha.</p></div>
          </div>
        </section>

        {results.length > 0 && (
          <section className="uft-sec">
            <div className="sx"><div><small>Resultados oficiais</small><h2>Últimas lutas</h2></div></div>
            <div className="uft-list">{results.map(b => <MiniBattle key={b.id} b={b} score={scores[b.id]} />)}</div>
          </section>
        )}

        {open.length > 0 && (
          <section className="uft-sec">
            <div className="sx"><div><small>Esperando resposta</small><h2>Desafios na mesa</h2></div></div>
            <div className="uft-list">{open.map(b => <MiniBattle key={b.id} b={b} />)}</div>
          </section>
        )}

        <section className="uft-sec" id="ranking">
          <div className="sx"><div><small>Ranking oficial</small><h2><Crown size={34} style={{ verticalAlign: -4, color: '#ffcc0d' }} /> Cinturão UFT</h2></div></div>
          {fighters.length === 0 ? <p className="uft-muted">O ranking aparece depois da primeira luta.</p> : (
            <div className="ux-champs">
              {fighters.map((f, i) => (
                <div key={f.ig} className={`ux-ch ${i === 0 ? 'top' : ''}`}>
                  <span className="n">{i === 0 ? <Ic n="coroa" /> : `${i + 1}º`}</span>
                  <span className="av" style={{ backgroundImage: `url("${f.photo || ''}")` }} />
                  <span><b style={{ fontFamily: 'Anton,Impact', fontSize: '1.2rem', letterSpacing: '.03em' }}>{f.name}</b><br /><a href={`https://instagram.com/${f.ig}`} target="_blank" rel="noreferrer" style={{ color: '#ffcc0d', fontSize: '.82rem' }}>@{f.ig}</a></span>
                  <span className="rec">{f.wins}V · {f.losses}D<small>{(f.taps || 0).toLocaleString('pt-BR')} golpes</small></span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="uft-sec" style={{ textAlign: 'center' }}>
          <h2 className="uft-h2" style={{ fontSize: 'clamp(2.4rem,6vw,4.5rem)' }}>Teu trampo <span className="y">aguenta</span>?</h2>
          <p className="uft-muted" style={{ maxWidth: 520, margin: '0 auto 1.4rem' }}>Sobe a foto da tua tattoo, escolhe o tema e chama outro tatuador pro ringue.</p>
          <button className="btn3" onClick={() => navigate('/uft/desafio')}><Swords size={16} /> Lançar desafio</button>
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
      <h2 className="uft-h2" style={{ fontSize: '1.6rem' }}>Desafio lançado! <Ic n="luva" /></h2>
      <p>Manda este link para {opp ? <b>@{normIg(opp)}</b> : 'quem você quer enfrentar'}. Quando aceitar com a foto da tattoo dele, vocês dois podem soltar a luta.</p>
      <input className="uft-in" readOnly value={link} onFocus={e => e.target.select()} />
      <div style={{ display: 'flex', gap: '.6rem', marginTop: '.8rem', flexWrap: 'wrap' }}>
        <button className="uft-btn" onClick={() => navigator.clipboard?.writeText(link)}>Copiar link</button>
        <a className="uft-btn ghost" href={`https://wa.me/?text=${encodeURIComponent(`Te desafio no UFT (Ultimate Fight Tattoo), tema ${created.theme}. Aceita aqui: ${link}`)}`} target="_blank" rel="noreferrer">Mandar no WhatsApp</a>
        <button className="uft-btn ghost" onClick={() => shareStory({ kicker: 'Desafio lançado · tema ' + created.theme, title: opp ? `TE DESAFIO @${normIg(opp).toUpperCase()}` : 'QUEM ENCARA?', sub: 'Tatuagem contra tatuagem, a torcida decide no tap. Aceita se tiver coragem.', icon: 'luva', foot: 'ACEITA NO LINK', link }, `Te desafio no UFT: ${link}`)}>Imagem pros Stories</button>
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
      <div style={{ display: 'flex', gap: '.8rem', alignItems: 'center', flexWrap: 'wrap' }}><button className="uft-btn red" onClick={send}><Swords size={15} /> Lançar desafio</button>{msg && <span style={{ color: '#ffc08a' }}>{msg}</span>}</div>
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
      <div style={{ display: 'flex', gap: '.8rem', alignItems: 'center', flexWrap: 'wrap' }}><button className="uft-btn red" onClick={accept}><Swords size={15} /> Aceitar a luta</button>{msg && <span style={{ color: '#ffc08a' }}>{msg}</span>}</div>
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
      <div className="uft-card" style={{ display: 'flex', gap: '1rem', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', marginBottom: '1.5rem', borderColor: '#ffcc0d' }}>
        <div><b style={{ color: '#ffcc0d' }}>📡 Live 24h no YouTube</b><div className="uft-muted" style={{ fontSize: '.85rem' }}>Abra o estúdio num computador ligado e as lutas vão pro canal sem OBS.</div></div>
        <a className="uft-btn red" href="/uft/estudio" target="_blank" rel="noreferrer">Abrir estúdio da live</a>
      </div>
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

// ============ TEMPORADA 1 ============
const brlC = (c) => (Number(c || 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
async function seasonApi(q, body) {
  const r = await fetch('/api/uft-season' + (q || ''), body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ wallet: walletToken(), ...body }) } : undefined);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || 'Não deu certo agora.'); e.status = r.status; throw e; }
  return j;
}
export function UFTSeason({ Header }) {
  const { user } = useUser();
  const [info, setInfo] = useState(null);
  const [off, setOff] = useState(false);
  const [nick, setNick] = useState(() => user?.fullName || '');
  const [ig, setIg] = useState('');
  const [pix, setPix] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const load = useCallback(() => seasonApi(`?status=1&wallet=${walletToken()}`).then(j => (j && j.season ? setInfo(j) : setOff(true))).catch(() => setOff(true)), []);
  useEffect(() => { load(); }, [load]);
  // PIX gerado: confere sozinho a cada 5s até cair
  useEffect(() => {
    if (!pix?.asaas_id) return;
    const t = setInterval(async () => { try { const j = await seasonApi(`?entry=${pix.asaas_id}&wallet=${walletToken()}`); if (j.status === 'paid') { setPix(null); setInfo(j); trackAction('uft_temporada_paga'); } } catch { /* tenta de novo */ } }, 5000);
    return () => clearInterval(t);
  }, [pix]);
  const enter = async () => {
    setErr(''); setBusy(true);
    try { const j = await seasonApi('', { action: 'enter', nick, ig, ref: myRef() }); setPix({ ...j.pix, asaas_id: j.entry.asaas_id }); trackAction('uft_temporada_pix'); }
    catch (e) { setErr(e.message); }
    setBusy(false);
  };
  const s = info?.season || { name: 'Temporada 1', starts_at: '2026-12-17T00:00:00-03:00', ends_at: '2027-03-17T23:59:59-03:00' };
  const prize = info?.prize;
  const paid = info?.entry?.status === 'paid';
  const daysLeft = Math.max(0, Math.ceil((new Date(s.ends_at) - now()) / 86400000));
  return (
    <Shell Header={Header}>
      <section className="h3" style={{ minHeight: 'auto', paddingBottom: '2rem' }}>
        <Stage />
        <div style={{ position: 'relative', zIndex: 2, width: '100%', maxWidth: 1100, margin: '0 auto', textAlign: 'center' }}>
          <Link to="/uft" className="h3-k" style={{ textDecoration: 'none' }}>← Ultimate Fight Tattoo</Link>
          <h1 className="h3-logo" style={{ fontSize: 'clamp(3rem,9vw,6.5rem)' }}>TEMPORADA 1</h1>
          <div className="h3-sub" style={{ fontSize: 'clamp(.75rem,1.6vw,1rem)' }}>{fmtDate(s.starts_at)} até {fmtDate(s.ends_at)} · faltam {daysLeft} dias</div>
          <div className="ss-pool">
            <small>PRÊMIO ACUMULADO AGORA</small>
            <b>{prize ? brlC(prize.pool_cents) : 'R$ 0'}</b>
            <span>{info?.entries != null ? `${info.entries} tatuador${info.entries === 1 ? '' : 'es'} inscrito${info.entries === 1 ? '' : 's'} · 70% de cada inscrição vai pro prêmio` : off ? 'abre assim que o PIX estiver ligado' : 'carregando...'}</span>
          </div>
          <div className="ss-pod">
            {(prize?.places || [{ place: 1, pct: 50, label: 'Campeão', icon: '🥇' }, { place: 2, pct: 30, label: 'Vice-campeão', icon: '🥈' }, { place: 3, pct: 20, label: 'Terceiro lugar', icon: '🥉' }]).map(p => (
              <div key={p.place} className={`ss-pl p${p.place}`}>
                <div className="ic"><Ic n="medalha" className={`md${p.place}`} /></div><h4>{p.label}</h4>
                <b>{p.cents != null ? brlC(p.cents) : `${p.pct}%`}</b><small>{p.pct}% do prêmio</small>
                <ul>{p.place === 1 ? <><li>Cinturão físico UFT T1, entregue ao vivo</li><li>Carta Ultra exclusiva com teu nome</li><li>Capa no Mestres da Tattoo</li></> : p.place === 2 ? <><li>Carta Lendária com teu nome</li><li>Destaque no portal</li></> : <><li>Carta Épica com teu nome</li><li>Destaque no portal</li></>}</ul>
              </div>
            ))}
          </div>
          <div className="ss-extra">
            <h3><span>Além do pódio</span>MAIS PRÊMIOS DA TEMPORADA</h3>
            <div className="ss-xg">
              <div className="ss-x"><Ic n="coroa" /><h4>Cinturão físico</h4><p>Cinturão de verdade gravado <b>UFT T1</b>, entregue ao vivo pro campeão na transmissão do canal.</p></div>
              <div className="ss-x"><Ic n="medalha" /><h4>Top 8 garantido</h4><p>Os 8 primeiros do ranking entram <b>de graça</b> na Temporada 2.</p></div>
              <div className="ss-x"><Ic n="cartas" /><h4>Prêmios de categoria</h4><p>Carta Rara Divina + destaque no portal pra:</p>
                <ul><li><b>Nocaute da Temporada</b> · maior diferença de taps numa luta</li><li><b>Virada do Ano</b> · perdeu o 1º round e venceu</li><li><b>Revelação</b> · melhor colocado com menos de 2 anos de tattoo</li><li><b>Lutador do Mês</b> · quem mais pontuou no mês</li></ul></div>
              <div className="ss-x"><Ic n="luva" /><h4>Torcedor da Temporada</h4><p>Quem mais bateu e jogou carta nas lutas ganha uma <b>carta Lendária</b> e o nome gravado no álbum.</p></div>
            </div>
          </div>
        </div>
      </section>
      <div className="uft-wrap" style={{ maxWidth: 1100, margin: '0 auto', padding: '0 1rem 4rem', display: 'grid', gap: '1.5rem' }}>
        <div className="uft-card ss-box">
          <h3 className="c-h"><Ticket size={18} /> Inscrição de tatuador <em>{brlC(SEASON_ENTRY_CENTS_UI)}</em></h3>
          <p className="ss-founder"><Ic n="coroa" /><span>Os <b>100 primeiros inscritos</b> ganham a carta <b>Fundador da Temporada 1</b>, numerada, que nunca mais sai em pacote.</span></p>
          {off ? <p className="uft-muted">A temporada abre assim que o banco e o PIX estiverem ligados.</p>
            : paid ? <p style={{ color: '#22c55e', fontWeight: 800 }}>✔ Tu tá inscrito na Temporada 1 como @{info.entry.ig || info.entry.nick}. Agora é bater: cada luta conta ponto no ranking.</p>
              : pix ? (
                <div style={{ display: 'grid', gap: '.8rem', justifyItems: 'center' }}>
                  {pix.encodedImage && <img src={`data:image/png;base64,${pix.encodedImage}`} alt="QR Code PIX" style={{ width: 220, borderRadius: 12, background: '#fff', padding: 8 }} />}
                  {pix.payload && <button className="btn3 ghost" onClick={() => navigator.clipboard?.writeText(pix.payload)}>Copiar PIX copia e cola</button>}
                  <p className="uft-muted" style={{ margin: 0 }}>Paga o PIX que a inscrição confirma sozinha aqui.</p>
                </div>
              ) : (
                <div style={{ display: 'grid', gap: '.7rem' }}>
                  <div className="ss-form">
                    <label className="uft-lab">TEU NOME<input className="uft-in" value={nick} maxLength={40} onChange={e => setNick(e.target.value)} placeholder="Nome artístico" /></label>
                    <label className="uft-lab">INSTAGRAM<input className="uft-in" value={ig} maxLength={60} onChange={e => setIg(e.target.value)} placeholder="@teuperfil" /></label>
                  </div>
                  <button className="btn3" disabled={busy} onClick={enter}>{busy ? 'Gerando PIX...' : `Quero lutar a Temporada 1 · ${brlC(SEASON_ENTRY_CENTS_UI)}`}</button>
                  {err && <p style={{ color: '#ff6b6b', fontWeight: 700, margin: 0 }}>{err}</p>}
                  <small className="uft-muted">O @ do Instagram precisa ser o mesmo que tu usa nas lutas: é por ele que o ranking conta teus pontos.</small>
                </div>
              )}
        </div>
        <div className="uft-card">
          <h3 className="c-h"><ScrollText size={18} /> Como funciona</h3>
          <ul className="ss-rules">
            <li><b>Quem luta:</b> tatuadores inscritos. Cada luta tem <b>3 rounds</b> e o público decide no tap.</li>
            <li><b>Pontos:</b> vitória <b>3</b> · empate <b>1</b> · cada round vencido <b>+1</b>. Desempate por vitórias e depois rounds.</li>
            <li><b>Prêmio:</b> 70% de todas as inscrições formam o bolo (50% campeão, 30% vice, 20% terceiro). 30% cobre taxas do PIX, transmissão e organização. O prêmio cai na tua carteira do site e tu saca por PIX.</li>
            <li><b>Cartas:</b> o público usa 1 carta por round. Lendárias e Ultras travam, congelam, dobram ou param o tempo.</li>
            <li><b>Fim da temporada:</b> {fmtDate(s.ends_at)}. O pagamento do prêmio é feito por PIX pra conta do tatuador em até 7 dias.</li>
          </ul>
        </div>
        <div className="uft-card">
          <h3 className="c-h"><Ic n="trofeu" /> Ranking</h3>
          {!info?.ranking?.length ? <p className="uft-muted">O ranking aparece quando os primeiros inscritos lutarem.</p> : (
            <div className="ss-rank">
              <div className="hd"><span>#</span><span>Tatuador</span><span>Lutas</span><span>V-E-D</span><span>Rounds</span><span>Pts</span></div>
              {info.ranking.map((r, i) => <div key={r.ig} className={i < 3 ? 'top' : ''}><span>{i + 1}</span><span><b>{r.nick}</b> <small>@{r.ig}</small></span><span>{r.fights}</span><span>{r.w}-{r.d}-{r.l}</span><span>{r.rw}</span><span className="pts">{r.pts}</span></div>)}
            </div>
          )}
        </div>
        <InviteBox />
      </div>
    </Shell>
  );
}
