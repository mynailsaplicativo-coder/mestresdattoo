import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { ArrowLeft, AtSign as Instagram, MapPin, X, Plus, Save, Trash2, Upload, ExternalLink } from 'lucide-react';
import { supabase } from './supabaseClient';
import { ARTICLES, ARTISTS } from './library';
import { INDICADOS } from './historia';

// ---------- helpers ----------
export const slugify = (s) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export const CATEGORY_LABEL = {
  'Ranking': 'Ranking 2025', 'Era de Ouro': 'Era de Ouro', 'Lendas': 'Lenda brasileira', 'Mestres': 'Mestre', 'Convidado': 'Artista convidado',
};
const igUrl = (h) => h ? `https://instagram.com/${h.replace(/^@/, '').replace(/\/$/, '')}` : null;

// Artistas do acervo + artistas cadastrados pelo admin (tabela mt_artists). O do banco prevalece no mesmo slug.
export function useArtists() {
  const [extra, setExtra] = useState([]);
  useEffect(() => {
    let off = false;
    supabase.from('mt_artists').select('*').eq('active', true).order('created_at', { ascending: false })
      .then(({ data, error }) => { if (!off && !error) setExtra(data || []); });
    return () => { off = true; };
  }, []);
  return useMemo(() => {
    const fromDb = extra.map(r => ({
      slug: r.slug, name: r.name, category: r.category || 'Convidado', years: r.years || 'Contemporâneo', desc: r.short_desc || '',
      imageUrl: r.photo_url, country: r.country || '', city: r.city || '', studio: r.studio || '', styles: r.styles || '',
      instagram: r.instagram || '', bio: r.bio ? r.bio.split(/\n{2,}/).map(p => `<p>${escapeHtml(p).replace(/\n/g, '<br>')}</p>`).join('') : '',
      gallery: Array.isArray(r.gallery) ? r.gallery : [], articles: [], featured: !!r.featured, fromDb: true,
    }));
    const slugs = new Set(fromDb.map(a => a.slug));
    return [...fromDb, ...ARTISTS.filter(a => !slugs.has(a.slug))];
  }, [extra]);
}
// Matérias do acervo + matérias cadastradas pelo admin (tabela mt_articles).
const textToHtml = (t) => (t || '').split(/\n{2,}/).map(p => p.trim()).filter(Boolean).map(p => {
  if (/^##\s/.test(p)) return `<h2>${escapeHtml(p.replace(/^##\s*/, ''))}</h2>`;
  if (/^>\s/.test(p)) return `<blockquote>${escapeHtml(p.replace(/^>\s*/, ''))}</blockquote>`;
  if (/^https?:\/\/\S+\.(jpe?g|png|webp|gif)(\?\S*)?$/i.test(p)) return `<img src="${escapeHtml(p)}" alt="">`;
  return `<p>${escapeHtml(p).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>')}</p>`;
}).join('');
export function useArticles() {
  const [extra, setExtra] = useState([]);
  useEffect(() => {
    let off = false;
    supabase.from('mt_articles').select('*').eq('published', true).order('created_at', { ascending: false })
      .then(({ data, error }) => { if (!off && !error) setExtra(data || []); });
    return () => { off = true; };
  }, []);
  return useMemo(() => {
    const fromDb = extra.map(r => ({
      slug: r.slug, title: r.title, description: r.description || '', category: r.category || 'Matéria', section: r.section || 'Cultura',
      author: r.author || 'Redação Mestres', date: new Date(r.created_at).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }),
      image: r.cover_url, highlight: !!r.highlight,
      content: textToHtml(r.body) + (Array.isArray(r.gallery) && r.gallery.length ? r.gallery.map(g => `<img src="${escapeHtml(g)}" alt="">`).join('') : ''),
      fromDb: true,
    }));
    const slugs = new Set(fromDb.map(a => a.slug));
    return [...fromDb, ...ARTICLES.filter(a => !slugs.has(a.slug))];
  }, [extra]);
}
const escapeHtml = (s) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const CSS = `
.mt-page{background:#050608;color:#fff;min-height:100vh}
.mt-wrap{max-width:1240px;margin:0 auto;padding:0 1.5rem}
.mt-back{display:inline-flex;align-items:center;gap:.4rem;color:rgba(255,255,255,.6);font-size:.85rem;font-weight:700;text-decoration:none;letter-spacing:.06em;text-transform:uppercase}
.mt-back:hover{color:var(--wte-gold)}
.mt-badge{display:inline-block;background:var(--wte-gold);color:#000;font-weight:900;font-size:.7rem;letter-spacing:.14em;text-transform:uppercase;padding:.35rem .7rem;border-radius:4px}
.mt-hero{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,6fr);gap:3rem;align-items:center;padding:2rem 0 3.5rem}
.mt-photo{position:relative;border-radius:14px;overflow:hidden;aspect-ratio:4/5;background:#0d0d10;border:1px solid rgba(255,204,13,.25);box-shadow:0 30px 80px rgba(0,0,0,.7)}
.mt-photo img{width:100%;height:100%;object-fit:cover}
.mt-name{font-family:Cinzel,serif;font-size:clamp(2.4rem,5vw,4.4rem);line-height:1;margin:.9rem 0 .6rem;text-transform:uppercase}
.mt-lead{color:rgba(255,255,255,.75);font-size:1.15rem;line-height:1.6;max-width:560px}
.mt-meta{display:flex;flex-wrap:wrap;gap:1rem;color:rgba(255,255,255,.6);font-size:.9rem;margin:.4rem 0 1.4rem}
.mt-meta span{display:inline-flex;align-items:center;gap:.35rem}
.mt-btns{display:flex;gap:.7rem;flex-wrap:wrap;margin-top:1.6rem}
.mt-btn{display:inline-flex;align-items:center;gap:.5rem;padding:.8rem 1.3rem;border-radius:8px;font-weight:800;font-size:.85rem;text-decoration:none;cursor:pointer;border:1px solid var(--wte-gold);background:transparent;color:var(--wte-gold)}
.mt-btn.solid{background:var(--wte-gold);color:#000}
.mt-facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:1px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.08);border-radius:12px;overflow:hidden;margin-bottom:3.5rem}
.mt-facts div{background:#0a0a0c;padding:1.1rem 1.2rem}
.mt-facts small{display:block;color:var(--wte-gold);font-size:.68rem;font-weight:900;letter-spacing:.14em;text-transform:uppercase;margin-bottom:.35rem}
.mt-facts b{font-weight:700;color:#fff}
.mt-h2{font-family:Cinzel,serif;font-size:1.8rem;color:var(--wte-gold);text-transform:uppercase;margin:0 0 1.3rem;padding-bottom:.8rem;border-bottom:1px solid rgba(255,204,13,.25)}
.mt-prose{color:rgba(255,255,255,.82);font-size:1.08rem;line-height:1.8;max-width:820px}
.mt-prose h2{font-family:Cinzel,serif;color:var(--wte-gold);font-size:1.6rem;margin:2.4rem 0 .9rem;line-height:1.2}
.mt-prose h3{color:#fff;font-size:1.25rem;margin:2rem 0 .6rem}
.mt-prose p{margin:0 0 1.2rem}
.mt-prose strong{color:#fff}
.mt-prose img{max-width:100%;border-radius:10px;margin:1.2rem 0}
.mt-prose .article-intro p,.mt-prose .drop-cap{font-size:1.25rem;color:#fff;line-height:1.7}
.mt-prose .drop-cap:first-letter{float:left;font-family:Cinzel,serif;font-size:4.2rem;line-height:.85;color:var(--wte-gold);margin:.35rem .6rem 0 0}
.mt-prose blockquote{border-left:3px solid var(--wte-gold);margin:1.6rem 0;padding:.4rem 0 .4rem 1.3rem;font-size:1.2rem;font-style:italic;color:#fff}
.mt-prose ul{padding-left:1.2rem}
.mt-gallery{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:.8rem;margin-bottom:3.5rem}
.mt-gallery button{padding:0;border:0;background:#000;border-radius:10px;overflow:hidden;aspect-ratio:1;cursor:zoom-in}
.mt-gallery img{width:100%;height:100%;object-fit:cover;transition:transform .5s}
.mt-gallery button:hover img{transform:scale(1.05)}
.mt-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:1.2rem;margin-bottom:3.5rem}
.mt-card{background:#0a0a0c;border:1px solid rgba(255,255,255,.08);border-radius:12px;overflow:hidden;text-decoration:none;color:#fff;display:flex;flex-direction:column;transition:border-color .3s,transform .3s}
.mt-card:hover{border-color:var(--wte-gold);transform:translateY(-3px)}
.mt-card .im{aspect-ratio:16/10;overflow:hidden;background:#000}
.mt-card .im img{width:100%;height:100%;object-fit:cover}
.mt-card .tx{padding:1.1rem 1.2rem 1.3rem;display:flex;flex-direction:column;gap:.4rem;flex:1}
.mt-card small{color:var(--wte-gold);font-size:.7rem;font-weight:900;letter-spacing:.12em;text-transform:uppercase}
.mt-card h4{margin:0;font-size:1.05rem;font-weight:900;line-height:1.3}
.mt-card p{margin:0;color:rgba(255,255,255,.6);font-size:.88rem;line-height:1.45}
.mt-card .go{margin-top:auto;padding-top:.6rem;color:var(--wte-gold);font-weight:800;font-size:.82rem}
.mt-acard{position:relative;border-radius:12px;overflow:hidden;aspect-ratio:3/4;display:block;background:#000;border:1px solid rgba(255,255,255,.08)}
.mt-acard img{width:100%;height:100%;object-fit:cover;opacity:.85;transition:transform .6s,opacity .3s}
.mt-acard:hover img{transform:scale(1.05);opacity:1}
.mt-acard div{position:absolute;left:0;right:0;bottom:0;padding:2.5rem 1rem 1rem;background:linear-gradient(0deg,#000,transparent)}
.mt-acard b{display:block;color:#fff;font-family:Cinzel,serif;font-size:1.15rem;text-transform:uppercase}
.mt-acard span{color:var(--wte-gold);font-size:.7rem;font-weight:900;letter-spacing:.12em;text-transform:uppercase}
.mt-empty{background:linear-gradient(90deg,rgba(255,204,13,.08),rgba(0,0,0,.4));border:1px solid rgba(255,204,13,.25);border-radius:12px;padding:1.6rem;margin-bottom:3.5rem;max-width:820px}
.mt-lb{position:fixed;inset:0;z-index:999;background:rgba(0,0,0,.92);display:grid;place-items:center;padding:2rem}
.mt-lb img{max-width:100%;max-height:88vh;border-radius:8px}
.mt-lb button{position:absolute;top:1.2rem;right:1.2rem;background:none;border:0;color:#fff;cursor:pointer}
.mt-ahero{position:relative;min-height:62vh;display:flex;align-items:flex-end;background:#000 center/cover no-repeat}
.mt-ahero:after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(5,6,8,.35) 0%,rgba(5,6,8,.6) 50%,#050608 100%)}
.mt-ahero .mt-wrap{position:relative;z-index:2;padding-bottom:2.5rem;width:100%}
.mt-atitle{font-family:Cinzel,serif;font-size:clamp(2rem,4.6vw,3.8rem);line-height:1.08;margin:.8rem 0 .9rem;max-width:1000px}
.mt-crumb{font-size:.78rem;letter-spacing:.12em;text-transform:uppercase;color:rgba(255,255,255,.6)}
.mt-crumb a{color:var(--wte-gold);text-decoration:none}
@media (max-width:860px){.mt-hero{grid-template-columns:1fr;gap:1.6rem}.mt-photo{aspect-ratio:1}}
`;
const Style = () => <style>{CSS}</style>;

