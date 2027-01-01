import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth, useUser } from '@clerk/clerk-react';
import { trackAction } from './analytics';
import { FILAS, POR_FILA, LUGARES, poltronaValida } from './cineSala';
import { SESSAO, VENDA, preVenda } from './cineVenda';
import './CineTattoo.css';

// ===== FILMES =====  Pra revelar um filme: troque titulo e sinopse e, se tiver, a capa.
const FILMES = [
  { id: 2, capa: '/cine/brasilia-visceral.webp', alt: 'Capa do documentário Brasília Visceral: pôr do sol na ponte JK e potes de tinta de tatuagem', titulo: 'Brasília Visceral', trailer: '/cine/brasilia-visceral-trailer.mp4', thumb: '/cine/brasilia-tela.webp',
    sinopse: 'Teve um tempo em que tatuado era tratado como bandido. Quem tatuava em Brasília nessa época conta como encarou o preconceito, fez as próprias agulhas e levantou a cena da cidade.', ficha: 'Documentário, 1h04. Produção André Graffiti.' },
  { id: 3, capa: '/cine/tattoo-nation.webp', alt: 'Costas tatuadas em preto e cinza com o rosto de um palhaço de óculos na testa', titulo: 'Tattoo Nation', trailer: '/cine/tattoo-nation-trailer.mp4', thumb: '/cine/tattoo-nation-tela.webp',
    sinopse: 'A história do preto e cinza contada por quem fez: Freddy Negrete, Jack Rudy, Charlie Cartwright, Ed Hardy, Mark Mahoney e Mister Cartoon.', ficha: 'Documentário, 2013, 1h26. Direção Eric Schwartz.' },
  { id: 1, capa: '/cine/cartaz-1.webp', alt: 'Braço tatuado com claquete, câmera e rolo de filme sob a luz do projetor', titulo: 'Título em segredo', sinopse: 'Produção do Mestres da Tattoo. Tá sendo filmado agora.' },
];
const ABRE = VENDA[SESSAO]; // o filme da sala com poltrona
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

function Trailer({ filme, fechar }) {
  const d = useRef(null);
  useEffect(() => { if (!d.current.open) { d.current.showModal(); trackAction('cine_trailer', filme.titulo); } }, [filme]);
  return (
    <dialog className="ct-trailer" ref={d} aria-label={`Trailer de ${filme.titulo}`} onClose={fechar} onClick={e => { if (e.target === d.current) fechar(); }}>
      <video src={filme.trailer} poster={filme.thumb} controls autoPlay playsInline />
      <div><strong>{filme.titulo}</strong><button className="ct-lk" onClick={fechar}>Fechar</button></div>
    </dialog>
  );
}

