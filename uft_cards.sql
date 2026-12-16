-- =====================================================================
-- UFT · CARDS DOS TATUADORES (rodar uma vez no SQL Editor do Supabase)
-- Rode DEPOIS do uft_carteira.sql
-- =====================================================================

-- Cada lutador de cada luta vira uma carta
CREATE TABLE IF NOT EXISTS uft_card_defs (
  id bigserial PRIMARY KEY,
  battle_id uuid REFERENCES uft_battles(id) ON DELETE CASCADE,
  side text NOT NULL,
  ig text, name text, photo text, theme text, label text,
  won boolean DEFAULT false,
  created_at timestamptz DEFAULT now(),
  UNIQUE (battle_id, side)
);

-- Um pacote por pessoa por luta (só quem bateu na luta)
CREATE TABLE IF NOT EXISTS uft_packs (
  id bigserial PRIMARY KEY,
  token_hash text NOT NULL,
  battle_id uuid REFERENCES uft_battles(id) ON DELETE CASCADE,
  sid text NOT NULL,
  created_at timestamptz DEFAULT now(),
  UNIQUE (battle_id, sid),
  UNIQUE (battle_id, token_hash)
);

-- Cartas na coleção de cada pessoa
CREATE TABLE IF NOT EXISTS uft_owned (
  id bigserial PRIMARY KEY,
  token_hash text NOT NULL,
  def_id bigint REFERENCES uft_card_defs(id) ON DELETE CASCADE,
  pack_id bigint REFERENCES uft_packs(id) ON DELETE SET NULL,
  rarity text NOT NULL CHECK (rarity IN ('comum', 'rara', 'epica', 'lendaria', 'ultra')),
  power int NOT NULL,
  serial int,
  last_used date,
  created_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS uft_owned_token ON uft_owned (token_hash);

ALTER TABLE uft_card_defs ENABLE ROW LEVEL SECURITY;
ALTER TABLE uft_packs ENABLE ROW LEVEL SECURITY;
ALTER TABLE uft_owned ENABLE ROW LEVEL SECURITY;
-- As cartas (definições) são públicas pra vitrine; coleção e pacotes só o servidor mexe
DROP POLICY IF EXISTS "uft_card_defs read" ON uft_card_defs;
CREATE POLICY "uft_card_defs read" ON uft_card_defs FOR SELECT USING (true);

-- Estatística pública: quantas cópias existem de cada carta
CREATE OR REPLACE VIEW uft_card_stats AS
SELECT def_id, count(*)::int AS copies,
  count(*) FILTER (WHERE rarity IN ('lendaria', 'ultra'))::int AS rare_copies
FROM uft_owned GROUP BY def_id;
GRANT SELECT ON uft_card_stats TO anon, authenticated;

-- Usar uma carta na luta ao vivo: 1 vez por dia cada carta
CREATE OR REPLACE FUNCTION uft_use_card(p_hash text, p_owned bigint, p_battle uuid, p_side text, p_voter text, p_sid text) RETURNS int
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o uft_owned; ok boolean; today date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  SELECT (status = 'live' AND now() BETWEEN starts_at AND ends_at - interval '2 seconds') INTO ok FROM uft_battles WHERE id = p_battle;
  IF NOT COALESCE(ok, false) THEN RAISE EXCEPTION 'luta_fechada'; END IF;
  UPDATE uft_owned SET last_used = today
   WHERE id = p_owned AND token_hash = p_hash AND (last_used IS NULL OR last_used < today)
   RETURNING * INTO o;
  IF o.id IS NULL THEN RAISE EXCEPTION 'carta_usada'; END IF;
  INSERT INTO uft_taps (battle_id, side, n, voter, sid, boost) VALUES (p_battle, p_side, o.power, left(p_voter, 24), left(p_sid, 20), true);
  RETURN o.power;
END $$;
REVOKE ALL ON FUNCTION uft_use_card(text, bigint, uuid, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION uft_use_card(text, bigint, uuid, text, text, text) TO service_role;

SELECT 'Cards UFT prontos' AS ok;
