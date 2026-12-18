-- UFT · CARTAS v2: usar 1 vez OU guardar na coleção, trocas, Fundador e convites
-- Roda depois de uft_saque.sql.
--
-- Estado da carta (uft_owned.state):
--   hand = na mão: pode usar numa luta (1 vez) OU guardar na coleção
--   kept = guardada na coleção: não usa mais, pode vender e trocar
--   used = usada: fica como OBTIDA no álbum, não vende nem troca

ALTER TABLE uft_owned ADD COLUMN IF NOT EXISTS state text NOT NULL DEFAULT 'hand';
ALTER TABLE uft_owned DROP CONSTRAINT IF EXISTS uft_owned_state_chk;
ALTER TABLE uft_owned ADD CONSTRAINT uft_owned_state_chk CHECK (state IN ('hand', 'kept', 'used'));
ALTER TABLE uft_owned ADD COLUMN IF NOT EXISTS used_at timestamptz;
ALTER TABLE uft_owned ADD COLUMN IF NOT EXISTS trade_id bigint;
-- carta já à venda no mercado conta como guardada
UPDATE uft_owned SET state = 'kept' WHERE market_listing_id IS NOT NULL AND state = 'hand';

-- ---------- USAR (1 vez só) ----------
CREATE OR REPLACE FUNCTION uft_cast_once(
  p_hash text, p_owned bigint, p_battle uuid, p_side text, p_voter text, p_sid text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o uft_owned; out jsonb;
BEGIN
  SELECT * INTO o FROM uft_owned WHERE id = p_owned AND token_hash = p_hash FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'carta_invalida'; END IF;
  IF o.state = 'used' THEN RAISE EXCEPTION 'carta_gasta'; END IF;
  IF o.state = 'kept' OR o.market_listing_id IS NOT NULL OR o.trade_id IS NOT NULL THEN RAISE EXCEPTION 'carta_guardada'; END IF;
  out := uft_cast_card(p_hash, p_owned, p_battle, p_side, p_voter, p_sid);
  UPDATE uft_owned SET state = 'used', used_at = now() WHERE id = p_owned;
  RETURN out;
END $$;

-- ---------- GUARDAR NA COLEÇÃO ----------
CREATE OR REPLACE FUNCTION uft_card_keep(p_hash text, p_ids bigint[]) RETURNS int
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n int;
BEGIN
  UPDATE uft_owned SET state = 'kept' WHERE token_hash = p_hash AND id = ANY(p_ids) AND state = 'hand';
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;

-- ---------- TROCAS ----------
CREATE TABLE IF NOT EXISTS uft_trades (
  id bigserial PRIMARY KEY,
  code text UNIQUE NOT NULL,
  from_hash text NOT NULL,
  to_hash text,
  give_ids bigint[] NOT NULL,          -- cartas de quem abriu a troca
  get_ids bigint[],                    -- cartas que o outro ofereceu
  note text,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'proposed', 'done', 'canceled')),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
ALTER TABLE uft_trades ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS uft_trades_from ON uft_trades (from_hash);
CREATE INDEX IF NOT EXISTS uft_trades_to ON uft_trades (to_hash);

-- trava as cartas na troca (e elas viram "guardadas")
CREATE OR REPLACE FUNCTION uft_trade_lock(p_hash text, p_ids bigint[], p_trade bigint) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n int;
BEGIN
  IF p_ids IS NULL OR array_length(p_ids, 1) IS NULL OR array_length(p_ids, 1) > 10 THEN RAISE EXCEPTION 'troca_invalida'; END IF;
  PERFORM 1 FROM uft_owned WHERE id = ANY(p_ids) FOR UPDATE;
  SELECT count(*) INTO n FROM uft_owned
   WHERE id = ANY(p_ids) AND token_hash = p_hash AND state <> 'used' AND market_listing_id IS NULL AND trade_id IS NULL;
  IF n <> array_length(p_ids, 1) THEN RAISE EXCEPTION 'carta_indisponivel'; END IF;
  UPDATE uft_owned SET trade_id = p_trade, state = 'kept' WHERE id = ANY(p_ids);
END $$;

