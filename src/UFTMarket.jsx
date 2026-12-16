// UFT · MERCADO DE CARTAS (Arcanos da Tinta)
// Cada carta tem um valor pela raridade. O vendedor anuncia dentro da faixa,
// o comprador paga por PIX (Asaas) e o vendedor recebe 70% em Tinta na carteira.
import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { DECK } from './uftDeck';

const RAR_LABEL = { comum: 'Comum', rara: 'Rara', epica: 'Épica', lendaria: 'Lendária', ultra: 'Ultra' };
const RAR_COLOR = { comum: '#38e1ff', rara: '#a855f7', epica: '#c77dff', lendaria: '#ffd54a', ultra: '#ff5c5c' };
const RAR_ORDER = ['comum', 'rara', 'epica', 'lendaria', 'ultra'];
const FAIXA = {
  comum: [50, 300], rara: [100, 600], epica: [300, 1800], lendaria: [1500, 9000], ultra: [15000, 90000],
};
const PCT_VENDEDOR = 70;

function walletToken() {
  try {
    let t = localStorage.getItem('uft_wallet');
    if (!t) {
      t = (crypto.randomUUID() + crypto.randomUUID()).replace(/-/g, '');
      localStorage.setItem('uft_wallet', t);
    }
    return t;
  } catch { return ''; }
}
const brl = (cents) => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

async function marketApi(q, body) {
  const url = '/api/uft-market' + (q || '');
  const r = await fetch(url, body ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ wallet: walletToken(), ...body }),
  } : undefined);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || 'Não deu certo.'); e.status = r.status; e.data = j; throw e; }
  return j;
}

