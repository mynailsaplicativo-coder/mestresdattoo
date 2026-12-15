-- =====================================================================
-- UFT · ULTIMATE FIGHT TATTOO  (rodar uma vez no SQL Editor do Supabase)
-- Batalhas de 1 minuto entre tatuagens, votação tap-tap ao vivo no site
-- =====================================================================

CREATE TABLE IF NOT EXISTS uft_battles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  theme text NOT NULL,                       -- ex.: Marvel, Anime, Old School
  kind text DEFAULT 'official' CHECK (kind IN ('official', 'challenge')),
  status text DEFAULT 'draft' CHECK (status IN ('draft', 'open', 'ready', 'live', 'canceled')),
  -- lado A
  a_name text, a_ig text, a_photo text, a_label text,  -- label = personagem / título da tattoo
  -- lado B
  b_name text, b_ig text, b_photo text, b_label text,
  duration_sec int DEFAULT 60 CHECK (duration_sec BETWEEN 20 AND 600),
  starts_at timestamptz,
  ends_at timestamptz,
  created_by text,                           -- clerk id de quem criou (desafio)
  accepted_by text,                          -- clerk id de quem aceitou o desafio
  created_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS uft_battles_status ON uft_battles (status, starts_at);

CREATE TABLE IF NOT EXISTS uft_taps (
  id bigserial PRIMARY KEY,
  battle_id uuid NOT NULL REFERENCES uft_battles(id) ON DELETE CASCADE,
  side text NOT NULL CHECK (side IN ('a', 'b')),
  n int NOT NULL CHECK (n BETWEEN 1 AND 40), -- taps agrupados (o site manda em lotes)
  voter text,                                -- apelido de quem votou
  sid text,                                  -- id anônimo do navegador
  created_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS uft_taps_battle ON uft_taps (battle_id, side);

-- Placar por batalha
CREATE OR REPLACE VIEW uft_score AS
SELECT b.id AS battle_id,
  COALESCE(SUM(t.n) FILTER (WHERE t.side = 'a'), 0)::int AS a,
  COALESCE(SUM(t.n) FILTER (WHERE t.side = 'b'), 0)::int AS b,
  COUNT(DISTINCT t.sid)::int AS voters
FROM uft_battles b LEFT JOIN uft_taps t ON t.battle_id = b.id
GROUP BY b.id;

-- Ranking de lutadores (só batalhas encerradas)
CREATE OR REPLACE VIEW uft_fighters AS
WITH done AS (
  SELECT b.*, s.a AS sa, s.b AS sb FROM uft_battles b JOIN uft_score s ON s.battle_id = b.id
  WHERE b.status = 'live' AND b.ends_at < now()
), sides AS (
  SELECT lower(a_ig) AS ig, a_name AS name, a_photo AS photo, (sa > sb) AS win, (sa = sb) AS tie, sa AS taps FROM done WHERE a_ig IS NOT NULL
  UNION ALL
  SELECT lower(b_ig), b_name, b_photo, (sb > sa), (sa = sb), sb FROM done WHERE b_ig IS NOT NULL
)
SELECT ig, max(name) AS name, max(photo) AS photo,
  count(*) FILTER (WHERE win)::int AS wins,
  count(*) FILTER (WHERE NOT win AND NOT tie)::int AS losses,
  count(*)::int AS fights,
  sum(taps)::int AS taps
FROM sides GROUP BY ig;

ALTER TABLE uft_battles ENABLE ROW LEVEL SECURITY;
ALTER TABLE uft_taps ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "uft_battles all" ON uft_battles;
CREATE POLICY "uft_battles all" ON uft_battles FOR ALL USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "uft_taps read" ON uft_taps;
CREATE POLICY "uft_taps read" ON uft_taps FOR SELECT USING (true);
-- Voto só entra enquanto a batalha está rolando (o banco recusa fora do minuto)
DROP POLICY IF EXISTS "uft_taps insert live" ON uft_taps;
CREATE POLICY "uft_taps insert live" ON uft_taps FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM uft_battles b WHERE b.id = battle_id AND b.status = 'live'
          AND now() BETWEEN b.starts_at AND b.ends_at + interval '2 seconds')
);
GRANT SELECT ON uft_score, uft_fighters TO anon, authenticated;

-- Placar ao vivo em tempo real
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE uft_taps;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE uft_battles;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

SELECT 'UFT pronto' AS ok, (SELECT count(*) FROM uft_battles) AS batalhas;
