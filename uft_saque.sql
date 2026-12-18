-- UFT · SAQUE POR PIX
-- Roda depois de uft_carteira.sql, uft_market_pix.sql e uft_temporada1.sql.
--
-- Regra do dinheiro:
--   balance = toda a Tinta da carteira (1 Tinta = R$ 0,01)
--   earned  = parte da Tinta que veio de VENDA de carta ou PRÊMIO -> só essa pode virar PIX
--   Tinta comprada por recarga nunca é sacável. Quando a pessoa gasta, sai primeiro a comprada.

ALTER TABLE uft_wallets ADD COLUMN IF NOT EXISTS earned int NOT NULL DEFAULT 0 CHECK (earned >= 0);

-- earned nunca passa do saldo: gastar golpe consome primeiro a Tinta comprada
CREATE OR REPLACE FUNCTION uft_wallet_cap_earned() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.earned := LEAST(GREATEST(NEW.earned, 0), NEW.balance);
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS uft_wallet_cap_earned ON uft_wallets;
CREATE TRIGGER uft_wallet_cap_earned BEFORE INSERT OR UPDATE ON uft_wallets
  FOR EACH ROW EXECUTE FUNCTION uft_wallet_cap_earned();

-- Pedidos de saque
CREATE TABLE IF NOT EXISTS uft_payouts (
  id bigserial PRIMARY KEY,
  token_hash text NOT NULL,
  amount int NOT NULL CHECK (amount > 0),          -- em Tinta (centavos)
  pix_key text NOT NULL,
  pix_type text NOT NULL CHECK (pix_type IN ('CPF', 'CNPJ', 'EMAIL', 'PHONE', 'EVP')),
  holder text NOT NULL,                             -- nome do titular da chave
  doc text,                                         -- CPF/CNPJ do titular
  status text NOT NULL DEFAULT 'requested',         -- requested | sending | sent | paid | rejected | failed
  asaas_id text,
  note text,
  created_at timestamptz DEFAULT now(),
  reviewed_at timestamptz,
  paid_at timestamptz
);
ALTER TABLE uft_payouts ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS uft_payouts_hash ON uft_payouts (token_hash);
CREATE INDEX IF NOT EXISTS uft_payouts_status ON uft_payouts (status);

-- Venda no mercado: os 70% do vendedor entram como Tinta SACÁVEL
CREATE OR REPLACE FUNCTION uft_market_settle(p_order bigint) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o uft_market_orders; l uft_market_listings; seller_credit int; bal int; qtd int;
BEGIN
  SELECT * INTO o FROM uft_market_orders WHERE id = p_order FOR UPDATE;
  IF o.id IS NULL THEN RAISE EXCEPTION 'pedido_invalido'; END IF;
  IF o.status = 'paid' THEN
    RETURN jsonb_build_object('status', 'paid', 'already', true);
  END IF;

  SELECT * INTO l FROM uft_market_listings WHERE id = o.listing_id FOR UPDATE;
  IF l.id IS NULL OR l.status = 'sold' OR l.status = 'canceled' THEN
    UPDATE uft_market_orders SET status = 'refund' WHERE id = o.id;
    RETURN jsonb_build_object('status', 'refund');
  END IF;

  seller_credit := GREATEST(0, (o.price_brl_cents * 70) / 100);

  UPDATE uft_market_listings SET status = 'sold', sold_at = now(), reserved_until = NULL WHERE id = l.id;
  UPDATE uft_owned SET token_hash = o.buyer_hash, market_listing_id = NULL, last_used = NULL
   WHERE id IN (SELECT owned_id FROM uft_market_listing_cards WHERE listing_id = l.id);
  GET DIAGNOSTICS qtd = ROW_COUNT;

  INSERT INTO uft_market_sales (listing_id, rarity, cards_count, price_brl_cents, fee_brl_cents, seller_hash, buyer_hash)
  VALUES (l.id, l.rarity, l.cards_count, o.price_brl_cents, o.price_brl_cents - seller_credit, l.seller_hash, o.buyer_hash);

  INSERT INTO uft_wallets (token_hash, balance, earned) VALUES (l.seller_hash, seller_credit, seller_credit)
  ON CONFLICT (token_hash) DO UPDATE SET balance = uft_wallets.balance + seller_credit,
    earned = uft_wallets.earned + seller_credit, updated_at = now()
  RETURNING balance INTO bal;

  UPDATE uft_market_orders SET status = 'paid', paid_at = now() WHERE id = o.id;

  RETURN jsonb_build_object('status', 'paid', 'rarity', l.rarity, 'cards_count', l.cards_count,
    'cards_moved', qtd, 'seller_credit', seller_credit, 'seller_balance', bal, 'buyer_hash', o.buyer_hash);
