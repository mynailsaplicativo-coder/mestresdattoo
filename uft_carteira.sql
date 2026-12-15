-- =====================================================================
-- UFT · CARTEIRA DE TINTA + GOLPES ESPECIAIS (rodar uma vez no SQL Editor)
-- Pode rodar mesmo se já rodou o uft_boost.sql antes.
-- =====================================================================

-- Golpe especial na tabela de votos
ALTER TABLE uft_taps ADD COLUMN IF NOT EXISTS boost boolean DEFAULT false;
ALTER TABLE uft_taps DROP CONSTRAINT IF EXISTS uft_taps_n_check;
ALTER TABLE uft_taps ADD CONSTRAINT uft_taps_n_check CHECK (n BETWEEN 1 AND 40 OR (boost AND n BETWEEN 1 AND 1000));

-- Visitante comum não grava golpe especial: só o servidor, depois de descontar a Tinta
DROP POLICY IF EXISTS "uft_taps insert live" ON uft_taps;
CREATE POLICY "uft_taps insert live" ON uft_taps FOR INSERT WITH CHECK (
  NOT COALESCE(boost, false) AND
  EXISTS (SELECT 1 FROM uft_battles b WHERE b.id = battle_id AND b.status = 'live'
          AND now() BETWEEN b.starts_at AND b.ends_at + interval '2 seconds')
);

-- Carteira (o token fica só no navegador da pessoa; aqui guarda só o hash)
CREATE TABLE IF NOT EXISTS uft_wallets (
  token_hash text PRIMARY KEY,
  balance int NOT NULL DEFAULT 0 CHECK (balance >= 0),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Recargas via PIX do Asaas (id = id da cobrança no Asaas)
CREATE TABLE IF NOT EXISTS uft_topups (
  id text PRIMARY KEY,
  token_hash text NOT NULL,
  amount numeric NOT NULL,
  credits int NOT NULL,
  status text DEFAULT 'pending',   -- pending | credited
  created_at timestamptz DEFAULT now(),
  credited_at timestamptz
);

-- Registro de cada golpe especial gasto
CREATE TABLE IF NOT EXISTS uft_spends (
  id bigserial PRIMARY KEY,
  token_hash text NOT NULL,
  battle_id uuid REFERENCES uft_battles(id) ON DELETE SET NULL,
  side text, n int, cost int, voter text,
  created_at timestamptz DEFAULT now()
);

-- Ninguém de fora lê nem mexe nessas tabelas (sem políticas = só o servidor)
ALTER TABLE uft_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE uft_topups ENABLE ROW LEVEL SECURITY;
ALTER TABLE uft_spends ENABLE ROW LEVEL SECURITY;

-- Credita uma recarga uma única vez
CREATE OR REPLACE FUNCTION uft_credit_topup(p_id text) RETURNS int
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t uft_topups; bal int;
BEGIN
  UPDATE uft_topups SET status = 'credited', credited_at = now()
   WHERE id = p_id AND status = 'pending' RETURNING * INTO t;
  IF t.id IS NULL THEN
    SELECT w.balance INTO bal FROM uft_wallets w JOIN uft_topups x ON x.token_hash = w.token_hash WHERE x.id = p_id;
    RETURN COALESCE(bal, 0);
  END IF;
  INSERT INTO uft_wallets (token_hash, balance) VALUES (t.token_hash, t.credits)
  ON CONFLICT (token_hash) DO UPDATE SET balance = uft_wallets.balance + t.credits, updated_at = now()
  RETURNING balance INTO bal;
  RETURN bal;
END $$;

-- Gasta Tinta e solta o golpe na luta (tudo ou nada)
CREATE OR REPLACE FUNCTION uft_spend_boost(p_hash text, p_battle uuid, p_side text, p_n int, p_cost int, p_voter text, p_sid text) RETURNS int
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE bal int; ok boolean;
BEGIN
  SELECT (status = 'live' AND now() BETWEEN starts_at AND ends_at - interval '2 seconds') INTO ok FROM uft_battles WHERE id = p_battle;
  IF NOT COALESCE(ok, false) THEN RAISE EXCEPTION 'luta_fechada'; END IF;
  UPDATE uft_wallets SET balance = balance - p_cost, updated_at = now()
   WHERE token_hash = p_hash AND balance >= p_cost RETURNING balance INTO bal;
  IF bal IS NULL THEN RAISE EXCEPTION 'saldo_insuficiente'; END IF;
  INSERT INTO uft_taps (battle_id, side, n, voter, sid, boost) VALUES (p_battle, p_side, p_n, left(p_voter, 24), left(p_sid, 20), true);
  INSERT INTO uft_spends (token_hash, battle_id, side, n, cost, voter) VALUES (p_hash, p_battle, p_side, p_n, p_cost, left(p_voter, 24));
  RETURN bal;
END $$;

REVOKE ALL ON FUNCTION uft_credit_topup(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION uft_spend_boost(text, uuid, text, int, int, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION uft_credit_topup(text) TO service_role;
GRANT EXECUTE ON FUNCTION uft_spend_boost(text, uuid, text, int, int, text, text) TO service_role;

SELECT 'Carteira de Tinta pronta' AS ok;
