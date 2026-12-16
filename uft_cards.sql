-- UFT · ARCANOS DA TINTA (cartas de tarô) — cola tudo no SQL Editor do Supabase e clica Run
-- Pode rodar mais de uma vez sem problema.

ALTER TABLE uft_taps ADD COLUMN IF NOT EXISTS boost boolean DEFAULT false;

CREATE TABLE IF NOT EXISTS uft_packs (
  id bigserial PRIMARY KEY,
  token_hash text NOT NULL,
  battle_id uuid REFERENCES uft_battles(id) ON DELETE CASCADE,
  sid text NOT NULL,
  created_at timestamptz DEFAULT now(),
  UNIQUE (battle_id, sid),
  UNIQUE (battle_id, token_hash)
);

CREATE TABLE IF NOT EXISTS uft_owned (
  id bigserial PRIMARY KEY,
  token_hash text NOT NULL,
  card_key text NOT NULL,
  pack_id bigint REFERENCES uft_packs(id) ON DELETE SET NULL,
  rarity text NOT NULL,
  power int NOT NULL,
  serial int,
  last_used date,
  created_at timestamptz DEFAULT now()
);
ALTER TABLE uft_owned ADD COLUMN IF NOT EXISTS card_key text;
CREATE INDEX IF NOT EXISTS uft_owned_token ON uft_owned (token_hash);

ALTER TABLE uft_packs ENABLE ROW LEVEL SECURITY;
ALTER TABLE uft_owned ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION uft_use_card(p_hash text, p_owned bigint, p_battle uuid, p_side text, p_voter text, p_sid text)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  o uft_owned;
  ok boolean;
  today date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  SELECT (status = 'live' AND now() BETWEEN starts_at AND ends_at - interval '2 seconds') INTO ok
    FROM uft_battles WHERE id = p_battle;
  IF NOT COALESCE(ok, false) THEN RAISE EXCEPTION 'luta_fechada'; END IF;
  UPDATE uft_owned SET last_used = today
    WHERE id = p_owned AND token_hash = p_hash AND (last_used IS NULL OR last_used < today)
    RETURNING * INTO o;
  IF o.id IS NULL THEN RAISE EXCEPTION 'carta_usada'; END IF;
  INSERT INTO uft_taps (battle_id, side, n, voter, sid, boost)
    VALUES (p_battle, p_side, o.power, left(p_voter, 24), left(p_sid, 20), true);
  RETURN o.power;
END $$;

REVOKE ALL ON FUNCTION uft_use_card(text, bigint, uuid, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION uft_use_card(text, bigint, uuid, text, text, text) TO service_role;

SELECT 'Arcanos da Tinta prontos' AS ok;
