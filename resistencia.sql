-- MESTRES DA TATTOO · RESISTÊNCIA
-- Rede de tatuadores que se apoiam no Instagram: cada post de um membro vira missões para os outros,
-- as missões dão pontos e o ranking da semana define quem ganha collab com a página e destaque no site.
-- Pode rodar mais de uma vez.

-- 1) Membros (ficha do perfil)
CREATE TABLE IF NOT EXISTS rs_members (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  clerk_id text UNIQUE NOT NULL,
  email text,
  name text NOT NULL,
  instagram text UNIQUE NOT NULL,          -- sem @, minúsculo
  whatsapp text,
  show_whatsapp boolean DEFAULT true,
  city text, state text, studio text, styles text,
  bio text,
  photo_url text,
  status text DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'blocked')),
  strikes int DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  approved_at timestamptz
);

-- 2) Posts que os membros divulgam (cada um vira missões para o resto da rede)
CREATE TABLE IF NOT EXISTS rs_posts (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  member_id uuid REFERENCES rs_members(id) ON DELETE CASCADE,
  url text NOT NULL,
  kind text DEFAULT 'post' CHECK (kind IN ('post', 'story')),
  note text,
  created_at timestamptz DEFAULT now(),
  expires_at timestamptz DEFAULT (now() + interval '48 hours')
);
CREATE INDEX IF NOT EXISTS rs_posts_created_idx ON rs_posts (created_at DESC);

-- 3) Ações cumpridas (seguir, curtir, comentar, responder story...)
CREATE TABLE IF NOT EXISTS rs_actions (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  member_id uuid REFERENCES rs_members(id) ON DELETE CASCADE,         -- quem fez
  target_member_id uuid REFERENCES rs_members(id) ON DELETE CASCADE,  -- quem recebeu
  post_id uuid REFERENCES rs_posts(id) ON DELETE CASCADE,
  kind text NOT NULL,
  points int NOT NULL DEFAULT 0,
  proof text,                                -- texto do comentário / resposta, para conferência
  status text DEFAULT 'claimed' CHECK (status IN ('claimed', 'confirmed', 'contested', 'rejected')),
  created_at timestamptz DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS rs_actions_post_uniq ON rs_actions (member_id, post_id, kind) WHERE post_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS rs_actions_follow_uniq ON rs_actions (member_id, target_member_id) WHERE kind = 'follow';
CREATE INDEX IF NOT EXISTS rs_actions_created_idx ON rs_actions (created_at DESC);

-- 4) Vencedores de cada semana (collab com a página + destaque no site)
CREATE TABLE IF NOT EXISTS rs_winners (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  week_start date NOT NULL,
  member_id uuid REFERENCES rs_members(id) ON DELETE CASCADE,
  position int NOT NULL,
  points int,
  collab_url text,
  created_at timestamptz DEFAULT now(),
  UNIQUE (week_start, position)
);

-- 5) Ranking: semana atual (segunda 00h a domingo 23h59, horário de Brasília) e geral
--    Pontos = ações válidas + 2 pontos por dia em que o membro divulgou um post.
CREATE OR REPLACE VIEW rs_ranking_week AS
WITH wk AS (SELECT date_trunc('week', now() AT TIME ZONE 'America/Sao_Paulo') AS start)
SELECT m.id AS member_id, m.name, m.instagram, m.photo_url, m.city, m.state,
       COALESCE(a.pts, 0) + COALESCE(p.pts, 0) AS points,
       COALESCE(a.n, 0) AS actions, COALESCE(p.days, 0) AS post_days
FROM rs_members m
LEFT JOIN (
  SELECT member_id, SUM(points) AS pts, COUNT(*) AS n FROM rs_actions, wk
  WHERE status IN ('claimed', 'confirmed') AND (created_at AT TIME ZONE 'America/Sao_Paulo') >= wk.start
  GROUP BY member_id
) a ON a.member_id = m.id
LEFT JOIN (
  SELECT member_id, COUNT(DISTINCT (created_at AT TIME ZONE 'America/Sao_Paulo')::date) AS days,
         2 * COUNT(DISTINCT (created_at AT TIME ZONE 'America/Sao_Paulo')::date) AS pts
  FROM rs_posts, wk WHERE (created_at AT TIME ZONE 'America/Sao_Paulo') >= wk.start
  GROUP BY member_id
) p ON p.member_id = m.id
WHERE m.status = 'active';

CREATE OR REPLACE VIEW rs_ranking_all AS
SELECT m.id AS member_id, m.name, m.instagram, m.photo_url, m.city, m.state,
       COALESCE(a.pts, 0) + COALESCE(p.pts, 0) AS points, COALESCE(a.n, 0) AS actions
FROM rs_members m
LEFT JOIN (SELECT member_id, SUM(points) AS pts, COUNT(*) AS n FROM rs_actions WHERE status IN ('claimed', 'confirmed') GROUP BY member_id) a ON a.member_id = m.id
LEFT JOIN (SELECT member_id, 2 * COUNT(DISTINCT (created_at AT TIME ZONE 'America/Sao_Paulo')::date) AS pts FROM rs_posts GROUP BY member_id) p ON p.member_id = m.id
WHERE m.status = 'active';

-- Segurança (mesmo modelo do resto do site)
ALTER TABLE rs_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE rs_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE rs_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE rs_winners ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "rs_members all" ON rs_members;
CREATE POLICY "rs_members all" ON rs_members FOR ALL USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "rs_posts all" ON rs_posts;
CREATE POLICY "rs_posts all" ON rs_posts FOR ALL USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "rs_actions all" ON rs_actions;
CREATE POLICY "rs_actions all" ON rs_actions FOR ALL USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "rs_winners all" ON rs_winners;
CREATE POLICY "rs_winners all" ON rs_winners FOR ALL USING (true) WITH CHECK (true);
GRANT SELECT ON rs_ranking_week, rs_ranking_all TO anon, authenticated;

-- Conferência
SELECT 'rs_members' t, count(*) FROM rs_members UNION ALL
SELECT 'rs_posts', count(*) FROM rs_posts UNION ALL
SELECT 'rs_actions', count(*) FROM rs_actions UNION ALL
SELECT 'rs_winners', count(*) FROM rs_winners;
