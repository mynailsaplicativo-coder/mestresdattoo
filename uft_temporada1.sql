-- =====================================================================
-- UFT · TEMPORADA 1 + REGRAS NOVAS
-- Roda tudo no SQL Editor do Supabase e clica Run. Pode rodar mais de uma vez.
--
-- O que entra aqui:
--   • pacote de 1 carta (o código já abre 1; nada de SQL)
--   • XP/nível por carta (uft_owned.xp)
--   • batalha de 3 rounds + 1 carta por jogador por round
--   • habilidades: Parada Temporal, Selo de Gelo, Câmera Lenta e Golpe Dobrado
--   • efeitos em tempo real pra arena e pra live
--   • Temporada 1: inscrição R$ 30 por PIX (70% premiação / 50-30-20)
-- =====================================================================

-- ---------- 1. COLUNAS NOVAS ----------
ALTER TABLE uft_owned ADD COLUMN IF NOT EXISTS xp int NOT NULL DEFAULT 0;
ALTER TABLE uft_battles ADD COLUMN IF NOT EXISTS round_ext jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE uft_taps ADD COLUMN IF NOT EXISTS round int;

-- ---------- 2. USO DE CARTA POR ROUND ----------
CREATE TABLE IF NOT EXISTS uft_card_uses (
  id bigserial PRIMARY KEY,
  battle_id uuid NOT NULL REFERENCES uft_battles(id) ON DELETE CASCADE,
  token_hash text NOT NULL,
  owned_id bigint NOT NULL REFERENCES uft_owned(id) ON DELETE CASCADE,
  side text NOT NULL CHECK (side IN ('a', 'b')),
  round int NOT NULL CHECK (round BETWEEN 1 AND 3),
  skill text,
  skill_ms int NOT NULL DEFAULT 0,
  power int NOT NULL DEFAULT 0,
  xp_gained int NOT NULL DEFAULT 0,
  voter text,
  sid text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (battle_id, round, token_hash)
);
CREATE INDEX IF NOT EXISTS uft_card_uses_battle ON uft_card_uses (battle_id);
CREATE INDEX IF NOT EXISTS uft_card_uses_token ON uft_card_uses (token_hash);
ALTER TABLE uft_card_uses ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "uft_card_uses read" ON uft_card_uses;
CREATE POLICY "uft_card_uses read" ON uft_card_uses FOR SELECT USING (true);

