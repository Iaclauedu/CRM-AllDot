-- Permite que todos os usuários autenticados da organização visualizem e editem
-- todos os negócios, funis e etapas (incluindo valores, produtos e propriedades dos cards).

DROP POLICY IF EXISTS "Membros visualizam negócios da organização" ON public.negocios;
DROP POLICY IF EXISTS "Edição de negócios (Gestores/Admins tudo, Vendedores os seus)" ON public.negocios;

CREATE POLICY "Membros visualizam e editam todos os negócios da organização"
    ON public.negocios FOR SELECT
    TO authenticated
    USING (true);

CREATE POLICY "Todos os usuários autenticados editam negócios"
    ON public.negocios FOR UPDATE
    TO authenticated
    USING (true)
    WITH CHECK (true);

DROP POLICY IF EXISTS "Membros visualizam funis da organização" ON public.funis;
CREATE POLICY "Todos os usuários autenticados visualizam funis"
    ON public.funis FOR SELECT
    TO authenticated
    USING (true);

DROP POLICY IF EXISTS "Membros visualizam etapas do funil" ON public.etapas_funil;
CREATE POLICY "Todos os usuários autenticados visualizam etapas do funil"
    ON public.etapas_funil FOR SELECT
    TO authenticated
    USING (true);
