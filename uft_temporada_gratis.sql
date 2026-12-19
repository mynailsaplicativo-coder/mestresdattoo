-- UFT · Temporada 1 grátis, com a conta do site
-- Guarda quem é a conta (Clerk) e a foto do cadastro em cada inscrição.
-- Cada conta e cada @ só entram uma vez por temporada.

ALTER TABLE uft_season_entries ADD COLUMN IF NOT EXISTS clerk_id text;
ALTER TABLE uft_season_entries ADD COLUMN IF NOT EXISTS photo text;

-- inscrições de PIX que ficaram esperando pagamento não valem mais
UPDATE uft_season_entries SET status = 'canceled' WHERE status = 'pending';

CREATE UNIQUE INDEX IF NOT EXISTS uft_season_entries_conta
  ON uft_season_entries (season_id, clerk_id) WHERE status = 'paid' AND clerk_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uft_season_entries_ig_unico
  ON uft_season_entries (season_id, ig) WHERE status = 'paid' AND ig IS NOT NULL;

SELECT 'Temporada grátis pronta' AS ok;
