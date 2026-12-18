// Arte das cartas ARCANOS DA TINTA (tudo vetorial, sem foto) + revelação dos Arcanos Maiores
import { useEffect, useRef, useState } from 'react';
import { DECK, SUITS, LEGEND_TIER_LABEL } from './uftDeck';
import { cardLevel, cardPower, cardValue, skillInfo } from './uftRules';

const brl = (cents) => (Number(cents || 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const RARITY = {
  comum: { label: 'Comum', stars: 1 },
  rara: { label: 'Rara', stars: 2 },
  epica: { label: 'Épica', stars: 3 },
  lendaria: { label: 'Arcano Maior', stars: 4 },
  ultra: { label: 'Arcano Supremo', stars: 5 },
};

const G = '#ffd76a';
const B = 'url(#uft-brass)';
const S = { fill: 'none', stroke: B, strokeWidth: 2.4, strokeLinecap: 'round', strokeLinejoin: 'round' };
const F = { fill: B, stroke: 'none' };
// latão envelhecido (todas as artes usam o mesmo gradiente)
const BrassDefs = () => (
  <defs>
    <linearGradient id="uft-brass" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stopColor="#fff2c4" /><stop offset=".28" stopColor="#e9b75a" /><stop offset=".55" stopColor="#a8661f" />
      <stop offset=".78" stopColor="#f3cf7d" /><stop offset="1" stopColor="#7a4512" />
    </linearGradient>
    <linearGradient id="uft-copper" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#d9844a" /><stop offset=".5" stopColor="#8a3f1c" /><stop offset="1" stopColor="#c46a35" />
    </linearGradient>
    <filter id="uft-glow" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="2.2" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
    </filter>
    <filter id="uft-steam"><feGaussianBlur stdDeviation="6" /></filter>
  </defs>
);
// engrenagem: dentes + furo + raios
export const gearPath = (r, teeth = 12, depth = .18) => {
  let d = ''; const n = teeth * 4;
  for (let i = 0; i <= n; i++) {
    const a = Math.PI * 2 * i / n, q = i % 4, rr = q === 1 || q === 2 ? r : r * (1 - depth);
    d += `${i ? 'L' : 'M'}${(Math.cos(a) * rr).toFixed(2)},${(Math.sin(a) * rr).toFixed(2)}`;
  }
  return d + 'Z';
};
const Gear = ({ x, y, r, t = 12, cls = '', op = 1, fill = B }) => (
  <g transform={`translate(${x} ${y})`} opacity={op}>
    <g className={cls}>
      <path d={gearPath(r, t)} fill={fill} />
      <circle r={r * .62} fill="#1a0f08" opacity=".55" />
      {[0, 1, 2, 3, 4].map(i => { const a = Math.PI * 2 / 5 * i; return <line key={i} x1="0" y1="0" x2={Math.cos(a) * r * .62} y2={Math.sin(a) * r * .62} stroke={fill} strokeWidth={r * .14} />; })}
      <circle r={r * .2} fill={fill} /><circle r={r * .08} fill="#1a0f08" />
    </g>
  </g>
);
const star = (cx, cy, r, k = 5, ir = .45) => { let p = ''; for (let i = 0; i < k * 2; i++) { const a = Math.PI / k * i - Math.PI / 2, rr = i % 2 ? r * ir : r; p += `${(cx + Math.cos(a) * rr).toFixed(1)},${(cy + Math.sin(a) * rr).toFixed(1)} `; } return p; };
const rays = (cx, cy, r1, r2, n) => Array.from({ length: n }, (_, i) => { const a = Math.PI * 2 / n * i; return <line key={i} x1={cx + Math.cos(a) * r1} y1={cy + Math.sin(a) * r1} x2={cx + Math.cos(a) * r2} y2={cy + Math.sin(a) * r2} {...S} strokeWidth={1.4} />; });
const skull = (x, y, s = 1) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-22,4 C-24,-22 24,-22 22,4 C22,14 14,16 12,22 L-12,22 C-14,16 -22,14 -22,4 Z" {...S} />
    <ellipse cx="-9" cy="2" rx="6" ry="7" {...F} /><ellipse cx="9" cy="2" rx="6" ry="7" {...F} />
    <path d="M0,10 L-3,15 L3,15 Z" {...F} />
    <path d="M-8,22 L-8,28 M-3,22 L-3,28 M3,22 L3,28 M8,22 L8,28" {...S} strokeWidth={1.6} />
  </g>
);
const rose = (x, y, s = 1) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <circle r="12" {...S} /><path d="M-6,-2 C-6,-9 6,-9 6,-2 C6,4 -2,5 -3,0 C-4,-4 3,-4 2,0" {...S} strokeWidth={1.6} />
    <path d="M-10,10 C-16,18 -22,16 -24,12 M10,10 C16,18 22,16 24,12" {...S} strokeWidth={1.6} />
    <path d="M-24,12 C-20,6 -14,8 -14,8 M24,12 C20,6 14,8 14,8" {...F} />
  </g>
);

// Símbolo de cada Arcano Maior (centro em 100,120 numa arte 200x240)
const SYM = {
  fool: <g>{rays(100, 70, 22, 34, 16)}<circle cx="100" cy="70" r="16" {...S} /><path d="M40,190 L95,150 L120,160 L160,140" {...S} />{rose(130, 120, .9)}<path d="M70,150 L60,95 M60,95 C50,92 48,80 58,78 C68,76 70,90 60,95" {...S} /></g>,
  magician: <g><path d="M78,60 C78,44 100,44 100,60 C100,76 122,76 122,60 C122,44 100,44 100,60 C100,76 78,76 78,60 Z" {...S} /><rect x="62" y="100" width="76" height="22" rx="10" {...S} /><circle cx="80" cy="140" r="16" {...S} /><circle cx="120" cy="140" r="16" {...S} /><circle cx="80" cy="140" r="6" {...F} /><circle cx="120" cy="140" r="6" {...F} /><path d="M100,122 L100,196" {...S} /><path d="M96,196 L100,206 L104,196" {...F} /><path d="M138,111 L156,111 L156,160" {...S} /></g>,
  priestess: <g><path d="M50,200 L50,90 C50,40 150,40 150,90 L150,200" {...S} /><path d="M100,70 C82,70 76,92 92,98 C76,96 74,74 100,70 Z" {...F} transform="translate(-6 0)" /><path d="M100,120 C88,140 84,152 100,162 C116,152 112,140 100,120 Z" {...F} /><path d="M70,190 L130,190" {...S} />{rays(100, 140, 32, 40, 12)}</g>,
  empress: <g><path d="M70,70 L76,50 L88,64 L100,44 L112,64 L124,50 L130,70 Z" {...S} />{rose(100, 120, 2)}<path d="M60,190 C80,170 120,170 140,190" {...S} /></g>,
  emperor: <g><path d="M62,80 L70,50 L86,68 L100,40 L114,68 L130,50 L138,80 Z" {...F} /><rect x="64" y="96" width="72" height="90" rx="4" {...S} /><path d="M64,120 L136,120 M100,120 L100,186" {...S} />{star(100, 108, 7)}<polygon points={star(100, 108, 7)} {...F} /><path d="M50,186 L150,186" {...S} /></g>,
  hierophant: <g><g transform="rotate(-35 100 120)"><circle cx="100" cy="70" r="14" {...S} /><path d="M100,84 L100,180 M100,160 L114,160 M100,172 L110,172" {...S} /></g><g transform="rotate(35 100 120)"><circle cx="100" cy="70" r="14" {...S} /><path d="M100,84 L100,180 M100,160 L86,160 M100,172 L90,172" {...S} /></g><circle cx="100" cy="120" r="5" {...F} /></g>,
  lovers: <g><path d="M100,170 C40,130 50,72 82,72 C94,72 100,84 100,92 C100,84 106,72 118,72 C150,72 160,130 100,170 Z" {...S} strokeWidth={2.8} /><path d="M100,150 C70,124 74,92 92,96" {...S} strokeWidth={1.4} /><path d="M38,160 L162,80" {...S} /><path d="M162,80 L148,80 M162,80 L156,92" {...S} /><path d="M38,160 L32,150 M38,160 L44,170 M44,156 L38,146" {...S} strokeWidth={1.6} /></g>,
  chariot: <g><path d="M52,60 L148,60 L140,100 L60,100 Z" {...S} />{[70, 100, 130].map(x => <polygon key={x} points={star(x, 80, 6)} {...F} />)}<rect x="64" y="108" width="72" height="50" {...S} /><circle cx="66" cy="172" r="18" {...S} /><circle cx="134" cy="172" r="18" {...S} />{rays(66, 172, 0, 18, 6)}{rays(134, 172, 0, 18, 6)}</g>,
  strength: <g><path d="M78,60 C78,44 100,44 100,60 C100,76 122,76 122,60 C122,44 100,44 100,60 C100,76 78,76 78,60 Z" {...S} />{rays(100, 135, 30, 48, 20)}<circle cx="100" cy="135" r="30" {...S} /><circle cx="90" cy="128" r="4" {...F} /><circle cx="110" cy="128" r="4" {...F} /><path d="M92,146 L100,152 L108,146 M100,140 L100,152" {...S} /></g>,
  hermit: <g><path d="M100,40 L100,62" {...S} /><path d="M80,62 L120,62 L116,74 L84,74 Z" {...S} /><rect x="82" y="74" width="36" height="60" rx="6" {...S} /><polygon points={star(100, 104, 14, 6)} {...F} />{rays(100, 104, 34, 50, 12)}<path d="M86,134 L114,134 L108,146 L92,146 Z" {...S} /><path d="M60,200 C80,186 120,186 140,200" {...S} /></g>,
  wheel: <g><circle cx="100" cy="120" r="62" {...S} /><circle cx="100" cy="120" r="44" {...S} strokeWidth={1.4} /><circle cx="100" cy="120" r="10" {...F} />{rays(100, 120, 10, 62, 8)}{[0, 1, 2, 3].map(i => { const a = Math.PI / 2 * i + Math.PI / 4; return <polygon key={i} points={star(100 + Math.cos(a) * 53, 120 + Math.sin(a) * 53, 6)} {...F} />; })}</g>,
  justice: <g><path d="M100,48 L100,190 M70,190 L130,190 M54,78 L146,78" {...S} /><polygon points={star(100, 46, 8)} {...F} /><path d="M54,78 L36,128 M54,78 L72,128 M146,78 L128,128 M146,78 L164,128" {...S} strokeWidth={1.4} /><path d="M34,128 C40,146 68,146 74,128 Z" {...S} /><path d="M126,128 C132,146 160,146 166,128 Z" {...S} /></g>,
  hanged: <g><path d="M50,46 L150,46 M60,46 L60,64 M140,46 L140,64" {...S} /><path d="M100,46 L100,90" {...S} /><path d="M100,90 L100,150 M100,110 L80,90 M100,110 L120,90 M100,90 L88,74 M100,90 L112,74" {...S} /><circle cx="100" cy="166" r="16" {...S} />{rays(100, 166, 22, 32, 12)}</g>,
  death: <g>{skull(100, 108, 2)}{rose(52, 180, .9)}{rose(148, 180, .9)}<path d="M40,60 C70,40 130,40 160,60" {...S} strokeWidth={1.4} /></g>,
  temperance: <g><path d="M52,70 L86,70 L80,110 L58,110 Z" {...S} /><path d="M114,140 L148,140 L142,180 L120,180 Z" {...S} /><path d="M82,96 C110,100 100,130 124,144" {...S} strokeWidth={3} /><polygon points={star(100, 52, 10, 4)} {...F} /><path d="M60,200 L140,200" {...S} /></g>,
  devil: <g><path d="M62,90 C40,60 48,40 66,36 C58,54 70,70 80,78 M138,90 C160,60 152,40 134,36 C142,54 130,70 120,78" {...S} />{skull(100, 108, 1.7)}{[60, 100, 140].map(x => <path key={x} d={`M${x},200 C${x - 14},180 ${x - 4},170 ${x},158 C${x + 4},170 ${x + 14},180 ${x},200 Z`} {...F} opacity=".85" />)}</g>,
  tower: <g><path d="M74,200 L80,90 L120,90 L126,200 Z" {...S} /><path d="M72,90 L72,76 L84,76 L84,84 L94,84 L94,76 L106,76 L106,84 L116,84 L116,76 L128,76 L128,90" {...S} /><rect x="92" y="120" width="16" height="22" {...S} /><path d="M140,30 L112,78 L128,78 L104,128" {...S} strokeWidth={3} /><path d="M66,108 L50,118 M134,140 L152,130 M62,160 L46,168" {...S} strokeWidth={1.4} /></g>,
  star: <g><polygon points={star(100, 100, 46, 8, .4)} {...S} /><polygon points={star(100, 100, 18, 8, .4)} {...F} />{[[50, 60], [150, 60], [46, 150], [154, 150], [100, 180], [70, 190], [130, 190]].map(([x, y], i) => <polygon key={i} points={star(x, y, 7, 8, .4)} {...F} />)}</g>,
  moon: <g><path d="M120,50 C70,56 62,140 120,160 C60,170 40,80 92,52 C100,48 110,48 120,50 Z" {...S} /><path d="M120,50 C70,56 62,140 120,160 C60,170 40,80 92,52 C100,48 110,48 120,50 Z" {...F} opacity=".25" /><circle cx="94" cy="92" r="3" {...F} /><path d="M86,122 C92,126 98,126 102,122" {...S} strokeWidth={1.4} />{[[140, 120], [150, 150], [134, 176], [64, 186]].map(([x, y], i) => <path key={i} d={`M${x},${y} C${x - 6},${y + 10} ${x + 6},${y + 10} ${x},${y} Z`} {...F} />)}</g>,
  sun: <g>{Array.from({ length: 16 }, (_, i) => { const a = Math.PI / 8 * i, x1 = 100 + Math.cos(a) * 36, y1 = 110 + Math.sin(a) * 36, x2 = 100 + Math.cos(a) * 66, y2 = 110 + Math.sin(a) * 66; return i % 2 ? <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} {...S} /> : <path key={i} d={`M${x1},${y1} Q${100 + Math.cos(a + .2) * 52},${110 + Math.sin(a + .2) * 52} ${x2},${y2}`} {...S} />; })}<circle cx="100" cy="110" r="32" {...S} strokeWidth={3} /><circle cx="90" cy="104" r="3.5" {...F} /><circle cx="110" cy="104" r="3.5" {...F} /><path d="M88,120 C96,128 104,128 112,120" {...S} /></g>,
  judgement: <g>{rays(70, 70, 8, 40, 14)}<path d="M70,70 L150,150 M140,136 L164,160 L150,166 L134,150" {...S} strokeWidth={3} /><path d="M146,142 L174,136 L168,168 Z" {...S} /><path d="M50,200 L50,170 L70,170 L70,200 M90,200 L90,176 L110,176 L110,200 M130,200 L130,180 L146,180 L146,200" {...S} strokeWidth={1.6} /></g>,
  world: <g><ellipse cx="100" cy="120" rx="58" ry="78" {...S} /><path d="M46,100 C38,90 44,80 52,84 M154,100 C162,90 156,80 148,84 M46,140 C38,150 44,160 52,156 M154,140 C162,150 156,160 148,156" {...S} strokeWidth={1.6} /><circle cx="100" cy="120" r="30" {...S} /><path d="M70,120 L130,120 M100,90 C84,104 84,136 100,150 C116,136 116,104 100,90" {...S} strokeWidth={1.4} />{[[40, 40], [160, 40], [40, 200], [160, 200]].map(([x, y], i) => <polygon key={i} points={star(x, y, 8)} {...F} />)}</g>,
};

