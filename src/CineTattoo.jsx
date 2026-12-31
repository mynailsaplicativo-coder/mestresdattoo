import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth, useUser } from '@clerk/clerk-react';
import { trackAction } from './analytics';
import { FILAS, POR_FILA, LUGARES, poltronaValida } from './cineSala';
import './CineTattoo.css';

// ===== FILMES =====  Pra revelar um filme: troque titulo e sinopse e, se tiver, a capa.
const FILMES = [
  { id: 1, capa: '/cine/cartaz-1.webp', alt: 'Braço tatuado com claquete, câmera e rolo de filme sob a luz do projetor', titulo: 'Título em segredo', sinopse: 'Produção do Mestres da Tattoo. Tá sendo filmado agora.' },
  { id: 2, capa: '/cine/cartaz-2.webp', alt: 'Gravura de uma máquina de tattoo sobre o morro, com um rolo de filme descendo entre as casas', titulo: 'Título em segredo', sinopse: 'Cinema brasileiro de tatuagem. O nome sai quando a estreia for marcada.' },
];
const WHATS = 'https://wa.me/5521985262854?text=' + encodeURIComponent('Oi! Tenho um filme de tatuagem e quero passar no Cine Tattoo.');
const calmo = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ===== PROJEÇÃO =====  Cantos da tela na foto da sala (2720 x 1530)
const TELA = [[1316, 390], [2338, 292], [2340, 972], [1316, 946]];
const PW = 1020, PH = 610;
// Matriz 3D que encaixa um retângulo PW x PH nos 4 cantos da tela
function encaixe(k) {
  const [p0, p1, p2, p3] = TELA.map(([x, y]) => [x * k, y * k]);
  const dx1 = p1[0] - p2[0], dx2 = p3[0] - p2[0], sx = p0[0] - p1[0] + p2[0] - p3[0];
  const dy1 = p1[1] - p2[1], dy2 = p3[1] - p2[1], sy = p0[1] - p1[1] + p2[1] - p3[1];
  const d = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / d, h = (dx1 * sy - sx * dy1) / d;
  const a = p1[0] - p0[0] + g * p1[0], b = p3[0] - p0[0] + h * p3[0];
  const e = p1[1] - p0[1] + g * p1[1], f = p3[1] - p0[1] + h * p3[1];
  return `matrix3d(${[a / PW, e / PW, 0, g / PW, b / PH, f / PH, 0, h / PH, 0, 0, 1, 0, p0[0], p0[1], 0, 1].map(n => +n.toFixed(8)).join(',')})`;
}

