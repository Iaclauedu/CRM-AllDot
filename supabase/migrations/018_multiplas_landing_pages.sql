-- Migration 018: Suporte a múltiplas Landing Pages por organização
-- Remove a restrição UNIQUE por organização e adiciona identificação/timestamps para histórico e resgate.

ALTER TABLE public.configuracoes_integracao_lp
    ADD COLUMN IF NOT EXISTS nome TEXT NOT NULL DEFAULT 'Landing Page Principal',
    ADD COLUMN IF NOT EXISTS criado_em TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE public.configuracoes_integracao_lp
    DROP CONSTRAINT IF EXISTS configuracoes_integracao_lp_organizacao_id_key;

CREATE INDEX IF NOT EXISTS idx_config_lp_org_criado
    ON public.configuracoes_integracao_lp (organizacao_id, criado_em DESC);

ALTER TABLE public.configuracoes_integracao_lp ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Acesso publico configuracoes_integracao_lp" ON public.configuracoes_integracao_lp;
DROP POLICY IF EXISTS "Usuários autenticados gerenciam landing pages" ON public.configuracoes_integracao_lp;

CREATE POLICY "Usuários autenticados gerenciam landing pages"
    ON public.configuracoes_integracao_lp
    FOR ALL
    TO authenticated
    USING (true)
    WITH CHECK (true);
