import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useUser, useClerk, RedirectToSignIn } from '@clerk/clerk-react';
import { LayoutDashboard, Users, CalendarDays, BookOpen, Video, LogOut, Plus, Trash2, BarChart3, UserCircle, Trophy, Download, RefreshCw, Flame, Swords, Save, Upload, ExternalLink, Search } from 'lucide-react';
import { supabase } from './supabaseClient';
import { registeredVideos } from './contentData';
import { ARTISTS, ARTICLES } from './library';
import { ArtistAdmin, slugify } from './ProfilePages';
import { ResistenciaAdmin } from './Resistencia';
import { UFTAdmin } from './UFT';

const ADMIN_EMAILS = ['yurilojavirtual@gmail.com'];
const GOLD = 'var(--wte-gold)';
const SQL_HINT = 'Rode o arquivo mestres_admin.sql no Supabase (SQL Editor) para ativar esta área.';

// ---------- utilidades ----------
const daySP = (d) => new Date(d).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const hourSP = (d) => Number(new Date(d).toLocaleString('en-US', { timeZone: 'America/Sao_Paulo', hour: 'numeric', hour12: false })) % 24;
const fmt = (n) => (n || 0).toLocaleString('pt-BR');
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const since = (days) => new Date(Date.now() - days * 86400000).toISOString();
function countBy(rows, fn) {
  const m = new Map();
  for (const r of rows) { const k = fn(r); if (k == null || k === '') continue; m.set(k, (m.get(k) || 0) + 1); }
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}
const refHost = (r) => {
  if (r.utm_source) return `${r.utm_source}${r.utm_medium ? ' / ' + r.utm_medium : ''}`;
  if (!r.referrer) return 'Direto / app';
  try {
    const h = new URL(r.referrer).hostname.replace(/^(www|l|lm|m)\./, '');
    return /instagram/.test(h) ? 'Instagram' : /facebook|fb\./.test(h) ? 'Facebook' : /google\./.test(h) ? 'Google' : /t\.co|twitter|x\.com/.test(h) ? 'X / Twitter'
      : /whatsapp/.test(h) ? 'WhatsApp' : /tiktok/.test(h) ? 'TikTok' : /youtube/.test(h) ? 'YouTube' : h;
  } catch { return 'Outro'; }
};
const pageName = (p) => {
  if (p === '/') return 'Home (eventos)';
  const art = p.match(/^\/artists\/(.+)/); if (art) { const a = ARTISTS.find(x => x.slug === art[1]); return 'Artista · ' + (a ? a.name : art[1]); }
  const mag = p.match(/^\/magazine\/(.+)/); if (mag) { const a = ARTICLES.find(x => x.slug === mag[1]); return 'Matéria · ' + (a ? a.title : mag[1]); }
  return { '/magazine': 'Magazine', '/artists': 'Artistas', '/hub': 'Guest Hub', '/contato': 'Mídia Kit', '/submit': 'Enviar evento', '/tattooweek': 'Desafio (Tattoo Week)', '/resistencia': 'Resistência', '/resistencia/painel': 'Resistência · painel', '/uft': 'UFT', '/uft/desafio': 'UFT · desafio' }[p] || p;
};
function downloadCsv(rows, name) {
  if (!rows.length) return;
  const cols = Object.keys(rows[0]);
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = '﻿' + [cols.join(';'), ...rows.map(r => cols.map(c => esc(r[c])).join(';'))].join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = name; a.click();
}
async function fetchAll(table, cols, sinceIso, max = 60000) {
  const out = []; const step = 1000;
  for (let from = 0; from < max; from += step) {
    const { data, error } = await supabase.from(table).select(cols).gte('created_at', sinceIso).order('created_at', { ascending: false }).range(from, from + step - 1);
    if (error) return { error, data: out };
    out.push(...(data || []));
    if (!data || data.length < step) break;
  }
  return { data: out };
}

