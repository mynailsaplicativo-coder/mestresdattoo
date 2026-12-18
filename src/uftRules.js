// UFT · REGRAS DO JOGO (compartilhado entre site e servidor)
// - Pacote = 1 carta
// - Cada carta tem XP e sobe de nível; nível aumenta a força dos golpes e das habilidades
// - Batalhas de 3 rounds (1 carta por jogador por round)
// - Cartas Lendárias e Ultra têm habilidades especiais
// - Cada carta tem seu próprio valor dentro do teto da raridade
// - Temporada 1: inscrição R$ 30 (70% vira premiação, 30% organização/taxas)
import { DECK, POWER } from './uftDeck.js';

// ---------- RARIDADE / VALOR DE CADA CARTA ----------
// Faixa de UMA carta em centavos (piso e teto da raridade)
export const RARITY_VALUE = {
  comum: { min: 50, max: 300 },
  rara: { min: 100, max: 600 },
  epica: { min: 300, max: 1800 },
  lendaria: { min: 1500, max: 9000 },
  ultra: { min: 15000, max: 90000 },
};
export const CARD_VALUE = RARITY_VALUE; // compatibilidade com o mercado
// Carta de artista (Lendas da Tinta) vale 4x a faixa da raridade dela
export const LEGEND_VALUE_MULT = 4;
const bandOf = (cardKey, r) => { const f = RARITY_VALUE[r]; return DECK[cardKey]?.legend ? { min: f.min * LEGEND_VALUE_MULT, max: f.max * LEGEND_VALUE_MULT } : f; };
export const RARITY_LABEL = { comum: 'Comum', rara: 'Rara', epica: 'Épica', lendaria: 'Lendária', ultra: 'Ultra' };

