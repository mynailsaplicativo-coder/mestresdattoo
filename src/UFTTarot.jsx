// Arte das cartas ARCANOS DA TINTA (tudo vetorial, sem foto) + revelação dos Arcanos Maiores
import { useEffect, useRef, useState } from 'react';
import { DECK, SUITS } from './uftDeck';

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

// imagens realistas geradas (quando existirem em /assets/tarot/<key>.webp)
export const ART_IMG = new Set([...Array.from({ length: 22 }, (_, i) => 'm' + i), 's-agulhas', 's-tintas', 's-maquinas', 's-peles']);

export function TarotArt({ card, id }) {
  const c = DECK[card];
  if (!c) return null;
  const img = c.major ? card : 's-' + c.suit;
  if (ART_IMG.has(img)) return (
    <>
      <img className="tt-img" src={`/assets/tarot/${img}.webp`} alt={c.name} loading="lazy" draggable="false" />
      {!c.major && <span className="tt-rank" style={{ '--sc': c.color }}>{c.rank === 'as' ? 'Ás' : c.court ? c.name.split(' ')[0] : c.rank}</span>}
      <i className="tt-vig" />
    </>
  );
  const col = c.major ? '#e9b75a' : c.color;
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
        {c.major ? <g className="tt-sym">{SYM[c.sym]}</g>
          : c.court ? <g><g transform="translate(0 6)">{COURT[c.court]}</g><g transform="translate(100 150) scale(2.6)">{SUIT_SYM[c.suit](col)}</g></g>
            : <g>{(PIPS[c.pips] || PIPS[1]).map(([x, y], i) => <g key={i} transform={`translate(${x} ${y}) scale(${c.pips === 1 ? 2.8 : 1})`}>{SUIT_SYM[c.suit](col)}</g>)}</g>}
      </g>
    </svg>
  );
}

const CornerGear = ({ pos }) => <svg className={`tt-cg ${pos}`} viewBox="-20 -20 40 40"><BrassDefs /><Gear x={0} y={0} r={18} t={10} cls={pos === 'tl' || pos === 'br' ? 'tt-spin' : 'tt-spin-r'} /></svg>;

// Carta completa (frente)
export function TarotCard({ o, small, dim, onClick }) {
  const c = DECK[o.card_key];
  const ref = useRef(null);
  if (!c) return null;
  const R = RARITY[o.rarity] || RARITY.comum;
  const move = (e) => {
    const el = ref.current; if (!el || small) return; const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    el.style.setProperty('--rx', `${(.5 - y) * 18}deg`); el.style.setProperty('--ry', `${(x - .5) * 20}deg`); el.style.setProperty('--mx', `${x * 100}%`); el.style.setProperty('--my', `${y * 100}%`);
  };
  const suit = c.major ? null : SUITS[c.suit];
  return (
    <div ref={ref} className={`tt r-${o.rarity} ${c.major ? 'major' : ''} ${small ? 'sm' : ''} ${dim ? 'dim' : ''}`} onPointerMove={move} onPointerLeave={() => { ref.current?.style.setProperty('--rx', '0deg'); ref.current?.style.setProperty('--ry', '0deg'); }} onClick={onClick}>
      <div className="tt-in">
        {!small && ['tl', 'tr', 'bl', 'br'].map(p => <CornerGear key={p} pos={p} />)}
        <div className="tt-num">{c.major ? c.num : c.rank === 'as' ? 'A' : c.court ? c.name.split(' ')[0] : c.rank}</div>
        <div className="tt-art"><TarotArt card={o.card_key} id={o.id} /></div>
        <div className="tt-name">{c.name}</div>
        {!small && <div className="tt-msg">“{c.msg}”</div>}
        <div className="tt-fn"><b>{c.fn}</b><span>+{o.power || c.power} golpes</span></div>
        <div className="tt-foot"><span>{suit ? `${suit.name} · ${suit.el}` : R.label}</span><span>{'✦'.repeat(R.stars)}</span></div>
        <i className="tt-holo" />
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

// Revelação épica de Arcano Maior (pacote ou luta)
export function MajorReveal({ o, who, onDone, compact }) {
  const c = DECK[o.card_key];
  const [typed, setTyped] = useState('');
  const done = useRef(onDone); done.current = onDone;
  useEffect(() => {
    if (!c) return;
    let i = 0, iv; const t0 = setTimeout(() => { iv = setInterval(() => { i++; setTyped(c.msg.slice(0, i)); if (i >= c.msg.length) clearInterval(iv); }, 32); }, 1900);
    const end = compact ? setTimeout(() => done.current?.(), 5200) : null;
    return () => { clearTimeout(t0); clearInterval(iv); if (end) clearTimeout(end); };
  }, [c, compact]);
  if (!c) return null;
  return (
    <div className={`mr ${o.rarity === 'ultra' ? 'ultra' : ''} ${compact ? 'compact' : ''}`} onClick={() => !compact && onDone?.()}>
      <div className="mr-rays" />
      <svg className="mr-circle" viewBox="-120 -120 240 240">
        <circle r="110" fill="none" stroke={G} strokeOpacity=".55" strokeWidth=".8" />
        <circle r="96" fill="none" stroke={G} strokeOpacity=".35" strokeWidth=".6" strokeDasharray="2 3" />
        {Array.from({ length: 22 }, (_, i) => { const a = Math.PI * 2 / 22 * i - Math.PI / 2; return <text key={i} x={Math.cos(a) * 103} y={Math.sin(a) * 103 + 3} textAnchor="middle" fontSize="7" fill={G} fillOpacity=".7" fontFamily="Oswald,sans-serif" transform={`rotate(${a * 180 / Math.PI + 90} ${Math.cos(a) * 103} ${Math.sin(a) * 103})`}>{['0', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI'][i]}</text>; })}
        <polygon points={star(0, 0, 90, 6, .58)} fill="none" stroke={G} strokeOpacity=".35" strokeWidth=".8" />
      </svg>
      <div className="mr-sparks">{Array.from({ length: 24 }, (_, i) => <i key={i} style={{ '--a': `${i * 15}deg`, '--d': `${(i % 6) * .12}s` }} />)}</div>
      <div className="mr-card"><TarotCard o={o} /></div>
      <div className="mr-txt">
        <small>{o.rarity === 'ultra' ? '✦ Arcano Supremo ✦' : '✦ Arcano Maior ✦'}</small>
        <h3><span>{c.num}</span> {c.name}</h3>
        <p>“{typed}<i className="mr-caret" />”</p>
        <div className="mr-fn">{c.fn} · +{o.power || c.power} golpes{who ? ` · por ${who}` : ''}</div>
        {!compact && <div className="mr-tap">toca pra continuar</div>}
      </div>
    </div>
  );
}

export const TAROT_CSS = `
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
`;
