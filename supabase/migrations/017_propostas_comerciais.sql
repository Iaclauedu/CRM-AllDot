-- Cria tabela de propostas comerciais com snapshot imutável e versionamento por oportunidade
-- Alinhado às regras: todos os usuários autenticados visualizam, emitem novas versões e atualizam status;
-- ninguém pode apagar versões salvas (sem policy DELETE).

CREATE TABLE IF NOT EXISTS public.propostas_comerciais (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organizacao_id UUID NOT NULL REFERENCES public.organizacoes(id) ON DELETE CASCADE,
    negocio_id UUID REFERENCES public.negocios(id) ON DELETE SET NULL,
    empresa_id UUID REFERENCES public.empresas(id) ON DELETE SET NULL,
    contato_id UUID REFERENCES public.contatos(id) ON DELETE SET NULL,
    responsavel_id UUID REFERENCES public.perfis(id) ON DELETE SET NULL,
    responsavel_nome TEXT NOT NULL DEFAULT 'Equipe Comercial',
    numero_proposta TEXT NOT NULL,
    versao INTEGER NOT NULL DEFAULT 1,
    versao_atual BOOLEAN NOT NULL DEFAULT true,
    status TEXT NOT NULL DEFAULT 'emitida'
        CHECK (status IN ('emitida', 'enviada', 'aprovada', 'recusada', 'substituida')),
    subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0,
    frete_tipo TEXT NOT NULL DEFAULT 'FOB - Por conta do cliente',
    frete_valor NUMERIC(12, 2) NOT NULL DEFAULT 0,
    total_geral NUMERIC(12, 2) NOT NULL DEFAULT 0,
    forma_pagamento TEXT,
    prazo_entrega TEXT,
    validade_proposta TEXT,
    faturamento TEXT,
    observacoes TEXT,
    dados_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    atualizado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_propostas_org_negocio_versao
    ON public.propostas_comerciais (organizacao_id, negocio_id, versao DESC);

CREATE INDEX IF NOT EXISTS idx_propostas_org_empresa
    ON public.propostas_comerciais (organizacao_id, empresa_id);

CREATE INDEX IF NOT EXISTS idx_propostas_org_contato
    ON public.propostas_comerciais (organizacao_id, contato_id);

CREATE INDEX IF NOT EXISTS idx_propostas_org_status
    ON public.propostas_comerciais (organizacao_id, status);

CREATE INDEX IF NOT EXISTS idx_propostas_org_criado_em
    ON public.propostas_comerciais (organizacao_id, criado_em DESC);

ALTER TABLE public.propostas_comerciais ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Usuários autenticados visualizam propostas" ON public.propostas_comerciais;
CREATE POLICY "Usuários autenticados visualizam propostas"
    ON public.propostas_comerciais FOR SELECT
    TO authenticated
    USING (true);

DROP POLICY IF EXISTS "Usuários autenticados criam propostas" ON public.propostas_comerciais;
CREATE POLICY "Usuários autenticados criam propostas"
    ON public.propostas_comerciais FOR INSERT
    TO authenticated
    WITH CHECK (true);

DROP POLICY IF EXISTS "Usuários autenticados atualizam status de propostas" ON public.propostas_comerciais;
CREATE POLICY "Usuários autenticados atualizam status de propostas"
    ON public.propostas_comerciais FOR UPDATE
    TO authenticated
    USING (true)
    WITH CHECK (true);

-- Nenhuma policy de DELETE é criada intencionalmente: ninguém pode apagar propostas salvas.