// ---------- peças visuais ----------
const card = { background: '#0b0b0e', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 12, padding: '1.2rem 1.3rem' };
function Kpi({ label, value, sub, gold }) {
  return (
    <div style={{ ...card, border: gold ? '1px solid rgba(255,204,13,0.4)' : card.border }}>
      <div style={{ fontSize: '0.7rem', fontWeight: 900, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.55)' }}>{label}</div>
      <div style={{ fontSize: '2rem', fontWeight: 900, color: gold ? GOLD : '#fff', marginTop: 4, lineHeight: 1.1 }}>{value}</div>
      {sub && <div style={{ fontSize: '0.78rem', color: 'rgba(255,255,255,0.5)', marginTop: 4 }}>{sub}</div>}
    </div>
  );
}
function Bars({ data, height = 160 }) {
  const max = Math.max(1, ...data.map(d => d.v));
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 3, height, paddingTop: 8 }}>
      {data.map((d, i) => (
        <div key={i} title={`${d.k}: ${fmt(d.v)}`} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, height: '100%', justifyContent: 'flex-end' }}>
          <div style={{ width: '100%', minHeight: 2, height: `${(d.v / max) * 100}%`, background: 'linear-gradient(180deg, var(--wte-gold), rgba(255,204,13,0.35))', borderRadius: '3px 3px 0 0' }} />
          <div style={{ fontSize: '0.6rem', color: 'rgba(255,255,255,0.45)', height: 10 }}>{d.l || ''}</div>
        </div>
      ))}
    </div>
  );
}
function TopList({ title, rows, total, empty = 'Sem dados ainda.', limit = 10 }) {
  const max = rows[0]?.[1] || 1;
  return (
    <div style={card}>
      <h3 style={{ margin: '0 0 0.9rem', fontSize: '0.95rem' }}>{title}</h3>
      {rows.length === 0 && <div style={{ color: 'rgba(255,255,255,0.45)', fontSize: '0.85rem' }}>{empty}</div>}
      {rows.slice(0, limit).map(([k, v]) => (
        <div key={k} style={{ marginBottom: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: '0.85rem' }}><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{k}</span><b style={{ whiteSpace: 'nowrap' }}>{fmt(v)}{total ? <span style={{ color: 'rgba(255,255,255,0.45)', fontWeight: 400 }}> · {pct(v, total)}%</span> : null}</b></div>
          <div style={{ height: 4, background: 'rgba(255,255,255,0.06)', borderRadius: 4, marginTop: 3 }}><div style={{ height: '100%', width: `${(v / max) * 100}%`, background: GOLD, borderRadius: 4 }} /></div>
        </div>
      ))}
    </div>
  );
}
const Notice = ({ children }) => <div style={{ background: 'rgba(255,204,13,0.08)', border: '1px solid rgba(255,204,13,0.4)', borderRadius: 10, padding: '0.9rem 1.1rem', margin: '0 0 1.5rem', fontSize: '0.9rem' }}>{children}</div>;
const H = ({ title, sub, right }) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, marginBottom: '1.5rem', flexWrap: 'wrap' }}>
    <div><h2 style={{ fontSize: '1.8rem', margin: 0 }}>{title}</h2>{sub && <p style={{ color: 'rgba(255,255,255,0.55)', margin: '0.3rem 0 0' }}>{sub}</p>}</div>{right}
  </div>
);
const btn = { background: 'transparent', border: '1px solid rgba(255,255,255,0.2)', color: '#fff', padding: '0.55rem 1rem', borderRadius: 8, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem' };
const inp = { padding: '0.75rem', background: 'rgba(0,0,0,0.5)', color: 'white', border: '1px solid rgba(255,255,255,0.2)', borderRadius: 6, width: '100%' };

// ---------- dados de tráfego ----------
function useTraffic(days) {
  const [st, setSt] = useState({ loading: true, pv: [], act: [], error: null });
  const load = useCallback(async () => {
    setSt(s => ({ ...s, loading: true }));
    const [pv, act] = await Promise.all([
      fetchAll('mt_pageviews', 'created_at,path,visitor_id,session_id,device,referrer,utm_source,utm_medium,utm_campaign,lang,tz,signed_in', since(days)),
      fetchAll('mt_actions', 'created_at,action,label,path,visitor_id', since(days)),
    ]);
    setSt({ loading: false, pv: pv.data, act: act.data, error: pv.error || act.error || null });
  }, [days]);
  useEffect(() => { load(); }, [load]);
  return { ...st, reload: load };
}
function trafficStats(pv, days) {
  const today = daySP(Date.now());
  const d7 = since(7);
  const sessions = new Set(pv.map(r => r.session_id)).size;
  const byDay = new Map();
  const n = Math.max(days, 1);
  for (let i = n - 1; i >= 0; i--) byDay.set(daySP(Date.now() - i * 86400000), 0);
  for (const r of pv) { const k = daySP(r.created_at); if (byDay.has(k)) byDay.set(k, byDay.get(k) + 1); }
  const entries = [...byDay.entries()];
  const every = Math.max(1, Math.ceil(entries.length / 10));
  const todayRows = pv.filter(r => daySP(r.created_at) === today);
  return {
    total: pv.length, visitors: new Set(pv.map(r => r.visitor_id)).size, sessions,
    today: todayRows.length, todayVisitors: new Set(todayRows.map(r => r.visitor_id)).size,
    v7: new Set(pv.filter(r => r.created_at >= d7).map(r => r.visitor_id)).size,
    pagesPerSession: sessions ? (pv.length / sessions).toFixed(1) : '0',
    live: new Set(pv.filter(r => r.created_at >= new Date(Date.now() - 5 * 60000).toISOString()).map(r => r.session_id)).size,
    daily: entries.map(([k, v], i) => ({ k, v, l: (i % every === 0 || i === entries.length - 1) ? `${k.slice(8)}/${k.slice(5, 7)}` : '' })),
    pages: countBy(pv, r => pageName(r.path)),
    artists: countBy(pv.filter(r => r.path.startsWith('/artists/')), r => pageName(r.path).replace('Artista · ', '')),
    articles: countBy(pv.filter(r => r.path.startsWith('/magazine/')), r => pageName(r.path).replace('Matéria · ', '')),
    sources: countBy(pv, r => refHost(r)),
    campaigns: countBy(pv, r => r.utm_campaign),
    devices: countBy(pv, r => r.device),
    langs: countBy(pv, r => (r.lang || '').slice(0, 2).toUpperCase()),
    tz: countBy(pv, r => (r.tz || '').replace('America/', '').replace(/_/g, ' ')),
    hours: Array.from({ length: 24 }, (_, h) => ({ k: `${h}h`, v: pv.filter(r => hourSP(r.created_at) === h).length, l: h % 3 === 0 ? `${h}h` : '' })),
  };
}
const isContact = (a) => a.action === 'whatsapp' || a.action.startsWith('form_');

// ---------- VISÃO GERAL ----------
function Overview({ go }) {
  const t = useTraffic(30);
  const [c, setC] = useState({});
  useEffect(() => {
    const cnt = (tb, f) => { let q = supabase.from(tb).select('*', { count: 'exact', head: true }); if (f) q = f(q); return q.then(r => (r.error ? null : r.count)); };
    Promise.all([cnt('mt_users'), cnt('tw_participants'), cnt('guest_profiles'), cnt('events'), cnt('mt_artists'), cnt('mt_articles', q => q.eq('published', true)),
      cnt('mt_users', q => q.gte('first_seen', since(7)))])
      .then(([users, tw, guest, events, artists, articles, users7]) => setC({ users, tw, guest, events, artists, articles, users7 }));
  }, []);
  const s = useMemo(() => trafficStats(t.pv, 30), [t.pv]);
  const contacts = t.act.filter(isContact).length;
  return (
    <div style={{ padding: '2rem' }}>
      <H title="Visão geral" sub="Últimos 30 dias · horário de Brasília" right={<button style={btn} onClick={t.reload}><RefreshCw size={14} /> Atualizar</button>} />
      {t.error && <Notice>{SQL_HINT}</Notice>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
        <Kpi gold label="Agora no site" value={fmt(s.live)} sub="visitas nos últimos 5 min" />
        <Kpi label="Visitas hoje" value={fmt(s.today)} sub={`${fmt(s.todayVisitors)} pessoas`} />
        <Kpi label="Pessoas em 7 dias" value={fmt(s.v7)} />
        <Kpi label="Páginas vistas (30d)" value={fmt(s.total)} sub={`${s.pagesPerSession} por visita`} />
        <Kpi gold label="Contatos (30d)" value={fmt(contacts)} sub="WhatsApp + formulários" />
        <Kpi label="Contas no site" value={c.users == null ? '—' : fmt(c.users)} sub={c.users7 != null ? `+${fmt(c.users7)} na semana` : ''} />
        <Kpi label="Cadastros no desafio" value={c.tw == null ? '—' : fmt(c.tw)} />
        <Kpi label="Guest Hub" value={c.guest == null ? '—' : fmt(c.guest)} sub="perfis de estúdio/artista" />
        <Kpi label="Artistas no site" value={fmt(ARTISTS.length + (c.artists || 0))} sub={`${fmt(c.artists || 0)} cadastrados pelo admin`} />
        <Kpi label="Matérias" value={fmt(ARTICLES.length + (c.articles || 0))} sub={`${fmt(c.articles || 0)} novas pelo admin`} />
        <Kpi label="Eventos cadastrados" value={c.events == null ? '—' : fmt(c.events)} />
      </div>
      <div style={{ ...card, marginBottom: '1.5rem' }}>
        <h3 style={{ margin: 0, fontSize: '0.95rem' }}>Visitas por dia</h3>
        {t.loading ? <p style={{ color: 'rgba(255,255,255,0.5)' }}>Carregando...</p> : <Bars data={s.daily} />}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))', gap: '1rem' }}>
        <TopList title="Páginas mais vistas" rows={s.pages} total={s.total} limit={8} />
        <TopList title="De onde vêm" rows={s.sources} total={s.total} limit={8} />
        <TopList title="Dispositivos" rows={s.devices} total={s.total} />
      </div>
      <div style={{ display: 'flex', gap: '0.6rem', marginTop: '1.5rem', flexWrap: 'wrap' }}>
        <button style={btn} onClick={() => go('traffic')}><BarChart3 size={14} /> Ver tráfego completo</button>
        <button style={btn} onClick={() => go('users')}><UserCircle size={14} /> Ver cadastros</button>
      </div>
    </div>
  );
}