// Símbolos dos naipes (centro 0,0, tamanho ~ 20)
const SUIT_SYM = {
  agulhas: (c) => <g><path d="M0,-18 L0,10" stroke={c} strokeWidth="2.4" strokeLinecap="round" /><path d="M-5,10 L5,10 L3,18 L-3,18 Z" fill={c} /><path d="M-2,-18 L0,-24 L2,-18 Z" fill={c} /></g>,
  tintas: (c) => <g><path d="M0,-18 C-12,-2 -12,8 0,14 C12,8 12,-2 0,-18 Z" fill={c} /><circle cx="-3" cy="2" r="3" fill="#000" opacity=".35" /></g>,
  maquinas: (c) => <g><circle cx="-7" cy="0" r="7" fill="none" stroke={c} strokeWidth="2.4" /><circle cx="7" cy="0" r="7" fill="none" stroke={c} strokeWidth="2.4" /><circle cx="-7" cy="0" r="2.5" fill={c} /><circle cx="7" cy="0" r="2.5" fill={c} /><path d="M-14,-12 L14,-12" stroke={c} strokeWidth="2.4" strokeLinecap="round" /></g>,
  peles: (c) => <g><circle r="15" fill="none" stroke={c} strokeWidth="2.2" /><polygon points={star(0, 0, 11)} fill={c} /></g>,
};
const PIPS = { 1: [[100, 120]], 2: [[100, 70], [100, 170]], 3: [[100, 60], [100, 120], [100, 180]], 4: [[70, 70], [130, 70], [70, 170], [130, 170]], 5: [[70, 70], [130, 70], [100, 120], [70, 170], [130, 170]], 6: [[70, 65], [130, 65], [70, 120], [130, 120], [70, 175], [130, 175]], 7: [[70, 60], [130, 60], [100, 90], [70, 120], [130, 120], [70, 180], [130, 180]], 8: [[70, 55], [130, 55], [70, 100], [130, 100], [70, 140], [130, 140], [70, 185], [130, 185]], 9: [[70, 55], [130, 55], [70, 95], [130, 95], [100, 120], [70, 145], [130, 145], [70, 185], [130, 185]], 10: [[70, 50], [130, 50], [100, 75], [70, 100], [130, 100], [70, 140], [130, 140], [100, 165], [70, 190], [130, 190]] };
const COURT = {
  page: <path d="M80,60 L120,60 L120,96 C120,104 80,104 80,96 Z M86,70 L114,70 M86,80 L114,80 M86,90 L106,90" {...S} strokeWidth={1.6} />,
  knight: <path d="M70,96 C70,60 90,50 110,54 C126,58 132,72 130,96 M70,96 L130,96 M82,74 L118,74" {...S} />,
  queen: <g><path d="M74,96 L80,70 L92,84 L100,62 L108,84 L120,70 L126,96 Z" {...S} /><circle cx="100" cy="58" r="4" {...F} /></g>,
  king: <path d="M70,96 L74,60 L88,78 L100,52 L112,78 L126,60 L130,96 Z" {...F} />,
};