function Lightbox({ src, onClose }) {
  if (!src) return null;
  return <div className="mt-lb" onClick={onClose}><button onClick={onClose} aria-label="Fechar"><X size={30} /></button><img src={src} alt="" onClick={e => e.stopPropagation()} /></div>;
}

function ArticleCard({ a }) {
  return (
    <Link className="mt-card" to={`/magazine/${a.slug}`}>
      <div className="im">{a.image && <img src={a.image} alt="" loading="lazy" />}</div>
      <div className="tx">
        <small>{a.section} · {a.category}</small>
        <h4>{a.title}</h4>
        <p>{a.description}</p>
        <span className="go">Ler matéria →</span>
      </div>
    </Link>
  );
}

export function ArtistCardLink({ a }) {
  return (
    <Link className="mt-acard" to={`/artists/${a.slug}`}>
      <img src={a.imageUrl} alt={a.name} loading="lazy" />
      <div><span>{CATEGORY_LABEL[a.category] || a.category}</span><b>{a.name}</b></div>
    </Link>
  );
}

// ---------- PERFIL DO ARTISTA ----------
export function ArtistProfile({ Header }) {
  const { slug } = useParams();
  const navigate = useNavigate();
  const artists = useArtists();
  const articles = useArticles();
  const [lb, setLb] = useState(null);
  const a = artists.find(x => x.slug === (slug === 'estopa' ? 'stoppa' : slug));
  useEffect(() => { window.scrollTo(0, 0); }, [slug]);

  if (!a) {
    return (
      <div className="mt-page"><Style />{Header && <Header />}
        <div className="mt-wrap" style={{ padding: '8rem 1.5rem' }}>
          <h1 className="mt-name" style={{ fontSize: '2rem' }}>Artista não encontrado</h1>
          <button className="mt-btn" onClick={() => navigate('/artists')}><ArrowLeft size={16} /> Ver todos os artistas</button>
        </div>
      </div>
    );
  }
  const related = (a.articles || []).map(s => articles.find(x => x.slug === s)).filter(Boolean);
  const nameHits = articles.filter(x => !related.includes(x) && x.title.toLowerCase().includes(a.name.toLowerCase()));
  const allRelated = [...related, ...nameHits].slice(0, 6);
  const more = artists.filter(x => x.category === a.category && x.slug !== a.slug).slice(0, 8);
  const gallery = (a.gallery || []).filter(Boolean);

  return (
    <div className="mt-page"><Style />{Header && <Header />}
      <div className="mt-wrap" style={{ paddingTop: '7rem' }}>
        <Link className="mt-back" to="/artists"><ArrowLeft size={15} /> Artistas</Link>
        <section className="mt-hero">
          <div className="mt-photo"><img src={a.imageUrl} alt={a.name} /></div>
          <div>
            <span className="mt-badge">{CATEGORY_LABEL[a.category] || a.category}</span>
            <h1 className="mt-name">{a.name}</h1>
            <div className="mt-meta">
              {a.years && <span>{a.years}</span>}
              {(a.city || a.country) && <span><MapPin size={14} />{[a.city, a.country].filter(Boolean).join(', ')}</span>}
              {a.instagram && <span><Instagram size={14} />{a.instagram}</span>}
            </div>
            {a.desc && <p className="mt-lead">{a.desc}</p>}
            <div className="mt-btns">
              {a.instagram && <a className="mt-btn solid" href={igUrl(a.instagram)} target="_blank" rel="noreferrer"><Instagram size={16} /> Seguir no Instagram</a>}
              <Link className="mt-btn" to={`/contato?artista=${encodeURIComponent(a.name)}`}>É você? Atualize este perfil</Link>
            </div>
          </div>
        </section>

        <div className="mt-facts">
          <div><small>Categoria</small><b>{CATEGORY_LABEL[a.category] || a.category}</b></div>
          <div><small>Período</small><b>{a.years || '—'}</b></div>
          <div><small>País</small><b>{a.country || '—'}</b></div>
          {a.city && <div><small>Cidade</small><b>{a.city}</b></div>}
          {a.studio && <div><small>Estúdio</small><b>{a.studio}</b></div>}
          {a.styles && <div><small>Estilo</small><b>{a.styles}</b></div>}
          <div><small>Na Magazine</small><b>{allRelated.length ? `${allRelated.length} ${allRelated.length > 1 ? 'matérias' : 'matéria'}` : '—'}</b></div>
        </div>

        <h2 className="mt-h2">Perfil do artista</h2>
        {a.bio
          ? <><div className="mt-prose" style={{ marginBottom: a.bioPending ? '1.2rem' : '3.5rem' }} dangerouslySetInnerHTML={{ __html: a.bio }} />
              {a.bioPending && <Link className="mt-btn solid" style={{ marginBottom: '3.5rem', display: 'inline-flex' }} to={`/contato?artista=${encodeURIComponent(a.name)}`}>Enviar minha história</Link>}</>
          : <div className="mt-empty">
              <p className="mt-lead" style={{ margin: 0 }}>{a.desc}</p>
              <p style={{ color: 'rgba(255,255,255,.6)', margin: '.8rem 0 1.2rem' }}>A redação do Mestres da Tattoo está ampliando este perfil. Se você é {a.name} ou conhece essa história, mande fotos, trabalhos e a trajetória.</p>
              <Link className="mt-btn solid" to={`/contato?artista=${encodeURIComponent(a.name)}`}>Enviar material</Link>
            </div>}

        {gallery.length > 0 && <>
          <h2 className="mt-h2">Galeria</h2>
          <div className="mt-gallery">{gallery.map((g, i) => <button key={i} onClick={() => setLb(g)}><img src={g} alt="" loading="lazy" /></button>)}</div>
        </>}

        {allRelated.length > 0 && <>
          <h2 className="mt-h2">Na Magazine</h2>
          <div className="mt-cards">{allRelated.map(x => <ArticleCard key={x.slug} a={x} />)}</div>
        </>}

        {more.length > 0 && <>
          <h2 className="mt-h2">Mais · {CATEGORY_LABEL[a.category] || a.category}</h2>
          <div className="mt-cards" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(200px,1fr))' }}>{more.map(x => <ArtistCardLink key={x.slug} a={x} />)}</div>
        </>}
      </div>
      <Lightbox src={lb} onClose={() => setLb(null)} />
    </div>
  );
}