// ---------- TRÁFEGO ----------
function Traffic() {
  const [days, setDays] = useState(30);
  const t = useTraffic(days);
  const s = useMemo(() => trafficStats(t.pv, days), [t.pv, days]);
  const actions = countBy(t.act, a => ({ whatsapp: 'WhatsApp', instagram: 'Instagram', form_masters_ink: 'Formulário Masters Ink', form_midia_kit: 'Formulário Mídia Kit' }[a.action] || a.action));
  const contactPages = countBy(t.act.filter(isContact), a => pageName(a.path || ''));
  return (
    <div style={{ padding: '2rem' }}>
      <H title="Tráfego" sub="Visitas, origens e o que as pessoas mais veem"
        right={<div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
          {[1, 7, 30, 90].map(d => <button key={d} onClick={() => setDays(d)} style={{ ...btn, background: days === d ? GOLD : 'transparent', color: days === d ? '#000' : '#fff', fontWeight: 800 }}>{d === 1 ? 'Hoje' : `${d} dias`}</button>)}
          <button style={btn} onClick={t.reload}><RefreshCw size={14} /></button>
          <button style={btn} onClick={() => downloadCsv(t.pv.map(r => ({ data: new Date(r.created_at).toLocaleString('pt-BR'), pagina: r.path, origem: refHost(r), dispositivo: r.device, campanha: r.utm_campaign || '', visitante: r.visitor_id })), `visitas-${days}d.csv`)}><Download size={14} /> CSV</button>
        </div>} />
      {t.error && <Notice>{SQL_HINT}</Notice>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
        <Kpi gold label="Agora no site" value={fmt(s.live)} />
        <Kpi label="Páginas vistas" value={fmt(s.total)} />
        <Kpi label="Pessoas" value={fmt(s.visitors)} />
        <Kpi label="Visitas" value={fmt(s.sessions)} />
        <Kpi label="Páginas por visita" value={s.pagesPerSession} />
        <Kpi gold label="Contatos" value={fmt(t.act.filter(isContact).length)} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(380px,1fr))', gap: '1rem', marginBottom: '1rem' }}>
        <div style={card}><h3 style={{ margin: 0, fontSize: '0.95rem' }}>Visitas por dia</h3><Bars data={s.daily} /></div>
        <div style={card}><h3 style={{ margin: 0, fontSize: '0.95rem' }}>Horário de pico (Brasília)</h3><Bars data={s.hours} /></div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))', gap: '1rem' }}>
        <TopList title="Páginas mais vistas" rows={s.pages} total={s.total} limit={15} />
        <TopList title="Artistas mais vistos" rows={s.artists} limit={15} />
        <TopList title="Matérias mais lidas" rows={s.articles} limit={15} />
        <TopList title="De onde vêm" rows={s.sources} total={s.total} limit={12} />
        <TopList title="Campanhas (utm_campaign)" rows={s.campaigns} empty="Use links com ?utm_campaign=nome para medir cada post ou anúncio." />
        <TopList title="Cliques e contatos" rows={actions} empty="Nenhum clique registrado ainda." />
        <TopList title="Páginas que mais geram contato" rows={contactPages} />
        <TopList title="Dispositivos" rows={s.devices} total={s.total} />
        <TopList title="Idioma do navegador" rows={s.langs} total={s.total} />
        <TopList title="Fuso horário (região)" rows={s.tz} total={s.total} />
      </div>
      <p style={{ color: 'rgba(255,255,255,0.4)', fontSize: '0.78rem', marginTop: '1.5rem' }}>Contagem própria do site, sem cookies de terceiros. Páginas do admin e o computador de testes não entram. Para medir um post: adicione <code>?utm_source=instagram&amp;utm_campaign=nome-do-post</code> ao link.</p>
    </div>
  );
}