function Sala({ assistir, pausa }) {
  const palco = useRef(null), filme = useRef(null), po = useRef(null), tela = useRef(null);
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
    // Contagem, nome, trailer inteiro (sem som), nome, trailer... Sem vídeo, passam os cartazes.
    const v = tela.current; let t, vivo = true;
    const espera = (ms) => new Promise(ok => { t = setTimeout(ok, ms); });
    const carregou = (c) => { const im = filme.current?.querySelector(`[data-cena="${c}"] img`); return im?.complete && im.naturalWidth > 0; };
    const passaTrailer = async () => {
      v.currentTime = 0;
      try { await v.play(); } catch { if (!pausado.current) return false; }
      if (!vivo) return true;
      setCena('film');
      await new Promise(ok => { v.onended = ok; v.onerror = ok; });
      return true;
    };
    (async () => {
      for (const n of ['3', '2', '1']) { setCena(n); await espera(800); }
      while (vivo) {
        setCena('nome'); await espera(3200);
        if (!vivo) return;
        if (await passaTrailer()) continue;
        for (const c of ['c2', 'c1']) if (vivo && carregou(c)) { setCena(c); await espera(2600); }
      }
    })();
    return () => { vivo = false; clearTimeout(t); v.onended = v.onerror = null; v.pause(); };
  }, []);

  // O trailer da tela para quando sai de vista ou quando abre a versão com som
  const pausado = useRef(false), visivel = useRef(true);
  useEffect(() => {
    const v = tela.current;
    const ajusta = () => {
      const para = pausa || !visivel.current;
      if (para === pausado.current) return;
      pausado.current = para;
      if (para) v.pause(); else if (v.currentTime > 0 && !v.ended) v.play().catch(() => {});
    };
    ajusta();
    const io = new IntersectionObserver(([e]) => { visivel.current = e.isIntersecting; ajusta(); }); io.observe(palco.current);
    return () => io.disconnect();
  }, [pausa]);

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
        <div className="ct-filme" ref={filme} onClick={assistir} title="Assistir trailer com som" style={{ width: PW, height: PH }}>
          <div className={`ct-quadro cont ${/^\d$/.test(cena) ? 'on' : ''}`}><span key={cena}>{/^\d$/.test(cena) ? cena : '1'}</span></div>
          <div className={`ct-quadro nome ${cena === 'nome' ? 'on' : ''}`}><span>Cine</span><span>Tattoo</span></div>
          <div className={`ct-quadro art ${cena === 'film' ? 'on' : ''}`}><video ref={tela} src="/cine/brasilia-visceral-tela.mp4" muted playsInline preload="auto" tabIndex={-1} /></div>
          <div data-cena="c2" className={`ct-quadro art ${cena === 'c2' ? 'on' : ''}`}><img src="/cine/brasilia-tela.webp" alt="" /></div>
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
  x.font = '600 34px "Bricolage Grotesque"'; x.fillText(`Estreia, ${ABRE.dia}`, X + 74, Y + 100);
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

