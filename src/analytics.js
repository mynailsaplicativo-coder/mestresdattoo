// Rastreamento próprio do Mestres da Tattoo (tabelas mt_pageviews, mt_actions, mt_users no Supabase).
// Não guarda nome, e-mail nem IP do visitante: só um identificador aleatório do navegador.
import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useUser } from '@clerk/clerk-react';
import { supabase } from './supabaseClient';

const skip = () => typeof window === 'undefined' || /^(localhost|127\.|192\.168\.)/.test(location.hostname) || navigator.webdriver;
const rid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);
function store(kind, key, make) {
  try { let v = kind.getItem(key); if (!v) { v = make(); kind.setItem(key, v); } return v; } catch { return make(); }
}
const visitorId = () => store(localStorage, 'mt_vid', rid);
const sessionId = () => store(sessionStorage, 'mt_sid', rid);
const device = () => (/Mobi|Android|iPhone/i.test(navigator.userAgent) ? 'Celular' : /iPad|Tablet/i.test(navigator.userAgent) ? 'Tablet' : 'Computador');

let firstHit = true;
export function trackPageview(path, signedIn) {
  if (skip() || path.startsWith('/admin') || path.startsWith('/desafios/admin')) return;
  const sp = new URLSearchParams(location.search);
  const ref = firstHit ? document.referrer : '';
  firstHit = false;
  supabase.from('mt_pageviews').insert([{
    path, title: document.title, referrer: ref && !ref.includes(location.hostname) ? ref.slice(0, 300) : null,
    utm_source: sp.get('utm_source'), utm_medium: sp.get('utm_medium'), utm_campaign: sp.get('utm_campaign'),
    visitor_id: visitorId(), session_id: sessionId(), device: device(), lang: navigator.language,
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone, screen_w: window.innerWidth, signed_in: !!signedIn,
  }]).then(() => {}, () => {});
}

export function trackAction(action, label) {
  if (skip()) return;
  supabase.from('mt_actions').insert([{ action, label: (label || '').slice(0, 200), path: location.pathname, visitor_id: visitorId(), session_id: sessionId() }])
    .then(() => {}, () => {});
}

// Coloque <SiteTracker /> dentro do Router: registra cada página e quem entra com conta.
export function SiteTracker() {
  const loc = useLocation();
  const { user, isSignedIn } = useUser();
  useEffect(() => {
    const t = setTimeout(() => trackPageview(loc.pathname, isSignedIn), 400);
    return () => clearTimeout(t);
  }, [loc.pathname, isSignedIn]);
  useEffect(() => {
    if (!isSignedIn || !user || skip()) return;
    const key = 'mt_user_sync_' + user.id;
    try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, '1'); } catch { /* sem storage */ }
    (async () => {
      const row = { clerk_id: user.id, email: user.primaryEmailAddress?.emailAddress || null, name: user.fullName || user.username || null, image_url: user.imageUrl || null, last_seen: new Date().toISOString() };
      const { data } = await supabase.from('mt_users').select('visits').eq('clerk_id', user.id).maybeSingle();
      if (data) await supabase.from('mt_users').update({ ...row, visits: (data.visits || 0) + 1 }).eq('clerk_id', user.id);
      else await supabase.from('mt_users').insert([{ ...row, first_seen: new Date(user.createdAt || Date.now()).toISOString() }]);
    })().catch(() => {});
  }, [isSignedIn, user]);
  // Cliques em links de WhatsApp e Instagram em qualquer página
  useEffect(() => {
    const onClick = (e) => {
      const a = e.target.closest && e.target.closest('a[href]');
      if (!a) return;
      const h = a.getAttribute('href') || '';
      if (/wa\.me|whatsapp/i.test(h)) trackAction('whatsapp', a.textContent.trim() || h);
      else if (/instagram\.com/i.test(h)) trackAction('instagram', h);
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);
  return null;
}
