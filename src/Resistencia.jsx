import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { useUser, SignInButton } from '@clerk/clerk-react';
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

function RankingTable({ rows, limit = 10 }) {
  if (!rows) return <p className="rs-muted">Carregando...</p>;
  if (!rows.length) return <p className="rs-muted">O ranking começa assim que a primeira ação da semana for registrada.</p>;
  return (
    <table className="rs-rank"><tbody>
      {rows.slice(0, limit).map((r, i) => (
        <tr key={r.member_id} className={i < 3 ? 'rs-top' : ''}>
          <td className="rs-pos">{i + 1}º</td>
          <td><Link className="rs-who" to={`/resistencia/m/${r.instagram}`}><Avatar m={r} /><span><b>{r.name}</b><br /><span className="rs-ig">@{r.instagram}</span></span></Link></td>
          <td style={{ textAlign: 'right', fontWeight: 900, color: 'var(--wte-gold,#ffcc0d)' }}>{r.points} pts</td>
        </tr>
      ))}
    </tbody></table>
  );
}

// ================= PÁGINA PÚBLICA =================
export function ResistenciaHome({ Header }) {
  const navigate = useNavigate();
  const { member } = useMember();
  const [rank, setRank] = useState(null);
  const [members, setMembers] = useState([]);
  const [winners, setWinners] = useState([]);
  const [off, setOff] = useState(false);
  useEffect(() => {
    (async () => {
      const r = await supabase.from('rs_ranking_week').select('*').order('points', { ascending: false }).limit(50);
      if (r.error) { setOff(true); setRank([]); return; }
      setRank(r.data.filter(x => x.points > 0 && notPage(x)));
      const m = await supabase.from('rs_members').select('id,name,instagram,photo_url,city,state,styles').eq('status', 'active').order('approved_at', { ascending: false });
      setMembers((m.data || []).filter(notPage));
      const w = await supabase.from('rs_winners').select('*, member:rs_members(name,instagram,photo_url,city)').order('week_start', { ascending: false }).order('position').limit(6);
      setWinners(w.data || []);
    })();
  }, []);
  const lastWeek = winners.length ? winners.filter(w => w.week_start === winners[0].week_start) : [];
  const cta = member?.status ? 'Abrir meu painel' : 'Entrar na Resistência';
  return (
    <Shell Header={Header}>
      <section className="rs-hero"><div className="rs-wrap rs-herogrid">
        <div>
          <span className="rs-kick"><Flame size={15} /> Mestres da Tattoo apresenta</span>
          <h1 className="rs-h1">Resistência</h1>
          <p className="rs-sub">A rede de tatuadores que resistem no Instagram. Um apoia o outro, todo post vira alcance e, toda semana, quem mais fortalece a rede ganha <b>collab com a página do Mestres</b> e destaque aqui no site.</p>
          <div style={{ display: 'flex', gap: '.7rem', flexWrap: 'wrap', marginTop: '1.6rem' }}>
            <button className="rs-btn red" onClick={() => { trackAction('resistencia_cta'); navigate('/resistencia/painel'); }}><Flame size={16} /> {cta}</button>
            <a className="rs-btn ghost" href="#tutorial" onClick={() => trackAction('resistencia_video')}>▶ Ver o tutorial</a>
            <a className="rs-btn ghost" href="#ranking"><Trophy size={16} /> Ranking da semana</a>
          </div>
        </div>
        <div id="tutorial" className="rs-video">
          <video src="/resistencia/resistencia-tutorial.mp4" poster="/resistencia/resistencia-tutorial.jpg" controls playsInline preload="metadata" onPlay={() => trackAction('resistencia_video_play')} />
          <small className="rs-muted">Tutorial em 1 minuto e meio: como entrar, cumprir a fila e subir no ranking.</small>
        </div>
      </div></section>

      <div className="rs-wrap">
        {off && <div className="rs-note" style={{ marginTop: '2rem' }}>A Resistência abre em breve. Volte logo para entrar na rede.</div>}

        <section className="rs-sec">
          <h2 className="rs-h2">Como funciona</h2>
          <div className="rs-steps" style={{ marginTop: '1.2rem' }}>
            {[['1', 'Preencha sua ficha', 'Nome, Instagram, cidade, estilo e WhatsApp. Enviou, já entrou: seu perfil aparece no site na hora.'],
              ['2', 'Cumpra a fila do dia', 'Todo dia você recebe posts da rede para curtir, comentar, salvar e compartilhar. Cada ação vale pontos.'],
              ['3', 'Divulgue o seu post', 'Cumpriu a fila? Mande o link do seu post novo e a rede inteira vai até ele.'],
              ['4', 'Suba no ranking', 'Toda segunda o ranking zera. Os 3 primeiros da semana ganham collab com a página e destaque no site.']].map(([n, t, d]) => (
              <div className="rs-card rs-step" key={n}><b>{n}</b><h3 style={{ margin: '.6rem 0 .3rem' }}>{t}</h3><p className="rs-muted" style={{ margin: 0, fontSize: '.9rem', lineHeight: 1.5 }}>{d}</p></div>
            ))}
          </div>
        </section>

        <section className="rs-sec" id="ranking" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(320px,1fr))', gap: '2rem' }}>
          <div>
            <h2 className="rs-h2">Ranking da semana</h2>
            <p className="rs-muted" style={{ marginTop: 0 }}><Clock size={14} style={{ verticalAlign: -2 }} /> Fecha em {fmtLeft(weekEnd())}. Os 3 primeiros ganham collab com a página.</p>
            <RankingTable rows={rank} />
          </div>
          <div>
            <h2 className="rs-h2">Quanto vale cada ação</h2>
            <p className="rs-muted" style={{ marginTop: 0 }}>Interação de verdade: comente sobre o trabalho, nada de "top" e emoji solto.</p>
            <PointsTable />
          </div>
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
                <div className="im" style={{ backgroundImage: `url("${m.photo_url || ''}")` }} />
                <div className="tx"><h3>{m.name}</h3><span className="rs-ig">@{m.instagram}</span><span className="rs-muted" style={{ fontSize: '.82rem' }}>{[m.city, m.state].filter(Boolean).join(' / ')}{m.styles ? ` · ${m.styles}` : ''}</span></div>
              </Link>
            ))}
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
        setPos(i >= 0 ? { pos: i + 1, points: list[i].points } : { pos: null, points: 0 });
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
    supabase.from('rs_ranking_week').select('member_id,points,instagram').order('points', { ascending: false }).then(({ data }) => {
      const list = (data || []).filter(x => x.points > 0 && notPage(x));
      const i = list.findIndex(x => x.member_id === member.id);
      setS({ points: i >= 0 ? list[i].points : 0, pos: i >= 0 ? i + 1 : null });
    });
  }, [member.id]);
  if (!s) return null;
  return <p className="rs-sub" style={{ margin: 0 }}><b style={{ color: '#ffcc0d' }}>{s.points} pts</b> na semana{s.pos ? ` · ${s.pos}º lugar` : ''} · ranking fecha em {fmtLeft(weekEnd())}</p>;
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
          {pct >= REQUIRED * 100 ? <>Você já pode divulgar seu post de hoje. <button className="rs-btn sm" onClick={goPost} style={{ marginLeft: '.4rem' }}><Send size={13} /> Divulgar</button></> : `Cumpra ${Math.round(REQUIRED * 100)}% da fila para liberar a divulgação do seu post.`}
        </p>
        {msg && <p style={{ color: '#ff6b6b' }}>{msg}</p>}
      </div>

      {q.queuePosts.length === 0 && q.toFollow.length === 0 && <div className="rs-card">Nada na fila agora. Quando alguém da rede divulgar um post, ele aparece aqui.</div>}

      {q.queuePosts.map(p => (
        <div className="rs-card" key={p.id}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
            <span className="rs-who"><Avatar m={p.owner} /><span><b>{p.owner.name}</b> <span className="rs-badge" style={{ marginLeft: '.3rem' }}>{p.owner.instagram === PAGE_IG ? 'página oficial' : p.kind === 'story' ? 'story' : 'post'}</span><br /><span className="rs-ig">@{p.owner.instagram}</span></span></span>
            <a className="rs-btn sm" href={p.url} target="_blank" rel="noreferrer"><ExternalLink size={13} /> Abrir no Instagram</a>
          </div>
          {p.note && <p className="rs-muted" style={{ fontSize: '.88rem' }}>"{p.note}"</p>}
          <div style={{ marginTop: '.6rem' }}>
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
      ))}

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
