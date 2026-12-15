-- =====================================================================
-- UFT · GOLPES ESPECIAIS PAGOS (rodar uma vez no SQL Editor do Supabase)
-- =====================================================================
ALTER TABLE uft_taps ADD COLUMN IF NOT EXISTS boost boolean DEFAULT false;
ALTER TABLE uft_taps DROP CONSTRAINT IF EXISTS uft_taps_n_check;
ALTER TABLE uft_taps ADD CONSTRAINT uft_taps_n_check CHECK (n BETWEEN 1 AND 40 OR (boost AND n BETWEEN 1 AND 1000));

-- Visitante comum não consegue gravar golpe especial: só o servidor, depois do PIX aprovado
DROP POLICY IF EXISTS "uft_taps insert live" ON uft_taps;
CREATE POLICY "uft_taps insert live" ON uft_taps FOR INSERT WITH CHECK (
  NOT COALESCE(boost, false) AND
  EXISTS (SELECT 1 FROM uft_battles b WHERE b.id = battle_id AND b.status = 'live'
          AND now() BETWEEN b.starts_at AND b.ends_at + interval '2 seconds')
);

-- Pagamentos dos golpes especiais (id = id do pagamento no Mercado Pago)
CREATE TABLE IF NOT EXISTS uft_boosts (
  id text PRIMARY KEY,
  battle_id uuid REFERENCES uft_battles(id) ON DELETE SET NULL,
  side text, n int, amount numeric, voter text, sid text,
  status text DEFAULT 'pending',   -- pending | processing | credited | late
  created_at timestamptz DEFAULT now(),
  credited_at timestamptz
);
ALTER TABLE uft_boosts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "uft_boosts read" ON uft_boosts;
CREATE POLICY "uft_boosts read" ON uft_boosts FOR SELECT USING (true);

SELECT 'Golpes especiais prontos' AS ok;
