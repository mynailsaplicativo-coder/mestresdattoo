-- CINE TATTOO · plateia da estreia (lista de espera com poltrona marcada)
CREATE TABLE IF NOT EXISTS cine_plateia (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  clerk_id text NOT NULL UNIQUE,
  nome text NOT NULL,
  email text,
  sessao int NOT NULL DEFAULT 1,
  poltrona text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (sessao, poltrona)
);
ALTER TABLE cine_plateia ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cine_plateia FROM anon, authenticated;
GRANT ALL ON cine_plateia TO service_role;
SELECT 'Cine Tattoo pronto' AS ok;
