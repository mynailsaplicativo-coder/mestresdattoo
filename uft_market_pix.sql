-- =====================================================================
-- UFT · MERCADO DE CARTAS COM PIX (Asaas)
-- Cola tudo no SQL Editor do Supabase e clica Run. Pode rodar mais de uma vez.
-- As tabelas de mercado antigas estavam vazias, entao sao recriadas.
-- =====================================================================

DROP TABLE IF EXISTS uft_market_orders CASCADE;
DROP TABLE IF EXISTS uft_market_sales CASCADE;
DROP TABLE IF EXISTS uft_market_listings CASCADE;

ALTER TABLE uft_owned ADD COLUMN IF NOT EXISTS market_listing_id bigint;

-- Anúncios (uma carta por anúncio)
CREATE TABLE uft_market_listings (
  id bigserial PRIMARY KEY,
  seller_hash text NOT NULL,
  owned_id bigint NOT NULL UNIQUE,
  card_key text NOT NULL,
  rarity text NOT NULL,
  price_brl_cents int NOT NULL CHECK (price_brl_cents > 0),
  status text NOT NULL DEFAULT 'active',      -- active | reserved | sold | canceled
  reserved_until timestamptz,
  created_at timestamptz DEFAULT now(),
  sold_at timestamptz
);

-- Pedidos de compra (id = cobrança do Asaas)
CREATE TABLE uft_market_orders (
  id bigserial PRIMARY KEY,
  asaas_id text UNIQUE NOT NULL,
  listing_id bigint NOT NULL,
  buyer_hash text NOT NULL,
  price_brl_cents int NOT NULL,
  status text NOT NULL DEFAULT 'pending',     -- pending | paid | refund
  created_at timestamptz DEFAULT now(),
  paid_at timestamptz
);

-- Histórico de vendas (base do "valor de revenda")
CREATE TABLE uft_market_sales (
  id bigserial PRIMARY KEY,
  listing_id bigint,
  card_key text NOT NULL,
  rarity text NOT NULL,
  price_brl_cents int NOT NULL,
  fee_brl_cents int NOT NULL,
  seller_hash text NOT NULL,
  buyer_hash text NOT NULL,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE uft_market_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE uft_market_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE uft_market_sales ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS uft_market_listings_status ON uft_market_listings (status);
CREATE INDEX IF NOT EXISTS uft_market_orders_buyer ON uft_market_orders (buyer_hash);

-- Credita Tinta na carteira (1 Tinta = R$ 0,01)
CREATE OR REPLACE FUNCTION uft_credit_tinta(p_hash text, p_amount int) RETURNS int
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE bal int;
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 THEN
    SELECT balance INTO bal FROM uft_wallets WHERE token_hash = p_hash;
    RETURN COALESCE(bal, 0);
  END IF;
  INSERT INTO uft_wallets (token_hash, balance) VALUES (p_hash, p_amount)
  ON CONFLICT (token_hash) DO UPDATE SET balance = uft_wallets.balance + p_amount, updated_at = now()
  RETURNING balance INTO bal;
  RETURN bal;
END $$;

-- Fecha a venda: transfere a carta, credita 70% pro vendedor, registra o histórico
CREATE OR REPLACE FUNCTION uft_market_settle(p_order bigint) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o uft_market_orders; l uft_market_listings; seller_credit int; bal int;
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
  UPDATE uft_owned SET token_hash = o.buyer_hash, market_listing_id = NULL, last_used = NULL WHERE id = l.owned_id;

  INSERT INTO uft_market_sales (listing_id, card_key, rarity, price_brl_cents, fee_brl_cents, seller_hash, buyer_hash)
  VALUES (l.id, l.card_key, l.rarity, o.price_brl_cents, o.price_brl_cents - seller_credit, l.seller_hash, o.buyer_hash);

  INSERT INTO uft_wallets (token_hash, balance) VALUES (l.seller_hash, seller_credit)
  ON CONFLICT (token_hash) DO UPDATE SET balance = uft_wallets.balance + seller_credit, updated_at = now()
  RETURNING balance INTO bal;

  UPDATE uft_market_orders SET status = 'paid', paid_at = now() WHERE id = o.id;

  RETURN jsonb_build_object('status', 'paid', 'card_key', l.card_key, 'rarity', l.rarity,
    'seller_credit', seller_credit, 'seller_balance', bal, 'buyer_hash', o.buyer_hash);
END $$;

REVOKE ALL ON FUNCTION uft_credit_tinta(text, int) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION uft_market_settle(bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION uft_credit_tinta(text, int) TO service_role;
GRANT EXECUTE ON FUNCTION uft_market_settle(bigint) TO service_role;

SELECT 'Mercado PIX pronto' AS ok;
