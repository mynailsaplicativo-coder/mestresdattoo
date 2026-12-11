-- MESTRES DA TATTOO · Painel admin completo
-- Cria: artistas e matérias cadastrados pelo admin, rastreamento de visitas e cliques, e registro de usuários do site.
-- Pode rodar mais de uma vez.

-- 1) Artistas cadastrados pelo admin (aparecem em /artists e /artists/:slug)
CREATE TABLE IF NOT EXISTS mt_artists (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  slug text UNIQUE NOT NULL,
  name text NOT NULL,
  category text DEFAULT 'Convidado',
  years text,
  short_desc text,
  bio text,
  country text, city text, studio text, styles text, instagram text,
  photo_url text,
  gallery jsonb DEFAULT '[]'::jsonb,
  featured boolean DEFAULT false,
  active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- 2) Matérias cadastradas pelo admin (aparecem em /magazine e /magazine/:slug)
CREATE TABLE IF NOT EXISTS mt_articles (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  slug text UNIQUE NOT NULL,
  title text NOT NULL,
  description text,
  category text DEFAULT 'Matéria',
  section text DEFAULT 'Cultura',
  author text DEFAULT 'Redação Mestres',
  cover_url text,
  body text,
  gallery jsonb DEFAULT '[]'::jsonb,
  highlight boolean DEFAULT false,
  published boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- 3) Visitas (uma linha por página vista)
CREATE TABLE IF NOT EXISTS mt_pageviews (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  created_at timestamptz DEFAULT now(),
  path text, title text, referrer text,
  utm_source text, utm_medium text, utm_campaign text,
  visitor_id text, session_id text,
  device text, lang text, tz text, screen_w int,
  signed_in boolean DEFAULT false
);
CREATE INDEX IF NOT EXISTS mt_pageviews_created_idx ON mt_pageviews (created_at DESC);

-- 4) Ações (cliques no WhatsApp, Instagram, envio de formulários...)
CREATE TABLE IF NOT EXISTS mt_actions (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  created_at timestamptz DEFAULT now(),
  action text NOT NULL, label text, path text, visitor_id text, session_id text
);
CREATE INDEX IF NOT EXISTS mt_actions_created_idx ON mt_actions (created_at DESC);

-- 5) Usuários que criaram conta/entraram no site (Clerk)
CREATE TABLE IF NOT EXISTS mt_users (
  clerk_id text PRIMARY KEY,
  email text, name text, image_url text,
  first_seen timestamptz DEFAULT now(),
  last_seen timestamptz DEFAULT now(),
  visits int DEFAULT 1
);

-- Segurança (mesmo modelo do resto do site: o site lê e grava com a chave pública)
ALTER TABLE mt_artists ENABLE ROW LEVEL SECURITY;
ALTER TABLE mt_articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE mt_pageviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE mt_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE mt_users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "mt_artists all" ON mt_artists;
CREATE POLICY "mt_artists all" ON mt_artists FOR ALL USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "mt_articles all" ON mt_articles;
CREATE POLICY "mt_articles all" ON mt_articles FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "mt_pageviews insert" ON mt_pageviews;
CREATE POLICY "mt_pageviews insert" ON mt_pageviews FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "mt_pageviews read" ON mt_pageviews;
CREATE POLICY "mt_pageviews read" ON mt_pageviews FOR SELECT USING (true);

DROP POLICY IF EXISTS "mt_actions insert" ON mt_actions;
CREATE POLICY "mt_actions insert" ON mt_actions FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "mt_actions read" ON mt_actions;
CREATE POLICY "mt_actions read" ON mt_actions FOR SELECT USING (true);

DROP POLICY IF EXISTS "mt_users all" ON mt_users;
CREATE POLICY "mt_users all" ON mt_users FOR ALL USING (true) WITH CHECK (true);

-- Conferência
SELECT 'mt_artists' t, count(*) FROM mt_artists UNION ALL
SELECT 'mt_articles', count(*) FROM mt_articles UNION ALL
SELECT 'mt_pageviews', count(*) FROM mt_pageviews UNION ALL
SELECT 'mt_actions', count(*) FROM mt_actions UNION ALL
SELECT 'mt_users', count(*) FROM mt_users;