function Sala() {
  const palco = useRef(null), filme = useRef(null), po = useRef(null);
  const [cena, setCena] = useState(() => (calmo() ? 'nome' : '3'));

  useLayoutEffect(() => {
    const el = palco.current;
    const ajusta = () => { if (el.offsetWidth) filme.current.style.transform = encaixe(el.offsetWidth / 2720); };
    ajusta();
    const ro = new ResizeObserver(ajusta); ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Rolo do filme: contagem, nome e pedaços dos cartazes, em loop
  useEffect(() => {
    if (calmo()) return;
    const rolo = [['3', 800], ['2', 800], ['1', 800], ['nome', 7000], ['c2', 2600], ['c1', 2600], ['nome', 7000], ['c2', 2600], ['c1', 2600]];
    let i = 0, t;
    const prox = () => { i = i + 1 < rolo.length ? i + 1 : 6; };
    // Cartaz que ainda não carregou não entra: a tela nunca fica vazia
    const pronta = (c) => { const im = filme.current?.querySelector(`[data-cena="${c}"] img`); return !im || (im.complete && im.naturalWidth > 0); };
    const roda = () => {
      while (!pronta(rolo[i][0])) prox();
      setCena(rolo[i][0]); t = setTimeout(() => { prox(); roda(); }, rolo[i][1]);
    };
    roda();
    return () => clearTimeout(t);
  }, []);

  // Poeira boiando no facho de luz
  useEffect(() => {
    if (calmo()) return;
    const c = po.current, x = c.getContext('2d');
    let raf, on = true; const N = 90;
    const g = Array.from({ length: N }, () => ({ u: Math.random(), v: Math.random() * 2 - 1, s: .3 + Math.random(), f: Math.random() * 6.3 }));
    const ro = new ResizeObserver(() => { c.width = c.offsetWidth; c.height = c.offsetHeight; }); ro.observe(c);
    const io = new IntersectionObserver(([e]) => { const era = on; on = e.isIntersecting; if (on && !era) raf = requestAnimationFrame(tick); }); io.observe(c);
    function tick(t) {
      if (!on) return;
      const W = c.width, H = c.height, ax = W * .441, ay = H * .652;
      x.clearRect(0, 0, W, H);
      for (const p of g) {
        p.u += .00022 * p.s; if (p.u > 1) { p.u = .03; p.v = Math.random() * 2 - 1; }
        const px = ax + p.u * W * .42, py = ay - p.u * H * .24 + p.v * p.u * H * .2 + Math.sin(t / 1900 + p.f) * 5;
        x.globalAlpha = (.35 + .35 * Math.sin(t / 700 + p.f)) * (1 - p.u * .6);
        x.fillStyle = '#ffe9c6'; x.beginPath(); x.arc(px, py, p.s * W / 1500, 0, 6.3); x.fill();
      }
      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return () => { on = false; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); };
  }, []);

  return (
    <div className="ct-vista" aria-hidden="true">
      <div className="ct-palco" ref={palco}>
        <img className="ct-foto" src="/cine/sala.webp" alt="" fetchPriority="high" />
        <div className="ct-rolo a"><i><b><u /></b></i></div>
        <div className="ct-filme" ref={filme} style={{ width: PW, height: PH }}>
          <div className={`ct-quadro cont ${/^\d$/.test(cena) ? 'on' : ''}`}><span key={cena}>{/^\d$/.test(cena) ? cena : '1'}</span></div>
          <div className={`ct-quadro nome ${cena === 'nome' ? 'on' : ''}`}><span>Cine</span><span>Tattoo</span></div>
          <div data-cena="c2" className={`ct-quadro art ${cena === 'c2' ? 'on' : ''}`}><img src="/cine/cartaz-2.webp" alt="" /></div>
          <div data-cena="c1" className={`ct-quadro art ${cena === 'c1' ? 'on' : ''}`}><img src="/cine/cartaz-1.webp" alt="" /></div>
        </div>
        <div className="ct-facho" />
        <canvas className="ct-po" ref={po} />
      </div>
    </div>
  );
}

// ===== INGRESSO PROS STORIES =====
const carrega = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
async function ingressoStory({ nome, poltrona, sessao }) {
  const [bg] = await Promise.all([carrega('/cine/sala-v.webp'), document.fonts.load('200px UnifrakturCook'), document.fonts.load('800 60px "Bricolage Grotesque"')]);
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1920;
  const x = c.getContext('2d');
  x.drawImage(bg, 0, 0, 1080, 1920);
  const s = x.createLinearGradient(0, 0, 0, 1100); s.addColorStop(0, 'rgba(8,3,3,.9)'); s.addColorStop(.75, 'rgba(8,3,3,.62)'); s.addColorStop(1, 'rgba(8,3,3,0)');
  x.fillStyle = s; x.fillRect(0, 0, 1080, 1100);
  x.textAlign = 'center'; x.fillStyle = '#ffe9c6';
  x.shadowColor = 'rgba(255,190,110,.55)'; x.shadowBlur = 50;
  x.font = '230px UnifrakturCook'; x.fillText('Cine Tattoo', 540, 420, 960);
  x.shadowBlur = 0;
  // papel
  const X = 110, Y = 520, L = 860, A = 520;
  x.save(); x.translate(540, Y + A / 2); x.rotate(-.035); x.translate(-540, -(Y + A / 2));
  x.fillStyle = '#efdcb8'; x.fillRect(X, Y, L, A);
  x.globalCompositeOperation = 'source-over'; x.fillStyle = '#120606';
  for (let i = 0; i <= 13; i++) for (const px of [X, X + L]) { x.beginPath(); x.arc(px, Y + i * 40, 11, 0, 6.3); x.fill(); }
  x.strokeStyle = '#7d1216'; x.lineWidth = 4; x.strokeRect(X + 34, Y + 30, L - 68, A - 60);
  x.textAlign = 'left'; x.fillStyle = '#7d1216';
  x.font = '600 34px "Bricolage Grotesque"'; x.fillText('Lugar guardado na estreia', X + 74, Y + 100);
  x.fillStyle = '#1b0a08'; x.font = '800 66px "Bricolage Grotesque"'; x.fillText(nome, X + 74, Y + 190, L - 150);
  x.fillStyle = '#7d1216'; x.font = '230px UnifrakturCook'; x.fillText(poltrona, X + 66, Y + 420, 420);
  x.textAlign = 'right'; x.fillStyle = '#1b0a08'; x.font = '600 36px "Bricolage Grotesque"';
  x.fillText(`Fila ${poltrona[0]}, poltrona ${poltrona.slice(1)}`, X + L - 74, Y + 370); x.fillText(`Sessão ${sessao}`, X + L - 74, Y + 420);
  x.restore();
  x.textAlign = 'right'; x.fillStyle = '#ffe9c6'; x.font = '800 50px "Bricolage Grotesque"';
  x.fillText('Senta do meu lado', 1020, 1140);
  x.font = '600 31px "Bricolage Grotesque"'; x.fillText('mestresdatattoo.com/cine-tattoo', 1020, 1190);
  return new Promise(r => c.toBlob(r, 'image/png'));
}
async function compartilha(t) {
  const blob = await ingressoStory(t);
  const file = new File([blob], 'cine-tattoo.png', { type: 'image/png' });
  trackAction('cine_ingresso', t.poltrona);
  if (navigator.canShare?.({ files: [file] }) && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e?.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'cine-tattoo.png'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

async function api(body, token) {
  const r = await fetch('/api/cine', { method: body ? 'POST' : 'GET', headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => { throw new Error('A plateia não respondeu. Tenta de novo em um minuto.'); });
  if (!r.ok) throw Object.assign(new Error(j.error || 'Deu ruim. Tenta de novo.'), { sala: j.ocupadas ? j : null });
  return j;
}

// ===== PLATEIA =====
function Plateia() {
  const navigate = useNavigate();
  const [q] = useSearchParams();
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const { user } = useUser();
  const pedida = (q.get('poltrona') || '').toUpperCase();
  const [sala, setSala] = useState(null);
  const [sel, setSel] = useState(poltronaValida(pedida) ? pedida : '');
  const [nome, setNome] = useState(null);
  const [erro, setErro] = useState('');
  const [indo, setIndo] = useState(false);
  const [img, setImg] = useState('');
  const [trocando, setTrocando] = useState(false);
  const ingresso = useRef(null);

  useEffect(() => {
    let vivo = true;
    (async () => {
      try { const j = await api(null, isSignedIn ? await getToken() : null); if (vivo) { setSala(j); setErro(''); } }
      catch (e) { if (vivo) { setSala({ sessao: 1, ocupadas: [], minha: null, fechada: true }); setErro(e.message); } }
    })();
    return () => { vivo = false; };
  }, [isSignedIn]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (q.get('poltrona')) document.getElementById('plateia')?.scrollIntoView(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const minha = sala?.minha;
  const ocup = new Set((sala?.ocupadas || []).filter(p => p !== minha?.poltrona));
  const escolhida = minha && !trocando ? minha.poltrona : sel;
  const valor = nome ?? minha?.nome ?? user?.fullName ?? '';
  const livres = LUGARES - (sala?.ocupadas?.length || 0);

  async function guarda(e) {
    e.preventDefault(); setErro(''); setIndo(true);
    try {
      const j = await api({ poltrona: sel, nome: valor, email: user?.primaryEmailAddress?.emailAddress || '' }, await getToken());
      setSala(j); setTrocando(false); setSel(''); trackAction('cine_poltrona', sel);
      setTimeout(() => ingresso.current?.focus(), 60);
    } catch (x) { setErro(x.message); if (x.sala) { setSala(x.sala); setSel(''); } }
    setIndo(false);
  }

  return (
    <section className="ct-plateia" id="plateia">
      <div className="ct-txt">
        <h2>Escolhe a tua poltrona</h2>
        <p>Garante teu lugar na estreia. Marcar é grátis: tu só paga quando o filme abrir, se quiser assistir.</p>
      </div>

      <div className="ct-sala">
        <div className="ct-tela" aria-hidden="true" />
        <div className="ct-filas" role="group" aria-label="Poltronas da sala">
          {FILAS.map((f, i) => (
            <div className="ct-fila" key={f} style={{ '--i': i }}>
              <span aria-hidden="true">{f}</span>
              {Array.from({ length: POR_FILA }, (_, n) => {
                const p = f + (n + 1), oc = ocup.has(p), eu = p === escolhida;
                return <button key={p} type="button" className={`ct-p${oc ? ' oc' : ''}${eu ? ' eu' : ''}`} disabled={oc || !sala || !!sala.fechada || (minha && !trocando)}
                  aria-pressed={eu} aria-label={`Fila ${f}, poltrona ${n + 1}, ${oc ? 'ocupada' : eu ? 'tua' : 'livre'}`} onClick={() => { setSel(p); setErro(''); }}><i /></button>;
              })}
              <span aria-hidden="true">{f}</span>
            </div>
          ))}
        </div>
        <ul className="ct-leg"><li className="li">Livre</li><li className="lo">Ocupada</li><li className="le">Tua</li></ul>
      </div>

      <div className="ct-caixa" aria-live="polite">
        {!sala ? <p>Abrindo a sala...</p>
          : sala.fechada ? <p className="ct-erro">{erro}</p>
          : minha && !trocando ? (
            <>
              <div className="ct-ingresso" ref={ingresso} tabIndex={-1}>
                <small>Lugar guardado na estreia</small>
                <strong>{minha.nome}</strong>
                <b>{minha.poltrona}</b>
                <span>Fila {minha.poltrona[0]}, poltrona {minha.poltrona.slice(1)}<br />Sessão {minha.sessao}</span>
              </div>
              <p>Quando a estreia for marcada, a gente te avisa no e-mail da tua conta.</p>
              <div className="ct-bts">
                <button className="ct-bt" disabled={img === 'indo'} onClick={async () => { setImg('indo'); try { await compartilha(minha); setImg(''); } catch { setImg('erro'); } }}>{img === 'indo' ? 'Imprimindo...' : 'Postar meu ingresso'}</button>
                <button className="ct-lk" onClick={() => { setTrocando(true); setSel(minha.poltrona); }}>Trocar de poltrona</button>
              </div>
              {img === 'erro' && <p className="ct-erro">A imagem não saiu. Tenta de novo.</p>}
            </>
          ) : !sel ? (
            <p className="ct-cta"><b>{livres === LUGARES ? 'A sala tá vazia. Senta primeiro.' : `${livres} ${livres === 1 ? 'lugar livre' : 'lugares livres'} na sessão ${sala.sessao}.`}</b> Toca numa poltrona pra marcar.</p>
          ) : isLoaded && isSignedIn ? (
            <form onSubmit={guarda}>
              <b className="ct-num">{sel}</b>
              <label>Nome no ingresso<input value={valor} maxLength={40} onChange={e => setNome(e.target.value)} required minLength={2} autoComplete="name" /></label>
              <button className="ct-bt" disabled={indo}>{indo ? 'Guardando...' : 'Guardar meu lugar'}</button>
              {trocando && <button type="button" className="ct-lk" onClick={() => { setTrocando(false); setSel(''); }}>Ficar na {minha.poltrona}</button>}
            </form>
          ) : (
            <div className="ct-entra">
              <b className="ct-num">{sel}</b>
              <p>Essa tá livre. Entra na tua conta do site pra ela ficar no teu nome.</p>
              <button className="ct-bt" onClick={() => navigate(`/auth?next=${encodeURIComponent(`/cine-tattoo?poltrona=${sel}`)}`)}>Entrar e guardar a {sel}</button>
            </div>
          )}
        {erro && !sala?.fechada && <p className="ct-erro" role="alert">{erro}</p>}
      </div>
    </section>
  );
}

export default function CineTattoo({ Header }) {
  useEffect(() => { const t = document.title; document.title = 'Cine Tattoo: filmes de tatuagem | Mestres da Tattoo'; return () => { document.title = t; }; }, []);
  return (
    <div className="ct">
      <Header />
      <main>
        <section className="ct-hero">
          <Sala />
          <div className="ct-abre">
            <h1>O cinema da&nbsp;tatuagem</h1>
            <p>Filme de tattoo na tua tela por R$&nbsp;20. E o dinheiro que entra vai pra doações e campanhas.</p>
            <a className="ct-bt" href="#plateia">Escolher minha poltrona</a>
          </div>
        </section>

        <section className="ct-cartaz">
          <div className="ct-txt">
            <h2>Em breve no cartaz</h2>
            <p>Cada ingresso custa R$&nbsp;20 e vale pra um filme. Pagou no PIX, tu tem 30 dias pra assistir quantas vezes quiser.</p>
          </div>
          <div className="ct-posters">
            {FILMES.map(f => (
              <article key={f.id}>
                <div className="ct-vitrine"><img src={f.capa} alt={f.alt} loading="lazy" width="960" height="1280" /></div>
                <h3>{f.titulo}</h3>
                <p>{f.sinopse}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="ct-causa">
          <p>Tu assiste um filme.<br />Alguém recebe ajuda.</p>
          <span>O dinheiro dos ingressos do Cine Tattoo vai pra doações e campanhas.</span>
        </section>

        <Plateia />

        <section className="ct-diretor">
          <img src="/cine/sala-v.webp" alt="" loading="lazy" />
          <div>
            <h2>Tem um filme de tattoo parado na gaveta?</h2>
            <p>Documentário, curta ou longa: se o filme é teu, chama a gente e vamos conversar sobre a exibição.</p>
            <a className="ct-bt" href={WHATS} target="_blank" rel="noreferrer">Oferecer meu filme no WhatsApp</a>
          </div>
        </section>
      </main>
    </div>
  );
}