CREATE OR REPLACE FUNCTION uft_trade_create(p_hash text, p_ids bigint[], p_note text, p_code text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t uft_trades;
BEGIN
  IF (SELECT count(*) FROM uft_trades WHERE from_hash = p_hash AND status IN ('open', 'proposed')) >= 5 THEN RAISE EXCEPTION 'muitas_trocas'; END IF;
  INSERT INTO uft_trades (code, from_hash, give_ids, note) VALUES (p_code, p_hash, p_ids, LEFT(p_note, 200)) RETURNING * INTO t;
  PERFORM uft_trade_lock(p_hash, p_ids, t.id);
  RETURN jsonb_build_object('id', t.id, 'code', t.code);
END $$;

CREATE OR REPLACE FUNCTION uft_trade_propose(p_hash text, p_code text, p_ids bigint[]) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t uft_trades;
BEGIN
  SELECT * INTO t FROM uft_trades WHERE code = p_code FOR UPDATE;
  IF t.id IS NULL THEN RAISE EXCEPTION 'troca_invalida'; END IF;
  IF t.status <> 'open' THEN RAISE EXCEPTION 'troca_ocupada'; END IF;
  IF t.from_hash = p_hash THEN RAISE EXCEPTION 'troca_propria'; END IF;
  PERFORM uft_trade_lock(p_hash, p_ids, t.id);
  UPDATE uft_trades SET to_hash = p_hash, get_ids = p_ids, status = 'proposed', updated_at = now() WHERE id = t.id;
  RETURN jsonb_build_object('status', 'proposed');
END $$;

-- p_action: accept (dono aceita), reject (dono recusa a oferta), cancel (dono fecha), withdraw (quem ofereceu desiste)
CREATE OR REPLACE FUNCTION uft_trade_act(p_hash text, p_code text, p_action text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t uft_trades;
BEGIN
  SELECT * INTO t FROM uft_trades WHERE code = p_code FOR UPDATE;
  IF t.id IS NULL THEN RAISE EXCEPTION 'troca_invalida'; END IF;
  IF p_action = 'accept' THEN
    IF t.from_hash <> p_hash OR t.status <> 'proposed' THEN RAISE EXCEPTION 'troca_invalida'; END IF;
    UPDATE uft_owned SET token_hash = t.to_hash, trade_id = NULL, state = 'kept' WHERE id = ANY(t.give_ids) AND trade_id = t.id;
    UPDATE uft_owned SET token_hash = t.from_hash, trade_id = NULL, state = 'kept' WHERE id = ANY(t.get_ids) AND trade_id = t.id;
    UPDATE uft_trades SET status = 'done', updated_at = now() WHERE id = t.id;
  ELSIF p_action IN ('reject', 'withdraw') THEN
    IF t.status <> 'proposed' THEN RAISE EXCEPTION 'troca_invalida'; END IF;
    IF (p_action = 'reject' AND t.from_hash <> p_hash) OR (p_action = 'withdraw' AND t.to_hash <> p_hash) THEN RAISE EXCEPTION 'troca_invalida'; END IF;
    UPDATE uft_owned SET trade_id = NULL WHERE id = ANY(t.get_ids) AND trade_id = t.id;
    UPDATE uft_trades SET status = 'open', to_hash = NULL, get_ids = NULL, updated_at = now() WHERE id = t.id;
  ELSIF p_action = 'cancel' THEN
    IF t.from_hash <> p_hash OR t.status NOT IN ('open', 'proposed') THEN RAISE EXCEPTION 'troca_invalida'; END IF;
    UPDATE uft_owned SET trade_id = NULL WHERE trade_id = t.id;
    UPDATE uft_trades SET status = 'canceled', updated_at = now() WHERE id = t.id;
  ELSE RAISE EXCEPTION 'troca_invalida';
  END IF;
  RETURN jsonb_build_object('status', (SELECT status FROM uft_trades WHERE id = t.id));
END $$;

-- ---------- FUNDADOR DA T1 (os 100 primeiros inscritos pagos) ----------
CREATE OR REPLACE FUNCTION uft_grant_founder(p_entry bigint) RETURNS int
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e uft_season_entries; pos int;
BEGIN
  SELECT * INTO e FROM uft_season_entries WHERE id = p_entry;
  IF e.id IS NULL OR e.status <> 'paid' OR e.season_id <> 't1' THEN RETURN 0; END IF;
  IF EXISTS (SELECT 1 FROM uft_owned WHERE token_hash = e.token_hash AND card_key = 'f-t1') THEN RETURN 0; END IF;
  SELECT count(*) INTO pos FROM uft_season_entries
   WHERE season_id = 't1' AND status = 'paid' AND (paid_at, id) <= (e.paid_at, e.id);
  IF pos > 100 THEN RETURN 0; END IF;
  INSERT INTO uft_owned (token_hash, card_key, rarity, power, serial, state) VALUES (e.token_hash, 'f-t1', 'ultra', 300, pos, 'kept');
  RETURN pos;
END $$;

-- ---------- CONVITES ----------
CREATE TABLE IF NOT EXISTS uft_ref_codes (
  code text PRIMARY KEY,
  token_hash text UNIQUE NOT NULL,
  created_at timestamptz DEFAULT now()
);
CREATE TABLE IF NOT EXISTS uft_referrals (
  invitee_hash text PRIMARY KEY,       -- cada pessoa só conta 1 vez
  inviter_hash text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('fan', 'artist')),
  created_at timestamptz DEFAULT now()
);
CREATE TABLE IF NOT EXISTS uft_ref_rewards (
  id bigserial PRIMARY KEY,
  inviter_hash text NOT NULL,
  kind text NOT NULL,
  seq int NOT NULL,                    -- 1º prêmio, 2º prêmio... (não deixa pagar o mesmo duas vezes)
  owned_id bigint,
  created_at timestamptz DEFAULT now(),
  UNIQUE (inviter_hash, kind, seq)
);
ALTER TABLE uft_ref_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE uft_referrals ENABLE ROW LEVEL SECURITY;
ALTER TABLE uft_ref_rewards ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS uft_referrals_inviter ON uft_referrals (inviter_hash);
CREATE INDEX IF NOT EXISTS uft_ref_rewards_inviter ON uft_ref_rewards (inviter_hash);
ALTER TABLE uft_season_entries ADD COLUMN IF NOT EXISTS ref_code text;

-- placar de quem mais convidou
CREATE OR REPLACE VIEW uft_ref_top AS
SELECT r.inviter_hash,
       count(*) FILTER (WHERE r.kind = 'artist') AS artists,
       count(*) FILTER (WHERE r.kind = 'fan') AS fans,
       (SELECT e.nick FROM uft_season_entries e WHERE e.token_hash = r.inviter_hash AND e.status = 'paid' ORDER BY e.id LIMIT 1) AS nick
FROM uft_referrals r GROUP BY r.inviter_hash;
REVOKE ALL ON uft_ref_top FROM PUBLIC, anon, authenticated;
GRANT SELECT ON uft_ref_top TO service_role;

-- inscrição confirmada: dá Fundador e registra o convite de tatuador
CREATE OR REPLACE FUNCTION uft_season_confirm(p_id text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e uft_season_entries; founder int := 0; inviter text;
BEGIN
  UPDATE uft_season_entries
    SET status = 'paid', paid_at = COALESCE(paid_at, now())
    WHERE asaas_id = p_id AND status <> 'paid'
    RETURNING * INTO e;
  IF NOT FOUND THEN
    SELECT * INTO e FROM uft_season_entries WHERE asaas_id = p_id;
  END IF;
  IF NOT FOUND THEN RETURN jsonb_build_object('status', 'unknown'); END IF;
  IF e.status = 'paid' THEN
    founder := uft_grant_founder(e.id);
    IF e.ref_code IS NOT NULL THEN
      SELECT token_hash INTO inviter FROM uft_ref_codes WHERE code = e.ref_code;
      IF inviter IS NOT NULL AND inviter <> e.token_hash THEN
        INSERT INTO uft_referrals (invitee_hash, inviter_hash, kind) VALUES (e.token_hash, inviter, 'artist')
        ON CONFLICT (invitee_hash) DO UPDATE SET kind = 'artist' WHERE uft_referrals.inviter_hash = inviter;
      END IF;
    END IF;
  END IF;
  RETURN jsonb_build_object('status', e.status, 'entry_id', e.id, 'season_id', e.season_id, 'founder', founder, 'inviter', inviter);
END $$;

-- quem já pagou antes deste SQL também ganha o Fundador
SELECT uft_grant_founder(id) FROM uft_season_entries WHERE season_id = 't1' AND status = 'paid' ORDER BY paid_at, id;

REVOKE ALL ON FUNCTION uft_cast_once(text, bigint, uuid, text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION uft_card_keep(text, bigint[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION uft_trade_lock(text, bigint[], bigint) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION uft_trade_create(text, bigint[], text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION uft_trade_propose(text, text, bigint[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION uft_trade_act(text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION uft_grant_founder(bigint) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION uft_season_confirm(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION uft_cast_once(text, bigint, uuid, text, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION uft_card_keep(text, bigint[]) TO service_role;
GRANT EXECUTE ON FUNCTION uft_trade_create(text, bigint[], text, text) TO service_role;
GRANT EXECUTE ON FUNCTION uft_trade_propose(text, text, bigint[]) TO service_role;
GRANT EXECUTE ON FUNCTION uft_trade_act(text, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION uft_grant_founder(bigint) TO service_role;
GRANT EXECUTE ON FUNCTION uft_season_confirm(text) TO service_role;

SELECT 'Cartas v2 prontas' AS ok;