function CardMini({ cardKey, rarity, power, price, extra }) {
  const c = DECK[cardKey] || {};
  const cor = RAR_COLOR[rarity] || '#fff';
  const n = c.power || power || 0;
  return (
    <div style={{ width: '100%', maxWidth: 190, borderRadius: 12, padding: 7, display: 'flex', flexDirection: 'column', gap: 4, background: `linear-gradient(160deg,${cor},#0b0b0f 46%,${cor})`, boxShadow: `0 18px 40px rgba(0,0,0,.6), 0 0 30px ${cor}66` }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#0b0b0f', borderRadius: '6px 6px 2px 2px', padding: '.25rem .45rem' }}>
        <span style={{ fontFamily: 'Oswald,sans-serif', fontWeight: 700, fontSize: '.6rem', letterSpacing: '.16em', textTransform: 'uppercase', color: cor }}>{RAR_LABEL[rarity] || rarity}</span>
        <span style={{ fontFamily: 'Anton,Impact,sans-serif', fontSize: '.9rem', background: cor, color: '#000', borderRadius: 999, padding: '0 .45rem', lineHeight: 1.35 }}>{n}</span>
      </div>
      <div style={{ flex: 1, minHeight: 96, borderRadius: 3, background: '#111 center/cover', boxShadow: `inset 0 0 0 2px #000,inset 0 0 0 3px ${cor}` }} />
      <div style={{ background: '#0b0b0f', padding: '.3rem .45rem 0', fontFamily: 'Anton,Impact,sans-serif', fontSize: '.95rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.name || cardKey}</div>
      <div style={{ background: '#0b0b0f', borderRadius: '2px 2px 6px 6px', padding: '.2rem .45rem', fontSize: '.72rem', fontWeight: 900, color: cor }}>{price != null ? brl(price) : c.fn || ''}</div>
      {extra}
    </div>
  );
}

export function UFTMarket({ Header }) {
  const [tab, setTab] = useState('mercado');
  const [listings, setListings] = useState([]);
  const [owned, setOwned] = useState([]);
  const [myListings, setMyListings] = useState([]);
  const [ready, setReady] = useState(true);
  const [filtro, setFiltro] = useState('todas');
  const [msg, setMsg] = useState('');
  const [erro, setErro] = useState('');
  const [busy, setBusy] = useState(false);
  const [vender, setVender] = useState(null);   // carta escolhida pra anunciar
  const [preco, setPreco] = useState('');
  const [pay, setPay] = useState(null);         // pedido PIX aberto
  const [payStatus, setPayStatus] = useState('pending');
  const [bal, setBal] = useState(null);
  const poll = useRef(null);

  const carregar = async () => {
    try {
      const [l, m] = await Promise.all([
        marketApi('?list=1'),
        marketApi('?mine=1&wallet=' + encodeURIComponent(walletToken())).catch(() => ({ owned: [], listings: [] })),
      ]);
      setListings(l.listings || []);
      setReady(l.ready !== false);
      setOwned(m.owned || []);
      setMyListings(m.listings || []);
    } catch (e) { setErro(e.message); }
  };

  useEffect(() => {
    carregar();
    fetch('/api/uft-pay?wallet=' + encodeURIComponent(walletToken()))
      .then(r => r.json()).then(j => { if (j && j.balance != null) setBal(j.balance); })
      .catch(() => {});
    return () => clearInterval(poll.current);
  }, []);

  // confere o PIX a cada 4s
  useEffect(() => {
    if (!pay) return;
    clearInterval(poll.current);
    poll.current = setInterval(async () => {
      try {
        const j = await marketApi('?order=' + pay.order.id + '&wallet=' + encodeURIComponent(walletToken()));
        setPayStatus(j.status);
        if (j.status === 'paid') {
          clearInterval(poll.current);
          setMsg('Pagamento confirmado! A carta já está na tua coleção.');
          setPay(null);
          carregar();
        } else if (j.status === 'refund') {
          clearInterval(poll.current);
          setErro('Essa carta foi vendida antes. Fala com o suporte pra devolver o PIX.');
          setPay(null);
        }
      } catch { /* tenta de novo */ }
    }, 4000);
    return () => clearInterval(poll.current);
  }, [pay]);

  const abrirVenda = (c) => {
    const f = FAIXA[c.rarity] || FAIXA.comum;
    setVender(c); setPreco((f[1] / 100).toFixed(2)); setMsg(''); setErro('');
  };

  const anunciar = async () => {
    if (!vender) return;
    const cents = Math.round(Number(String(preco).replace(',', '.')) * 100);
    const f = FAIXA[vender.rarity] || FAIXA.comum;
    if (!cents || cents < f[0] || cents > f[1]) {
      setErro(`Preço entre ${brl(f[0])} e ${brl(f[1])} para carta ${RAR_LABEL[vender.rarity]}.`);
      return;
    }
    setBusy(true); setErro('');
    try {
      await marketApi('', { action: 'list', owned_id: vender.id, price_brl_cents: cents });
      setMsg('Carta anunciada! Agora é só esperar alguém comprar.');
      setVender(null);
      carregar();
      setTab('minhas');
    } catch (e) { setErro(e.message); }
    setBusy(false);
  };

  const cancelar = async (l) => {
    if (!confirm('Tirar essa carta do mercado?')) return;
    setBusy(true); setErro('');
    try { await marketApi('', { action: 'cancel', listing_id: l.id }); setMsg('Anúncio cancelado. A carta voltou pra tua coleção.'); carregar(); }
    catch (e) { setErro(e.message); }
    setBusy(false);
  };

  const comprar = async (l) => {
    setBusy(l.id); setErro(''); setMsg('');
    try {
      const j = await marketApi('', { action: 'buy', listing_id: l.id });
      setPay({ ...j, listing: l });
      setPayStatus('pending');
    } catch (e) { setErro(e.message); }
    setBusy(false);
  };

  const todas = filtro === 'todas' ? listings : listings.filter(l => l.rarity === filtro);
  const aVenda = owned.filter(c => !c.market_listing_id);
  const c = vender ? DECK[vender.card_key] : null;
  const faixaAtual = vender ? (FAIXA[vender.rarity] || FAIXA.comum) : null;

  return (
    <div style={{ minHeight: '100vh', background: '#030305', color: '#fff' }}>
      {Header && <Header />}

      <section style={{ padding: '7.5rem 1.2rem 1rem', textAlign: 'center' }}>
        <Link to="/uft/album" style={{ textDecoration: 'none', color: '#ffcc0d', fontWeight: 900, letterSpacing: '.2em', textTransform: 'uppercase', fontSize: '.7rem' }}>← Meu álbum</Link>
        <h1 style={{ fontFamily: 'Anton,Impact,sans-serif', fontSize: 'clamp(2.6rem,9vw,5rem)', lineHeight: '.85', margin: '.6rem 0 .4rem', background: 'linear-gradient(180deg,#fffbe8,#ffe08a 22%,#c8901a 46%,#5c3d04 50%,#e9b43a 56%,#fff0b8 78%,#b07a12 100%)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>MERCADO</h1>
        <p style={{ margin: 0, color: 'rgba(255,255,255,.75)', fontSize: '.95rem' }}>Compra e venda de Arcanos entre jogadores · pagamento por PIX</p>
        {bal != null && <p style={{ margin: '.6rem 0 0', fontWeight: 900, color: '#ffcc0d', fontSize: '.9rem' }}>🖋️ Tua carteira: {brl(bal)} em Tinta</p>}
      </section>

      <div style={{ maxWidth: 1180, margin: '0 auto', padding: '1rem 1rem 5rem' }}>
        {!ready && <div style={{ background: 'rgba(255,107,107,.1)', border: '1px solid rgba(255,107,107,.4)', borderRadius: 12, padding: '.9rem 1.1rem', marginBottom: '1rem', fontWeight: 800 }}>
          O mercado está desligado: falta a chave do Supabase/Asaas na Vercel. Fala com o admin.
        </div>}
        {msg && <div style={{ background: 'rgba(34,197,94,.1)', border: '1px solid rgba(34,197,94,.45)', borderRadius: 12, padding: '.9rem 1.1rem', marginBottom: '1rem', fontWeight: 800 }}>{msg}</div>}
        {erro && <div style={{ background: 'rgba(255,107,107,.1)', border: '1px solid rgba(255,107,107,.45)', borderRadius: 12, padding: '.9rem 1.1rem', marginBottom: '1rem', fontWeight: 800 }}>{erro}</div>}

        <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap', marginBottom: '1.4rem' }}>
          <button onClick={() => setTab('mercado')} style={btnTab(tab === 'mercado')}>Cartas à venda ({listings.length})</button>
          <button onClick={() => setTab('minhas')} style={btnTab(tab === 'minhas')}>Minhas cartas ({aVenda.length})</button>
          {myListings.length > 0 && <button onClick={() => setTab('minhas')} style={btnTab(false)}>Meus anúncios ({myListings.length})</button>}
        </div>

        {tab === 'mercado' && (
          <>
            <div style={{ display: 'flex', gap: '.4rem', flexWrap: 'wrap', marginBottom: '1.2rem' }}>
              {['todas', ...RAR_ORDER].map(r => (
                <button key={r} onClick={() => setFiltro(r)} style={btnFiltro(filtro === r)}>
                  {r === 'todas' ? 'Todas' : RAR_LABEL[r]}
                </button>
              ))}
            </div>

            {todas.length === 0 ? (
              <div style={{ minHeight: 280, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', color: 'rgba(255,255,255,.6)', textAlign: 'center' }}>
                <div style={{ fontSize: '3rem' }}>🎴</div>
                <h3 style={{ margin: '.4rem 0' }}>Nenhuma carta à venda agora</h3>
                <p style={{ margin: 0 }}>Abre o teu pacote no fim da luta e sê o primeiro a anunciar.</p>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(170px,1fr))', gap: '1.4rem' }}>
                {todas.map(l => (
                  <div key={l.id}>
                    <CardMini cardKey={l.card_key} rarity={l.rarity} price={l.price_brl_cents} />
                    <button disabled={busy === l.id} onClick={() => comprar(l)} style={{ ...btnBuy, opacity: busy === l.id ? .5 : 1 }}>
                      {busy === l.id ? 'Abrindo PIX...' : `Comprar ${brl(l.price_brl_cents)}`}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {tab === 'minhas' && (
          <>
            {myListings.length > 0 && (
              <>
                <h3 style={h3}>Anúncios ativos</h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(170px,1fr))', gap: '1.4rem', marginBottom: '2.4rem' }}>
                  {myListings.map(l => (
                    <div key={l.id}>
                      <CardMini cardKey={l.card_key} rarity={l.rarity} price={l.price_brl_cents} extra={
                        <div style={{ background: '#0b0b0f', padding: '.2rem .45rem', fontSize: '.62rem', fontWeight: 900, color: l.status === 'reserved' ? '#ffcc0d' : '#22c55e', borderRadius: 4 }}>
                          {l.status === 'reserved' ? 'alguém pagando' : 'à venda'}
                        </div>
                      } />
                      <button onClick={() => cancelar(l)} style={btnGhost}>Cancelar venda</button>
                    </div>
                  ))}
                </div>
              </>
            )}

            <h3 style={h3}>Tua coleção</h3>
            {aVenda.length === 0 ? (
              <p style={{ color: 'rgba(255,255,255,.6)' }}>Nenhuma carta livre pra vender. Abre um pacote no fim da luta ou cancela um anúncio.</p>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(170px,1fr))', gap: '1.4rem' }}>
                {aVenda.map(c2 => (
                  <div key={c2.id}>
                    <CardMini cardKey={c2.card_key} rarity={c2.rarity} power={c2.power} extra={
                      <div style={{ background: '#0b0b0f', padding: '.2rem .45rem', fontSize: '.6rem', color: 'rgba(255,255,255,.6)', borderRadius: 4 }}>
                        vale de {brl((FAIXA[c2.rarity] || FAIXA.comum)[0])} a {brl((FAIXA[c2.rarity] || FAIXA.comum)[1])}
                      </div>
                    } />
                    <button onClick={() => abrirVenda(c2)} style={btnBuy}>Anunciar</button>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        <div style={{ marginTop: '3rem', padding: '1.1rem 1.2rem', border: '1px solid rgba(255,204,13,.25)', borderRadius: 12, background: 'rgba(255,204,13,.05)', fontSize: '.82rem', lineHeight: 1.6, color: 'rgba(255,255,255,.8)' }}>
          <b style={{ color: '#ffcc0d' }}>Valor das cartas</b><br />
          Comum {brl(50)} – {brl(300)} · Rara {brl(100)} – {brl(600)} · Épica {brl(300)} – {brl(1800)} · Lendária {brl(1500)} – {brl(9000)} · Ultra {brl(15000)} – {brl(90000)}<br />
          Você anuncia dentro da faixa da raridade. Na venda, {PCT_VENDEDOR}% vai pro vendedor (em Tinta na carteira) e 30% fica pra plataforma cobrir a taxa do PIX.<br />
          <span style={{ color: 'rgba(255,255,255,.55)' }}>Cartas mais raras são mais difíceis de sair no pacote — por isso valem mais.</span>
        </div>
      </div>

      {/* -------- modal: anunciar -------- */}
      {vender && (
        <div style={overlay} onClick={() => !busy && setVender(null)}>
          <div style={modal} onClick={e => e.stopPropagation()}>
            <h3 style={{ fontFamily: 'Anton,Impact', fontSize: '1.6rem', margin: '0 0 .2rem' }}>Anunciar carta</h3>
            <p style={{ margin: '0 0 1rem', color: 'rgba(255,255,255,.7)', fontSize: '.85rem' }}>{c?.name || vender.card_key} · {RAR_LABEL[vender.rarity]}</p>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1rem' }}><CardMini cardKey={vender.card_key} rarity={vender.rarity} power={vender.power} price={Math.round(Number(String(preco).replace(',', '.') || 0) * 100) || null} /></div>
            <label style={{ display: 'block', fontWeight: 900, fontSize: '.8rem', marginBottom: '.3rem' }}>Teu preço (R$)</label>
            <input value={preco} onChange={e => setPreco(e.target.value)} inputMode="decimal" style={input} />
            <p style={{ fontSize: '.72rem', color: 'rgba(255,255,255,.55)', margin: '.4rem 0 1rem' }}>
              Faixa da raridade: {brl(faixaAtual[0])} a {brl(faixaAtual[1])} · tu recebe ~{brl(Math.round((Math.round(Number(String(preco).replace(',', '.') || 0) * 100)) * PCT_VENDEDOR / 100))} em Tinta
            </p>
            <div style={{ display: 'flex', gap: '.6rem' }}>
              <button onClick={anunciar} disabled={busy} style={{ ...btnBuy, marginTop: 0, flex: 1, opacity: busy ? .5 : 1 }}>{busy ? 'Anunciando...' : 'Colocar à venda'}</button>
              <button onClick={() => setVender(null)} style={{ ...btnGhost, marginTop: 0, flex: 1 }}>Cancelar</button>
            </div>
          </div>
        </div>
      )}

      {/* -------- modal: PIX -------- */}
      {pay && (
        <div style={overlay} onClick={() => setPay(null)}>
          <div style={modal} onClick={e => e.stopPropagation()}>
            <h3 style={{ fontFamily: 'Anton,Impact', fontSize: '1.5rem', margin: '0 0 .2rem' }}>Pagar com PIX</h3>
            <p style={{ margin: '0 0 1rem', color: 'rgba(255,255,255,.7)', fontSize: '.85rem' }}>
              {DECK[pay.listing?.card_key]?.name || 'Carta'} · {brl(pay.order?.price_brl_cents || 0)}
            </p>
            {pay.pix?.encodedImage
              ? <img src={'data:image/png;base64,' + pay.pix.encodedImage} alt="QR Code PIX" style={{ width: '100%', maxWidth: 240, display: 'block', margin: '0 auto .8rem', borderRadius: 12, background: '#fff' }} />
              : <p style={{ color: '#ffcc0d' }}>QR indisponível — usa o código copia e cola abaixo.</p>}
            {pay.pix?.payload && (
              <>
                <textarea readOnly value={pay.pix.payload} style={{ ...input, height: 82, fontSize: '.68rem', resize: 'none' }} onFocus={e => e.target.select()} />
                <button onClick={() => { navigator.clipboard.writeText(pay.pix.payload).then(() => setMsg('Código PIX copiado!')).catch(() => {}); }} style={{ ...btnGhost, marginTop: '.5rem' }}>Copiar código PIX</button>
              </>
            )}
            <p style={{ margin: '1rem 0 0', fontWeight: 900, fontSize: '.85rem', color: payStatus === 'paid' ? '#22c55e' : '#ffcc0d' }}>
              {payStatus === 'paid' ? '● Pago! Carta transferida.' : '⏳ Esperando o pagamento... (atualiza sozinho)'}
            </p>
            <button onClick={() => setPay(null)} style={{ ...btnGhost, marginTop: '.8rem' }}>Fechar</button>
          </div>
        </div>
      )}
    </div>
  );
}

const btnTab = (on) => ({ padding: '.55rem 1rem', borderRadius: 999, fontWeight: 900, fontSize: '.8rem', cursor: 'pointer', border: '1px solid ' + (on ? '#ffcc0d' : 'rgba(255,255,255,.18)'), background: on ? '#ffcc0d' : 'transparent', color: on ? '#000' : 'rgba(255,255,255,.8)' });
const btnFiltro = (on) => ({ padding: '.4rem .85rem', borderRadius: 999, fontWeight: 800, fontSize: '.75rem', textTransform: 'uppercase', cursor: 'pointer', border: '1px solid ' + (on ? '#ffcc0d' : 'rgba(255,255,255,.15)'), background: on ? '#ffcc0d' : 'transparent', color: on ? '#000' : 'rgba(255,255,255,.75)' });
const btnBuy = { marginTop: '.55rem', width: '100%', padding: '.55rem', background: 'linear-gradient(180deg,#ff9a3c,#a33d00)', border: 'none', color: '#fff', borderRadius: 8, cursor: 'pointer', fontSize: '.78rem', fontWeight: 900 };
const btnGhost = { marginTop: '.55rem', width: '100%', padding: '.55rem', background: 'transparent', border: '1px solid rgba(255,255,255,.25)', color: '#fff', borderRadius: 8, cursor: 'pointer', fontSize: '.78rem', fontWeight: 800 };
const h3 = { color: '#ffcc0d', fontFamily: 'Anton,Impact', fontSize: '1.3rem', textTransform: 'uppercase', margin: '0 0 1rem' };
const overlay = { position: 'fixed', inset: 0, zIndex: 10000, background: 'rgba(0,0,0,.82)', backdropFilter: 'blur(6px)', display: 'grid', placeItems: 'center', padding: '1rem', overflow: 'auto' };
const modal = { width: 'min(420px,100%)', background: '#0a0a0d', border: '1px solid rgba(255,255,255,.15)', borderRadius: 16, padding: '1.3rem' };
const input = { width: '100%', padding: '.7rem .9rem', borderRadius: 10, border: '1px solid rgba(255,255,255,.2)', background: '#050507', color: '#fff', fontWeight: 800, fontSize: '1rem', boxSizing: 'border-box' };