async function api(body, token, rota = '/api/cine') {
  const r = await fetch(rota, { method: body ? 'POST' : 'GET', headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => { throw new Error('A plateia não respondeu. Tenta de novo em um minuto.'); });
  if (!r.ok) throw Object.assign(new Error(j.error || 'Deu ruim. Tenta de novo.'), { sala: j.ocupadas ? j : null });
  return j;
}

// ===== SESSÃO =====  O filme de verdade, pra quem tem ingresso
function Sessao({ filme, url, fechar }) {
  const d = useRef(null), v = useRef(null);
  const [erro, setErro] = useState('');
  useEffect(() => {
    if (!d.current.open) d.current.showModal();
    const el = v.current, onde = `cine-parou-${filme.id}`;
    let hls, vivo = true, salvo = 0;
    const falhou = () => vivo && setErro('O filme parou de carregar. Sai da sessão e abre de novo: ele volta de onde tu parou.');
    const volta = () => { try { const t = Number(localStorage.getItem(onde)); if (t > 30 && t < el.duration - 60) el.currentTime = t; } catch { /* sem memória no navegador */ } };
    const guarda = () => { if (Math.abs(el.currentTime - salvo) < 5) return; salvo = el.currentTime; try { localStorage.setItem(onde, String(Math.floor(salvo))); } catch { /* idem */ } };
    el.addEventListener('loadedmetadata', volta, { once: true }); el.addEventListener('timeupdate', guarda);
    (async () => {
      const { default: Hls } = await import('hls.js/light');
      if (!vivo) return;
      if (Hls.isSupported()) {
        let tentou = false;
        hls = new Hls({ maxBufferLength: 40, maxMaxBufferLength: 60, maxBufferSize: 12e6 });
        hls.on(Hls.Events.ERROR, (_, e) => { if (!e.fatal) return; if (e.type === Hls.ErrorTypes.MEDIA_ERROR && !tentou) { tentou = true; hls.recoverMediaError(); } else falhou(); });
        hls.loadSource(url); hls.attachMedia(el);
      } else { el.addEventListener('error', falhou); el.src = url; } // iPhone toca direto
      el.play().catch(() => {});
    })().catch(falhou);
    return () => { vivo = false; hls?.destroy(); el.removeAttribute('src'); el.load(); };
  }, [url, filme.id]);
  return (
    <dialog className="ct-trailer" ref={d} aria-label={`Filme ${filme.titulo}`} onClose={fechar}>
      <video ref={v} controls playsInline controlsList="nodownload" onContextMenu={e => e.preventDefault()} />
      {erro && <p className="ct-erro" role="alert">{erro}</p>}
      <div><strong>{filme.titulo}</strong><button className="ct-lk" onClick={fechar}>Sair da sessão</button></div>
    </dialog>
  );
}

// ===== BILHETERIA =====
function useBilheteria() {
  const [q, setQ] = useSearchParams();
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const [b, setB] = useState({ aberta: [], meus: [] });
  const [aviso, setAviso] = useState('');
  const compra = q.get('compra');
  useEffect(() => {
    if (!isLoaded) return;
    let vivo = true, t;
    const busca = async (vez = 0) => {
      try {
        const volta = compra && isSignedIn;
        const j = await api(volta ? { conferir: compra } : null, isSignedIn ? await getToken() : null, '/api/cine-ingresso');
        if (!vivo) return;
        setB(j);
        if (!volta) return;
        if (j.status === 'pendente' && vez < 20) { setAviso('Esperando o pagamento cair. Pode deixar essa página aberta.'); t = setTimeout(() => busca(vez + 1), 4000); return; }
        setAviso({ pago: 'Pagamento confirmado. Teu ingresso tá liberado!', pendente: 'O pagamento ainda não caiu. Assim que cair, o ingresso aparece aqui na tua conta.', expirado: 'Essa compra expirou e nada foi cobrado. É só comprar de novo.' }[j.status] || 'Não achei essa compra na tua conta.');
        if (j.status === 'pago') { trackAction('cine_compra', compra.slice(-8)); setQ({}, { replace: true }); }
      } catch (e) { if (vivo && compra) setAviso(e.message); }
    };
    busca();
    return () => { vivo = false; clearTimeout(t); };
  }, [isLoaded, isSignedIn]); // eslint-disable-line react-hooks/exhaustive-deps
  return { ...b, aviso };
}
function Ingresso({ filme, bilheteria }) {
  const navigate = useNavigate();
  const { isSignedIn, getToken } = useAuth();
  const [indo, setIndo] = useState(false);
  const [erro, setErro] = useState('');
  const [sessao, setSessao] = useState(null);
  const meu = bilheteria.meus.find(i => i.filme === filme.id);
  const espera = preVenda(filme.id);
  async function assiste() {
    setErro(''); setIndo(true); trackAction('cine_assistir', filme.titulo);
    try { const j = await api({ assistir: filme.id }, await getToken(), '/api/cine-ingresso'); setSessao(j.url); }
    catch (e) { setErro(e.message); }
    setIndo(false);
  }
  if (meu && espera) return <p className="ct-aviso">Teu ingresso tá garantido. O filme abre aqui dia {VENDA[filme.id].dia}.</p>;
  if (meu) return <>
    <p className="ct-ficha">Teu ingresso vale até {new Date(meu.vale_ate).toLocaleDateString('pt-BR')}.</p>
    <button className="ct-bt" disabled={indo} onClick={assiste}>{indo ? 'Apagando as luzes...' : 'Assistir agora'}</button>
    {erro && <p className="ct-erro" role="alert">{erro}</p>}
    {sessao && <Sessao filme={filme} url={sessao} fechar={() => setSessao(null)} />}
  </>;
  if (!bilheteria.aberta.includes(filme.id)) return null;
  if (filme.id === SESSAO) return <a className="ct-bt" href="#plateia">Escolher poltrona, R$&nbsp;20</a>;
  async function compra() {
    if (!isSignedIn) { navigate('/auth?next=' + encodeURIComponent('/cine-tattoo')); return; }
    setErro(''); setIndo(true); trackAction('cine_comprar', filme.titulo);
    try { const j = await api({ filme: filme.id }, await getToken(), '/api/cine-ingresso'); window.location.assign(j.url); }
    catch (e) { setErro(e.message); setIndo(false); }
  }
  return <><button className="ct-bt" disabled={indo} onClick={compra}>{indo ? 'Abrindo o pagamento...' : 'Comprar ingresso, R$\u00a020'}</button>{erro && <p className="ct-erro" role="alert">{erro}</p>}</>;
}

// ===== PLATEIA =====
function Plateia({ bilheteria }) {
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
  }, [isSignedIn, bilheteria.meus.length]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (q.get('poltrona') || q.get('compra')) document.getElementById('plateia')?.scrollIntoView(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const minha = sala?.minha;
  const ocup = new Set((sala?.ocupadas || []).filter(p => p !== minha?.poltrona));
  const escolhida = minha && !trocando ? minha.poltrona : sel;
  const valor = nome ?? minha?.nome ?? user?.fullName ?? '';
  const pago = !!sala?.pago, vende = bilheteria.aberta.includes(SESSAO);
  const livres = LUGARES - (sala?.ocupadas?.length || 0);

  async function paga(poltrona) {
    setErro(''); setIndo(true); trackAction('cine_comprar', poltrona);
    try { const j = await api({ filme: SESSAO, poltrona, nome: valor }, await getToken(), '/api/cine-ingresso'); window.location.assign(j.url); }
    catch (x) { setErro(x.message); if (x.sala) { setSala(x.sala); setSel(''); } setIndo(false); }
  }
  async function guarda(e) {
    e.preventDefault();
    if (!pago) { paga(sel); return; }
    setErro(''); setIndo(true);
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
        <p>A estreia é dia {ABRE.dia}, com o {ABRE.titulo}. A poltrona custa R$&nbsp;20 e já é o teu ingresso: a partir da estreia, tu tem 30 dias pra assistir.</p>
        {bilheteria.aviso && <p className="ct-aviso" role="status">{bilheteria.aviso}</p>}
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
                <small>{pago ? `Estreia, ${ABRE.dia}` : 'Falta pagar'}</small>
                <strong>{minha.nome}</strong>
                <b>{minha.poltrona}</b>
                <span>Fila {minha.poltrona[0]}, poltrona {minha.poltrona.slice(1)}<br />Sessão {minha.sessao}</span>
              </div>
              <p>{pago ? `Ingresso pago. O filme abre aqui nesta página dia ${ABRE.dia}.` : 'Essa poltrona foi marcada antes da venda abrir. Paga o ingresso pra ela ficar garantida.'}</p>
              {!pago && vende && <button className="ct-bt" disabled={indo} onClick={() => paga(minha.poltrona)}>{indo ? 'Abrindo o pagamento...' : 'Pagar R$\u00a020'}</button>}
              {pago && <div className="ct-bts">
                <button className="ct-bt" disabled={img === 'indo'} onClick={async () => { setImg('indo'); try { await compartilha(minha); setImg(''); } catch { setImg('erro'); } }}>{img === 'indo' ? 'Imprimindo...' : 'Postar meu ingresso'}</button>
                <button className="ct-lk" onClick={() => { setTrocando(true); setSel(minha.poltrona); }}>Trocar de poltrona</button>
              </div>}
              {img === 'erro' && <p className="ct-erro">A imagem não saiu. Tenta de novo.</p>}
            </>
          ) : !sel ? (
            <p className="ct-cta"><b>{livres === LUGARES ? 'A sala tá vazia. Senta primeiro.' : `${livres} ${livres === 1 ? 'lugar livre' : 'lugares livres'} na sessão ${sala.sessao}.`}</b> {pago ? 'Teu ingresso tá pago. Toca na poltrona que tu quer.' : 'Toca numa poltrona pra escolher.'}</p>
          ) : !pago && !vende ? (
            <p className="ct-cta"><b>A venda tá fechada agora.</b> Volta daqui a pouco.</p>
          ) : isLoaded && isSignedIn ? (
            <form onSubmit={guarda}>
              <b className="ct-num">{sel}</b>
              <label>Nome no ingresso<input value={valor} maxLength={40} onChange={e => setNome(e.target.value)} required minLength={2} autoComplete="name" /></label>
              <button className="ct-bt" disabled={indo}>{pago ? (indo ? 'Guardando...' : 'Guardar meu lugar') : (indo ? 'Abrindo o pagamento...' : 'Pagar R$\u00a020 e garantir')}</button>
              {trocando && <button type="button" className="ct-lk" onClick={() => { setTrocando(false); setSel(''); }}>Ficar na {minha.poltrona}</button>}
            </form>
          ) : (
            <div className="ct-entra">
              <b className="ct-num">{sel}</b>
              <p>Essa tá livre. Entra na tua conta do site e paga R$&nbsp;20 pra ela ficar no teu nome.</p>
              <button className="ct-bt" onClick={() => navigate(`/auth?next=${encodeURIComponent(`/cine-tattoo?poltrona=${sel}`)}`)}>Entrar e comprar a {sel}</button>
            </div>
          )}
        {erro && !sala?.fechada && <p className="ct-erro" role="alert">{erro}</p>}
      </div>
    </section>
  );
}