// ---------- PÁGINA DA MATÉRIA ----------
export function ArticlePage({ Header }) {
  const { slug } = useParams();
  const navigate = useNavigate();
  const artists = useArtists();
  const ARTS = useArticles();
  const a = ARTS.find(x => x.slug === slug);
  useEffect(() => { window.scrollTo(0, 0); }, [slug]);
  if (!a) {
    return (
      <div className="mt-page"><Style />{Header && <Header />}
        <div className="mt-wrap" style={{ padding: '8rem 1.5rem' }}>
          <h1 className="mt-name" style={{ fontSize: '2rem' }}>Matéria não encontrada</h1>
          <button className="mt-btn" onClick={() => navigate('/magazine')}><ArrowLeft size={16} /> Voltar para a Magazine</button>
        </div>
      </div>
    );
  }
  const people = artists.filter(x => (x.articles || []).includes(a.slug) || a.title.toLowerCase().includes(x.name.toLowerCase())).slice(0, 6);
  const more = ARTS.filter(x => x.slug !== a.slug && x.section === a.section).slice(0, 3);
  const moreFill = more.length >= 3 ? more : [...more, ...ARTS.filter(x => x.slug !== a.slug && !more.includes(x))].slice(0, 3);
  return (
    <div className="mt-page"><Style />{Header && <Header />}
      <header className="mt-ahero" style={{ backgroundImage: a.image ? `url("${a.image}")` : undefined }}>
        <div className="mt-wrap">
          <div className="mt-crumb"><Link to="/magazine">Magazine</Link> / {a.section}</div>
          <h1 className="mt-atitle">{a.title}</h1>
          <p className="mt-lead" style={{ maxWidth: 760 }}>{a.description}</p>
          <div className="mt-meta" style={{ marginTop: '1rem' }}><span>{a.author}</span>{a.date && <span>· {a.date}</span>}<span>· {a.category}</span></div>
        </div>
      </header>
      <div className="mt-wrap" style={{ paddingTop: '2.5rem' }}>
        <article className="mt-prose" style={{ marginBottom: '4rem' }} dangerouslySetInnerHTML={{ __html: a.content }} />
        {people.length > 0 && <>
          <h2 className="mt-h2">Artistas nesta matéria</h2>
          <div className="mt-cards" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(200px,1fr))' }}>{people.map(x => <ArtistCardLink key={x.slug} a={x} />)}</div>
        </>}
        <h2 className="mt-h2">Continue lendo</h2>
        <div className="mt-cards">{moreFill.map(x => <ArticleCard key={x.slug} a={x} />)}</div>
      </div>
    </div>
  );
}

