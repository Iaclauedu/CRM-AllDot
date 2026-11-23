import { NextRequest, NextResponse } from 'next/server';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { createServerClient } from '@supabase/ssr';
import { verificarAutorizacaoApi } from '@/lib/security/api-auth';
import {
  DADOS_MEMBROS,
  type Contato,
  type Empresa,
} from '@/lib/mock-data';

const ORG_PADRAO_ID = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';

function temServiceRoleConfigurada() {
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return Boolean(
    serviceRoleKey &&
    !serviceRoleKey.includes('sua-chave') &&
    !serviceRoleKey.includes('placeholder')
  );
}

function criarClienteDados(request: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl) return null;

  if (temServiceRoleConfigurada() && serviceRoleKey) {
    return createSupabaseClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  if (!anonKey) return null;

  return createServerClient(supabaseUrl, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll() {
        // read-only inside route handler
      },
    },
  });
}

async function obterUsuarioAutenticado(
  request: NextRequest
): Promise<{ id?: string; nome?: string; email?: string }> {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!supabaseUrl || !anonKey) return {};

    const supabaseAuth = createServerClient(supabaseUrl, anonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll() {
          // read-only inside route handler
        },
      },
    });

    const {
      data: { user },
    } = await supabaseAuth.auth.getUser();

    if (!user) return {};

    let nomePerfil =
      (user.user_metadata?.nome_completo as string | undefined)?.trim() || undefined;

    const clienteDados = criarClienteDados(request);
    if (clienteDados) {
      try {
        const { data: perfil } = await clienteDados
          .from('perfis')
          .select('nome_completo')
          .eq('id', user.id)
          .maybeSingle();

        if (perfil?.nome_completo && typeof perfil.nome_completo === 'string') {
          nomePerfil = perfil.nome_completo.trim() || nomePerfil;
        }
      } catch {
        // best-effort fallback to metadata/email
      }
    }

    return {
      id: user.id,
      email: user.email || undefined,
      nome: nomePerfil || user.email?.split('@')[0] || undefined,
    };
  } catch {
    return {};
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapearContatoLinha(c: any): Contato {
  return {
    id: c.id,
    empresa_id: c.empresa_id || '',
    empresa_nome: c.empresa?.nome || '',
    nome: c.nome || '',
    email: c.email || '',
    telefone_whatsapp: c.telefone_whatsapp || '',
    cargo: c.cargo || '',
    responsavel_id: c.responsavel_id || '',
    responsavel_nome: c.responsavel?.nome_completo || undefined,
    responsavel_avatar: c.responsavel?.avatar_url || undefined,
    criado_em: c.criado_em,
    consentimento_email: c.consentimento_email,
    descadastrado_email: c.descadastrado_email,
    descadastrado_em: c.descadastrado_em || undefined,
    motivo_descadastramento: c.motivo_descadastramento || undefined,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapearEmpresaLinha(e: any): Empresa {
  const cp =
    e.campos_personalizados && typeof e.campos_personalizados === 'object'
      ? e.campos_personalizados
      : {};
  const cnpjOuCpf = e.cpf_cnpj || e.cnpj || cp.cpf_cnpj || '-';
  const digitos = String(cnpjOuCpf).replace(/\D/g, '');
  const tipoInferido: 'PF' | 'PJ' =
    e.tipo_cliente || cp.tipo_cliente || (digitos.length === 11 ? 'PF' : 'PJ');

  return {
    id: e.id,
    tipo_cliente: tipoInferido,
    cpf_cnpj: digitos || cnpjOuCpf,
    nome: e.nome || e.razao_social || cp.razao_social || 'Sem Nome',
    razao_social: e.razao_social || cp.razao_social || e.nome || '',
    nome_fantasia: e.nome_fantasia || cp.nome_fantasia || '',
    cnpj: e.cnpj || e.cpf_cnpj || cp.cpf_cnpj || '-',
    endereco: e.endereco || cp.endereco || '',
    contato_principal: e.contato_principal || cp.contato_principal || '',
    whatsapp_principal: e.whatsapp_principal || cp.whatsapp_principal || '',
    email_principal: e.email_principal || cp.email_principal || '',
    origem_lead: e.origem_lead || cp.origem_lead || '',
    dominio: e.dominio || '',
    segmento: e.segmento || cp.origem_lead || e.origem_lead || 'Geral',
    responsavel_id: e.responsavel_id || DADOS_MEMBROS[0].id,
    total_negocios: e.negocios?.length || 0,
    criado_em: e.criado_em,
  };
}

export async function GET(request: NextRequest) {
  try {
    const auth = await verificarAutorizacaoApi(request);
    if (!auth.autorizado) {
      return NextResponse.json({ erro: auth.motivo }, { status: 401 });
    }

    const supabase = criarClienteDados(request);
    if (!supabase) {
      return NextResponse.json(
        { erro: 'Serviço indisponível no momento.' },
        { status: 500 }
      );
    }

    const { searchParams } = new URL(request.url);
    if (searchParams.get('somente') === 'empresas') {
      let { data: empData, error: empErr } = await supabase
        .from('empresas')
        .select('*, negocios:negocios(id)')
        .order('criado_em', { ascending: false });

      if (empErr) {
        const fallbackEmp = await supabase
          .from('empresas')
          .select('*')
          .order('criado_em', { ascending: false });
        empData = fallbackEmp.data;
        empErr = fallbackEmp.error;
      }

      if (empErr) {
        return NextResponse.json(
          { erro: `Erro ao listar empresas: ${empErr.message}` },
          { status: 500 }
        );
      }

      const empresasMapeadas = (empData || []).map(mapearEmpresaLinha);
      return NextResponse.json(
        {
          sucesso: true,
          total: empresasMapeadas.length,
          empresas: empresasMapeadas,
        },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    let { data, error } = await supabase
      .from('contatos')
      .select('*, empresa:empresas(nome), responsavel:perfis(id, nome_completo, avatar_url)')
      .order('criado_em', { ascending: false });

    if (error) {
      const resSecundario = await supabase
        .from('contatos')
        .select('*, empresa:empresas(nome)')
        .order('criado_em', { ascending: false });
      data = resSecundario.data;
      error = resSecundario.error;
    }

    if (error) {
      const resBasico = await supabase
        .from('contatos')
        .select('*')
        .order('criado_em', { ascending: false });
      data = resBasico.data;
      error = resBasico.error;
    }

    if (error) {
      return NextResponse.json(
        { erro: `Erro ao listar contatos: ${error.message}` },
        { status: 500 }
      );
    }

    const contatosMapeados = (data || []).map(mapearContatoLinha);

    return NextResponse.json(
      {
        sucesso: true,
        total: contatosMapeados.length,
        contatos: contatosMapeados,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json(
      { erro: 'Erro interno ao listar contatos.' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await verificarAutorizacaoApi(request);
    if (!auth.autorizado) {
      return NextResponse.json({ erro: auth.motivo }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const nome = typeof body?.nome === 'string' ? body.nome.trim() : '';

    if (!nome) {
      return NextResponse.json(
        { erro: 'O nome do contato é obrigatório.' },
        { status: 400 }
      );
    }

    const supabase = criarClienteDados(request);
    if (!supabase) {
      return NextResponse.json(
        { erro: 'Serviço indisponível no momento.' },
        { status: 500 }
      );
    }

    const autor = await obterUsuarioAutenticado(request);

    let empresaIdValido: string | null = null;
    const empresaIdRaw =
      typeof body?.empresa_id === 'string' ? body.empresa_id.trim() : '';
    if (empresaIdRaw) {
      const { data: empExistente } = await supabase
        .from('empresas')
        .select('id')
        .eq('id', empresaIdRaw)
        .maybeSingle();
      if (empExistente?.id) {
        empresaIdValido = empExistente.id;
      }
    }

    let responsavelIdValido: string | null = null;
    const responsavelIdRaw =
      typeof body?.responsavel_id === 'string' ? body.responsavel_id.trim() : '';
    if (responsavelIdRaw) {
      const { data: respExistente } = await supabase
        .from('perfis')
        .select('id')
        .eq('id', responsavelIdRaw)
        .maybeSingle();
      if (respExistente?.id) {
        responsavelIdValido = respExistente.id;
      }
    } else if (autor.id) {
      const { data: autorPerfil } = await supabase
        .from('perfis')
        .select('id')
        .eq('id', autor.id)
        .maybeSingle();
      if (autorPerfil?.id) {
        responsavelIdValido = autorPerfil.id;
      }
    }

    const camposPersonalizados =
      body?.campos_personalizados && typeof body.campos_personalizados === 'object'
        ? { ...body.campos_personalizados }
        : {};
    if (autor.id) camposPersonalizados._criado_por_id = autor.id;
    if (autor.nome) camposPersonalizados._criado_por_nome = autor.nome;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const insertPayload: Record<string, any> = {
      ...(typeof body?.id === 'string' && body.id.trim() ? { id: body.id.trim() } : {}),
      organizacao_id: ORG_PADRAO_ID,
      nome,
      email: typeof body?.email === 'string' ? body.email.trim() : '',
      telefone_whatsapp:
        typeof body?.telefone_whatsapp === 'string' ? body.telefone_whatsapp.trim() : '',
      cargo: typeof body?.cargo === 'string' ? body.cargo.trim() : '',
      empresa_id: empresaIdValido,
      responsavel_id: responsavelIdValido,
      campos_personalizados: camposPersonalizados,
    };

    let { data, error } = await supabase
      .from('contatos')
      .insert(insertPayload)
      .select('*, empresa:empresas(nome), responsavel:perfis(id, nome_completo, avatar_url)')
      .single();

    if (error) {
      const resSemResp = await supabase
        .from('contatos')
        .insert(insertPayload)
        .select('*, empresa:empresas(nome)')
        .single();
      if (!resSemResp.error && resSemResp.data) {
        data = resSemResp.data;
        error = null;
      }
    }

    if (error) {
      const resBasico = await supabase
        .from('contatos')
        .insert(insertPayload)
        .select('*')
        .single();
      if (!resBasico.error && resBasico.data) {
        data = resBasico.data;
        error = null;
      }
    }

    if (error || !data) {
      return NextResponse.json(
        { erro: `Não foi possível cadastrar o contato: ${error?.message || 'erro desconhecido'}` },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        sucesso: true,
        contato: mapearContatoLinha(data),
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { erro: 'Erro interno ao cadastrar contato.' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await verificarAutorizacaoApi(request);
    if (!auth.autorizado) {
      return NextResponse.json({ erro: auth.motivo }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const contatoId = typeof body?.id === 'string' ? body.id.trim() : '';
    const dados = body?.dados && typeof body.dados === 'object' ? body.dados : body;

    if (!contatoId || !dados || typeof dados !== 'object') {
      return NextResponse.json(
        { erro: 'Dados inválidos para atualizar o contato.' },
        { status: 400 }
      );
    }

    const supabase = criarClienteDados(request);
    if (!supabase) {
      return NextResponse.json(
        { erro: 'Serviço indisponível no momento.' },
        { status: 500 }
      );
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const updatePayload: Record<string, any> = {
      atualizado_em: new Date().toISOString(),
    };

    if (dados.nome !== undefined) {
      const nomeLimpo = String(dados.nome).trim();
      if (!nomeLimpo) {
        return NextResponse.json(
          { erro: 'O nome do contato é obrigatório.' },
          { status: 400 }
        );
      }
      updatePayload.nome = nomeLimpo;
    }
    if (dados.email !== undefined) updatePayload.email = String(dados.email).trim();
    if (dados.telefone_whatsapp !== undefined) {
      updatePayload.telefone_whatsapp = String(dados.telefone_whatsapp).trim();
    }
    if (dados.cargo !== undefined) updatePayload.cargo = String(dados.cargo).trim();
    if (dados.empresa_id !== undefined) {
      const empresaIdRaw =
        typeof dados.empresa_id === 'string' ? dados.empresa_id.trim() : '';
      if (empresaIdRaw) {
        const { data: empExistente } = await supabase
          .from('empresas')
          .select('id')
          .eq('id', empresaIdRaw)
          .maybeSingle();
        updatePayload.empresa_id = empExistente?.id || null;
      } else {
        updatePayload.empresa_id = null;
      }
    }
    if (dados.responsavel_id !== undefined) {
      const responsavelIdRaw =
        typeof dados.responsavel_id === 'string' ? dados.responsavel_id.trim() : '';
      if (responsavelIdRaw) {
        const { data: respExistente } = await supabase
          .from('perfis')
          .select('id')
          .eq('id', responsavelIdRaw)
          .maybeSingle();
        updatePayload.responsavel_id = respExistente?.id || null;
      } else {
        updatePayload.responsavel_id = null;
      }
    }

    let { data, error } = await supabase
      .from('contatos')
      .update(updatePayload)
      .eq('id', contatoId)
      .select('*, empresa:empresas(nome), responsavel:perfis(id, nome_completo, avatar_url)')
      .single();

    if (error) {
      const resSemResp = await supabase
        .from('contatos')
        .update(updatePayload)
        .eq('id', contatoId)
        .select('*, empresa:empresas(nome)')
        .single();
      if (!resSemResp.error && resSemResp.data) {
        data = resSemResp.data;
        error = null;
      }
    }

    if (error) {
      const resBasico = await supabase
        .from('contatos')
        .update(updatePayload)
        .eq('id', contatoId)
        .select('*')
        .single();
      if (!resBasico.error && resBasico.data) {
        data = resBasico.data;
        error = null;
      }
    }

    if (error || !data) {
      return NextResponse.json(
        { erro: `Não foi possível atualizar o contato: ${error?.message || 'não encontrado'}` },
        { status: error ? 500 : 404 }
      );
    }

    return NextResponse.json({
      sucesso: true,
      contato: mapearContatoLinha(data),
    });
  } catch {
    return NextResponse.json(
      { erro: 'Erro interno ao atualizar contato.' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await verificarAutorizacaoApi(request);
    if (!auth.autorizado) {
      return NextResponse.json({ erro: auth.motivo }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    let contatoId = searchParams.get('id')?.trim() || '';

    if (!contatoId) {
      try {
        const body = await request.json();
        contatoId = typeof body?.id === 'string' ? body.id.trim() : '';
      } catch {
        // ignore missing/invalid JSON body
      }
    }

    if (!contatoId) {
      return NextResponse.json(
        { erro: 'ID do contato é obrigatório para exclusão.' },
        { status: 400 }
      );
    }

    const supabase = criarClienteDados(request);
    if (!supabase) {
      return NextResponse.json(
        { erro: 'Serviço indisponível no momento.' },
        { status: 500 }
      );
    }

    const { error } = await supabase.from('contatos').delete().eq('id', contatoId);
    if (error) {
      return NextResponse.json(
        { erro: `Não foi possível excluir o contato: ${error.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({
      sucesso: true,
      id: contatoId,
    });
  } catch {
    return NextResponse.json(
      { erro: 'Erro interno ao excluir contato.' },
      { status: 500 }
    );
  }
}