export default function CineTattoo({ Header }) {
  useEffect(() => { const t = document.title; document.title = 'Cine Tattoo: filmes de tatuagem | Mestres da Tattoo'; return () => { document.title = t; }; }, []);
  const [trailer, setTrailer] = useState(null);
  const bilheteria = useBilheteria();
  return (
    <div className="ct">
      <Header />
      {trailer && <Trailer filme={trailer} fechar={() => setTrailer(null)} />}
      <main>
        <section className="ct-hero">
          <Sala assistir={() => setTrailer(FILMES[0])} pausa={!!trailer} />
          <div className="ct-abre">
            <h1>O cinema da&nbsp;tatuagem</h1>
            <p>Estreia dia {ABRE.dia}. Filme de tattoo na tua tela por R$&nbsp;20, e o dinheiro que entra vai pra doações e campanhas.</p>
            <div className="ct-bts"><a className="ct-bt" href="#plateia">Escolher minha poltrona</a><button className="ct-bt sec" onClick={() => setTrailer(FILMES[0])}>Assistir trailer</button></div>
          </div>
        </section>

        <section className="ct-cartaz">
          <div className="ct-txt">
            <h2>No cartaz</h2>
            <p>Cada ingresso custa R$&nbsp;20 e vale pra um filme. Tu tem 30 dias pra assistir quantas vezes quiser.</p>
            {bilheteria.aviso && <p className="ct-aviso" role="status">{bilheteria.aviso}</p>}
          </div>
          <div className="ct-posters">
            {FILMES.map(f => (
              <article key={f.id}>
                <div className="ct-vitrine"><img src={f.capa} alt={f.alt} loading="lazy" width="960" height="1280" /></div>
                <h3>{f.titulo}</h3>
                {preVenda(f.id) && <p className="ct-dia">Estreia dia {VENDA[f.id].dia}</p>}
                <p>{f.sinopse}</p>
                {f.ficha && <p className="ct-ficha">{f.ficha}</p>}
                {f.trailer && <button className="ct-bt sec" onClick={() => setTrailer(f)}>Assistir trailer</button>}
                <Ingresso filme={f} bilheteria={bilheteria} />
              </article>
            ))}
          </div>
        </section>

        <section className="ct-causa">
          <p>Tu assiste um filme.<br />Alguém recebe ajuda.</p>
          <span>O dinheiro dos ingressos do Cine Tattoo vai pra doações e campanhas.</span>
        </section>

        <Plateia bilheteria={bilheteria} />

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
