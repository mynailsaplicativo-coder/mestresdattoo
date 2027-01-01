-- CINE TATTOO · ingressos pagos
CREATE TABLE IF NOT EXISTS cine_ingressos (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  stripe_id text NOT NULL UNIQUE,
  pagamento_id text,
  clerk_id text NOT NULL,
  filme int NOT NULL,
  valor_centavos int NOT NULL,
  status text NOT NULL DEFAULT 'pago' CHECK (status IN ('pago', 'devolvido')),
  vale_ate timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS cine_ingressos_conta ON cine_ingressos (clerk_id);
CREATE INDEX IF NOT EXISTS cine_ingressos_pagamento ON cine_ingressos (pagamento_id);
ALTER TABLE cine_ingressos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cine_ingressos FROM anon, authenticated;
GRANT ALL ON cine_ingressos TO service_role;
SELECT 'Ingressos do Cine Tattoo prontos' AS ok;