// ---------- DIRETÓRIOS NO ESTILO REVISTA (Magazine e Artistas) ----------
const FLAGS = { 'Brasil': '🇧🇷', 'Estados Unidos': '🇺🇸', 'Itália': '🇮🇹', 'Espanha': '🇪🇸', 'Alemanha': '🇩🇪', 'França': '🇫🇷', 'Japão': '🇯🇵', 'Holanda': '🇳🇱',
  'Reino Unido': '🇬🇧', 'Inglaterra': '🇬🇧', 'Suíça': '🇨🇭', 'Filipinas': '🇵🇭', 'Vietnã': '🇻🇳', 'China': '🇨🇳', 'Colômbia': '🇨🇴', 'Venezuela': '🇻🇪', 'Rússia': '🇷🇺',
  'Nova Zelândia': '🇳🇿', 'México': '🇲🇽', 'Argentina': '🇦🇷', 'Portugal': '🇵🇹', 'Polinésia': '🌺', 'Mundo': '🌍' };
const flag = (c) => FLAGS[c] || (c ? '🌍' : '');
const DIR_CSS = `
.md-hero{position:relative;padding:8.5rem 0 3rem;background:radial-gradient(ellipse at 20% 0%,rgba(255,204,13,.12),transparent 55%),#050608;border-bottom:1px solid rgba(255,255,255,.06)}
.md-kick{color:var(--wte-gold);font-size:.78rem;font-weight:900;letter-spacing:.2em;text-transform:uppercase}
.md-h1{font-family:Cinzel,serif;font-size:clamp(2.6rem,6vw,4.6rem);margin:.4rem 0 .6rem;line-height:1}
.md-sub{color:rgba(255,255,255,.65);font-size:1.1rem;max-width:620px}
.md-feat{display:grid;grid-template-columns:1.25fr 1fr;gap:0;border:1px solid rgba(255,255,255,.08);border-radius:16px;overflow:hidden;background:#0a0a0c;text-decoration:none;color:#fff;margin:2.5rem 0}
.md-feat .im{min-height:380px;background:#000 center/cover}
.md-feat .tx{padding:2.4rem;display:flex;flex-direction:column;justify-content:center;gap:.9rem}
.md-feat h2{font-family:Cinzel,serif;font-size:clamp(1.6rem,3vw,2.4rem);margin:0;line-height:1.15}
.md-meta{display:flex;flex-wrap:wrap;gap:.5rem .9rem;align-items:center;color:rgba(255,255,255,.55);font-size:.8rem}
.md-chip{display:inline-block;background:rgba(255,204,13,.12);color:var(--wte-gold);border:1px solid rgba(255,204,13,.35);font-size:.68rem;font-weight:900;letter-spacing:.12em;text-transform:uppercase;padding:.25rem .55rem;border-radius:4px}
.md-btn{align-self:flex-start;display:inline-flex;align-items:center;gap:.5rem;background:var(--wte-gold);color:#000;font-weight:900;font-size:.82rem;padding:.75rem 1.2rem;border-radius:8px;letter-spacing:.04em}
.md-btn.ghost{background:transparent;color:var(--wte-gold);border:1px solid var(--wte-gold)}
.md-sec{margin:3.5rem 0}
.md-sechead{display:flex;justify-content:space-between;align-items:flex-end;gap:1rem;border-bottom:1px solid rgba(255,204,13,.25);padding-bottom:.9rem;margin-bottom:1.5rem;flex-wrap:wrap}
.md-sechead h2{font-family:Cinzel,serif;font-size:1.9rem;margin:0;text-transform:uppercase}
.md-sechead p{margin:.3rem 0 0;color:rgba(255,255,255,.55);font-size:.92rem;max-width:620px}
.md-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:1.3rem}
.md-card{background:#0a0a0c;border:1px solid rgba(255,255,255,.08);border-radius:14px;overflow:hidden;text-decoration:none;color:#fff;display:flex;flex-direction:column;transition:transform .3s,border-color .3s}
.md-card:hover{transform:translateY(-4px);border-color:rgba(255,204,13,.6)}
.md-card .im{aspect-ratio:4/3;overflow:hidden;background:#000;position:relative}
.md-card .im img{width:100%;height:100%;object-fit:cover;transition:transform .6s}
.md-card:hover .im img{transform:scale(1.05)}
.md-card .im .md-chip{position:absolute;left:.8rem;top:.8rem;background:rgba(0,0,0,.75)}
.md-card .tx{padding:1.1rem 1.2rem 1.3rem;display:flex;flex-direction:column;gap:.55rem;flex:1}
.md-card h3{margin:0;font-size:1.08rem;font-weight:900;line-height:1.3}
.md-card h3 em{font-style:normal;color:var(--wte-gold)}
.md-card p{margin:0;color:rgba(255,255,255,.6);font-size:.88rem;line-height:1.5;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.md-card .md-btn{margin-top:auto}
.md-tabs{display:flex;gap:.5rem;flex-wrap:wrap;margin-top:1.8rem}
.md-tab{padding:.55rem 1.1rem;border-radius:999px;cursor:pointer;font-weight:800;font-size:.78rem;letter-spacing:.06em;text-transform:uppercase;border:1px solid rgba(255,255,255,.15);background:transparent;color:rgba(255,255,255,.75)}
.md-tab.on{background:var(--wte-gold);color:#000;border-color:var(--wte-gold)}
.md-search{width:100%;max-width:520px;margin-top:1.5rem;padding:.9rem 1.1rem;border-radius:10px;border:1px solid rgba(255,255,255,.15);background:rgba(255,255,255,.04);color:#fff;font-size:.95rem}
.md-tiers{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:1rem;margin-top:2rem}
.md-tier{background:#0a0a0c;border:1px solid rgba(255,255,255,.08);border-radius:12px;padding:1.1rem 1.2rem;text-decoration:none;color:#fff;cursor:pointer;text-align:left}
.md-tier:hover,.md-tier.on{border-color:var(--wte-gold)}
.md-tier b{display:block;font-family:Cinzel,serif;font-size:2rem;color:var(--wte-gold);line-height:1}
.md-tier span{font-size:.78rem;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:rgba(255,255,255,.7)}
.ad-card{background:#0a0a0c;border:1px solid rgba(255,255,255,.08);border-radius:14px;overflow:hidden;text-decoration:none;color:#fff;display:flex;flex-direction:column;transition:transform .3s,border-color .3s}
.ad-card:hover{transform:translateY(-4px);border-color:rgba(255,204,13,.6)}
.ad-card .im{aspect-ratio:4/5;overflow:hidden;background:#000;position:relative}
.ad-card .im img{width:100%;height:100%;object-fit:cover;transition:transform .6s}
.ad-card:hover .im img{transform:scale(1.05)}
.ad-card .im .md-chip{position:absolute;left:.8rem;top:.8rem;background:rgba(0,0,0,.75)}
.ad-card .tx{padding:1rem 1.1rem 1.2rem;display:flex;flex-direction:column;gap:.35rem}
.ad-card h3{margin:0;font-family:Cinzel,serif;font-size:1.15rem;text-transform:uppercase;line-height:1.15}
.ad-card .loc{color:rgba(255,255,255,.6);font-size:.82rem}
.ad-card .ig{color:var(--wte-gold);font-size:.8rem;font-weight:700}
.ad-card .go{margin-top:.5rem;display:flex;justify-content:space-between;color:var(--wte-gold);font-weight:900;font-size:.82rem;border-top:1px solid rgba(255,255,255,.08);padding-top:.7rem}
@media (max-width:860px){.md-feat{grid-template-columns:1fr}.md-feat .im{min-height:240px}}
`;
const SECTION_DESC = {
  'Entrevistas': 'Conversas com os artistas que estão definindo a tatuagem brasileira e mundial.',
  'Prêmios': 'As conquistas brasileiras nas maiores convenções do planeta.',
  'História': 'A tatuagem no Brasil antes de ser profissão: documentos, personagens e descobertas.',
  'Lendas': 'Os nomes que construíram a tatuagem moderna, do Bowery ao Japão.',
  'Cultura': 'Origens, rituais e a virada da tatuagem rumo às galerias.',
  'Eventos': 'Cobertura das convenções e encontros da cena.',
};
const SECTION_ORDER = ['Entrevistas', 'Prêmios', 'História', 'Lendas', 'Cultura', 'Eventos'];