END $$;

-- Prêmio (temporada, categoria): entra como Tinta sacável
CREATE OR REPLACE FUNCTION uft_credit_earned(p_hash text, p_amount int) RETURNS int
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE bal int;
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 THEN RAISE EXCEPTION 'valor_invalido'; END IF;
  INSERT INTO uft_wallets (token_hash, balance, earned) VALUES (p_hash, p_amount, p_amount)
  ON CONFLICT (token_hash) DO UPDATE SET balance = uft_wallets.balance + p_amount,
    earned = uft_wallets.earned + p_amount, updated_at = now()
  RETURNING balance INTO bal;
  RETURN bal;
END $$;

-- Pedir saque: tira da carteira na hora (fica reservado até tu aprovar ou recusar)
CREATE OR REPLACE FUNCTION uft_payout_request(p_hash text, p_amount int, p_key text, p_type text, p_holder text, p_doc text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE w uft_wallets; pid bigint;
BEGIN
  IF p_amount IS NULL OR p_amount < 2000 THEN RAISE EXCEPTION 'minimo'; END IF;          -- mínimo R$ 20,00
  IF EXISTS (SELECT 1 FROM uft_payouts WHERE token_hash = p_hash AND status IN ('requested', 'sending', 'sent')) THEN
    RAISE EXCEPTION 'ja_tem_pedido';
  END IF;
  SELECT * INTO w FROM uft_wallets WHERE token_hash = p_hash FOR UPDATE;
  IF w.token_hash IS NULL OR LEAST(w.earned, w.balance) < p_amount THEN RAISE EXCEPTION 'saldo_sacavel_insuficiente'; END IF;
  UPDATE uft_wallets SET balance = balance - p_amount, earned = earned - p_amount, updated_at = now() WHERE token_hash = p_hash;
  INSERT INTO uft_payouts (token_hash, amount, pix_key, pix_type, holder, doc)
  VALUES (p_hash, p_amount, p_key, p_type, p_holder, p_doc) RETURNING id INTO pid;
  RETURN jsonb_build_object('id', pid);
END $$;

-- Recusar ou falhar: devolve a Tinta como sacável
CREATE OR REPLACE FUNCTION uft_payout_refund(p_id bigint, p_status text, p_note text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p uft_payouts;
BEGIN
  IF p_status NOT IN ('rejected', 'failed') THEN RAISE EXCEPTION 'status_invalido'; END IF;
  SELECT * INTO p FROM uft_payouts WHERE id = p_id FOR UPDATE;
  IF p.id IS NULL THEN RAISE EXCEPTION 'pedido_invalido'; END IF;
  IF p.status NOT IN ('requested', 'sending', 'sent') THEN RETURN jsonb_build_object('status', p.status, 'already', true); END IF;
  UPDATE uft_payouts SET status = p_status, note = p_note, reviewed_at = now() WHERE id = p_id;
  INSERT INTO uft_wallets (token_hash, balance, earned) VALUES (p.token_hash, p.amount, p.amount)
  ON CONFLICT (token_hash) DO UPDATE SET balance = uft_wallets.balance + p.amount,
    earned = uft_wallets.earned + p.amount, updated_at = now();
  RETURN jsonb_build_object('status', p_status);
END $$;

REVOKE ALL ON FUNCTION uft_market_settle(bigint) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION uft_credit_earned(text, int) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION uft_payout_request(text, int, text, text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION uft_payout_refund(bigint, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION uft_market_settle(bigint) TO service_role;
GRANT EXECUTE ON FUNCTION uft_credit_earned(text, int) TO service_role;
GRANT EXECUTE ON FUNCTION uft_payout_request(text, int, text, text, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION uft_payout_refund(bigint, text, text) TO service_role;

SELECT 'Saque por PIX pronto' AS ok;