export function hashStr(s) {
  let h = 2166136261;
  const str = String(s ?? '');
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export const round10 = (n) => Math.round(Number(n || 0) / 10) * 10;

// Valor de referência de cada carta (em centavos): fica dentro da faixa da raridade.
// A mesma carta sempre tem o mesmo valor; cartas diferentes da mesma raridade variam.
export function cardValue(cardKey, rarity) {
  const c = DECK[cardKey];
  const r = RARITY_VALUE[rarity] ? rarity : (c?.rarity && RARITY_VALUE[c.rarity] ? c.rarity : 'comum');
  const f = bandOf(cardKey, r);
  const t = (hashStr(`${cardKey || 'x'}|${r}`) % 1000) / 999;
  // curva leve puxando pra baixo: poucas cartas chegam perto do teto
  const v = f.min + Math.pow(t, 1.12) * (f.max - f.min);
  return Math.max(f.min, Math.min(f.max, round10(v)));
}

// Faixa de anúncio de UMA carta: 60% a 125% do valor de referência, sem passar do teto da raridade
export function cardValueRange(cardKey, rarity) {
  const c = DECK[cardKey];
  const r = RARITY_VALUE[rarity] ? rarity : (c?.rarity && RARITY_VALUE[c.rarity] ? c.rarity : 'comum');
  const f = bandOf(cardKey, r);
  const value = cardValue(cardKey, r);
  const min = Math.max(f.min, round10(value * 0.6));
  const max = Math.max(min, Math.min(f.max, round10(value * 1.25)));
  return { value, min, max };
}
export function lotValueRange(cards) {
  let value = 0, min = 0, max = 0;
  for (const c of cards || []) {
    const r = cardValueRange(c.card_key, c.rarity);
    value += r.value; min += r.min; max += r.max;
  }
  return { value, min, max };
}

// ---------- XP / NÍVEIS ----------
export const MAX_LEVEL = 10;
export const XP_PER_USE = 80;      // XP que a carta ganha cada vez que é jogada num round
export const XP_STEP = 100;        // nível 1→2 pede 100 XP; 2→3 pede 200; 3→4 pede 300...
export const LEVEL_POWER_PCT = 10; // +10% de força por nível acima do 1

export function xpToNext(level) { return XP_STEP * Math.max(1, Number(level) || 1); }
export function xpState(xp = 0) {
  let rem = Math.max(0, Math.floor(Number(xp) || 0));
  let level = 1;
  while (level < MAX_LEVEL && rem >= xpToNext(level)) { rem -= xpToNext(level); level++; }
  const maxed = level >= MAX_LEVEL;
  const need = maxed ? 0 : xpToNext(level);
  return {
    level, total: Math.max(0, Math.floor(Number(xp) || 0)),
    into: maxed ? 0 : rem, need,
    pct: maxed ? 100 : Math.min(100, Math.round((rem / need) * 100)),
    toNext: maxed ? 0 : need - rem,
  };
}
export const levelFromXp = (xp) => xpState(xp).level;
export function powerAtLevel(basePower, level = 1) {
  const l = Math.max(1, Math.min(MAX_LEVEL, Number(level) || 1));
  return Math.round((Number(basePower) || 0) * (1 + (LEVEL_POWER_PCT / 100) * (l - 1)));
}
export function cardLevel(card) {
  if (!card) return 1;
  if (card.level != null) return Math.max(1, Math.min(MAX_LEVEL, Number(card.level) || 1));
  return levelFromXp(card.xp || 0);
}
export function cardPower(card) {
  if (!card) return 0;
  const base = Number(card.power) || POWER[card.rarity] || 10;
  return powerAtLevel(base, cardLevel(card));
}

// ---------- HABILIDADES ESPECIAIS (Lendária e Ultra) ----------
export const SKILLS = {
  tempo: {
    id: 'tempo', name: 'Parada Temporal', short: 'TEMPO PARADO', icon: '⏳', color: '#38e1ff',
    desc: 'Congela o relógio do round e dá +10s no nível 1 (até +30s por round) pra todo mundo bater mais.',
  },
  lock: {
    id: 'lock', name: 'Selo de Gelo', short: 'CONGELADO', icon: '🧊', color: '#7dd3fc',
    desc: 'Congela os golpes do adversário por alguns segundos.',
  },
  slow: {
    id: 'slow', name: 'Câmera Lenta', short: 'CÂMERA LENTA', icon: '🐌', color: '#c084fc',
    desc: 'Os golpes do adversário valem metade por alguns segundos.',
  },
  dobro: {
    id: 'dobro', name: 'Golpe Dobrado', short: 'x2 GOLPES', icon: '✖️', color: '#ffcc0d',
    desc: 'Teus golpes valem em dobro por alguns segundos.',
  },
};
export const SKILL_IDS = ['tempo', 'lock', 'slow', 'dobro'];

// Duração base (em segundos) no nível 1. Sobe +1s a cada 2 níveis (nível 10 = +4s).
export function skillBaseDuration(skill, rarity) {
  if (!skill) return 0;
  if (skill === 'tempo') return 10;
  return rarity === 'ultra' ? 8 : 6;
}
export function skillDurationFor(skill, rarity, level = 1) {
  if (!skill) return 0;
  const l = Math.max(1, Math.min(MAX_LEVEL, Number(level) || 1));
  const bonus = Math.floor((l - 1) / 2);
  return skillBaseDuration(skill, rarity) + bonus;
}
export const skillDuration = skillBaseDuration; // compatibilidade
export function skillDurationMs(skill, rarity, level = 1) {
  return Math.round(skillDurationFor(skill, rarity, level) * 1000);
}

// Cada Arcano Maior lendário/ultra e a Obra-Prima (x21) tem sua habilidade.
export const SKILL_BY_CARD = {
  // Ultares
  m1: 'tempo',   // O Mago da Máquina — Parada Temporal
  m13: 'lock',   // A Morte — Selo de Gelo
  m19: 'dobro',  // O Sol — Golpe Dobrado
  m21: 'slow',   // O Mundo — Câmera Lenta
  // Lendárias — Parada Temporal
  m0: 'tempo', m10: 'tempo', m12: 'tempo', m20: 'tempo',
  // Lendárias — Selo de Gelo
  m2: 'lock', m4: 'lock', m8: 'lock', m15: 'lock', m16: 'lock',
  // Lendárias — Câmera Lenta
  m3: 'slow', m6: 'slow', m9: 'slow', m14: 'slow', m18: 'slow',
  // Lendárias — Golpe Dobrado
  m5: 'dobro', m7: 'dobro', m11: 'dobro', m17: 'dobro', x21: 'dobro',
};
// Mesma regra do banco (uft_cast_card): soma dos códigos das letras da chave, módulo 4
export const keySum = (k) => { let n = 0; for (const ch of String(k || 'x')) n += ch.charCodeAt(0); return n; };
export function skillFor(cardKey, rarity) {
  const s = SKILL_BY_CARD[cardKey];
  if (s) return s;
  const c = DECK[cardKey];
  if (c?.legend && SKILL_IDS.includes(c.skill)) return c.skill;
  const r = rarity || c?.rarity;
  if (r === 'lendaria' || r === 'ultra') return SKILL_IDS[keySum(cardKey) % SKILL_IDS.length];
  return null;
}
export function skillOfCard(card) {
  if (!card) return null;
  return skillFor(card.card_key, card.rarity);
}
export function skillInfo(card) {
  if (!card) return null;
  const id = skillOfCard(card);
  if (!id) return null;
  const s = SKILLS[id];
  const lvl = cardLevel(card);
  const sec = skillDurationFor(id, card.rarity, lvl);
  return { ...s, durationSec: sec, rarity: card.rarity, level: lvl };
}

// ---------- ROUNDS ----------
export const ROUNDS = 3;
export const ROUND_BASE_SEC = 20;   // 60s padrão / 3 rounds = 20s cada (usa duration_sec da batalha)
export const TEMPO_EXTRA_MS = 10000;
export const MAX_ROUND_EXT_MS = 30000; // Parada Temporal soma no máximo +30s por round

export function roundBaseMs(b) {
  return Math.max(1000, Math.floor(((Number(b?.duration_sec) || 60) * 1000) / ROUNDS));
}

// Linha do tempo dos 3 rounds. Cada Parada Temporal estende o round em +skill_ms
// (até +30s por round) e o fim da batalha também, mantendo os rounds seguintes deslocados.
export function buildTimeline(b, uses = []) {
  const start = new Date(b?.starts_at || 0).getTime();
  const base = roundBaseMs(b);
  const raw = [0, 0, 0];
  for (const u of uses || []) {
    if (u && u.skill === 'tempo') {
      const r = Number(u.round);
      if (r >= 1 && r <= ROUNDS) {
        raw[r - 1] += Number(u.skill_ms) > 0 ? Number(u.skill_ms) : TEMPO_EXTRA_MS;
      }
    }
  }
  const ext = raw.map(x => Math.min(MAX_ROUND_EXT_MS, Math.max(0, x)));
  const rounds = [];
  let cur = start;
  for (let i = 0; i < ROUNDS; i++) {
    const end = cur + base + ext[i];
    rounds.push({ round: i + 1, start: cur, end });
    cur = end;
  }
  return { start, base, extensions: ext, rounds, end: cur };
}

export function roundStateAt(b, uses, t = Date.now()) {
  const tl = buildTimeline(b, uses);
  const empty = { phase: b?.status || 'draft', round: 0, left: 0, totalLeft: 0, timeline: tl, roundStart: 0, roundEnd: 0 };
  if (!b || b.status !== 'live' || !b.starts_at) return empty;
  if (t < tl.start) {
    return { phase: 'countdown', round: 0, left: (tl.start - t) / 1000, totalLeft: (tl.end - t) / 1000, timeline: tl, roundStart: tl.start, roundEnd: tl.start };
  }
  // se o servidor já estendeu ends_at (ex.: Parada Temporal) e a lista de usos ainda não chegou,
  // não deixa a luta terminar antes da hora
  const endsAt = new Date(b.ends_at || 0).getTime();
  if (endsAt > tl.end) {
    const last = tl.rounds[ROUNDS - 1];
    last.end = Math.max(last.end, endsAt);
    tl.end = last.end;
  }
  const r = tl.rounds.find(x => t >= x.start && t < x.end);
  if (r) {
    return { phase: 'fight', round: r.round, left: Math.max(0, (r.end - t) / 1000), totalLeft: Math.max(0, (tl.end - t) / 1000), timeline: tl, roundStart: r.start, roundEnd: r.end };
  }
  const last = tl.rounds[ROUNDS - 1];
  return { phase: 'over', round: ROUNDS, left: 0, totalLeft: 0, timeline: tl, roundStart: last.start, roundEnd: tl.end };
}

export function phaseOfBattle(b, uses, t = Date.now()) {
  if (!b || b.status !== 'live' || !b.starts_at) return b?.status || 'draft';
  return roundStateAt(b, uses, t).phase;
}

// Round atual pro servidor validar o uso de carta
export function currentRoundForCard(b, uses, nowMs = Date.now()) {
  if (!b || b.status !== 'live' || !b.starts_at) return null;
  const tl = buildTimeline(b, uses);
  if (nowMs < tl.start || nowMs >= tl.end) return null;
  const r = tl.rounds.find(x => nowMs >= x.start && nowMs < x.end);
  return r ? r.round : null;
}

// Quanto de extensão de tempo ainda cabe no round atual (em ms)
export function tempoRoomMs(b, uses, round, nowMs = Date.now()) {
  const tl = buildTimeline(b, uses);
  return Math.max(0, MAX_ROUND_EXT_MS - (tl.extensions[Number(round) - 1] || 0));
}

// ---------- PLACAR DOS ROUNDS ----------
export function normalizeRounds(rounds) {
  if (!Array.isArray(rounds) || !rounds.length) return null;
  return Array.from({ length: ROUNDS }, (_, i) => ({
    a: Number(rounds[i]?.a) || 0,
    b: Number(rounds[i]?.b) || 0,
  }));
}

export function aggregateRounds(taps, timeline) {
  const out = Array.from({ length: ROUNDS }, () => ({ a: 0, b: 0 }));
  if (!timeline) return out;
  for (const tp of taps || []) {
    if (!tp || (tp.side !== 'a' && tp.side !== 'b')) continue;
    const n = Number(tp.pts ?? tp.n) || 0;
    if (!n) continue;
    const rn = Number(tp.round);
    if (rn >= 1 && rn <= ROUNDS) { out[rn - 1][tp.side] += n; continue; }
    const at = Number(tp.at ?? new Date(tp.created_at || 0).getTime()) || 0;
    for (const r of timeline.rounds) {
      if (at >= r.start && at < r.end) { out[r.round - 1][tp.side] += n; break; }
    }
  }
  return out;
}

export function resolveMatch(roundScores, totals) {
  const rounds = normalizeRounds(roundScores);
  const totA = Number(totals?.a ?? (rounds ? rounds.reduce((s, r) => s + r.a, 0) : 0)) || 0;
  const totB = Number(totals?.b ?? (rounds ? rounds.reduce((s, r) => s + r.b, 0) : 0)) || 0;
  if (!rounds) {
    const winner = totA > totB ? 'a' : totB > totA ? 'b' : null;
    return { winner, roundWins: { a: 0, b: 0 }, roundWinners: [], rounds: null, totals: { a: totA, b: totB }, decidedBy: winner ? 'points' : 'draw' };
  }
  let wa = 0, wb = 0;
  const roundWinners = rounds.map(r => {
    if (r.a > r.b) { wa++; return 'a'; }
    if (r.b > r.a) { wb++; return 'b'; }
    return null;
  });
  const winner = wa > wb ? 'a' : wb > wa ? 'b' : (totA > totB ? 'a' : totB > totA ? 'b' : null);
  const decidedBy = wa !== wb ? 'rounds' : (totA !== totB ? 'points' : 'draw');
  return { winner, roundWins: { a: wa, b: wb }, roundWinners, rounds, totals: { a: totA, b: totB }, decidedBy };
}

// Recebe um objeto de placar { a, b, rounds? } e devolve o resultado oficial da luta
export function resultOf(score) {
  return resolveMatch(score?.rounds, { a: Number(score?.a) || 0, b: Number(score?.b) || 0 });
}

// ---------- EFEITOS ATIVOS DAS HABILIDADES ----------
// Retorna, pra cada lado, até quando está congelado / lento / com golpe dobrado.
export function effectsAt(uses, t = Date.now()) {
  const out = {
    a: { lockUntil: 0, slowUntil: 0, doubleUntil: 0 },
    b: { lockUntil: 0, slowUntil: 0, doubleUntil: 0 },
  };
  for (const u of uses || []) {
    if (!u || !u.skill || u.skill === 'tempo') continue;
    if (u.side !== 'a' && u.side !== 'b') continue;
    const at = new Date(u.created_at || 0).getTime();
    if (!at) continue;
    const ms = Number(u.skill_ms) > 0
      ? Number(u.skill_ms)
      : skillDurationFor(u.skill, u.rarity || DECK[u.card_key]?.rarity || 'lendaria', 1) * 1000;
    const until = at + ms;
    if (until <= t) continue;
    if (u.skill === 'dobro') {
      if (until > out[u.side].doubleUntil) out[u.side].doubleUntil = until;
    } else {
      const foe = u.side === 'a' ? 'b' : 'a';
      if (u.skill === 'lock') { if (until > out[foe].lockUntil) out[foe].lockUntil = until; }
      else if (u.skill === 'slow') { if (until > out[foe].slowUntil) out[foe].slowUntil = until; }
    }
  }
  return out;
}

export function tapMultiplier(eff, side, t = Date.now()) {
  const e = eff?.[side];
  if (!e) return 1;
  if (e.lockUntil > t) return 0;
  const dbl = e.doubleUntil > t ? 2 : 1;
  const slow = e.slowUntil > t ? 0.5 : 1;
  return dbl * slow;
}

// Texto curto do efeito da habilidade (usado na arena, no estúdio e no feed)
export function skillEffectLabel(skill, ms) {
  const s = Math.max(1, Math.round((Number(ms) || 0) / 1000));
  if (skill === 'tempo') return `+${s}s no round`;
  if (skill === 'lock') return `rival congelado por ${s}s`;
  if (skill === 'slow') return `rival em câmera lenta por ${s}s`;
  if (skill === 'dobro') return `golpes x2 por ${s}s`;
  return '';
}

// ---------- TEMPORADA ----------
export const SEASON_ENTRY_CENTS = 3000; // R$ 30,00
export const SEASON_POOL_PCT = 70;      // 70% da inscrição vai pra premiação
export const SEASON_SPLIT = [
  { place: 1, pct: 50, label: 'Campeão', icon: '🥇' },
  { place: 2, pct: 30, label: 'Vice-campeão', icon: '🥈' },
  { place: 3, pct: 20, label: 'Terceiro lugar', icon: '🥉' },
];
export const SEASON_FALLBACK = {
  id: 't1',
  name: 'Temporada 1',
  entry_cents: SEASON_ENTRY_CENTS,
  pool_pct: SEASON_POOL_PCT,
  starts_at: '2026-12-17T00:00:00-03:00',
  ends_at: '2027-03-17T23:59:59-03:00',
  status: 'open',
};
// Divide o bolo da premiação entre 1º, 2º e 3º (50% / 30% / 20%)
export function seasonPrize(entries = 0, poolPct = SEASON_POOL_PCT, entryCents = SEASON_ENTRY_CENTS) {
  const n = Math.max(0, Math.floor(Number(entries) || 0));
  const bruto = n * Number(entryCents || SEASON_ENTRY_CENTS);
  const pool = Math.round((bruto * Number(poolPct || SEASON_POOL_PCT)) / 100);
  const a = Math.floor((pool * 50) / 100);
  const b = Math.floor((pool * 30) / 100);
  const c = Math.max(0, pool - a - b);
  const places = SEASON_SPLIT.map((p, i) => ({ ...p, cents: Math.max(0, [a, b, c][i] || 0) }));
  return { entries: n, gross_cents: bruto, pool_cents: pool, org_cents: Math.max(0, bruto - pool), places };
}
