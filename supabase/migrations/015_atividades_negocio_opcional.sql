-- Permite criar tarefas/atividades na Central de Tarefas vinculadas apenas a um contato (sem negócio obrigatório)
ALTER TABLE public.atividades ALTER COLUMN negocio_id DROP NOT NULL;