-- ---------- 3. EFEITOS DAS HABILIDADES ----------
CREATE TABLE IF NOT EXISTS uft_skill_effects (
  id bigserial PRIMARY KEY,
  battle_id uuid NOT NULL REFERENCES uft_battles(id) ON DELETE CASCADE,
  side text NOT NULL CHECK (side IN ('a', 'b')),
  skill text NOT NULL,
  skill_ms int NOT NULL DEFAULT 0,
  voter text,
  starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS uft_skill_effects_battle ON uft_skill_effects (battle_id);
ALTER TABLE uft_skill_effects ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "uft_skill_effects read" ON uft_skill_effects;
CREATE POLICY "uft_skill_effects read" ON uft_skill_effects FOR SELECT USING (true);

-- Realtime (se a tabela já estiver na publicação, ignora o erro)
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE uft_card_uses; EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE uft_skill_effects; EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_object THEN NULL; END $$;

-- ---------- 4. ROUND DE CADA TAP ----------
-- Todo tap ganha o round automaticamente na hora da inserção, inclusive os taps normais.
CREATE OR REPLACE FUNCTION uft_tap_set_round() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  b uft_battles;
  base_ms int;
  ext jsonb;
  exts int[];
  cur timestamptz;
  r_end timestamptz;
  i int;
BEGIN
  IF NEW.round IS NOT NULL THEN RETURN NEW; END IF;
  SELECT * INTO b FROM uft_battles WHERE id = NEW.battle_id;
  IF NOT FOUND OR b.starts_at IS NULL THEN RETURN NEW; END IF;
  base_ms := GREATEST(1000, FLOOR((COALESCE(b.duration_sec, 60) * 1000) / 3)::int);
  ext := COALESCE(b.round_ext, '[]'::jsonb);
  exts := ARRAY[
    LEAST(30000, GREATEST(0, COALESCE((ext->>0)::int, 0))),
    LEAST(30000, GREATEST(0, COALESCE((ext->>1)::int, 0))),
    LEAST(30000, GREATEST(0, COALESCE((ext->>2)::int, 0)))
  ];
  cur := b.starts_at;
  FOR i IN 1..3 LOOP
    r_end := cur + make_interval(secs => ((base_ms + exts[i])::double precision) / 1000.0);
    IF NEW.created_at >= cur AND NEW.created_at < r_end THEN
      NEW.round := i;
      RETURN NEW;
    END IF;
    cur := r_end;
  END LOOP;
  NEW.round := 3;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS uft_taps_set_round ON uft_taps;
CREATE TRIGGER uft_taps_set_round BEFORE INSERT ON uft_taps
FOR EACH ROW EXECUTE FUNCTION uft_tap_set_round();

-- Placar por round (a arena e a live leem daqui)
DROP VIEW IF EXISTS uft_round_score;
CREATE VIEW uft_round_score AS
SELECT battle_id, round, side, SUM(n)::int AS pts
FROM uft_taps
WHERE round IS NOT NULL
GROUP BY battle_id, round, side;
GRANT SELECT ON uft_round_score TO anon, authenticated;

-- Habilidade de cada carta das Lendas da Tinta (tatuadores reais com autorização)
CREATE TABLE IF NOT EXISTS uft_legend_skills (card_key text PRIMARY KEY, skill text NOT NULL CHECK (skill IN ('tempo', 'lock', 'slow', 'dobro')));
ALTER TABLE uft_legend_skills ENABLE ROW LEVEL SECURITY;

-- ---------- 5. FUNÇÃO PRINCIPAL: JOGAR CARTA NO ROUND ----------
-- Valida: carta é tua, luta está ao vivo, round atual, 1 carta por round.
-- Aplica habilidade, dá XP pra carta e insere o golpe especial já no round certo.
CREATE OR REPLACE FUNCTION uft_cast_card(
  p_hash text, p_owned bigint, p_battle uuid, p_side text, p_voter text, p_sid text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  o uft_owned;
  b uft_battles;
  base_ms int;
  ext jsonb;
  exts int[];
  round_no int;
  cur timestamptz;
  r_end timestamptz;
  i int;
  now_ts timestamptz := now();
  sk text;
  sk_ms int := 0;
  room int := 0;
  lvl int := 1;
  rem int := 0;
  xp_total int := 0;
  pw int := 0;
  rar text := 'comum';
  gain int := 80;
  new_xp int := 0;
BEGIN
  IF p_side NOT IN ('a', 'b') THEN RAISE EXCEPTION 'carta_invalida'; END IF;

  SELECT * INTO o FROM uft_owned WHERE id = p_owned AND token_hash = p_hash FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'carta_invalida'; END IF;
  IF o.market_listing_id IS NOT NULL THEN RAISE EXCEPTION 'carta_invalida'; END IF;

  SELECT * INTO b FROM uft_battles WHERE id = p_battle FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'luta_invalida'; END IF;
  IF b.status <> 'live' OR b.starts_at IS NULL OR b.ends_at IS NULL
     OR now_ts < b.starts_at OR now_ts > b.ends_at + interval '2 seconds' THEN
    RAISE EXCEPTION 'luta_fechada';
  END IF;

  base_ms := GREATEST(1000, FLOOR((COALESCE(b.duration_sec, 60) * 1000) / 3)::int);
  ext := COALESCE(b.round_ext, '[]'::jsonb);
  exts := ARRAY[
    LEAST(30000, GREATEST(0, COALESCE((ext->>0)::int, 0))),
    LEAST(30000, GREATEST(0, COALESCE((ext->>1)::int, 0))),
    LEAST(30000, GREATEST(0, COALESCE((ext->>2)::int, 0)))
  ];

  round_no := NULL;
  cur := b.starts_at;
  FOR i IN 1..3 LOOP
    r_end := cur + make_interval(secs => ((base_ms + exts[i])::double precision) / 1000.0);
    IF now_ts >= cur AND now_ts < r_end THEN round_no := i; EXIT; END IF;
    cur := r_end;
  END LOOP;
  IF round_no IS NULL THEN RAISE EXCEPTION 'fora_do_round'; END IF;

  -- 1 carta por jogador por round (a constraint UNIQUE também protege contra corrida)
  IF EXISTS (SELECT 1 FROM uft_card_uses WHERE battle_id = p_battle AND round = round_no AND token_hash = p_hash) THEN
    RAISE EXCEPTION 'carta_usada';
  END IF;

  -- nível da carta pelo XP
  xp_total := GREATEST(0, COALESCE(o.xp, 0));
  rem := xp_total;
  WHILE lvl < 10 AND rem >= 100 * lvl LOOP
    rem := rem - 100 * lvl;
    lvl := lvl + 1;
  END LOOP;

  rar := COALESCE(o.rarity, 'comum');
  pw := ROUND(COALESCE(o.power, 10) * (1 + 0.10 * (lvl - 1)));

  -- habilidade da carta (mesmo mapa do src/uftRules.js)
  sk := CASE o.card_key
    WHEN 'm1' THEN 'tempo' WHEN 'm13' THEN 'lock' WHEN 'm19' THEN 'dobro' WHEN 'm21' THEN 'slow'
    WHEN 'm0' THEN 'tempo' WHEN 'm10' THEN 'tempo' WHEN 'm12' THEN 'tempo' WHEN 'm20' THEN 'tempo'
    WHEN 'm2' THEN 'lock' WHEN 'm4' THEN 'lock' WHEN 'm8' THEN 'lock' WHEN 'm15' THEN 'lock' WHEN 'm16' THEN 'lock'
    WHEN 'm3' THEN 'slow' WHEN 'm6' THEN 'slow' WHEN 'm9' THEN 'slow' WHEN 'm14' THEN 'slow' WHEN 'm18' THEN 'slow'
    WHEN 'm5' THEN 'dobro' WHEN 'm7' THEN 'dobro' WHEN 'm11' THEN 'dobro' WHEN 'm17' THEN 'dobro' WHEN 'x21' THEN 'dobro'
    ELSE NULL END;
  -- Lendas da Tinta: habilidade escolhida no cadastro (tabela uft_legend_skills)
  IF sk IS NULL AND o.card_key LIKE 'l-%' THEN
    SELECT skill INTO sk FROM uft_legend_skills WHERE card_key = o.card_key;
  END IF;
  IF sk IS NULL AND rar IN ('lendaria', 'ultra') THEN
    -- mesma regra do site: soma dos códigos das letras da chave, módulo 4
    sk := (ARRAY['tempo', 'lock', 'slow', 'dobro'])[1 + ((SELECT COALESCE(SUM(ascii(ch)), 0) FROM regexp_split_to_table(COALESCE(o.card_key, 'x'), '') AS ch)::int % 4)];
  END IF;

  -- registra o uso antes de aplicar efeitos (se perder a corrida, não aplica nada)
  INSERT INTO uft_card_uses (battle_id, token_hash, owned_id, side, round, skill, skill_ms, power, xp_gained, voter, sid)
  VALUES (p_battle, p_hash, p_owned, p_side, round_no, sk, 0, pw, gain, LEFT(COALESCE(p_voter, 'Anônimo'), 40), LEFT(COALESCE(p_sid, ''), 40))
  ON CONFLICT (battle_id, round, token_hash) DO NOTHING;
  IF NOT FOUND THEN RAISE EXCEPTION 'carta_usada'; END IF;

  IF sk = 'tempo' THEN
    room := GREATEST(0, 30000 - exts[round_no]);
    sk_ms := LEAST(10000, room);
    IF sk_ms > 0 THEN
      exts[round_no] := exts[round_no] + sk_ms;
      UPDATE uft_battles
        SET round_ext = to_jsonb(exts),
            ends_at = COALESCE(ends_at, now_ts) + make_interval(secs => (sk_ms::double precision) / 1000.0)
        WHERE id = p_battle;
    END IF;
  ELSIF sk IN ('lock', 'slow', 'dobro') THEN
    sk_ms := (CASE WHEN rar = 'ultra' THEN 8000 ELSE 6000 END) + (FLOOR((lvl - 1) / 2.0)::int * 1000);
    INSERT INTO uft_skill_effects (battle_id, side, skill, skill_ms, voter, starts_at, ends_at)
    VALUES (p_battle, p_side, sk, sk_ms, LEFT(COALESCE(p_voter, 'Anônimo'), 40), now_ts, now_ts + make_interval(secs => (sk_ms::double precision) / 1000.0));
  END IF;

  -- grava a duração real da habilidade no uso (a live/arena usam pra desenhar o efeito)
  UPDATE uft_card_uses SET skill_ms = sk_ms WHERE battle_id = p_battle AND round = round_no AND token_hash = p_hash;

  -- XP da carta
  new_xp := xp_total + gain;
  UPDATE uft_owned SET xp = new_xp WHERE id = p_owned;

  -- golpe especial do round (o boost entra direto, sem passar pela policy de visitante)
  INSERT INTO uft_taps (battle_id, side, n, voter, sid, boost, round)
  VALUES (p_battle, p_side, LEAST(1000, GREATEST(1, pw)), LEFT(COALESCE(p_voter, 'Anônimo'), 40), LEFT(COALESCE(p_sid, ''), 40), true, round_no);

  RETURN jsonb_build_object(
    'power', pw, 'skill', sk, 'skill_ms', sk_ms, 'round', round_no,
    'xp', new_xp, 'level', lvl, 'rarity', rar
  );
END $$;
REVOKE ALL ON FUNCTION uft_cast_card(text, bigint, uuid, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION uft_cast_card(text, bigint, uuid, text, text, text) TO service_role;

-- ---------- 6. TEMPORADA 1 ----------
CREATE TABLE IF NOT EXISTS uft_season_entries (
  id bigserial PRIMARY KEY,
  season_id text NOT NULL DEFAULT 't1',
  token_hash text NOT NULL,
  nick text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'canceled')),
  value_cents int NOT NULL DEFAULT 3000,
  asaas_id text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz
);
ALTER TABLE uft_season_entries ADD COLUMN IF NOT EXISTS ig text;
CREATE INDEX IF NOT EXISTS uft_season_entries_season ON uft_season_entries (season_id, status);
CREATE INDEX IF NOT EXISTS uft_season_entries_token ON uft_season_entries (token_hash);
ALTER TABLE uft_season_entries ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION uft_season_confirm(p_id text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e uft_season_entries;
BEGIN
  UPDATE uft_season_entries
    SET status = 'paid', paid_at = COALESCE(paid_at, now())
    WHERE asaas_id = p_id AND status <> 'paid'
    RETURNING * INTO e;
  IF NOT FOUND THEN
    SELECT * INTO e FROM uft_season_entries WHERE asaas_id = p_id;
  END IF;
  IF NOT FOUND THEN RETURN jsonb_build_object('status', 'unknown'); END IF;
  RETURN jsonb_build_object('status', e.status, 'entry_id', e.id, 'season_id', e.season_id);
END $$;
REVOKE ALL ON FUNCTION uft_season_confirm(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION uft_season_confirm(text) TO service_role;

-- ---------- 7. AJUSTE DE CARTAS ANTIGAS ----------
-- Se alguma carta antiga estiver com xp nulo, normaliza.
UPDATE uft_owned SET xp = 0 WHERE xp IS NULL;

-- FIM. Depois de rodar, recarrega o site e abre um pacote/uma luta pra testar.
