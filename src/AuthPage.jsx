// Login e cadastro do Mestres da Tattoo — tela própria (o Clerk continua cuidando da segurança por trás)
import { useState, useRef, Children, cloneElement, isValidElement } from 'react';
import { useSignIn, useSignUp, useClerk, useUser } from '@clerk/clerk-react';
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Camera, Mail, Lock, Phone, AtSign, User, Loader2 } from 'lucide-react';
import { uploadMedia } from './tattooweek/twData';

// Troca o botão "Entrar" do Clerk: leva pra nossa tela e volta pra mesma página depois
export function SignInButton({ children }) {
  const navigate = useNavigate();
  const loc = useLocation();
  const go = (e) => { e?.preventDefault?.(); navigate(`/auth?next=${encodeURIComponent(loc.pathname + loc.search)}`); };
  const child = Children.only(children);
  return isValidElement(child) ? cloneElement(child, { onClick: go }) : <button onClick={go}>Entrar</button>;
}

const ERR = {
  form_identifier_exists: 'Esse email já tem conta. Entra com ele.',
  form_identifier_not_found: 'Não achamos conta com esse email. Cria a tua!',
  form_password_incorrect: 'Senha errada. Tenta de novo ou entra com código no email.',
  form_password_pwned: 'Essa senha já vazou na internet. Escolhe outra.',
  form_password_length_too_short: 'A senha precisa ter pelo menos 8 caracteres.',
  form_password_not_strong_enough: 'Senha fraca. Mistura letras e números.',
  form_code_incorrect: 'Código errado. Confere no teu email.',
  verification_expired: 'O código expirou. Pede outro.',
  form_param_format_invalid: 'Algum campo está num formato inválido.',
  session_exists: 'Tu já está logado.',
  captcha_invalid: 'Não passou na verificação anti-robô. Recarrega a página e tenta de novo.',
};
const msgOf = (e) => {
  const x = e?.errors?.[0];
  return (x && (ERR[x.code] || x.longMessage || x.message)) || e?.message || 'Não deu certo agora. Tenta de novo.';
};
const normIg = (v) => (v || '').trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/[/?#].*$/, '').replace(/^@/, '').toLowerCase();
const onlyDigits = (v) => (v || '').replace(/\D/g, '');
const fmtPhone = (v) => {
  const d = onlyDigits(v).slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}`;
};

const CSS = `
.mt-auth{min-height:100vh;display:grid;grid-template-columns:1.05fr 1fr;background:#050608;color:#f5efe2;font-family:Inter,system-ui,sans-serif}
.mt-hero{position:relative;overflow:hidden;display:flex;flex-direction:column;justify-content:flex-end;padding:3rem;background:#000}
.mt-hero::before{content:'';position:absolute;inset:0;background:url(/assets/tarot/x0.webp) center/cover;opacity:.55;filter:saturate(1.1);animation:mtZoom 18s ease-in-out infinite alternate}
.mt-hero::after{content:'';position:absolute;inset:0;background:linear-gradient(180deg,rgba(5,6,8,.1) 0%,rgba(5,6,8,.55) 55%,#050608 100%),radial-gradient(circle at 70% 20%,rgba(238,195,88,.25),transparent 55%)}
@keyframes mtZoom{to{transform:scale(1.12) translate(-2%,-2%)}}
.mt-hero>*{position:relative;z-index:1}
.mt-hero img.logo{width:150px;margin-bottom:1.2rem;filter:drop-shadow(0 6px 20px rgba(0,0,0,.6))}
.mt-hero h1{font-family:Anton,Impact,sans-serif;font-size:clamp(2.4rem,4.6vw,4.4rem);line-height:.95;margin:0;letter-spacing:.01em;text-transform:uppercase}
.mt-hero h1 span{color:#eec358;text-shadow:0 0 40px rgba(238,195,88,.45)}
.mt-hero p{max-width:440px;color:rgba(245,239,226,.78);line-height:1.6;margin:.9rem 0 0}
.mt-perks{display:flex;gap:.6rem;flex-wrap:wrap;margin-top:1.3rem}
.mt-perks span{font-size:.78rem;font-weight:700;letter-spacing:.04em;padding:.45rem .8rem;border-radius:99px;background:rgba(238,195,88,.1);border:1px solid rgba(238,195,88,.35);color:#eec358}
.mt-side{display:flex;align-items:center;justify-content:center;padding:2.5rem 1.5rem;position:relative}
.mt-back{position:absolute;top:1.4rem;left:1.5rem;background:none;border:0;color:#eec358;display:flex;align-items:center;gap:.4rem;cursor:pointer;font-size:.95rem}
.mt-box{width:100%;max-width:440px}
.mt-tabs{display:grid;grid-template-columns:1fr 1fr;background:#0f1014;border:1px solid rgba(255,255,255,.08);border-radius:14px;padding:4px;margin-bottom:1.6rem}
.mt-tabs button{border:0;background:none;color:rgba(245,239,226,.6);padding:.75rem;border-radius:10px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;font-size:.8rem;cursor:pointer;transition:.2s}
.mt-tabs button.on{background:linear-gradient(180deg,#f4d27a,#c99a2e);color:#120d02;box-shadow:0 6px 20px rgba(238,195,88,.25)}
.mt-box h2{font-family:Anton,Impact,sans-serif;font-size:2rem;margin:0 0 .3rem;letter-spacing:.02em;text-transform:uppercase}
.mt-box .sub{color:rgba(245,239,226,.6);margin:0 0 1.4rem;font-size:.92rem}
.mt-f{display:grid;gap:.85rem}
.mt-in{position:relative}
.mt-in svg{position:absolute;left:14px;top:50%;transform:translateY(-50%);color:rgba(238,195,88,.75)}
.mt-in input{width:100%;box-sizing:border-box;padding:.95rem 1rem .95rem 2.7rem;background:#0d0e12;border:1px solid rgba(255,255,255,.1);border-radius:12px;color:#fff;font-size:1rem;outline:none;transition:.2s}
.mt-in input:focus{border-color:#eec358;box-shadow:0 0 0 3px rgba(238,195,88,.15)}
.mt-row{display:grid;grid-template-columns:1fr 1fr;gap:.85rem}
.mt-photo{display:flex;align-items:center;gap:1rem;padding:.8rem;border:1px dashed rgba(238,195,88,.4);border-radius:14px;cursor:pointer;background:rgba(238,195,88,.04)}
.mt-photo .av{width:64px;height:64px;border-radius:50%;flex:0 0 64px;display:grid;place-items:center;background:#15161b center/cover;border:2px solid #eec358;color:#eec358}
.mt-photo b{display:block;font-size:.95rem}.mt-photo small{color:rgba(245,239,226,.55)}
.mt-go{margin-top:.4rem;padding:1rem;border:0;border-radius:12px;cursor:pointer;font-weight:900;letter-spacing:.1em;text-transform:uppercase;font-size:.9rem;color:#120d02;background:linear-gradient(180deg,#f4d27a,#c99a2e);box-shadow:0 10px 30px rgba(238,195,88,.25);display:flex;align-items:center;justify-content:center;gap:.5rem}
.mt-go:disabled{opacity:.6;cursor:wait}
.mt-link{background:none;border:0;color:#eec358;cursor:pointer;font-size:.88rem;padding:0;text-decoration:underline}
.mt-err{background:rgba(239,68,68,.1);border:1px solid rgba(239,68,68,.4);color:#fca5a5;padding:.7rem .9rem;border-radius:10px;font-size:.88rem}
.mt-code{letter-spacing:.6em;text-align:center;font-size:1.6rem!important;padding-left:1rem!important;font-family:monospace}
.mt-legal{font-size:.75rem;color:rgba(245,239,226,.45);margin-top:1rem;line-height:1.5}
.mt-spin{animation:mtSpin 1s linear infinite}@keyframes mtSpin{to{transform:rotate(360deg)}}
@media(max-width:860px){.mt-auth{grid-template-columns:1fr}.mt-hero{min-height:34vh;padding:4.5rem 1.5rem 1.5rem}.mt-hero p,.mt-perks{display:none}.mt-row{grid-template-columns:1fr}}
`;

const In = ({ icon: Icon, ...p }) => <div className="mt-in"><Icon size={18} /><input {...p} /></div>;

export default function AuthPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  // aceita ?next=/rota (nossos botões) e ?redirect_url=... (redirecionamento automático do Clerk)
  const rawNext = params.get('next') || (() => { try { const u = new URL(params.get('redirect_url') || '', window.location.origin); return u.origin === window.location.origin ? u.pathname + u.search : '/'; } catch { return '/'; } })();
  const next = rawNext.startsWith('/') && !rawNext.startsWith('//') && !rawNext.startsWith('/auth') ? rawNext : '/';
  const { isSignedIn } = useUser();
  const clerk = useClerk();
  const { isLoaded: siOk, signIn, setActive: setActiveIn } = useSignIn();
  const { isLoaded: suOk, signUp, setActive: setActiveUp } = useSignUp();
  const [mode, setMode] = useState(params.get('modo') === 'criar' ? 'up' : 'in');
  const [step, setStep] = useState('form'); // form | code
  const [viaCode, setViaCode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [f, setF] = useState({ name: '', email: '', phone: '', ig: '', pass: '', code: '' });
  const [photo, setPhoto] = useState(null);
  const fileRef = useRef(null);
  const set = (k) => (e) => setF(x => ({ ...x, [k]: k === 'phone' ? fmtPhone(e.target.value) : e.target.value }));

  const done = async (sessionId, setActive) => {
    await setActive({ session: sessionId });
    try { if (f.name) localStorage.setItem('uft_nick', f.name.split(' ')[0]); } catch { /* sem storage */ }
    navigate(next, { replace: true });
  };

  // ---------- ENTRAR ----------
  const doSignIn = async (e) => {
    e.preventDefault(); setErr('');
    if (!siOk) return;
    setBusy(true);
    try {
      if (step === 'code') {
        const r = await signIn.attemptFirstFactor({ strategy: 'email_code', code: f.code.trim() });
        if (r.status === 'complete') return done(r.createdSessionId, setActiveIn);
        throw new Error('Falta uma etapa de segurança na tua conta. Fala com a gente.');
      }
      if (viaCode) {
        const si = await signIn.create({ identifier: f.email.trim() });
        const fac = si.supportedFirstFactors?.find(x => x.strategy === 'email_code');
        if (!fac) throw new Error('Entrar por código não está liberado pra essa conta. Usa a senha.');
        await signIn.prepareFirstFactor({ strategy: 'email_code', emailAddressId: fac.emailAddressId });
        setStep('code');
      } else {
        const r = await signIn.create({ identifier: f.email.trim(), password: f.pass });
        if (r.status === 'complete') return done(r.createdSessionId, setActiveIn);
        throw new Error('Falta uma etapa de segurança na tua conta. Entra com código no email.');
      }
    } catch (x) { setErr(msgOf(x)); }
    setBusy(false);
  };

  // ---------- CRIAR CONTA ----------
  const doSignUp = async (e) => {
    e.preventDefault(); setErr('');
    if (!suOk) return;
    if (step === 'form') {
      const name = f.name.trim(), ig = normIg(f.ig), phone = onlyDigits(f.phone);
      if (name.split(/\s+/).length < 1 || name.length < 2) return setErr('Coloca teu nome.');
      if (phone.length < 10) return setErr('Coloca teu celular com DDD.');
      if (ig && !/^[a-z0-9._]{2,30}$/.test(ig)) return setErr('Instagram inválido. Ex.: @teuperfil');
      if (f.pass.length < 8) return setErr('A senha precisa ter pelo menos 8 caracteres.');
    }
    setBusy(true);
    try {
      if (step === 'code') {
        const r = await signUp.attemptEmailAddressVerification({ code: f.code.trim() });
        if (r.status !== 'complete') throw new Error('Falta completar o cadastro. Confere os dados.');
        await setActiveUp({ session: r.createdSessionId });
        // foto de perfil no Clerk também (aparece no menu do usuário)
        if (photo?.file) { try { await clerk.user?.setProfileImage({ file: photo.file }); } catch { /* segue sem */ } }
        try { localStorage.setItem('uft_nick', f.name.trim().split(' ')[0]); } catch { /* */ }
        navigate(next, { replace: true });
        return;
      }
      const [firstName, ...rest] = f.name.trim().split(/\s+/);
      let photoUrl = null;
      if (photo?.file) { try { photoUrl = (await uploadMedia(photo.file, 'perfis')).url; } catch { /* foto é opcional */ } }
      await signUp.create({
        emailAddress: f.email.trim(),
        password: f.pass,
        firstName,
        lastName: rest.join(' ') || undefined,
        unsafeMetadata: { phone: onlyDigits(f.phone), instagram: normIg(f.ig) || null, photo: photoUrl },
      });
      await signUp.prepareEmailAddressVerification({ strategy: 'email_code' });
      setStep('code');
    } catch (x) { setErr(msgOf(x)); }
    setBusy(false);
  };

  const pickPhoto = (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    if (!file.type.startsWith('image/')) return setErr('Escolhe uma imagem.');
    setPhoto({ file, url: URL.createObjectURL(file) });
  };
  const switchMode = (m) => { setMode(m); setStep('form'); setErr(''); setViaCode(false); };

  if (isSignedIn && step !== 'code') {
    return (
      <div className="mt-auth"><style>{CSS}</style>
        <div className="mt-side" style={{ gridColumn: '1/-1' }}><div className="mt-box" style={{ textAlign: 'center' }}>
          <h2>Tu já está dentro</h2>
          <p className="sub">Bora pro que interessa.</p>
          <button className="mt-go" onClick={() => navigate(next)}>Continuar</button>
        </div></div>
      </div>
    );
  }

  return (
    <div className="mt-auth">
      <style>{CSS}</style>
      <aside className="mt-hero">
        <img className="logo" src="/fotos artistas/logo mestres.png" alt="Mestres da Tattoo" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
        <h1>O maior portal da <span>tatuagem</span> do Brasil</h1>
        <p>Uma conta só pra lutar no UFT, colecionar os Arcanos da Tinta, entrar na Temporada, anunciar no Guest Hub e participar dos desafios do Tattoo Week.</p>
        <div className="mt-perks"><span>⚔️ UFT ao vivo</span><span>🔮 Cartas colecionáveis</span><span>🏆 Temporada 1</span><span>🌎 Guest Hub</span></div>
      </aside>
      <main className="mt-side">
        <button className="mt-back" onClick={() => navigate(next === '/auth' ? '/' : next)}><ArrowLeft size={18} /> Voltar</button>
        <div className="mt-box">
          <div className="mt-tabs">
            <button className={mode === 'in' ? 'on' : ''} onClick={() => switchMode('in')}>Entrar</button>
            <button className={mode === 'up' ? 'on' : ''} onClick={() => switchMode('up')}>Criar conta</button>
          </div>

          {step === 'code' ? (
            <form className="mt-f" onSubmit={mode === 'in' ? doSignIn : doSignUp}>
              <h2>Confere teu email</h2>
              <p className="sub">Mandamos um código de 6 números pra <b>{f.email}</b>.</p>
              <div className="mt-in"><Lock size={18} /><input className="mt-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={f.code} onChange={set('code')} placeholder="······" autoFocus /></div>
              {err && <div className="mt-err">{err}</div>}
              <button className="mt-go" disabled={busy || f.code.trim().length < 6}>{busy ? <Loader2 size={18} className="mt-spin" /> : null}Confirmar</button>
              <button type="button" className="mt-link" onClick={() => { setStep('form'); setF(x => ({ ...x, code: '' })); }}>Trocar email / voltar</button>
            </form>
          ) : mode === 'in' ? (
            <form className="mt-f" onSubmit={doSignIn}>
              <h2>Bem-vindo de volta</h2>
              <p className="sub">Entra com teu email {viaCode ? 'e a gente te manda um código.' : 'e senha.'}</p>
              <In icon={Mail} type="email" autoComplete="email" required value={f.email} onChange={set('email')} placeholder="Teu email" />
              {!viaCode && <In icon={Lock} type="password" autoComplete="current-password" required value={f.pass} onChange={set('pass')} placeholder="Senha" />}
              {err && <div className="mt-err">{err}</div>}
              <button className="mt-go" disabled={busy}>{busy ? <Loader2 size={18} className="mt-spin" /> : null}{viaCode ? 'Mandar código' : 'Entrar'}</button>
              <button type="button" className="mt-link" onClick={() => { setViaCode(v => !v); setErr(''); }}>{viaCode ? 'Entrar com senha' : 'Esqueci a senha / entrar com código no email'}</button>
            </form>
          ) : (
            <form className="mt-f" onSubmit={doSignUp}>
              <h2>Cria tua conta</h2>
              <p className="sub">Leva 30 segundos.</p>
              <label className="mt-photo" onClick={() => fileRef.current?.click()}>
                <span className="av" style={photo ? { backgroundImage: `url(${photo.url})` } : undefined}>{!photo && <Camera size={24} />}</span>
                <span><b>{photo ? 'Foto escolhida' : 'Tua foto'}</b><small>{photo ? 'Toca pra trocar' : 'Aparece no teu perfil e nas lutas'}</small></span>
                <input ref={fileRef} type="file" accept="image/*" hidden onChange={pickPhoto} />
              </label>
              <In icon={User} autoComplete="name" required value={f.name} onChange={set('name')} placeholder="Nome completo" />
              <In icon={Mail} type="email" autoComplete="email" required value={f.email} onChange={set('email')} placeholder="Email" />
              <div className="mt-row">
                <In icon={Phone} type="tel" autoComplete="tel" required value={f.phone} onChange={set('phone')} placeholder="Celular com DDD" />
                <In icon={AtSign} value={f.ig} onChange={set('ig')} placeholder="Instagram" autoCapitalize="none" />
              </div>
              <In icon={Lock} type="password" autoComplete="new-password" required minLength={8} value={f.pass} onChange={set('pass')} placeholder="Crie uma senha (mín. 8)" />
              {/* verificação anti-robô do Clerk aparece aqui quando precisa */}
              <div id="clerk-captcha" />
              {err && <div className="mt-err">{err}</div>}
              <button className="mt-go" disabled={busy}>{busy ? <Loader2 size={18} className="mt-spin" /> : null}Criar minha conta</button>
              <p className="mt-legal">Teu celular não aparece pra ninguém. Usamos só pra falar contigo sobre lutas, prêmios e eventos.</p>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