// ---------- USUÁRIOS ----------
function UsersTab() {
  const [tab, setTab] = useState('site');
  const [rows, setRows] = useState({ site: null, desafio: null, guest: null });
  const [siteErr, setSiteErr] = useState(false);
  const [q, setQ] = useState('');
  useEffect(() => {
    supabase.from('mt_users').select('*').order('first_seen', { ascending: false }).limit(5000).then(({ data, error }) => { setRows(r => ({ ...r, site: data || [] })); if (error) setSiteErr(true); });
    supabase.from('tw_participants').select('id,name,nickname,email,phone,instagram,city,in_public,in_challenge,show_in_ranking,blocked,created_at').order('created_at', { ascending: false }).limit(5000)
      .then(({ data }) => setRows(r => ({ ...r, desafio: data || [] })));
    supabase.from('guest_profiles').select('*').order('created_at', { ascending: false }).limit(5000).then(({ data }) => setRows(r => ({ ...r, guest: data || [] })));
  }, []);
  const n = (s) => (s || '').toString().normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const list = (rows[tab] || []).filter(r => !q.trim() || n(JSON.stringify(r)).includes(n(q.trim())));
  const date = (d) => (d ? new Date(d).toLocaleDateString('pt-BR') : '');
  const exportRows = () => {
    if (tab === 'site') downloadCsv(list.map(r => ({ nome: r.name, email: r.email, primeiro_acesso: date(r.first_seen), ultimo_acesso: date(r.last_seen), acessos: r.visits })), 'contas-site.csv');
    if (tab === 'desafio') downloadCsv(list.map(r => ({ nome: r.name, nick: r.nickname, email: r.email, telefone: r.phone, instagram: r.instagram, cidade: r.city, trilha: r.in_challenge ? 'tatuador' : 'público', cadastro: date(r.created_at) })), 'cadastros-desafio.csv');
    if (tab === 'guest') downloadCsv(list.map(r => ({ ...r })), 'guest-hub.csv');
  };
  const th = { textAlign: 'left', padding: '0.6rem', fontSize: '0.7rem', letterSpacing: '0.1em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.5)', borderBottom: '1px solid rgba(255,255,255,0.1)' };
  const td = { padding: '0.65rem 0.6rem', borderBottom: '1px solid rgba(255,255,255,0.05)', fontSize: '0.88rem', verticalAlign: 'top' };
  const sm = { color: 'rgba(255,255,255,0.5)', fontSize: '0.78rem' };
  const tabs = [['site', 'Contas do site', rows.site], ['desafio', 'Desafio dos Mestres', rows.desafio], ['guest', 'Guest Hub', rows.guest]];
  return (
    <div style={{ padding: '2rem' }}>
      <H title="Usuários e cadastros" sub="Quem criou conta ou se cadastrou em alguma área do site" right={<button style={btn} onClick={exportRows}><Download size={14} /> Exportar CSV</button>} />
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
        {tabs.map(([id, label, l]) => <button key={id} onClick={() => setTab(id)} style={{ ...btn, background: tab === id ? GOLD : 'transparent', color: tab === id ? '#000' : '#fff', fontWeight: 800 }}>{label} {l ? `(${l.length})` : ''}</button>)}
      </div>
      <div style={{ position: 'relative', maxWidth: 420, marginBottom: '1rem' }}><Search size={15} style={{ position: 'absolute', left: 12, top: 13, opacity: 0.5 }} /><input style={{ ...inp, paddingLeft: '2.3rem' }} placeholder="Buscar por nome, e-mail, cidade, @..." value={q} onChange={e => setQ(e.target.value)} /></div>
      {tab === 'site' && siteErr && <Notice>{SQL_HINT} A partir daí, toda pessoa que entrar com conta no site aparece aqui.</Notice>}
      {tab === 'site' && !siteErr && <p style={{ ...sm, marginTop: 0 }}>O registro começa agora: cada pessoa que entra com conta é anotada aqui no primeiro acesso.</p>}
      <div style={{ ...card, padding: 0, overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr>
            {tab === 'site' && ['Nome', 'E-mail', 'Primeiro acesso', 'Último acesso', 'Acessos'].map(h => <th key={h} style={th}>{h}</th>)}
            {tab === 'desafio' && ['Nome / nick', 'Contato', 'Instagram', 'Cidade', 'Trilha', 'Cadastro'].map(h => <th key={h} style={th}>{h}</th>)}
            {tab === 'guest' && ['Nome', 'Tipo', 'Cidade', 'Contato', 'Cadastro'].map(h => <th key={h} style={th}>{h}</th>)}
          </tr></thead>
          <tbody>
            {list.map((r, i) => tab === 'site' ? (
              <tr key={r.clerk_id}><td style={td}><div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>{r.image_url && <img src={r.image_url} alt="" style={{ width: 26, height: 26, borderRadius: '50%' }} />}{r.name || '—'}</div></td><td style={td}>{r.email}</td><td style={td}>{date(r.first_seen)}</td><td style={td}>{date(r.last_seen)}</td><td style={td}>{r.visits}</td></tr>
            ) : tab === 'desafio' ? (
              <tr key={r.id}><td style={td}><b>{r.nickname || r.name}</b>{r.nickname && <div style={sm}>{r.name}</div>}{r.blocked && <div style={{ color: '#ef4444', fontSize: '0.75rem' }}>desclassificado</div>}</td><td style={td}>{r.email}<div style={sm}>{r.phone}</div></td><td style={td}>{r.instagram}</td><td style={td}>{r.city}</td><td style={td}>{r.in_challenge ? 'Tatuador' : 'Público'}{!r.show_in_ranking && <div style={sm}>privado</div>}</td><td style={td}>{date(r.created_at)}</td></tr>
            ) : (
              <tr key={r.id || i}><td style={td}>{r.name || r.studio_name || r.full_name || '—'}</td><td style={td}>{r.type || r.role || ''}</td><td style={td}>{r.city || ''}</td><td style={td}>{r.email || r.phone || r.instagram || ''}</td><td style={td}>{date(r.created_at)}</td></tr>
            ))}
            {list.length === 0 && <tr><td style={{ ...td, color: 'rgba(255,255,255,0.45)' }} colSpan={6}>Nada por aqui ainda.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ---------- EVENTOS ----------
function EventsTab() {
  const EMPTY = { title: '', date: '', start_date: '', venue: '', city: '', country: '', desc: '', image_url: '' };
  const [events, setEvents] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [f, setF] = useState(EMPTY);
  const load = async () => { const { data } = await supabase.from('events').select('*').order('created_at', { ascending: false }); setEvents(data || []); };
  useEffect(() => { load(); }, []);
  const add = async (e) => { e.preventDefault(); const { error } = await supabase.from('events').insert([f]); if (error) { alert('Erro ao adicionar: ' + error.message); return; } setShowForm(false); setF(EMPTY); load(); };
  const del = async (id) => { if (confirm('Excluir este evento?')) { await supabase.from('events').delete().eq('id', id); load(); } };
  return (
    <div style={{ padding: '2rem' }}>
      <H title="Eventos" sub="Os eventos cadastrados aqui aparecem na home junto com o calendário fixo" right={<button onClick={() => setShowForm(true)} style={{ ...btn, background: GOLD, color: '#000', fontWeight: 800, border: 0 }}><Plus size={16} /> Adicionar evento</button>} />
      {showForm && (
        <form onSubmit={add} style={{ ...card, border: '1px solid rgba(255,204,13,0.4)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: '1rem', marginBottom: '2rem' }}>
          <input style={inp} placeholder="Título (ex: TATTOO WEEK)" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} required />
          <input style={inp} placeholder="Data exibida (ex: 20-22 Nov 2026)" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} required />
          <input style={inp} type="date" value={f.start_date} onChange={e => setF({ ...f, start_date: e.target.value })} required />
          <input style={inp} placeholder="Local" value={f.venue} onChange={e => setF({ ...f, venue: e.target.value })} required />
          <input style={inp} placeholder="Cidade" value={f.city} onChange={e => setF({ ...f, city: e.target.value })} required />
          <input style={inp} placeholder="País" value={f.country} onChange={e => setF({ ...f, country: e.target.value })} required />
          <textarea style={{ ...inp, gridColumn: '1/-1' }} rows={3} placeholder="Descrição" value={f.desc} onChange={e => setF({ ...f, desc: e.target.value })} />
          <input style={{ ...inp, gridColumn: '1/-1' }} placeholder="URL da imagem (/cartazes eventos/foto.jpg)" value={f.image_url} onChange={e => setF({ ...f, image_url: e.target.value })} />
          <div style={{ display: 'flex', gap: '0.8rem' }}><button style={{ ...btn, background: GOLD, color: '#000', fontWeight: 800, border: 0 }}>Salvar evento</button><button type="button" style={btn} onClick={() => setShowForm(false)}>Cancelar</button></div>
        </form>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(280px,1fr))', gap: '1rem' }}>
        {events.map(ev => (
          <div key={ev.id} style={{ ...card, display: 'flex', gap: '0.8rem' }}>
            {ev.image_url && <img src={ev.image_url} alt="" style={{ width: 70, height: 90, objectFit: 'cover', borderRadius: 6 }} />}
            <div style={{ flex: 1 }}><b>{ev.title}</b><div style={{ color: 'rgba(255,255,255,0.55)', fontSize: '0.82rem' }}>{ev.date} · {ev.city}, {ev.country}</div></div>
            <button onClick={() => del(ev.id)} style={{ background: 'none', border: 0, color: '#ef4444', cursor: 'pointer' }}><Trash2 size={16} /></button>
          </div>
        ))}
        {events.length === 0 && <p style={{ color: 'rgba(255,255,255,0.5)' }}>Nenhum evento cadastrado pelo admin ainda.</p>}
      </div>
    </div>
  );
}

// ---------- MATÉRIAS ----------
const SECTIONS = ['Entrevistas', 'Prêmios', 'História', 'Lendas', 'Cultura', 'Eventos'];
async function uploadImg(file) {
  const path = `materias/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${(file.name.split('.').pop() || 'jpg').toLowerCase()}`;
  const { error } = await supabase.storage.from('tattooweek').upload(path, file, { contentType: file.type || 'image/jpeg' });
  if (error) throw error;
  return supabase.storage.from('tattooweek').getPublicUrl(path).data.publicUrl;
}
function ArticlesTab() {
  const EMPTY = { title: '', description: '', category: 'Matéria', section: 'Cultura', author: 'Redação Mestres', cover_url: '', body: '', gallery: [], highlight: false, published: true };
  const [rows, setRows] = useState([]);
  const [f, setF] = useState(EMPTY);
  const [editing, setEditing] = useState(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const load = async () => { const { data, error } = await supabase.from('mt_articles').select('*').order('created_at', { ascending: false }); if (error) setMsg(SQL_HINT); setRows(data || []); };
  useEffect(() => { load(); }, []);
  const up = async (e, field) => {
    const files = [...(e.target.files || [])]; if (!files.length) return; setBusy(true);
    try { const urls = []; for (const x of files) urls.push(await uploadImg(x)); setF(c => (field === 'cover_url' ? { ...c, cover_url: urls[0] } : { ...c, gallery: [...(c.gallery || []), ...urls] })); }
    catch (err) { setMsg('Erro no upload: ' + err.message); }
    setBusy(false); e.target.value = '';
  };
  const save = async (e) => {
    e.preventDefault();
    const { id, created_at, ...rest } = f;
    const row = { ...rest, slug: editing ? f.slug : slugify(f.title).slice(0, 80), updated_at: new Date().toISOString() };
    const r = editing ? await supabase.from('mt_articles').update(row).eq('id', editing) : await supabase.from('mt_articles').insert([row]);
    if (r.error) { setMsg(r.error.code === '23505' ? 'Já existe uma matéria com esse título.' : r.error.message); return; }
    setMsg(editing ? 'Matéria atualizada.' : 'Matéria publicada na Magazine.'); setF(EMPTY); setEditing(null); load();
  };
  const lab = { display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.78rem', color: 'rgba(255,255,255,0.6)' };
  return (
    <div style={{ padding: '2rem' }}>
      <H title="Matérias" sub={`A Magazine tem ${ARTICLES.length} matérias do acervo + as que você publicar aqui.`} />
      {msg && <Notice>{msg}</Notice>}
      <form onSubmit={save} style={{ ...card, border: '1px solid rgba(255,204,13,0.4)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: '1rem', marginBottom: '2rem' }}>
        <label style={{ ...lab, gridColumn: '1/-1' }}>Título*<input style={inp} value={f.title} onChange={e => setF({ ...f, title: e.target.value })} required /></label>
        <label style={{ ...lab, gridColumn: '1/-1' }}>Linha fina (resumo que aparece no card)<input style={inp} value={f.description} onChange={e => setF({ ...f, description: e.target.value })} /></label>
        <label style={lab}>Seção<select style={inp} value={f.section} onChange={e => setF({ ...f, section: e.target.value })}>{SECTIONS.map(s => <option key={s}>{s}</option>)}</select></label>
        <label style={lab}>Categoria (selo do card)<input style={inp} value={f.category} onChange={e => setF({ ...f, category: e.target.value })} /></label>
        <label style={lab}>Autor<input style={inp} value={f.author} onChange={e => setF({ ...f, author: e.target.value })} /></label>
        <label style={{ ...lab, gridColumn: '1/-1' }}>Texto — linha em branco entre parágrafos · <code>## Título</code> para subtítulo · <code>&gt; frase</code> para citação · <code>**negrito**</code><textarea style={{ ...inp, minHeight: 260 }} value={f.body} onChange={e => setF({ ...f, body: e.target.value })} /></label>
        <div style={{ ...lab, gridColumn: '1/-1' }}>Capa
          <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>{f.cover_url && <img src={f.cover_url} alt="" style={{ width: 140, height: 90, objectFit: 'cover', borderRadius: 6 }} />}
            <label style={{ ...btn, cursor: 'pointer' }}><Upload size={14} /> {f.cover_url ? 'Trocar capa' : 'Enviar capa'}<input type="file" accept="image/*" hidden onChange={e => up(e, 'cover_url')} /></label></div></div>
        <div style={{ ...lab, gridColumn: '1/-1' }}>Fotos no fim da matéria (clique numa foto para remover)
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>{(f.gallery || []).map((g, i) => <img key={i} src={g} alt="" style={{ width: 70, height: 70, objectFit: 'cover', borderRadius: 6, cursor: 'pointer' }} onClick={() => setF({ ...f, gallery: f.gallery.filter((_, j) => j !== i) })} />)}
            <label style={{ ...btn, cursor: 'pointer' }}><Plus size={14} /> Adicionar fotos<input type="file" accept="image/*" multiple hidden onChange={e => up(e, 'gallery')} /></label></div></div>
        <label style={{ ...lab, flexDirection: 'row', alignItems: 'center', gap: '0.5rem' }}><input type="checkbox" checked={f.highlight} onChange={e => setF({ ...f, highlight: e.target.checked })} /> Destaque no topo da Magazine</label>
        <label style={{ ...lab, flexDirection: 'row', alignItems: 'center', gap: '0.5rem' }}><input type="checkbox" checked={f.published} onChange={e => setF({ ...f, published: e.target.checked })} /> Publicada</label>
        <div style={{ gridColumn: '1/-1', display: 'flex', gap: '0.8rem' }}>
          <button disabled={busy} style={{ ...btn, background: GOLD, color: '#000', fontWeight: 800, border: 0 }}><Save size={15} /> {busy ? 'Enviando foto...' : editing ? 'Salvar alterações' : 'Publicar matéria'}</button>
          {editing && <button type="button" style={btn} onClick={() => { setEditing(null); setF(EMPTY); }}>Cancelar</button>}
        </div>
      </form>
      <h3>Publicadas por aqui ({rows.length})</h3>
      <div style={{ display: 'grid', gap: '0.7rem' }}>
        {rows.map(r => (
          <div key={r.id} style={{ ...card, display: 'flex', gap: '0.8rem', alignItems: 'center', padding: '0.7rem' }}>
            {r.cover_url && <img src={r.cover_url} alt="" style={{ width: 90, height: 56, objectFit: 'cover', borderRadius: 6 }} />}
            <div style={{ flex: 1 }}><b>{r.title}</b><div style={{ color: 'rgba(255,255,255,0.5)', fontSize: '0.8rem' }}>{r.section} · {new Date(r.created_at).toLocaleDateString('pt-BR')}{r.published ? '' : ' · rascunho'}</div></div>
            <a href={`/magazine/${r.slug}`} target="_blank" rel="noreferrer" style={{ color: GOLD }}><ExternalLink size={16} /></a>
            <button style={btn} onClick={() => { setEditing(r.id); setF({ ...EMPTY, ...r, gallery: r.gallery || [] }); window.scrollTo(0, 0); }}>Editar</button>
            <button onClick={async () => { if (confirm('Apagar esta matéria? Não pode ser desfeito.')) { await supabase.from('mt_articles').delete().eq('id', r.id); load(); } }} style={{ background: 'none', border: 0, color: '#ef4444', cursor: 'pointer' }}><Trash2 size={16} /></button>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------- VÍDEOS ----------
function VideosTab() {
  return (
    <div style={{ padding: '2rem' }}>
      <H title="Vídeos" sub="Vídeos que aparecem no site (lista fixa do código)" />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(260px,1fr))', gap: '1rem' }}>
        {registeredVideos.map((v, i) => <div key={i} style={card}><b>{v.title || v.name}</b><div style={{ color: 'rgba(255,255,255,0.5)', fontSize: '0.8rem' }}>{v.category || v.desc || ''}</div></div>)}
      </div>
    </div>
  );
}

// ---------- CASCA ----------
export default function AdminPanel() {
  const navigate = useNavigate();
  const { user, isSignedIn, isLoaded } = useUser();
  const { signOut } = useClerk();
  const [tab, setTab] = useState('overview');
  if (!isLoaded) return <div style={{ color: 'white', padding: '2rem' }}>Carregando...</div>;
  if (!isSignedIn) return <RedirectToSignIn />;
  if (!ADMIN_EMAILS.includes(user?.primaryEmailAddress?.emailAddress)) {
    return (
      <div style={{ padding: '3rem', color: 'white', textAlign: 'center' }}>
        <h2>Acesso negado</h2><p>Apenas o administrador pode acessar esta página.</p>
        <button className="wte-nav-btn" onClick={() => navigate('/')}>Voltar</button>
      </div>
    );
  }
  const tabs = [
    { id: 'overview', label: 'Visão geral', icon: LayoutDashboard },
    { id: 'traffic', label: 'Tráfego', icon: BarChart3 },
    { id: 'users', label: 'Usuários', icon: UserCircle },
    { id: 'resistencia', label: 'Resistência', icon: Flame },
    { id: 'uft', label: 'UFT', icon: Swords },
    { id: 'events', label: 'Eventos', icon: CalendarDays },
    { id: 'artists', label: 'Artistas', icon: Users },
    { id: 'articles', label: 'Matérias', icon: BookOpen },
    { id: 'videos', label: 'Vídeos', icon: Video },
  ];
  const side = (active) => ({ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.85rem 1.6rem', background: active ? 'rgba(255,255,255,0.05)' : 'transparent', border: 'none', color: active ? GOLD : 'rgba(255,255,255,0.65)', cursor: 'pointer', textAlign: 'left', borderLeft: active ? `3px solid ${GOLD}` : '3px solid transparent', fontWeight: 700 });
  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: '#050608', color: 'white' }}>
      <aside style={{ width: 230, flexShrink: 0, background: 'rgba(255,255,255,0.02)', borderRight: '1px solid rgba(255,255,255,0.06)', display: 'flex', flexDirection: 'column', position: 'sticky', top: 0, height: '100vh' }}>
        <div style={{ padding: '1.6rem 1.6rem 1.2rem', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
          <img src="/fotos artistas/logo mestres.png" alt="" style={{ height: 40 }} />
          <div style={{ fontSize: '0.72rem', color: GOLD, fontWeight: 900, letterSpacing: '0.16em', marginTop: 8 }}>PAINEL ADMIN</div>
        </div>
        <nav style={{ display: 'flex', flexDirection: 'column', padding: '0.8rem 0', flex: 1, overflowY: 'auto' }}>
          {tabs.map(t => <button key={t.id} onClick={() => setTab(t.id)} style={side(tab === t.id)}><t.icon size={17} /> {t.label}</button>)}
          <button onClick={() => navigate('/desafios/admin')} style={side(false)}><Trophy size={17} /> Desafio dos Mestres</button>
          <button onClick={() => navigate('/')} style={side(false)}><ExternalLink size={17} /> Ver site</button>
        </nav>
        <button onClick={async () => { await signOut(); navigate('/'); }} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '1.2rem 1.6rem', background: 'transparent', border: 'none', borderTop: '1px solid rgba(255,255,255,0.06)', color: '#ef4444', cursor: 'pointer', textAlign: 'left' }}><LogOut size={17} /> Sair</button>
      </aside>
      <main style={{ flex: 1, minWidth: 0 }}>
        {tab === 'overview' && <Overview go={setTab} />}
        {tab === 'traffic' && <Traffic />}
        {tab === 'users' && <UsersTab />}
        {tab === 'resistencia' && <ResistenciaAdmin />}
        {tab === 'uft' && <UFTAdmin />}
        {tab === 'events' && <EventsTab />}
        {tab === 'artists' && <ArtistAdmin />}
        {tab === 'articles' && <ArticlesTab />}
        {tab === 'videos' && <VideosTab />}
      </main>
    </div>
  );
}