function MagCard({ a }) {
  const title = a.title.includes(':') ? <>{a.title.split(':')[0]} <em>•</em> {a.title.split(':').slice(1).join(':').trim()}</> : a.title;
  return (
    <Link className="md-card" to={`/magazine/${a.slug}`}>
      <div className="im">{a.image && <img src={a.image} alt="" loading="lazy" />}<span className="md-chip">{a.category}</span></div>
      <div className="tx">
        <div className="md-meta"><span>{a.section}</span>{a.date && <span>· {a.date}</span>}{a.country && <span>{flag(a.country)} {a.country}</span>}</div>
        <h3>{title}</h3>
        <p>{a.description}</p>
        <span className="md-btn ghost">{a.section === 'Entrevistas' ? 'Ler entrevista' : 'Ler matéria'} →</span>
      </div>
    </Link>
  );
}

export function MagazineDirectory({ Header }) {
  const all = useArticles();
  const [q, setQ] = useState('');
  const [sec, setSec] = useState('Todas');
  const norm = (t) => (t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const list = all.filter(a => (sec === 'Todas' || a.section === sec) && (!q.trim() || norm(a.title + ' ' + a.description + ' ' + a.category).includes(norm(q.trim()))));
  const feat = all.find(a => a.highlight) || all[0];
  const sections = SECTION_ORDER.filter(s => all.some(a => a.section === s));
  const searching = q.trim() || sec !== 'Todas';
  return (
    <div className="mt-page"><Style /><style>{DIR_CSS}</style>{Header && <Header />}
      <section className="md-hero"><div className="mt-wrap">
        <span className="md-kick">Mestres da Tattoo</span>
        <h1 className="md-h1">Tattoo Magazine</h1>
        <p className="md-sub">Entrevistas, histórias, prêmios e a cultura da tatuagem do Brasil e do mundo.</p>
        <input className="md-search" placeholder="Buscar por artista, tema ou título..." value={q} onChange={e => setQ(e.target.value)} />
        <div className="md-tabs">{['Todas', ...sections].map(s => <button key={s} className={`md-tab ${sec === s ? 'on' : ''}`} onClick={() => setSec(s)}>{s}</button>)}</div>
      </div></section>
      <div className="mt-wrap">
        {!searching && feat && (
          <Link className="md-feat" to={`/magazine/${feat.slug}`}>
            <div className="im" style={{ backgroundImage: `url("${feat.image}")` }} />
            <div className="tx">
              <span className="md-chip" style={{ alignSelf: 'flex-start' }}>Destaque · {feat.category}</span>
              <h2>{feat.title}</h2>
              <p className="mt-lead" style={{ margin: 0, fontSize: '1rem' }}>{feat.description}</p>
              <div className="md-meta"><span>{feat.author}</span>{feat.date && <span>· {feat.date}</span>}</div>
              <span className="md-btn">Ler matéria →</span>
            </div>
          </Link>
        )}
        {searching ? (
          <div className="md-sec">
            <div className="md-sechead"><div><h2>{sec === 'Todas' ? 'Resultados' : sec}</h2><p>{list.length} {list.length === 1 ? 'matéria' : 'matérias'}</p></div></div>
            <div className="md-grid">{list.map(a => <MagCard key={a.slug} a={a} />)}</div>
            {list.length === 0 && <p style={{ color: 'rgba(255,255,255,.6)' }}>Nenhuma matéria encontrada.</p>}
          </div>
        ) : sections.map(s => {
          const items = all.filter(a => a.section === s && a !== feat);
          if (!items.length) return null;
          return (
            <div className="md-sec" key={s}>
              <div className="md-sechead"><div><h2>{s}</h2><p>{SECTION_DESC[s]}</p></div>
                {items.length > 6 && <button className="md-tab" onClick={() => { setSec(s); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Ver todas ({items.length})</button>}</div>
              <div className="md-grid">{items.slice(0, 6).map(a => <MagCard key={a.slug} a={a} />)}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const TIERS = [
  ['Convidado', 'Em destaque', 'Artistas convidados e perfis novos do Mestres da Tattoo.'],
  ['Ranking', 'Melhores do mundo', 'Os artistas do Ranking 2025 do Mestres da Tattoo.'],
  ['Mestres', 'Mestres', 'Os nomes que mudaram a técnica e a linguagem da tatuagem moderna.'],
  ['Lendas', 'Lendas brasileiras', 'A velha guarda que construiu a tatuagem no Brasil.'],
  ['Era de Ouro', 'Era de Ouro', 'Os pioneiros do século 19 e 20 que inventaram a profissão.'],
];
function ArtistDirCard({ a }) {
  return (
    <Link className="ad-card" to={`/artists/${a.slug}`}>
      <div className="im"><img src={a.imageUrl} alt={a.name} loading="lazy" /><span className="md-chip">{CATEGORY_LABEL[a.category] || a.category}</span></div>
      <div className="tx">
        <h3>{a.name}</h3>
        <div className="loc">{a.country ? `${flag(a.country)} ${[a.city, a.country].filter(Boolean).join(', ')}` : a.years}</div>
        {a.instagram ? <div className="ig">{a.instagram}</div> : <div className="loc">{a.years}</div>}
        <div className="go"><span>Ver perfil</span><span>↗</span></div>
      </div>
    </Link>
  );
}
// ---------- VELHA GUARDA: quem entrou nos posts e os nomes que a galera indicou ----------
const VG_CSS = `
.vg-mural{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:0 2rem;margin:0;padding:0;list-style:none}
.vg-mural li{padding:.85rem 0;border-bottom:1px solid rgba(255,255,255,.12);min-width:0}
.vg-mural b{display:block;color:#fff;font-size:1.05rem;font-weight:800;overflow-wrap:anywhere}
.vg-mural small{color:rgba(255,255,255,.66);font-size:.85rem}
.vg-mural a{color:var(--wte-gold);font-size:.85rem;text-decoration:none;overflow-wrap:anywhere}
.vg-mural a:hover,.vg-mural a:focus-visible{text-decoration:underline}
.vg-nota{color:rgba(255,255,255,.72);max-width:65ch;line-height:1.6;margin:1.6rem 0 1.2rem}`;
const semAcento = (t) => (t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export function MuralIndicados({ q = '' }) {
  const nomes = INDICADOS.filter(n => semAcento(n.join(' ')).includes(semAcento(q.trim())));
  if (!nomes.length) return null;
  return (
    <div className="md-sec" id="nomes"><style>{VG_CSS}</style>
      <div className="md-sechead"><div><h2>Nomes que a galera mandou</h2><p>Indicados nos comentários do @mestresdatattoo, em ordem alfabética.</p></div><span className="md-chip">{nomes.length} nomes</span></div>
      <ul className="vg-mural">{nomes.map(([nome, lugar, ig], i) => (
        <li key={i}><b>{nome}</b>{lugar && <small>{lugar}</small>}{lugar && ig && <small> · </small>}{ig && <a href={igUrl(ig)} target="_blank" rel="noreferrer">@{ig}</a>}</li>
      ))}</ul>
      <p className="vg-nota">A lista não é ranking e cresce com vocês. Nome e cidade estão como vieram nos comentários, e a história de cada um ainda vai ser levantada. Faltou alguém, ou tem algo errado?</p>
      <Link className="mt-btn solid" to="/contato?artista=Velha%20guarda">Mandar um nome ou corrigir</Link>
    </div>
  );
}
export function VelhaGuarda({ Header }) {
  const [q, setQ] = useState('');
  const gente = useArtists().filter(a => (a.historia || a.category === 'Lendas') && semAcento(a.name + ' ' + a.city).includes(semAcento(q.trim()))).sort((a, b) => !!b.historia - !!a.historia);
  useEffect(() => { const t = document.title; document.title = 'Velha guarda da tatuagem brasileira | Mestres da Tattoo'; window.scrollTo(0, 0); return () => { document.title = t; }; }, []);
  return (
    <div className="mt-page"><Style /><style>{DIR_CSS}</style><style>{VG_CSS}</style>{Header && <Header />}
      <section className="md-hero"><div className="mt-wrap">
        <h1 className="md-h1">Velha guarda</h1>
        <p className="md-sub">Quem fez a tatuagem existir no Brasil, contado nos posts do Mestres e lembrado por vocês nos comentários.</p>
        <input className="md-search" aria-label="Buscar nome ou cidade" placeholder="Buscar nome ou cidade..." value={q} onChange={e => setQ(e.target.value)} />
      </div></section>
      <div className="mt-wrap">
        {gente.length > 0 && <div className="md-sec">
          <div className="md-sechead"><div><h2>Quem já tem perfil</h2><p>Toca no nome pra ler a história.</p></div><span className="md-chip">{gente.length} perfis</span></div>
          <div className="md-grid" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(220px,1fr))' }}>{gente.map(a => <ArtistDirCard key={a.slug} a={a} />)}</div>
        </div>}
        <MuralIndicados q={q} />
      </div>
    </div>
  );
}

export function ArtistsDirectory({ Header }) {
  const all = useArtists();
  const [q, setQ] = useState('');
  const [tier, setTier] = useState(null);
  const norm = (t) => (t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const match = (a) => !q.trim() || norm(a.name + ' ' + a.country + ' ' + (a.styles || '') + ' ' + (a.desc || '')).includes(norm(q.trim()));
  const tiers = TIERS.map(([id, label, desc]) => ({ id, label, desc, items: all.filter(a => (id === 'Convidado' ? (a.category === 'Convidado' || a.featured) : a.category === id) && match(a)) })).filter(t => t.items.length || t.id !== 'Convidado');
  return (
    <div className="mt-page"><Style /><style>{DIR_CSS}</style>{Header && <Header />}
      <section className="md-hero"><div className="mt-wrap">
        <span className="md-kick">Mestres da Tattoo</span>
        <h1 className="md-h1">Artistas</h1>
        <p className="md-sub">{all.length} perfis oficiais: os melhores do mundo hoje, os mestres e as lendas que construíram a tatuagem.</p>
        <input className="md-search" placeholder="Buscar artista, país ou estilo..." value={q} onChange={e => setQ(e.target.value)} />
        <div className="md-tiers">
          {tiers.map(t => <button key={t.id} className={`md-tier ${tier === t.id ? 'on' : ''}`} onClick={() => setTier(tier === t.id ? null : t.id)}><b>{t.items.length}</b><span>{t.label}</span></button>)}
        </div>
      </div></section>
      <div className="mt-wrap">
        {tiers.filter(t => !tier || t.id === tier).map(t => t.items.length > 0 && (
          <div className="md-sec" key={t.id}>
            <div className="md-sechead"><div><h2>{t.label}</h2><p>{t.desc}</p></div><span className="md-chip">{t.items.length} artistas</span></div>
            <div className="md-grid" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(220px,1fr))' }}>{t.items.map(a => <ArtistDirCard key={a.slug} a={a} />)}</div>
          </div>
        ))}
        {(!tier || tier === 'Lendas') && <MuralIndicados q={q} />}
        {tiers.every(t => !t.items.length) && <p style={{ color: 'rgba(255,255,255,.6)', padding: '3rem 0' }}>Nenhum artista encontrado.</p>}
      </div>
    </div>
  );
}

// ---------- ADMIN: ARTISTAS ----------
const EMPTY = { name: '', category: 'Convidado', years: 'Contemporâneo', short_desc: '', bio: '', country: 'Brasil', city: '', studio: '', styles: '', instagram: '', photo_url: '', gallery: [], featured: false, active: true };

async function uploadImage(file) {
  const path = `artistas/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${(file.name.split('.').pop() || 'jpg').toLowerCase()}`;
  const { error } = await supabase.storage.from('tattooweek').upload(path, file, { contentType: file.type || 'image/jpeg', upsert: false });
  if (error) throw error;
  return supabase.storage.from('tattooweek').getPublicUrl(path).data.publicUrl;
}

export function ArtistAdmin() {
  const [rows, setRows] = useState([]);
  const [f, setF] = useState(EMPTY);
  const [editing, setEditing] = useState(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const load = async () => {
    const { data, error } = await supabase.from('mt_artists').select('*').order('created_at', { ascending: false });
    if (error) setMsg('Rode o arquivo mestres_artistas.sql no Supabase para liberar o cadastro de artistas.');
    setRows(data || []);
  };
  useEffect(() => { load(); }, []);
  const up = async (e, field) => {
    const files = [...(e.target.files || [])]; if (!files.length) return;
    setBusy(true); setMsg('');
    try {
      const urls = []; for (const file of files) urls.push(await uploadImage(file));
      setF(cur => field === 'photo_url' ? { ...cur, photo_url: urls[0] } : { ...cur, gallery: [...(cur.gallery || []), ...urls] });
    } catch (err) { setMsg('Erro no upload: ' + err.message); }
    setBusy(false); e.target.value = '';
  };
  const save = async (e) => {
    e.preventDefault();
    if (!f.photo_url) { setMsg('Coloque a foto principal.'); return; }
    const row = { ...f, slug: slugify(f.name), instagram: f.instagram ? '@' + f.instagram.replace(/^@/, '').trim() : '' };
    const q = editing ? supabase.from('mt_artists').update(row).eq('id', editing) : supabase.from('mt_artists').insert([row]);
    const { error } = await q;
    if (error) { setMsg(error.code === '23505' ? 'Já existe um artista com esse nome.' : error.message); return; }
    setMsg(editing ? 'Artista atualizado.' : 'Artista publicado no site.'); setF(EMPTY); setEditing(null); load();
  };
  const edit = (r) => { setEditing(r.id); setF({ ...EMPTY, ...r, gallery: r.gallery || [] }); window.scrollTo(0, 0); };
  const del = async (r) => { if (!confirm(`Apagar ${r.name} do site? Isso não pode ser desfeito.`)) return; await supabase.from('mt_artists').delete().eq('id', r.id); load(); };
  const inp = { padding: '.75rem', background: 'rgba(0,0,0,.5)', color: '#fff', border: '1px solid rgba(255,255,255,.2)', borderRadius: 6, width: '100%' };
  const lab = { display: 'flex', flexDirection: 'column', gap: '.35rem', fontSize: '.78rem', color: 'rgba(255,255,255,.6)' };

  return (
    <div style={{ padding: '2rem' }}>
      <h2 style={{ fontSize: '1.8rem', margin: '0 0 .4rem' }}>Artistas</h2>
      <p style={{ color: 'rgba(255,255,255,.6)', marginTop: 0 }}>Cadastre artistas novos ou complete perfis. Cada um ganha página própria em <b>/artists/nome-do-artista</b>. Para completar um artista que já está no site, cadastre com o mesmo nome: a versão daqui substitui a antiga.</p>
      {msg && <div style={{ background: 'rgba(255,204,13,.1)', border: '1px solid var(--wte-gold)', padding: '.8rem 1rem', borderRadius: 8, margin: '1rem 0' }}>{msg}</div>}
      <form onSubmit={save} style={{ background: 'rgba(255,255,255,.04)', border: '1px solid rgba(255,204,13,.4)', borderRadius: 12, padding: '1.5rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: '1rem', marginBottom: '2rem' }}>
        <label style={lab}>Nome*<input style={inp} value={f.name} onChange={e => setF({ ...f, name: e.target.value })} required /></label>
        <label style={lab}>Categoria<select style={inp} value={f.category} onChange={e => setF({ ...f, category: e.target.value })}>
          {['Convidado', 'Ranking', 'Mestres', 'Lendas', 'Era de Ouro'].map(c => <option key={c} value={c}>{CATEGORY_LABEL[c] || c}</option>)}</select></label>
        <label style={lab}>Período<input style={inp} value={f.years} onChange={e => setF({ ...f, years: e.target.value })} placeholder="Contemporâneo / 1950 - 2020" /></label>
        <label style={lab}>Instagram<input style={inp} value={f.instagram} onChange={e => setF({ ...f, instagram: e.target.value })} placeholder="@perfil" /></label>
        <label style={lab}>País<input style={inp} value={f.country} onChange={e => setF({ ...f, country: e.target.value })} /></label>
        <label style={lab}>Cidade<input style={inp} value={f.city} onChange={e => setF({ ...f, city: e.target.value })} /></label>
        <label style={lab}>Estúdio<input style={inp} value={f.studio} onChange={e => setF({ ...f, studio: e.target.value })} /></label>
        <label style={lab}>Estilo<input style={inp} value={f.styles} onChange={e => setF({ ...f, styles: e.target.value })} placeholder="Realismo, Blackwork..." /></label>
        <label style={{ ...lab, gridColumn: '1/-1' }}>Frase curta (aparece no card e no topo do perfil)<input style={inp} value={f.short_desc} onChange={e => setF({ ...f, short_desc: e.target.value })} /></label>
        <label style={{ ...lab, gridColumn: '1/-1' }}>Biografia (deixe uma linha em branco entre os parágrafos)<textarea style={{ ...inp, minHeight: 160 }} value={f.bio} onChange={e => setF({ ...f, bio: e.target.value })} /></label>
        <div style={{ ...lab, gridColumn: '1/-1' }}>Foto principal*
          <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
            {f.photo_url && <img src={f.photo_url} alt="" style={{ width: 90, height: 110, objectFit: 'cover', borderRadius: 8 }} />}
            <label className="wte-nav-btn" style={{ cursor: 'pointer', display: 'inline-flex', gap: '.4rem', alignItems: 'center' }}><Upload size={15} /> {f.photo_url ? 'Trocar foto' : 'Enviar foto'}<input type="file" accept="image/*" hidden onChange={e => up(e, 'photo_url')} /></label>
          </div></div>
        <div style={{ ...lab, gridColumn: '1/-1' }}>Galeria de trabalhos
          <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
            {(f.gallery || []).map((g, i) => <div key={i} style={{ position: 'relative' }}><img src={g} alt="" style={{ width: 80, height: 80, objectFit: 'cover', borderRadius: 6 }} /><button type="button" onClick={() => setF({ ...f, gallery: f.gallery.filter((_, j) => j !== i) })} style={{ position: 'absolute', top: -6, right: -6, background: '#000', color: '#fff', border: '1px solid #444', borderRadius: '50%', width: 22, height: 22, cursor: 'pointer' }}>×</button></div>)}
            <label className="wte-nav-btn" style={{ cursor: 'pointer', display: 'inline-flex', gap: '.4rem', alignItems: 'center' }}><Plus size={15} /> Adicionar fotos<input type="file" accept="image/*" multiple hidden onChange={e => up(e, 'gallery')} /></label>
          </div></div>
        <label style={{ ...lab, flexDirection: 'row', alignItems: 'center', gap: '.5rem' }}><input type="checkbox" checked={f.featured} onChange={e => setF({ ...f, featured: e.target.checked })} /> Destaque (aparece primeiro)</label>
        <label style={{ ...lab, flexDirection: 'row', alignItems: 'center', gap: '.5rem' }}><input type="checkbox" checked={f.active} onChange={e => setF({ ...f, active: e.target.checked })} /> Visível no site</label>
        <div style={{ gridColumn: '1/-1', display: 'flex', gap: '.8rem' }}>
          <button disabled={busy} style={{ background: 'var(--wte-gold)', color: '#000', padding: '.8rem 1.6rem', fontWeight: 800, border: 0, borderRadius: 6, cursor: 'pointer', display: 'inline-flex', gap: '.4rem', alignItems: 'center' }}><Save size={16} /> {busy ? 'Enviando foto...' : editing ? 'Salvar alterações' : 'Publicar artista'}</button>
          {editing && <button type="button" onClick={() => { setEditing(null); setF(EMPTY); }} style={{ background: 'transparent', color: '#fff', border: '1px solid rgba(255,255,255,.3)', padding: '.8rem 1.4rem', borderRadius: 6, cursor: 'pointer' }}>Cancelar</button>}
        </div>
      </form>
      <h3 style={{ margin: '0 0 1rem' }}>Cadastrados aqui ({rows.length})</h3>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(260px,1fr))', gap: '1rem' }}>
        {rows.map(r => (
          <div key={r.id} style={{ display: 'flex', gap: '.8rem', alignItems: 'center', background: '#0a0a0c', border: '1px solid rgba(255,255,255,.1)', borderRadius: 10, padding: '.7rem' }}>
            <img src={r.photo_url} alt="" style={{ width: 56, height: 56, objectFit: 'cover', borderRadius: 8 }} />
            <div style={{ flex: 1, minWidth: 0 }}><b style={{ display: 'block' }}>{r.name}</b><small style={{ color: 'rgba(255,255,255,.5)' }}>{CATEGORY_LABEL[r.category] || r.category}{r.active ? '' : ' · oculto'}</small></div>
            <a href={`/artists/${r.slug}`} target="_blank" rel="noreferrer" style={{ color: 'var(--wte-gold)' }}><ExternalLink size={16} /></a>
            <button onClick={() => edit(r)} style={{ background: 'none', border: 0, color: '#fff', cursor: 'pointer' }}>Editar</button>
            <button onClick={() => del(r)} style={{ background: 'none', border: 0, color: '#ef4444', cursor: 'pointer' }}><Trash2 size={16} /></button>
          </div>
        ))}
      </div>
      <p style={{ color: 'rgba(255,255,255,.45)', fontSize: '.8rem', marginTop: '2rem' }}>Os {ARTISTS.length} artistas do acervo continuam no site. Para completar um deles (bio, Instagram, galeria), cadastre aqui com o mesmo nome.</p>
    </div>
  );
}