// sigilo geométrico determinístico (cartas da expansão Arcanos da Tinta)
const Sigil = ({ seed }) => {
  const rnd = (k) => { const x = Math.sin((seed + 1) * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
  const cx = 100, cy = 120;
  const pts = 5 + Math.floor(rnd(1) * 4);
  const rot = rnd(2) * Math.PI;
  const P = [];
  for (let i = 0; i < pts; i++) {
    const a = Math.PI * 2 * i / pts - Math.PI / 2 + rot;
    const r = 32 + rnd(i + 3) * 14;
    P.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  const step = pts >= 7 ? 3 : 2;
  return (
    <g className="tt-sym">
      <circle cx={cx} cy={cy} r={64} {...S} strokeWidth={1.6} />
      <circle cx={cx} cy={cy} r={54} {...S} strokeWidth={.8} opacity={.6} />
      {rays(cx, cy, 66, 74, 16 + Math.floor(rnd(9) * 8))}
      {P.map((p, i) => { const q = P[(i + step) % pts]; return <line key={i} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} {...S} strokeWidth={1.8} />; })}
      {P.map((p, i) => <circle key={'d' + i} cx={p[0]} cy={p[1]} r={3} {...F} />)}
      <polygon points={star(cx, cy, 16 + rnd(5) * 6, 6, .5)} {...S} strokeWidth={1.4} />
      <circle cx={cx} cy={cy} r={4.5} {...F} />
    </g>
  );
};

// imagens realistas geradas (quando existirem em /assets/tarot/<key>.webp)
// Cartas com arte própria (as outras usam a arte do naipe)
export const ART_IMG = new Set(["f-t1", "agulhas-10", "agulhas-2", "agulhas-3", "agulhas-4", "agulhas-5", "agulhas-6", "agulhas-7", "agulhas-8", "agulhas-9", "agulhas-as", "agulhas-cavaleiro", "agulhas-rainha", "agulhas-rei", "agulhas-valete", "m0", "m1", "m10", "m11", "m12", "m13", "m14", "m15", "m16", "m17", "m18", "m19", "m2", "m20", "m21", "m3", "m4", "m5", "m6", "m7", "m8", "m9", "maquinas-10", "maquinas-2", "maquinas-3", "maquinas-4", "maquinas-5", "maquinas-6", "maquinas-7", "maquinas-8", "maquinas-9", "maquinas-as", "maquinas-cavaleiro", "maquinas-rainha", "maquinas-rei", "maquinas-valete", "peles-10", "peles-2", "peles-3", "peles-4", "peles-5", "peles-6", "peles-7", "peles-8", "peles-9", "peles-as", "peles-cavaleiro", "peles-rainha", "peles-rei", "peles-valete", "s-agulhas", "s-maquinas", "s-peles", "s-tintas", "tintas-10", "tintas-2", "tintas-3", "tintas-4", "tintas-5", "tintas-6", "tintas-7", "tintas-8", "tintas-9", "tintas-as", "tintas-cavaleiro", "tintas-rainha", "tintas-rei", "tintas-valete", "x0", "x1", "x10", "x11", "x12", "x13", "x14", "x15", "x16", "x17", "x18", "x19", "x2", "x20", "x21", "x3", "x4", "x5", "x6", "x7", "x8", "x9"]);

// Cartas de naipe sem ilustração própria ainda: cada uma ganha um desenho diferente
// (recorte, espelho e tom do naipe). Quando chegar a arte própria, é só pôr o webp e o nome em ART_IMG.
const ART_POOL = ['s-agulhas', 's-tintas', 's-maquinas', 's-peles', ...Array.from({ length: 22 }, (_, i) => 'x' + i), 'agulhas-as', 'agulhas-valete'];
const SUIT_TONE = { agulhas: 'saturate(1.15)', tintas: 'hue-rotate(185deg) saturate(1.1)', maquinas: 'hue-rotate(-22deg) saturate(1.35) contrast(1.05)', peles: 'hue-rotate(320deg) saturate(1.2)' };
const CROPS = ['50% 30%', '30% 50%', '70% 45%', '50% 70%', '35% 25%', '65% 65%'];
const SUIT_ART = (() => {
  const m = {}; let i = 0;
  for (const k of Object.keys(DECK)) {
    const c = DECK[k];
    if (!c.suit || ART_IMG.has(k)) continue;
    const pool = [`s-${c.suit}`, ...ART_POOL.filter(x => !x.startsWith('s-'))];
    const img = i % 4 === 0 ? pool[0] : pool[1 + (i * 7) % (pool.length - 1)];
    const flip = (i >> 1) % 2 === 1;
    m[k] = { img, style: { objectPosition: CROPS[i % CROPS.length], transform: `${flip ? 'scaleX(-1) ' : ''}scale(${1.12 + (i % 3) * .1})`, filter: SUIT_TONE[c.suit] } };
    i++;
  }
  return m;
})();

export function TarotArt({ card, id }) {
  const c = DECK[card];
  if (!c) return null;
  if (c.legend && c.photo) return (
    <>
      <img className="tt-img" src={c.photo} alt={c.name} loading="lazy" draggable="false" />
    </>
  );
  const own = ART_IMG.has(card);
  const v = own ? null : SUIT_ART[card];
  const img = own ? card : v ? v.img : 's-' + c.suit;
  if (ART_IMG.has(img)) return (
    <>
      <img className="tt-img" src={`/assets/tarot/${img}.webp`} alt={c.name} loading="lazy" draggable="false" style={v ? v.style : undefined} />
      <i className="tt-vig" />
    </>
  );
  const col = c.color || '#e9b75a';
  const gid = `tg-${id || card}`;
  return (
    <svg viewBox="0 0 200 240" className="tt-svg" preserveAspectRatio="xMidYMid slice">
      <BrassDefs />
      <defs>
        <radialGradient id={gid} cx="50%" cy="46%" r="70%">
          <stop offset="0%" stopColor={c.major ? '#5a3216' : col} stopOpacity={c.major ? 1 : .35} />
          <stop offset="55%" stopColor="#24130a" />
          <stop offset="100%" stopColor="#0b0604" />
        </radialGradient>
      </defs>
      <rect width="200" height="240" fill={`url(#${gid})`} />
      {/* maquinário ao fundo */}
      <Gear x={18} y={30} r={34} t={14} cls="tt-spin" op={.22} fill="url(#uft-copper)" />
      <Gear x={186} y={206} r={44} t={16} cls="tt-spin-r" op={.2} fill="url(#uft-copper)" />
      <Gear x={176} y={44} r={18} t={10} cls="tt-spin-r" op={.28} />
      <path d="M0,150 L40,150 Q50,150 50,160 L50,240 M200,96 L168,96 Q158,96 158,86 L158,0" fill="none" stroke="url(#uft-copper)" strokeWidth="6" opacity=".35" />
      {[[50, 166], [158, 80]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="5" fill="url(#uft-brass)" opacity=".5" />)}
      {/* vapor */}
      <g filter="url(#uft-steam)" className="tt-steam"><ellipse cx="60" cy="210" rx="40" ry="14" fill="#fff" opacity=".1" /><ellipse cx="150" cy="40" rx="30" ry="10" fill="#fff" opacity=".08" /></g>
      {/* mostrador atrás do símbolo */}
      <g opacity=".5"><circle cx="100" cy="120" r="74" fill="none" stroke={B} strokeWidth="1.2" /><circle cx="100" cy="120" r="68" fill="none" stroke={B} strokeWidth=".6" strokeDasharray="1 4" />
        {Array.from({ length: 12 }, (_, i) => { const a = Math.PI / 6 * i; return <line key={i} x1={100 + Math.cos(a) * 62} y1={120 + Math.sin(a) * 62} x2={100 + Math.cos(a) * 74} y2={120 + Math.sin(a) * 74} stroke={B} strokeWidth="2" />; })}</g>
      <g filter="url(#uft-glow)">
        {c.sigil ? <Sigil seed={c.sigil} />
          : c.major ? <g className="tt-sym">{SYM[c.sym]}</g>
          : c.court ? <g><g transform="translate(0 6)">{COURT[c.court]}</g><g transform="translate(100 150) scale(2.6)">{SUIT_SYM[c.suit](col)}</g></g>
            : <g>{(PIPS[c.pips] || PIPS[1]).map(([x, y], i) => <g key={i} transform={`translate(${x} ${y}) scale(${c.pips === 1 ? 2.8 : 1})`}>{SUIT_SYM[c.suit](col)}</g>)}</g>}
      </g>
    </svg>
  );
}

const CornerGear = ({ pos }) => <svg className={`tt-cg ${pos}`} viewBox="-20 -20 40 40"><BrassDefs /><Gear x={0} y={0} r={18} t={10} cls={pos === 'tl' || pos === 'br' ? 'tt-spin' : 'tt-spin-r'} /></svg>;

// Carta completa (frente)
// acabamento da carta (fixo por cópia): define brilho e se é arte cheia
const hashOf = (v) => { let h = 7; for (const ch of String(v)) h = (h * 31 + ch.charCodeAt(0)) % 100003; return h; };
export const FINISH = {
  base: { label: '' },
  shine: { label: 'Shine' },
  prisma: { label: 'Prisma' },
  dourada: { label: 'Dourada' },
  rara: { label: 'Ilustração Rara' },
  divina: { label: 'Divina' },
};
export const finishOf = (o) => {
  if (o.finish) return o.finish;
  if (DECK[o.card_key]?.legend) return 'divina';
  const h = hashOf(o.id ?? o.card_key) % 100;
  if (o.rarity === 'ultra') return 'rara';
  if (o.rarity === 'lendaria') return h < 30 ? 'rara' : 'dourada';
  if (o.rarity === 'epica') return h < 12 ? 'rara' : 'prisma';
  if (o.rarity === 'rara') return h < 6 ? 'rara' : h < 30 ? 'prisma' : 'shine';
  return h < 3 ? 'rara' : h < 18 ? 'shine' : 'base';
};

// Carta completa (frente) com 3D real: camadas em profundidade + brilho seguindo o dedo
// ícones próprios (gerados, fundo transparente) no lugar dos emojis
export const ICON_OF = { tempo: 'tempo', lock: 'gelo', slow: 'lenta', dobro: 'x2' };
export function Ic({ n, size, className = '', style }) {
  return <img className={`uic ${className}`} src={`/assets/icons/${n}.webp`} alt="" aria-hidden="true" draggable="false" style={size ? { width: size, height: size, ...style } : style} />;
}

export function TarotCard({ o, small, dim, onClick, idle, showValue }) {
  const c = DECK[o.card_key];
  const ref = useRef(null);
  if (!c) return null;
  const R = RARITY[o.rarity] || RARITY.comum;
  const fin = finishOf(o);
  const legend = !!c.legend;
  const full = fin === 'rara' || legend || !!c.founder;
  const lvl = cardLevel(o);
  const pw = cardPower(o);
  const sk = skillInfo(o);
  const val = cardValue(o.card_key, o.rarity);
  const set = (x, y, on) => {
    const el = ref.current; if (!el) return;
    el.style.setProperty('--rx', `${(.5 - y) * (small ? 14 : 26)}deg`); el.style.setProperty('--ry', `${(x - .5) * (small ? 16 : 30)}deg`);
    el.style.setProperty('--mx', `${x * 100}%`); el.style.setProperty('--my', `${y * 100}%`);
    el.style.setProperty('--px', (x - .5).toFixed(3)); el.style.setProperty('--py', (y - .5).toFixed(3));
    el.style.setProperty('--hyp', Math.min(1, Math.hypot(x - .5, y - .5) * 2).toFixed(3));
    el.classList.toggle('on', on);
  };
  const move = (e) => { const r = ref.current.getBoundingClientRect(); set((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, true); };
  const suit = (c.major || c.exp) ? null : SUITS[c.suit];
  return (
    <div ref={ref} className={`tt r-${o.rarity} f-${fin} ${legend ? 'legend dv-' + o.rarity : ''} ${full ? 'full' : ''} ${c.major ? 'major' : ''} ${small ? 'sm' : ''} ${dim ? 'dim' : ''} ${idle ? 'idle' : ''}`}
      onPointerMove={move} onPointerLeave={() => set(.5, .5, false)} onClick={onClick}>
      <div className="tt-in">
        <div className="tt-edge" />
        {legend && <i className="dv-rays" />}
        {full && <div className="tt-fullart"><TarotArt card={o.card_key} id={o.id} /></div>}
        {legend && <><i className="dv-halo" /><i className="dv-motes" /><i className="dv-frame" /></>}
        {!small && !full && ['tl', 'tr', 'bl', 'br'].map(p => <CornerGear key={p} pos={p} />)}
        <div className="tt-num">{c.major || c.exp || c.legend ? c.num : (suit?.name || '✦').toUpperCase()}</div>
        {!full ? <div className="tt-art"><div className="tt-par"><TarotArt card={o.card_key} id={o.id} /></div></div> : <div className="tt-spacer" />}
        <div className="tt-name">{c.name}</div>
        {!small && <div className="tt-msg">“{c.msg}”</div>}
        <div className="tt-fn"><b>{c.fn}</b><span>{c.founder ? 'só coleção · não entra em luta' : `+${pw} golpes${lvl > 1 ? ` · Nv ${lvl}` : ''}`}</span></div>
        {sk && !c.founder && <div className="tt-skill" title={sk.desc}><Ic n={ICON_OF[sk.id] || 'raio'} /> {sk.short} · {sk.durationSec}s</div>}
        {showValue && <div className="tt-value">{brl(val)}</div>}
        <div className="tt-foot"><span>{[c.sub || suit?.name || R.label, suit?.el].filter(Boolean).join(' · ')}</span><span>{'✦'.repeat(R.stars)}</span></div>
        {legend ? <div className="dv-seal"><b>✦ CARTA DIVINA</b><span>{LEGEND_TIER_LABEL[o.rarity] || 'Lendária'}</span></div>
          : c.founder ? <div className="tt-badge tt-founder">Nº {String(o.serial || 0).padStart(3, '0')}/100</div>
          : FINISH[fin].label && !small && <div className="tt-badge">{FINISH[fin].label}</div>}
        <i className="tt-foil" /><i className="tt-glare" /><i className="tt-sweep" />
      </div>
    </div>
  );
}

export function CardBack({ label = 'UFT' }) {
  return (
    <div className="tt-back">
      <img src="/assets/tarot/back.webp" alt="" draggable="false" className="tt-back-img" />
      <span className="tt-back-lb">{label}</span>
      <svg viewBox="0 0 200 320" style={{ display: 'none' }}>
        <BrassDefs />
        <rect width="200" height="320" fill="#150b06" />
        <Gear x={100} y={160} r={88} t={24} cls="tt-spin" op={.18} fill="url(#uft-copper)" />
        <Gear x={20} y={30} r={26} t={12} cls="tt-spin-r" op={.4} />
        <Gear x={180} y={290} r={26} t={12} cls="tt-spin-r" op={.4} />
        <rect x="8" y="8" width="184" height="304" rx="8" fill="none" stroke={B} strokeWidth="3" />
        <rect x="16" y="16" width="168" height="288" rx="5" fill="none" stroke={G} strokeOpacity=".4" strokeWidth="1" />
        <g transform="translate(100 160)">
          <circle r="62" fill="none" stroke={G} strokeOpacity=".7" strokeWidth="1.5" />
          <circle r="48" fill="none" stroke={G} strokeOpacity=".4" strokeWidth="1" strokeDasharray="3 4" />
          {rays(0, 0, 62, 78, 24)}
          <polygon points={star(0, 0, 40, 8, .42)} fill="none" stroke={G} strokeWidth="1.6" />
          <path d="M-14,-6 C-14,-22 14,-22 14,-6 C14,6 4,8 4,16 L-4,16 C-4,8 -14,6 -14,-6 Z" fill={G} opacity=".9" />
          <circle cx="-5" cy="-6" r="3.5" fill="#0a0612" /><circle cx="5" cy="-6" r="3.5" fill="#0a0612" />
        </g>
        <text x="100" y="292" textAnchor="middle" fontFamily="Anton,Impact,sans-serif" fontSize="22" fill={G} letterSpacing="4">{label}</text>
        <text x="100" y="40" textAnchor="middle" fontFamily="Oswald,sans-serif" fontSize="9" fill={G} letterSpacing="3">ARCANOS DA TINTA</text>
      </svg>
    </div>
  );
}

// Revelação cinematográfica de Arcano Maior (pacote ou luta)
function useParticles(ref, ultra) {
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const ctx = cv.getContext('2d'); let w, h, raf; const dpr = Math.min(2, window.devicePixelRatio || 1);
    const fit = () => { const r = cv.getBoundingClientRect(); w = r.width; h = r.height; cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    fit(); window.addEventListener('resize', fit);
    const cols = ultra ? ['#ff2fd0', '#38e1ff', '#ffd76a', '#ffffff'] : ['#ffd76a', '#ffb347', '#fff2c4', '#b14bff'];
    const P = []; const t0 = performance.now(); let burst = false;
    const cx = () => w / 2, cy = () => h * .42;
    // fase 1: energia sendo sugada pro centro
    for (let i = 0; i < 160; i++) { const a = Math.random() * 6.28, d = Math.max(w, h) * (.4 + Math.random() * .5); P.push({ k: 'in', a, d, sp: .012 + Math.random() * .02, s: 1 + Math.random() * 2, c: cols[i % cols.length] }); }
    const loop = (t) => {
      const e = (t - t0) / 1000;
      ctx.clearRect(0, 0, w, h); ctx.globalCompositeOperation = 'lighter';
      if (e > 1.35 && !burst) {
        burst = true;
        for (let i = 0; i < 260; i++) { const a = Math.random() * 6.28, v = 3 + Math.random() * 11; P.push({ k: 'out', x: cx(), y: cy(), vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1, life: 1, s: 1 + Math.random() * 3, c: cols[i % cols.length] }); }
        for (let i = 0; i < 90; i++) P.push({ k: 'dust', x: Math.random() * w, y: h + Math.random() * h * .3, vy: -.3 - Math.random() * 1.2, vx: (Math.random() - .5) * .4, s: .6 + Math.random() * 1.8, c: cols[i % cols.length], ph: Math.random() * 6 });
      }
      for (let i = P.length - 1; i >= 0; i--) {
        const p = P[i];
        if (p.k === 'in') {
          if (e > 1.4) { P.splice(i, 1); continue; }
          p.d *= 1 - p.sp * (1 + e * 2); p.a += .02;
          const x = cx() + Math.cos(p.a) * p.d, y = cy() + Math.sin(p.a) * p.d;
          ctx.strokeStyle = p.c; ctx.globalAlpha = Math.min(1, e * 1.5); ctx.lineWidth = p.s;
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(cx() + Math.cos(p.a - .05) * p.d * 1.08, cy() + Math.sin(p.a - .05) * p.d * 1.08); ctx.stroke();
        } else if (p.k === 'out') {
          p.x += p.vx; p.y += p.vy; p.vx *= .965; p.vy = p.vy * .965 + .06; p.life -= .011;
          if (p.life <= 0) { P.splice(i, 1); continue; }
          ctx.globalAlpha = p.life; ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.s * p.life + .3, 0, 6.28); ctx.fill();
        } else {
          p.y += p.vy; p.x += p.vx + Math.sin(e * 2 + p.ph) * .3; if (p.y < -10) { p.y = h + 10; p.x = Math.random() * w; }
          ctx.globalAlpha = .35 + Math.sin(e * 3 + p.ph) * .25; ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.s, 0, 6.28); ctx.fill();
        }
      }
      // núcleo de luz antes da explosão
      if (e < 1.45) { const r = 10 + e * 50; const g = ctx.createRadialGradient(cx(), cy(), 0, cx(), cy(), r * 2.4); g.addColorStop(0, 'rgba(255,250,230,.95)'); g.addColorStop(.3, ultra ? 'rgba(255,47,208,.5)' : 'rgba(255,200,90,.5)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.globalAlpha = Math.min(1, e); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx(), cy(), r * 2.4, 0, 6.28); ctx.fill(); }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', fit); };
  }, [ref, ultra]);
}

export function MajorReveal({ o, who, onDone, compact }) {
  const c = DECK[o.card_key];
  const [typed, setTyped] = useState('');
  const done = useRef(onDone); done.current = onDone;
  const cv = useRef(null);
  const ultra = o.rarity === 'ultra';
  useParticles(cv, ultra);
  useEffect(() => {
    if (!c) return;
    let i = 0, iv; const t0 = setTimeout(() => { iv = setInterval(() => { i++; setTyped(c.msg.slice(0, i)); if (i >= c.msg.length) clearInterval(iv); }, 30); }, 2900);
    const end = compact ? setTimeout(() => done.current?.(), 7000) : null;
    return () => { clearTimeout(t0); clearInterval(iv); if (end) clearTimeout(end); };
  }, [c, compact]);
  if (!c) return null;
  const fin = finishOf(o);
  return (
    <div className={`hw ${ultra ? 'ultra' : ''} ${compact ? 'compact' : ''}`} onClick={() => !compact && onDone?.()}>
      <div className="hw-cam">
        <div className="hw-rays" />
        <div className="hw-numbg">{c.num || '✦'}</div>
        <canvas ref={cv} className="hw-cv" />
        <div className="hw-ring" /><div className="hw-ring r2" />
        <div className="hw-flare" />
        <div className="hw-stage"><div className="hw-card"><TarotCard o={{ ...o, finish: fin }} idle /></div><div className="hw-shadow" /></div>
        <div className="hw-txt">
          <small>{ultra ? '✦ Arcano Supremo ✦' : '✦ Arcano Maior ✦'}{FINISH[fin].label ? ` · ${FINISH[fin].label}` : ''}</small>
          <h3 data-t={c.num ? `${c.num} · ${c.name}` : c.name}>{c.num ? `${c.num} · ` : ''}{c.name}</h3>
          <p>“{typed}<i className="mr-caret" />”</p>
          <div className="hw-fn">{c.fn} · +{cardPower(o)} golpes{skillInfo(o) ? ` · ${skillInfo(o).icon} ${skillInfo(o).short}` : ''}{who ? ` · por ${who}` : ''}</div>
          {!compact && <div className="mr-tap">toca pra continuar</div>}
        </div>
      </div>
      <div className="hw-bar t" /><div className="hw-bar b" />
      <div className="hw-flash" />
    </div>
  );
}

export const TAROT_CSS = `
.uic{width:1.35em;height:1.35em;object-fit:contain;vertical-align:-.32em;display:inline-block;filter:drop-shadow(0 2px 3px rgba(0,0,0,.6));flex:none}

.tt{--c:#c9ccd4;--c2:#5b6270;--glow:rgba(201,204,212,.3);position:relative;width:100%;aspect-ratio:5/8.4;perspective:900px;cursor:pointer;--rx:0deg;--ry:0deg;--mx:50%;--my:50%;user-select:none}
.tt.r-rara{--c:#5ee7ff;--c2:#0e7490;--glow:rgba(56,225,255,.4)}
.tt.r-epica{--c:#d29bff;--c2:#6b21a8;--glow:rgba(177,75,255,.5)}
.tt.r-lendaria{--c:#ffd76a;--c2:#8a5a00;--glow:rgba(255,204,13,.55)}
.tt.r-ultra{--c:#ffd76a;--c2:#ff2fd0;--glow:rgba(255,90,230,.6)}
.tt-in{position:absolute;inset:0;border-radius:10px;padding:6px;display:flex;flex-direction:column;background:#07050c;box-shadow:inset 0 0 0 1px var(--c),inset 0 0 0 4px #07050c,inset 0 0 0 5px var(--c2),0 18px 40px rgba(0,0,0,.6),0 0 26px var(--glow);transform:rotateX(var(--rx)) rotateY(var(--ry));transition:transform .2s ease-out;overflow:hidden}
.tt.r-ultra .tt-in{box-shadow:inset 0 0 0 2px #ffd76a,inset 0 0 0 5px #07050c,inset 0 0 0 6px #ff2fd0,0 18px 40px rgba(0,0,0,.6),0 0 40px var(--glow);animation:tt-ultra 3s linear infinite}
@keyframes tt-ultra{50%{box-shadow:inset 0 0 0 2px #38e1ff,inset 0 0 0 5px #07050c,inset 0 0 0 6px #ffcc0d,0 18px 40px rgba(0,0,0,.6),0 0 55px rgba(56,225,255,.6)}}
.tt.major .tt-in{animation:tt-pulse 2.6s ease-in-out infinite}.tt.r-ultra.major .tt-in{animation:tt-ultra 3s linear infinite}
@keyframes tt-pulse{50%{box-shadow:inset 0 0 0 1px var(--c),inset 0 0 0 4px #07050c,inset 0 0 0 5px var(--c2),0 18px 40px rgba(0,0,0,.6),0 0 46px var(--glow)}}
.tt-num{position:absolute;top:8px;left:50%;transform:translateX(-50%);z-index:2;font-family:'Cinzel',Oswald,serif;font-weight:700;font-size:.8rem;letter-spacing:.12em;color:var(--c);background:#07050c;padding:0 .5rem;border:1px solid var(--c2);border-radius:999px;white-space:nowrap}
.tt-art{position:relative;flex:1;min-height:0;margin:4px 4px 0;border-radius:6px 6px 2px 2px;overflow:hidden;border:1px solid var(--c2)}
.tt-svg{position:absolute;inset:0;width:100%;height:100%}
.tt.major .tt-sym{filter:drop-shadow(0 0 3px rgba(255,215,106,.8))}
.tt-name{margin:5px 4px 0;text-align:center;font-family:'Cinzel',Oswald,serif;font-weight:700;font-size:.82rem;letter-spacing:.06em;text-transform:uppercase;color:var(--c);line-height:1.15;padding:.25rem .3rem;border-top:1px solid var(--c2);border-bottom:1px solid var(--c2)}
.tt-msg{margin:4px 6px 0;text-align:center;font-family:Georgia,serif;font-style:italic;font-size:.66rem;line-height:1.35;color:rgba(255,255,255,.8)}
.tt-fn{display:flex;justify-content:space-between;align-items:center;gap:.3rem;margin:5px 4px 0;padding:.25rem .4rem;background:rgba(255,255,255,.04);border:1px solid var(--c2);border-radius:4px;font-size:.6rem}
.tt-fn b{font-family:Oswald,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:var(--c);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tt-fn span{font-weight:900;color:#fff;white-space:nowrap}
.tt-foot{display:flex;justify-content:space-between;margin:4px 6px 2px;font-size:.56rem;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--c)}
.tt-skill{margin:3px 4px 0;padding:.14rem .25rem;text-align:center;font-family:Oswald,sans-serif;font-weight:900;font-size:.52rem;letter-spacing:.05em;text-transform:uppercase;color:#ffd76a;background:rgba(255,204,13,.08);border:1px solid rgba(255,204,13,.3);border-radius:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tt-value{margin:3px 4px 0;text-align:center;font-family:Anton,Impact,sans-serif;font-size:.66rem;letter-spacing:.04em;color:#9dffb0}
.tt.sm .tt-skill{font-size:.38rem;padding:.08rem .15rem;margin-top:2px}.tt.sm .tt-value{font-size:.5rem;margin-top:2px}
.tt-holo{position:absolute;inset:0;z-index:3;pointer-events:none;mix-blend-mode:color-dodge;opacity:0;background:radial-gradient(circle at var(--mx) var(--my),rgba(255,255,255,.55),transparent 40%),linear-gradient(115deg,transparent 25%,rgba(255,0,200,.3) 40%,rgba(0,255,230,.3) 50%,rgba(255,230,0,.3) 60%,transparent 75%);background-size:100% 100%,260% 260%;animation:fc-holo 5s linear infinite}
.tt.r-epica .tt-holo{opacity:.18}.tt.r-lendaria .tt-holo{opacity:.3}.tt.r-ultra .tt-holo{opacity:.55}
.tt.sm .tt-in{padding:3px;border-radius:7px}.tt.sm .tt-num{font-size:.55rem;top:5px;padding:0 .3rem}.tt.sm .tt-name{font-size:.5rem;padding:.12rem .15rem;margin-top:3px}
.tt.sm .tt-fn{font-size:.46rem;padding:.12rem .2rem;margin-top:3px}.tt.sm .tt-fn b{display:none}.tt.sm .tt-fn span{margin:0 auto}.tt.sm .tt-foot{display:none}
.tt.dim{filter:grayscale(.9) brightness(.5)}
.tt-back{width:100%;height:100%;border-radius:10px;overflow:hidden;box-shadow:0 18px 40px rgba(0,0,0,.6),0 0 25px rgba(255,215,106,.25)}
.tt-back svg{width:100%;height:100%;display:block}
/* revelação de Arcano Maior */
.mr{position:fixed;inset:0;z-index:10050;display:grid;place-items:center;background:radial-gradient(circle at 50% 42%,rgba(60,30,110,.85),rgba(0,0,0,.97) 70%);overflow:hidden;cursor:pointer;animation:mr-in .4s both}
.mr.compact{position:absolute;z-index:12;cursor:default;pointer-events:none;background:radial-gradient(circle at 50% 45%,rgba(60,30,110,.8),rgba(0,0,0,.9) 75%);animation:mr-in .4s both,mr-out .6s 4.6s forwards}
@keyframes mr-in{from{opacity:0}}@keyframes mr-out{to{opacity:0}}
.mr-rays{opacity:.55;position:absolute;left:50%;top:42%;width:240vmax;height:240vmax;transform:translate(-50%,-50%);background:repeating-conic-gradient(rgba(255,215,106,.13) 0 4deg,transparent 4deg 12deg);animation:pk-spin 30s linear infinite;mask-image:radial-gradient(circle,#000 10%,transparent 45%);-webkit-mask-image:radial-gradient(circle,#000 10%,transparent 45%)}
.mr.ultra .mr-rays{background:repeating-conic-gradient(rgba(255,47,208,.16) 0 4deg,rgba(56,225,255,.14) 4deg 8deg,transparent 8deg 12deg)}
.mr-circle{position:absolute;left:50%;top:42%;width:min(92vmin,640px);height:min(92vmin,640px);transform:translate(-50%,-50%);animation:mr-rot 24s linear infinite,mr-grow 1.2s cubic-bezier(.2,1,.3,1) both;filter:drop-shadow(0 0 6px rgba(255,215,106,.6))}
@keyframes mr-rot{to{transform:translate(-50%,-50%) rotate(360deg)}}@keyframes mr-grow{from{opacity:0;scale:.3}}
.mr-sparks{position:absolute;left:50%;top:42%;width:0;height:0}
.mr-sparks i{position:absolute;width:4px;height:4px;border-radius:50%;background:#ffd76a;box-shadow:0 0 10px #ffd76a;transform:rotate(var(--a)) translateY(0);animation:mr-spark 1.6s var(--d) ease-out infinite}
.mr.ultra .mr-sparks i:nth-child(3n){background:#ff2fd0;box-shadow:0 0 10px #ff2fd0}.mr.ultra .mr-sparks i:nth-child(3n+1){background:#38e1ff;box-shadow:0 0 10px #38e1ff}
@keyframes mr-spark{0%{transform:rotate(var(--a)) translateY(-40px);opacity:1}100%{transform:rotate(var(--a)) translateY(-46vmin);opacity:0}}
.mr-card{position:absolute;left:50%;top:42%;width:min(46vmin,300px);transform:translate(-50%,-50%);animation:mr-card 1.6s cubic-bezier(.2,1.1,.3,1) both;transform-style:preserve-3d}
@keyframes mr-card{0%{transform:translate(-50%,60vh) rotateY(900deg) scale(.4);opacity:0;filter:brightness(4)}60%{filter:brightness(2.5)}100%{transform:translate(-50%,-50%) rotateY(0) scale(1);opacity:1;filter:none}}
.mr::after{content:'';position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none;animation:mr-flash 1.8s ease-out both}
@keyframes mr-flash{0%,80%{opacity:0}86%{opacity:.85}100%{opacity:0}}
.mr-txt{position:absolute;left:0;right:0;bottom:4vh;text-align:center;padding:0 1rem;animation:ar-slam .6s 1.7s both}
.mr-txt small{font-family:Oswald,sans-serif;font-weight:700;letter-spacing:.45em;font-size:.72rem;color:#ffd76a;text-transform:uppercase}
.mr.ultra .mr-txt small{background:linear-gradient(90deg,#ff2fd0,#ffd76a,#38e1ff);-webkit-background-clip:text;background-clip:text;color:transparent}
.mr-txt h3{font-family:'Cinzel',Anton,serif;font-weight:700;font-size:clamp(1.6rem,4.4vw,3rem);margin:.3rem 0;letter-spacing:.06em;text-transform:uppercase;background:linear-gradient(180deg,#fff7d6,#ffd76a 55%,#a87400);-webkit-background-clip:text;background-clip:text;color:transparent}
.mr-txt h3 span{font-size:.6em;opacity:.8}
.mr-txt p{font-family:Georgia,serif;font-style:italic;font-size:clamp(1rem,2.4vw,1.35rem);margin:0 auto;max-width:620px;min-height:1.6em;color:#fff}
.mr-caret{display:inline-block;width:2px;height:1em;background:#ffd76a;vertical-align:-2px;margin-left:2px;animation:uft-bl .8s infinite}
.mr-fn{margin-top:.7rem;font-family:Oswald,sans-serif;font-weight:700;letter-spacing:.2em;text-transform:uppercase;font-size:.78rem;color:#ffd76a}
.mr-tap{margin-top:1rem;font-size:.7rem;letter-spacing:.3em;text-transform:uppercase;color:rgba(255,255,255,.5);animation:uft-bl 1.6s infinite}
.mr.compact .mr-card{width:min(32%,240px);top:40%}.mr.compact .mr-circle{width:80%;height:auto;aspect-ratio:1;top:38%}.mr.compact .mr-rays,.mr.compact .mr-sparks{top:38%}
.mr.compact .mr-txt{bottom:3%}.mr.compact .mr-txt h3{font-size:clamp(1.1rem,3vw,1.9rem)}.mr.compact .mr-txt p{font-size:clamp(.8rem,1.8vw,1.05rem)}

/* ===== STEAMPUNK ===== */
.tt-in{padding:9px;border-radius:12px;background:
  radial-gradient(circle at 9px 9px,#fff2c4 0 1.6px,#7a4512 2.4px,transparent 3px) 0 0/22px 22px repeat-x,
  radial-gradient(circle at 9px 9px,#fff2c4 0 1.6px,#7a4512 2.4px,transparent 3px) 0 100%/22px 22px repeat-x,
  linear-gradient(145deg,#fff2c4 0%,#d9a24a 14%,#7a4512 32%,#e9b75a 50%,#8a5220 68%,#f3cf7d 84%,#6b3a10 100%);
  box-shadow:inset 0 0 0 1px rgba(255,240,200,.6),inset 0 0 0 3px rgba(60,30,8,.7),0 20px 44px rgba(0,0,0,.7),0 0 30px var(--glow)}
.tt-in::before{content:'';position:absolute;inset:7px;border-radius:7px;background:linear-gradient(180deg,#2a1710,#120a06);box-shadow:inset 0 0 0 1px rgba(0,0,0,.8),inset 0 0 18px rgba(0,0,0,.9),0 0 0 1px rgba(255,230,170,.35);z-index:0}
.tt-in>*{position:relative;z-index:1}.tt-in>.tt-num{position:absolute}.tt-in>.tt-holo,.tt-in>.tt-cg{position:absolute}
.tt.r-rara .tt-in{filter:hue-rotate(150deg) saturate(.7) brightness(1.05)}.tt.r-rara .tt-art,.tt.r-rara .tt-name,.tt.r-rara .tt-msg{filter:hue-rotate(-150deg) saturate(1.4)}
.tt.r-epica .tt-in{filter:hue-rotate(230deg) saturate(.9)}.tt.r-epica .tt-art,.tt.r-epica .tt-name,.tt.r-epica .tt-msg{filter:hue-rotate(-230deg) saturate(1.1)}
.tt.r-comum .tt-in{filter:saturate(.15) brightness(1.05)}.tt.r-comum .tt-art{filter:saturate(6)}
.tt.r-ultra .tt-in,.tt.major .tt-in,.tt.r-ultra.major .tt-in{animation:tt-brass 3.2s ease-in-out infinite}
@keyframes tt-brass{50%{box-shadow:inset 0 0 0 1px rgba(255,240,200,.6),inset 0 0 0 3px rgba(60,30,8,.7),0 20px 44px rgba(0,0,0,.7),0 0 55px var(--glow)}}
.tt-cg{width:30px;height:30px;z-index:3;filter:drop-shadow(0 2px 3px rgba(0,0,0,.8))}
.tt-cg.tl{top:-9px;left:-9px}.tt-cg.tr{top:-9px;right:-9px}.tt-cg.bl{bottom:-9px;left:-9px}.tt-cg.br{bottom:-9px;right:-9px}
.tt-spin{animation:tt-rot 14s linear infinite;transform-box:fill-box;transform-origin:center}.tt-spin-r{animation:tt-rot 10s linear infinite reverse;transform-box:fill-box;transform-origin:center}
@keyframes tt-rot{to{transform:rotate(360deg)}}
.tt-steam{animation:tt-steam 6s ease-in-out infinite}@keyframes tt-steam{50%{transform:translate(8px,-10px);opacity:.6}}
.tt-num{top:12px;font-family:'Cinzel',serif;color:#2a1405;background:linear-gradient(180deg,#fff2c4,#d9a24a 50%,#8a5220);border:1px solid #4a2608;box-shadow:0 2px 6px rgba(0,0,0,.7),inset 0 1px 0 rgba(255,255,255,.6);padding:.05rem .7rem;text-shadow:0 1px 0 rgba(255,255,255,.4)}
.tt-art{border:2px solid #6b3a10;border-radius:50% 50% 4px 4px/34% 34% 4px 4px;box-shadow:inset 0 0 22px rgba(0,0,0,.9),0 0 0 1px rgba(255,230,170,.4)}
.tt-img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.tt-name{font-family:'Cinzel',serif;color:#2a1405;background:linear-gradient(180deg,#f7dc9a,#d9a24a 45%,#9a5d22);border:1px solid #4a2608;border-radius:3px;box-shadow:0 2px 5px rgba(0,0,0,.7),inset 0 1px 0 rgba(255,255,255,.55);text-shadow:0 1px 0 rgba(255,240,200,.5);margin:6px 2px 0}
.tt-msg{color:#f3dcb0;font-family:Georgia,serif;text-shadow:0 1px 2px #000}
.tt-fn{background:rgba(0,0,0,.45);border:1px solid #8a5220;box-shadow:inset 0 0 8px rgba(0,0,0,.8)}.tt-fn b{color:#f3cf7d}
.tt-foot{color:#f3cf7d}
.tt.sm .tt-in{padding:5px}.tt.sm .tt-in::before{inset:4px}.tt.sm .tt-num{top:6px;padding:0 .35rem}.tt.sm .tt-name{margin:3px 0 0}
.tt-back{border-radius:12px;box-shadow:0 20px 44px rgba(0,0,0,.7),0 0 30px rgba(233,183,90,.3)}

.tt-rank{position:absolute;right:6px;bottom:6px;z-index:2;font-family:'Cinzel',serif;font-weight:700;font-size:1.05rem;color:#fff;background:rgba(10,5,2,.75);border:1px solid var(--sc);box-shadow:0 0 12px var(--sc);border-radius:6px;padding:.05rem .45rem;text-transform:uppercase}
.tt.sm .tt-rank{font-size:.6rem;padding:0 .25rem;right:3px;bottom:3px}
.tt-vig{position:absolute;inset:0;z-index:1;pointer-events:none;background:radial-gradient(ellipse at 50% 45%,transparent 55%,rgba(10,5,2,.75));}
.tt-img{transition:transform .6s ease}.tt:hover .tt-img{transform:scale(1.06)}
.tt.major .tt-img{animation:tt-breathe 7s ease-in-out infinite}@keyframes tt-breathe{50%{transform:scale(1.05)}}
.tt-back{position:relative;background:#120a06}.tt-back-img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.tt-back-lb{position:absolute;left:0;right:0;bottom:7%;text-align:center;font-family:'Cinzel',serif;font-weight:700;letter-spacing:.2em;color:#f3cf7d;text-shadow:0 2px 6px #000,0 0 12px rgba(233,183,90,.7);font-size:1rem}

/* ====== 3D REAL ====== */
.tt{perspective:1100px}
.tt-in{overflow:visible;transform-style:preserve-3d;transition:transform .35s cubic-bezier(.2,.9,.3,1.2)}
.tt.on .tt-in{transition:transform .08s linear}
.tt-in>*:not(.tt-edge){transform:translateZ(1px)}
.tt-in>.tt-edge{position:absolute;z-index:-1;inset:0;border-radius:12px;transform:translateZ(-6px);background:linear-gradient(90deg,#3b1f08,#a8661f 20%,#3b1f08 50%,#a8661f 80%,#3b1f08);box-shadow:0 30px 50px rgba(0,0,0,.6)}
.tt-art{overflow:hidden}.tt-par{position:absolute;inset:-8%;transform:translate(calc(var(--px,0) * -22px),calc(var(--py,0) * -22px)) scale(1.04);transition:transform .25s ease-out}
.tt-num{transform:translateZ(30px) translateX(-50%)!important}.tt-name{transform:translateZ(22px)!important}.tt-fn{transform:translateZ(14px)!important}
.tt.idle .tt-in{animation:tt-idle 6s ease-in-out infinite}.tt.idle.on .tt-in{animation:none}
@keyframes tt-idle{0%,100%{transform:rotateY(-14deg) rotateX(6deg)}50%{transform:rotateY(14deg) rotateX(-4deg)}}
/* brilho que segue o dedo */
.tt-glare{position:absolute;inset:0;border-radius:12px;z-index:6;pointer-events:none;mix-blend-mode:overlay;opacity:0;transition:opacity .3s;background:radial-gradient(farthest-corner circle at var(--mx) var(--my),rgba(255,255,255,.85) 8%,rgba(255,255,255,.25) 30%,rgba(0,0,0,.45) 90%)}
.tt.on .tt-glare{opacity:.7}.tt.idle .tt-glare{opacity:.35;animation:tt-gl 6s ease-in-out infinite}
@keyframes tt-gl{0%,100%{--mx:20%;--my:15%}50%{--mx:80%;--my:70%}}
@property --mx{syntax:'<percentage>';inherits:true;initial-value:50%}@property --my{syntax:'<percentage>';inherits:true;initial-value:50%}
.tt-foil,.tt-sweep{position:absolute;inset:0;border-radius:12px;z-index:5;pointer-events:none;opacity:0}
.tt-holo{display:none}
/* SHINE: faixa de luz varrendo */
.tt.f-shine .tt-sweep,.tt.f-dourada .tt-sweep,.tt.f-rara .tt-sweep,.tt.f-prisma .tt-sweep{opacity:1;background:linear-gradient(105deg,transparent 35%,rgba(255,255,255,.0) 42%,rgba(255,255,255,.75) 50%,rgba(255,255,255,0) 58%,transparent 65%);background-size:300% 100%;mix-blend-mode:overlay;animation:tt-sweep 3.2s ease-in-out infinite}
@keyframes tt-sweep{0%{background-position:150% 0}60%,100%{background-position:-50% 0}}
/* PRISMA: arco-íris holográfico que muda com o ângulo */
.tt.f-prisma .tt-foil,.tt.f-rara .tt-foil{opacity:.3;mix-blend-mode:color-dodge;filter:saturate(1.4) brightness(.7);background:
  repeating-linear-gradient(115deg,#ff0080 0%,#ffd000 7%,#00ffb0 14%,#00a0ff 21%,#b000ff 28%,#ff0080 35%),
  repeating-linear-gradient(25deg,rgba(0,0,0,.6) 0 2px,transparent 2px 6px);
  background-size:400% 400%,100% 100%;background-position:calc(var(--mx) * 1.6) calc(var(--my) * 1.6),0 0;
  -webkit-mask-image:radial-gradient(circle at var(--mx) var(--my),#000 0%,rgba(0,0,0,.35) 30%,transparent 65%);mask-image:radial-gradient(circle at var(--mx) var(--my),#000 0%,rgba(0,0,0,.35) 30%,transparent 65%)}
.tt.f-prisma.idle .tt-foil,.tt.f-rara.idle .tt-foil{animation:tt-prism 5s linear infinite}
@keyframes tt-prism{to{background-position:400% 400%,0 0}}
/* DOURADA: folha de ouro gravada */
.tt.f-dourada .tt-foil{opacity:.3;mix-blend-mode:color-dodge;background:radial-gradient(circle at var(--mx) var(--my),#fff6c8,#e9b75a 25%,transparent 60%),repeating-radial-gradient(circle at 50% 120%,rgba(255,215,106,.35) 0 2px,transparent 2px 7px)}
.tt.f-dourada .tt-in{box-shadow:inset 0 0 0 1px #fff2c4,0 0 0 2px #e9b75a,0 20px 44px rgba(0,0,0,.7),0 0 45px rgba(255,204,13,.55)}
/* ILUSTRAÇÃO RARA: arte ocupa a carta inteira */
.tt.full .tt-in{padding:7px;background:linear-gradient(145deg,#fff2c4,#e9b75a 30%,#7a4512 55%,#f3cf7d 80%,#6b3a10)}
.tt.full .tt-in::before{display:none}
.tt-in>.tt-fullart{position:absolute;inset:4px;border-radius:9px;overflow:hidden;z-index:1;transform:translateZ(0)}
.tt-fullart .tt-img,.tt-fullart .tt-svg{transform:translate(calc(var(--px,0) * -18px),calc(var(--py,0) * -18px)) scale(1.1);transition:transform .25s ease-out}
.tt-fullart::after{content:'';position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.35) 0%,transparent 18%,transparent 52%,rgba(8,4,2,.92) 80%)}
.tt.full .tt-spacer{flex:1}
.tt.full .tt-name{background:none;border:none;box-shadow:none;color:#fff;font-size:1rem;text-shadow:0 2px 10px #000,0 0 18px rgba(255,204,13,.6);margin-top:0}
.tt.full .tt-msg{color:#fff}.tt.full .tt-fn{background:rgba(0,0,0,.55);backdrop-filter:blur(3px)}
.tt.full.sm .tt-name{font-size:.55rem}
.tt-badge{position:absolute;top:10px;right:10px;z-index:7;transform:translateZ(36px)!important;font-family:Oswald,sans-serif;font-weight:700;font-size:.55rem;letter-spacing:.14em;text-transform:uppercase;padding:.15rem .45rem;border-radius:999px;color:#1a0d04;background:linear-gradient(90deg,#fff2c4,#e9b75a,#fff2c4);background-size:200% 100%;animation:tt-badge 2.4s linear infinite;box-shadow:0 2px 8px rgba(0,0,0,.6)}
.tt-badge.tt-founder{background:linear-gradient(90deg,#7a4a06,#ffcc0d,#fff3c4,#ffcc0d,#7a4a06);color:#1a0f00;text-shadow:none}
.tt.f-prisma .tt-badge,.tt.f-rara .tt-badge{background:linear-gradient(90deg,#ff2fd0,#ffd76a,#38e1ff,#ff2fd0);background-size:300% 100%;color:#fff;text-shadow:0 1px 2px #000}
@keyframes tt-badge{to{background-position:-200% 0}}
.tt.full .tt-num{top:10px;left:16px;transform:translateZ(30px)!important}

/* ====== REVELAÇÃO HOLLYWOOD ====== */
.hw{position:fixed;inset:0;z-index:10050;overflow:hidden;cursor:pointer;background:#000;animation:hw-in .5s both}
.hw.compact{position:absolute;z-index:12;cursor:default;pointer-events:none;animation:hw-in .4s both,hw-out .7s 6.3s forwards}
@keyframes hw-in{from{opacity:0}}@keyframes hw-out{to{opacity:0;filter:blur(8px)}}
.hw-cam{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 42%,#2b1450 0%,#0d0618 45%,#000 80%);animation:hw-cam 7s cubic-bezier(.3,0,.2,1) both,hw-shake .5s 1.4s both}
.hw.ultra .hw-cam{background:radial-gradient(ellipse at 50% 42%,#3a0a3f 0%,#071a2a 50%,#000 82%)}
@keyframes hw-cam{0%{transform:scale(1.25)}20%{transform:scale(1.05)}100%{transform:scale(1)}}
@keyframes hw-shake{0%,100%{translate:0 0}10%{translate:-14px 8px}25%{translate:12px -10px}40%{translate:-9px -6px}55%{translate:7px 7px}70%{translate:-4px 3px}85%{translate:2px -2px}}
.hw-bar{position:absolute;left:0;right:0;height:11vh;background:#000;z-index:5;animation:hw-bar .7s cubic-bezier(.7,0,.2,1) both}
.hw-bar.t{top:0;transform-origin:top}.hw-bar.b{bottom:0;transform-origin:bottom}
.hw.compact .hw-bar{height:8%}
@keyframes hw-bar{from{transform:scaleY(0)}}
.hw-flash{position:absolute;inset:0;z-index:6;background:#fff;pointer-events:none;opacity:0;animation:hw-flash 1.2s 1.3s both}
@keyframes hw-flash{0%{opacity:0}8%{opacity:1}100%{opacity:0}}
.hw-cv{position:absolute;inset:0;width:100%;height:100%;z-index:2}
.hw-rays{position:absolute;left:50%;top:42%;width:260vmax;height:260vmax;transform:translate(-50%,-50%);opacity:0;background:repeating-conic-gradient(rgba(255,215,106,.18) 0 3deg,transparent 3deg 14deg);-webkit-mask-image:radial-gradient(circle,#000 4%,transparent 38%);mask-image:radial-gradient(circle,#000 4%,transparent 38%);animation:hw-raysin 1s 1.4s forwards,pk-spin 40s linear infinite}
.hw.ultra .hw-rays{background:repeating-conic-gradient(rgba(255,47,208,.2) 0 3deg,transparent 3deg 9deg,rgba(56,225,255,.18) 9deg 12deg,transparent 12deg 18deg)}
@keyframes hw-raysin{to{opacity:1}}
.hw-numbg{position:absolute;left:50%;top:42%;transform:translate(-50%,-50%);font-family:'Cinzel',serif;font-weight:700;font-size:min(48vmin,520px);line-height:1;color:transparent;-webkit-text-stroke:1px rgba(255,215,106,.18);opacity:0;animation:hw-num 2s 1.6s forwards;z-index:1;white-space:nowrap}
@keyframes hw-num{from{opacity:0;letter-spacing:.4em}to{opacity:1;letter-spacing:0}}
.hw-ring{position:absolute;left:50%;top:42%;width:40px;height:40px;margin:-20px 0 0 -20px;border-radius:50%;border:3px solid rgba(255,230,170,.95);box-shadow:0 0 30px #ffd76a,inset 0 0 30px #ffd76a;opacity:0;z-index:3;animation:hw-ring 1.1s 1.4s cubic-bezier(.1,.8,.2,1) both}
.hw-ring.r2{animation-delay:1.55s;border-color:rgba(177,75,255,.9);box-shadow:0 0 30px #b14bff,inset 0 0 30px #b14bff}
@keyframes hw-ring{0%{opacity:1;transform:scale(0)}100%{opacity:0;transform:scale(40)}}
.hw-flare{position:absolute;left:-10%;right:-10%;top:42%;height:6px;margin-top:-3px;z-index:4;opacity:0;background:linear-gradient(90deg,transparent,rgba(120,200,255,.0) 20%,rgba(140,210,255,.9) 45%,#fff 50%,rgba(140,210,255,.9) 55%,transparent 80%);filter:blur(1.5px);box-shadow:0 0 40px 10px rgba(120,190,255,.45);animation:hw-flare 2.2s 1.35s ease-out both}
@keyframes hw-flare{0%{opacity:0;transform:scaleX(.1)}10%{opacity:1;transform:scaleX(1.2)}100%{opacity:0;transform:scaleX(1)}}
.hw-stage{position:absolute;left:50%;top:42%;width:min(44vmin,320px);transform:translate(-50%,-50%);z-index:4;perspective:1400px}
.hw.compact .hw-stage{width:min(30%,250px);top:40%}
.hw-card{transform-style:preserve-3d;animation:hw-card 1.6s 1.25s cubic-bezier(.15,1.15,.3,1) both;will-change:transform,filter}
@keyframes hw-card{0%{transform:translateZ(-2400px) rotateY(1080deg) rotateZ(-20deg);opacity:0;filter:blur(14px) brightness(5)}35%{opacity:1;filter:blur(6px) brightness(3)}70%{filter:blur(0) brightness(1.6)}100%{transform:translateZ(0) rotateY(0) rotateZ(0);opacity:1;filter:none}}
.hw-shadow{position:absolute;left:10%;right:10%;bottom:-9%;height:22px;border-radius:50%;background:radial-gradient(ellipse,rgba(255,200,90,.55),transparent 70%);filter:blur(6px);animation:hw-in 1s 2.2s both}
.hw-txt{position:absolute;left:0;right:0;bottom:12vh;z-index:4;text-align:center;padding:0 1rem}
.hw.compact .hw-txt{bottom:9%}
.hw-txt small{display:block;font-family:Oswald,sans-serif;font-weight:700;letter-spacing:.5em;font-size:.72rem;color:#ffd76a;text-transform:uppercase;animation:hw-up .6s 2.4s both}
.hw.ultra .hw-txt small{background:linear-gradient(90deg,#ff2fd0,#ffd76a,#38e1ff);-webkit-background-clip:text;background-clip:text;color:transparent}
.hw-txt h3{position:relative;display:inline-block;margin:.35rem 0;font-family:'Cinzel',serif;font-weight:700;font-size:clamp(1.5rem,4.6vw,3.2rem);letter-spacing:.06em;text-transform:uppercase;color:#fff3cf;text-shadow:0 0 24px rgba(255,204,13,.6);animation:hw-slam .7s 2.55s cubic-bezier(.2,1.6,.4,1) both}
.hw-txt h3::before,.hw-txt h3::after{content:attr(data-t);position:absolute;inset:0;mix-blend-mode:screen;animation:hw-ab 1.2s 2.55s both}
.hw-txt h3::before{color:#ff2a6d;transform:translateX(-4px)}.hw-txt h3::after{color:#27e8ff;transform:translateX(4px)}
@keyframes hw-ab{0%{opacity:1}100%{opacity:0;transform:translateX(0)}}
@keyframes hw-slam{0%{opacity:0;transform:scale(2.6);filter:blur(10px)}100%{opacity:1;transform:scale(1);filter:none}}
@keyframes hw-up{from{opacity:0;transform:translateY(14px)}}
.hw-txt p{font-family:Georgia,serif;font-style:italic;font-size:clamp(1rem,2.3vw,1.35rem);margin:0 auto;max-width:640px;min-height:1.6em;color:#fff}
.hw.compact .hw-txt h3{font-size:clamp(1.05rem,2.8vw,1.9rem)}.hw.compact .hw-txt p{font-size:clamp(.8rem,1.7vw,1.05rem)}
.hw-fn{margin-top:.6rem;font-family:Oswald,sans-serif;font-weight:700;letter-spacing:.22em;text-transform:uppercase;font-size:.76rem;color:#ffd76a;animation:hw-up .6s 3.2s both}

.hw .tt-msg,.hw .tt-fn,.hw .tt-foot{display:none}
.hw .tt-name{font-size:clamp(.75rem,2.2vw,1.1rem)}
@media(max-width:640px){.hw.compact .hw-stage{width:46%;top:33%}.hw.compact .tt-name{display:none}.hw.compact .hw-txt{bottom:4%}.hw.compact .hw-txt small{letter-spacing:.25em;font-size:.6rem}.hw .tt-badge{font-size:.45rem;top:6px;right:6px}.hw-numbg{font-size:60vmin}}
/* ===== CARTA DIVINA (cartas de artista) ===== */
@property --dva{syntax:'<angle>';inherits:false;initial-value:0deg}
.tt.legend{--dv:#e8eef5;--dv2:#9fb3c8;--dvg:rgba(232,238,245,.45)}
.tt.legend.dv-epica{--dv:#7df9ff;--dv2:#ff7af5;--dvg:rgba(125,249,255,.5)}
.tt.legend.dv-lendaria{--dv:#ffd76a;--dv2:#ff9a1a;--dvg:rgba(255,204,13,.6)}
.tt.legend.dv-ultra{--dv:#ff2fd0;--dv2:#38e1ff;--dvg:rgba(255,47,208,.65)}
.tt.legend .tt-in{box-shadow:0 0 0 1px var(--dv),0 20px 50px rgba(0,0,0,.75),0 0 48px var(--dvg)!important}
/* moldura de luz girando em volta */
.dv-frame{position:absolute;inset:0;z-index:6;border-radius:inherit;padding:3px;pointer-events:none;background:conic-gradient(from var(--dva),var(--dv),transparent 22%,var(--dv2) 50%,transparent 72%,var(--dv));-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0);animation:dv-spin 4s linear infinite}
@keyframes dv-spin{to{--dva:360deg}}
/* raios atrás do artista */
.dv-rays{position:absolute;left:50%;top:36%;width:190%;aspect-ratio:1;z-index:0;transform:translate(-50%,-50%);background:repeating-conic-gradient(from 0deg,var(--dvg) 0 4deg,transparent 4deg 14deg);-webkit-mask:radial-gradient(circle,#000 0 18%,transparent 62%);mask:radial-gradient(circle,#000 0 18%,transparent 62%);animation:dv-rot 22s linear infinite;opacity:.9}
@keyframes dv-rot{to{transform:translate(-50%,-50%) rotate(360deg)}}
.tt.legend .tt-fullart{z-index:1}
.tt.legend .tt-fullart .tt-img{-webkit-mask:linear-gradient(180deg,#000 62%,transparent 100%);mask:linear-gradient(180deg,#000 62%,transparent 100%);filter:contrast(1.08) saturate(1.1)}
.tt.legend.dv-ultra .tt-fullart .tt-img{filter:contrast(1.12) saturate(1.25)}
/* arte divina ilustrada por raridade + foto real do artista num medalhão */
.tt.legend .tt-fullart{background:#05040a center/cover no-repeat;background-image:var(--dvbg)}
.tt.legend.dv-rara{--dvbg:url(/assets/tarot/dv-rara.webp)}.tt.legend.dv-epica{--dvbg:url(/assets/tarot/dv-epica.webp)}
.tt.legend.dv-lendaria{--dvbg:url(/assets/tarot/dv-lendaria.webp)}.tt.legend.dv-ultra{--dvbg:url(/assets/tarot/dv-ultra.webp)}
.tt.legend .tt-fullart::after{content:'';position:absolute;inset:0;background:linear-gradient(180deg,transparent 50%,rgba(0,0,0,.55) 78%,rgba(0,0,0,.85));pointer-events:none}
.tt.legend .tt-fullart .tt-img{inset:auto;left:50%;top:8%;width:64%;height:auto;aspect-ratio:1;transform:translateX(-50%);border-radius:50%;object-fit:cover;object-position:50% 22%;-webkit-mask:none;mask:none;
  border:3px solid var(--dv);box-shadow:0 0 0 2px rgba(0,0,0,.6),0 0 0 6px color-mix(in srgb,var(--dv2) 55%,transparent),0 0 30px var(--dvg),0 0 70px var(--dvg)}
.tt.legend:hover .tt-fullart .tt-img{transform:translateX(-50%) scale(1.04)}
.tt.legend .dv-rays{opacity:.45;mix-blend-mode:screen;z-index:2}
.tt.legend .dv-halo{top:3%;width:40%;z-index:3}
.tt.sm.legend .tt-fullart .tt-img{border-width:2px;box-shadow:0 0 0 1px rgba(0,0,0,.6),0 0 0 3px color-mix(in srgb,var(--dv2) 55%,transparent),0 0 14px var(--dvg)}
/* auréola sobre a cabeça */
.dv-halo{position:absolute;left:50%;top:7%;width:46%;aspect-ratio:3/1;z-index:3;transform:translateX(-50%);border-radius:50%;border:2px solid var(--dv);box-shadow:0 0 14px var(--dv),inset 0 0 10px var(--dv);opacity:.85;pointer-events:none;animation:dv-halo 3.4s ease-in-out infinite}
@keyframes dv-halo{50%{transform:translateX(-50%) translateY(-5px);opacity:1;box-shadow:0 0 26px var(--dv),inset 0 0 14px var(--dv)}}
.tt.legend.dv-rara .dv-halo{opacity:.55}
/* partículas subindo */
.dv-motes{position:absolute;inset:0;z-index:4;pointer-events:none;background-image:radial-gradient(circle,var(--dv) 0 1.4px,transparent 2px),radial-gradient(circle,var(--dv2) 0 1px,transparent 1.6px),radial-gradient(circle,#fff 0 1px,transparent 1.5px);background-size:46px 60px,70px 84px,96px 110px;background-position:0 0,23px 30px,50px 10px;animation:dv-rise 6s linear infinite;opacity:.75;mix-blend-mode:screen}
@keyframes dv-rise{to{background-position:0 -240px,23px -306px,50px -430px}}
.tt.legend.dv-rara .dv-motes{opacity:.35}
/* Shine: arco-íris varrendo */
.tt.legend.dv-epica .tt-sweep,.tt.legend.dv-ultra .tt-sweep{opacity:1!important;background:linear-gradient(115deg,transparent 30%,rgba(255,0,200,.35) 42%,rgba(0,255,255,.45) 50%,rgba(255,255,0,.35) 58%,transparent 70%)!important;background-size:300% 100%!important;mix-blend-mode:color-dodge!important;animation:tt-sweep 2.6s ease-in-out infinite!important}
.tt.legend.dv-lendaria .tt-sweep{opacity:1!important;background:linear-gradient(105deg,transparent 35%,rgba(255,215,106,.7) 50%,transparent 65%)!important;background-size:300% 100%!important;mix-blend-mode:overlay!important;animation:tt-sweep 3s ease-in-out infinite!important}
/* Ultra: aura cósmica pulsando */
.tt.legend.dv-ultra .dv-rays{background:repeating-conic-gradient(from 0deg,rgba(255,47,208,.55) 0 4deg,transparent 4deg 9deg,rgba(56,225,255,.5) 9deg 13deg,transparent 13deg 18deg);animation-duration:12s}
/* selo do tipo */
.dv-seal{position:absolute;left:50%;top:10px;z-index:7;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:1px;padding:.2rem .7rem .25rem;border-radius:999px;background:linear-gradient(180deg,rgba(10,6,14,.9),rgba(10,6,14,.7));border:1px solid var(--dv);box-shadow:0 0 16px var(--dvg);white-space:nowrap;pointer-events:none}
.dv-seal b{font-family:'Cinzel',serif;font-size:.5rem;letter-spacing:.22em;color:var(--dv)}
.dv-seal span{font-family:Anton,Impact,sans-serif;font-size:.82rem;letter-spacing:.1em;text-transform:uppercase;background:linear-gradient(90deg,var(--dv),#fff,var(--dv2));-webkit-background-clip:text;background-clip:text;color:transparent}
.tt.legend .tt-num{display:none}
.tt.sm.legend .dv-seal{top:5px;padding:.1rem .4rem}.tt.sm.legend .dv-seal b{display:none}.tt.sm.legend .dv-seal span{font-size:.55rem}
.tt.sm.legend .dv-halo{border-width:1px}
.tt.sm.legend .dv-rays,.tt.sm.legend .dv-motes{animation:none}
.tt.legend .tt-name{color:#fff;text-shadow:0 0 12px var(--dv),0 2px 4px #000}
@media (prefers-reduced-motion: reduce){.dv-frame,.dv-rays,.dv-halo,.dv-motes{animation:none!important}}

`;
