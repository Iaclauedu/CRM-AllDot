import { NextRequest, NextResponse } from 'next/server';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { createServerClient } from '@supabase/ssr';
import { verificarAutorizacaoApi } from '@/lib/security/api-auth';
import {
  DADOS_MEMBROS,
  type TarefaCentral,
  type NegocioResumoTarefa,
} from '@/lib/mock-data';
import { obterCodigoNegocio } from '@/lib/utils';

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
        // best-effort fallback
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

function avatarPorNome(nome: string): string {
  return `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(
    nome || 'CRM'
  )}&backgroundColor=0284c7,0ea5e9,10b981,6366f1`;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function carregarMapaPerfis(supabase: any) {
  const mapa = new Map<string, { id: string; nome: string; avatar?: string }>();
  try {
    const { data } = await supabase
      .from('perfis')
      .select('id, nome_completo, avatar_url');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (data || []).forEach((p: any) => {
      if (p?.id) {
        const nome = p.nome_completo || 'Membro da Equipe';
        mapa.set(p.id, {
          id: p.id,
          nome,
          avatar: p.avatar_url || avatarPorNome(nome),
        });
      }
    });
  } catch {
    // ignore profile cache failure
  }
  return mapa;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function resolverCriadoPorId(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  candidatoId?: string | null,
  sessaoUserId?: string
): Promise<string> {
  const tentarIds = [candidatoId?.trim(), sessaoUserId?.trim()].filter(
    Boolean
  ) as string[];

  for (const pid of tentarIds) {
    const { data } = await supabase
      .from('perfis')
      .select('id')
      .eq('id', pid)
      .maybeSingle();
    if (data?.id) return data.id;
  }

  const { data: primeiroPerfil } = await supabase
    .from('perfis')
    .select('id')
    .order('criado_em', { ascending: true })
    .limit(1)
    .maybeSingle();

  return primeiroPerfil?.id || DADOS_MEMBROS[0].id;
}

function mapearAtividadeParaTarefa(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  a: any,
  mapaPerfis: Map<string, { id: string; nome: string; avatar?: string }>
): TarefaCentral {
  const perfil = a.criado_por ? mapaPerfis.get(a.criado_por) : undefined;
  const nomeAutor =
    a.autor?.nome_completo || perfil?.nome || 'Membro da Equipe';
  const avatarAutor =
    a.autor?.avatar_url || perfil?.avatar || avatarPorNome(nomeAutor);

  const neg = a.negocio;
  const cont = a.contato || neg?.contato;
  const empNome =
    neg?.empresa?.nome || a.contato?.empresa?.nome || undefined;

  return {
    id: a.id,
    tipo: a.tipo || 'tarefa',
    titulo: a.titulo || '',
    descricao: a.descricao || undefined,
    data_vencimento: a.data_vencimento || undefined,
    concluida_em: a.concluida_em || undefined,
    criado_em: a.criado_em,
    criado_por_id: a.criado_por || undefined,
    criado_por_nome: nomeAutor,
    criado_por_avatar: avatarAutor,
    negocio_id: a.negocio_id || undefined,
    negocio_titulo: neg?.titulo || undefined,
    negocio_codigo: neg
      ? obterCodigoNegocio({
          id: neg.id,
          campos_personalizados: neg.campos_personalizados,
        })
      : undefined,
    contato_id: a.contato_id || cont?.id || undefined,
    contato_nome: cont?.nome || undefined,
    contato_email: cont?.email || undefined,
    contato_whatsapp: cont?.telefone_whatsapp || undefined,
    empresa_nome: empNome,
    origem: 'atividades',
  };
}

function mapearJsonbContatoParaTarefa(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  item: any,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  contato: any,
  mapaPerfis: Map<string, { id: string; nome: string; avatar?: string }>
): TarefaCentral {
  const perfil = item.criado_por_id
    ? mapaPerfis.get(item.criado_por_id)
    : undefined;
  const nomeAutor =
    perfil?.nome || item.criado_por_nome || 'Membro da Equipe';
  const avatarAutor = perfil?.avatar || avatarPorNome(nomeAutor);

  return {
    id: item.id,
    tipo: item.tipo || 'tarefa',
    titulo: item.titulo || '',
    descricao: item.descricao || undefined,
    data_vencimento: item.data_vencimento || undefined,
    concluida_em: item.concluida_em || undefined,
    criado_em: item.criado_em || new Date().toISOString(),
    criado_por_id: item.criado_por_id || undefined,
    criado_por_nome: nomeAutor,
    criado_por_avatar: avatarAutor,
    negocio_id: undefined,
    negocio_titulo: undefined,
    negocio_codigo: undefined,
    contato_id: contato.id,
    contato_nome: contato.nome || '',
    contato_email: contato.email || undefined,
    contato_whatsapp: contato.telefone_whatsapp || undefined,
    empresa_nome: contato.empresa?.nome || undefined,
    origem: 'contato_jsonb',
  };
}

function ordenarTarefasCentral(lista: TarefaCentral[]): TarefaCentral[] {
  return [...lista].sort((a, b) => {
    const aConc = Boolean(a.concluida_em);
    const bConc = Boolean(b.concluida_em);
    if (aConc !== bConc) return aConc ? 1 : -1;

    if (!aConc) {
      const aVenc = a.data_vencimento
        ? new Date(a.data_vencimento).getTime()
        : Number.POSITIVE_INFINITY;
      const bVenc = b.data_vencimento
        ? new Date(b.data_vencimento).getTime()
        : Number.POSITIVE_INFINITY;
      if (aVenc !== bVenc) return aVenc - bVenc;
      return new Date(b.criado_em).getTime() - new Date(a.criado_em).getTime();
    }

    const aConcTs = a.concluida_em ? new Date(a.concluida_em).getTime() : 0;
    const bConcTs = b.concluida_em ? new Date(b.concluida_em).getTime() : 0;
    return bConcTs - aConcTs;
  });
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
    if (searchParams.get('somente') === 'negocios') {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let negsData: any[] | null = null;
      const resNegs = await supabase
        .from('negocios')
        .select(
          'id, titulo, status, empresa_id, contato_id, campos_personalizados, empresa:empresas(nome), contato:contatos(id, nome)'
        )
        .order('criado_em', { ascending: false });
      negsData = resNegs.data;
      let negsErr = resNegs.error;

      if (negsErr) {
        const resBasico = await supabase
          .from('negocios')
          .select('id, titulo, status, empresa_id, contato_id, campos_personalizados')
          .order('criado_em', { ascending: false });
        negsData = resBasico.data;
        negsErr = resBasico.error;
      }

      if (negsErr) {
        return NextResponse.json(
          { erro: `Erro ao consultar negociações: ${negsErr.message}` },
          { status: 500 }
        );
      }

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const negocios: NegocioResumoTarefa[] = (negsData || []).map((n: any) => ({
        id: n.id,
        codigo: obterCodigoNegocio({
          id: n.id,
          campos_personalizados: n.campos_personalizados,
        }),
        titulo: n.titulo || 'Negócio sem título',
        status: n.status || 'aberto',
        empresa_id: n.empresa_id || undefined,
        empresa_nome: n.empresa?.nome || undefined,
        contato_id: n.contato_id || n.contato?.id || undefined,
        contato_nome: n.contato?.nome || undefined,
      }));

      return NextResponse.json(
        { sucesso: true, total: negocios.length, negocios },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const mapaPerfis = await carregarMapaPerfis(supabase);

    const selectCompleto =
      '*, negocio:negocios(id, titulo, status, campos_personalizados, empresa:empresas(nome), contato:contatos(id, nome, email, telefone_whatsapp)), contato:contatos(id, nome, email, telefone_whatsapp, empresa:empresas(nome)), autor:perfis(id, nome_completo, avatar_url)';

    let { data: ativData, error: ativErr } = await supabase
      .from('atividades')
      .select(selectCompleto)
      .or('tipo.in.(tarefa,ligacao,reuniao,whatsapp),data_vencimento.not.is.null')
      .order('criado_em', { ascending: false });

    if (ativErr) {
      const resSecundario = await supabase
        .from('atividades')
        .select(
          '*, negocio:negocios(id, titulo, status, campos_personalizados, empresa:empresas(nome)), contato:contatos(id, nome, email, telefone_whatsapp)'
        )
        .or('tipo.in.(tarefa,ligacao,reuniao,whatsapp),data_vencimento.not.is.null')
        .order('criado_em', { ascending: false });
      ativData = resSecundario.data;
      ativErr = resSecundario.error;
    }

    if (ativErr) {
      const resBasico = await supabase
        .from('atividades')
        .select('*')
        .or('tipo.in.(tarefa,ligacao,reuniao,whatsapp),data_vencimento.not.is.null')
        .order('criado_em', { ascending: false });
      ativData = resBasico.data;
      ativErr = resBasico.error;
    }

    if (ativErr) {
      return NextResponse.json(
        { erro: `Erro ao consultar tarefas: ${ativErr.message}` },
        { status: 500 }
      );
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const tarefasAtividades: TarefaCentral[] = (ativData || []).map((a: any) =>
      mapearAtividadeParaTarefa(a, mapaPerfis)
    );

    // Tarefas atribuídas diretamente a contatos (fallback JSONB quando negocio_id é NOT NULL)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let contatosComTarefas: any[] | null = (
      await supabase
        .from('contatos')
        .select('id, nome, email, telefone_whatsapp, campos_personalizados, empresa:empresas(nome)')
        .not('campos_personalizados', 'is', null)
    ).data;

    if (!contatosComTarefas) {
      const fallbackCont = await supabase
        .from('contatos')
        .select('id, nome, email, telefone_whatsapp, campos_personalizados')
        .not('campos_personalizados', 'is', null);
      contatosComTarefas = fallbackCont.data;
    }

    const tarefasContatos: TarefaCentral[] = [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (contatosComTarefas || []).forEach((contato: any) => {
      const listaJson = contato?.campos_personalizados?._tarefas_contato;
      if (Array.isArray(listaJson) && listaJson.length > 0) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        listaJson.forEach((item: any) => {
          if (item && item.id && item.titulo) {
            tarefasContatos.push(
              mapearJsonbContatoParaTarefa(item, contato, mapaPerfis)
            );
          }
        });
      }
    });

    const tarefasOrdenadas = ordenarTarefasCentral([
      ...tarefasAtividades,
      ...tarefasContatos,
    ]);

    return NextResponse.json(
      {
        sucesso: true,
        total: tarefasOrdenadas.length,
        tarefas: tarefasOrdenadas,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json(
      { erro: 'Erro interno ao listar tarefas.' },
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
    const titulo = typeof body?.titulo === 'string' ? body.titulo.trim() : '';

    if (!titulo) {
      return NextResponse.json(
        { erro: 'O título da tarefa é obrigatório.' },
        { status: 400 }
      );
    }

    const negocioId =
      typeof body?.negocio_id === 'string' ? body.negocio_id.trim() : '';
    const contatoId =
      typeof body?.contato_id === 'string' ? body.contato_id.trim() : '';

    if (!negocioId && !contatoId) {
      return NextResponse.json(
        { erro: 'Atribua a tarefa a uma negociação ou a um contato cadastrado.' },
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

    const usuarioSessao = await obterUsuarioAutenticado(request);
    const criadoPorId = await resolverCriadoPorId(
      supabase,
      body?.responsavel_id || body?.criado_por_id,
      usuarioSessao.id
    );
    const mapaPerfis = await carregarMapaPerfis(supabase);

    const tiposPermitidos = new Set([
      'ligacao',
      'reuniao',
      'whatsapp',
      'email',
      'nota',
      'tarefa',
    ]);
    const tipoFinal = tiposPermitidos.has(body?.tipo) ? body.tipo : 'tarefa';
    const tarefaId =
      typeof body?.id === 'string' && body.id.trim()
        ? body.id.trim()
        : crypto.randomUUID();
    const agoraIso = new Date().toISOString();
    const dataVencimento =
      typeof body?.data_vencimento === 'string' && body.data_vencimento.trim()
        ? body.data_vencimento.trim()
        : null;
    const concluidaEm =
      typeof body?.concluida_em === 'string' && body.concluida_em.trim()
        ? body.concluida_em.trim()
        : null;
    const descricao =
      typeof body?.descricao === 'string' && body.descricao.trim()
        ? body.descricao.trim()
        : null;

    // 1. Tarefa vinculada a uma negociação (vai para public.atividades)
    if (negocioId) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let negocio: any = (
        await supabase
          .from('negocios')
          .select(
            'id, titulo, contato_id, empresa_id, campos_personalizados, empresa:empresas(nome), contato:contatos(id, nome, email, telefone_whatsapp)'
          )
          .eq('id', negocioId)
          .maybeSingle()
      ).data;

      if (!negocio) {
        const resNegBasico = await supabase
          .from('negocios')
          .select('id, titulo, contato_id, empresa_id, campos_personalizados')
          .eq('id', negocioId)
          .maybeSingle();
        negocio = resNegBasico.data;
      }

      if (!negocio) {
        return NextResponse.json(
          { erro: 'Negociação selecionada não encontrada.' },
          { status: 404 }
        );
      }

      const payloadAtividade = {
        id: tarefaId,
        organizacao_id: ORG_PADRAO_ID,
        negocio_id: negocio.id,
        contato_id: contatoId || negocio.contato_id || null,
        empresa_id: negocio.empresa_id || null,
        tipo: tipoFinal,
        titulo,
        descricao,
        data_vencimento: dataVencimento,
        concluida_em: concluidaEm,
        criado_por: criadoPorId,
        criado_em: agoraIso,
      };

      let { data: inserida, error: errIns } = await supabase
        .from('atividades')
        .insert(payloadAtividade)
        .select(
          '*, negocio:negocios(id, titulo, status, campos_personalizados, empresa:empresas(nome), contato:contatos(id, nome, email, telefone_whatsapp)), contato:contatos(id, nome, email, telefone_whatsapp, empresa:empresas(nome)), autor:perfis(id, nome_completo, avatar_url)'
        )
        .single();

      if (errIns) {
        const resSimples = await supabase
          .from('atividades')
          .insert(payloadAtividade)
          .select('*')
          .single();
        inserida = resSimples.data;
        errIns = resSimples.error;
      }

      if (errIns || !inserida) {
        return NextResponse.json(
          { erro: `Não foi possível salvar a tarefa: ${errIns?.message || 'erro desconhecido'}` },
          { status: 500 }
        );
      }

      await supabase
        .from('negocios')
        .update({ ultima_atividade_em: agoraIso, atualizado_em: agoraIso })
        .eq('id', negocio.id);

      const tarefaFormatada = mapearAtividadeParaTarefa(
        {
          ...inserida,
          negocio: inserida.negocio || negocio,
        },
        mapaPerfis
      );

      return NextResponse.json(
        { sucesso: true, tarefa: tarefaFormatada },
        { status: 201 }
      );
    }

    // 2. Tarefa atribuída apenas a um Contato cadastrado (sem negócio)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let contato: any = (
      await supabase
        .from('contatos')
        .select('id, nome, email, telefone_whatsapp, empresa_id, campos_personalizados, empresa:empresas(nome)')
        .eq('id', contatoId)
        .maybeSingle()
    ).data;

    if (!contato) {
      const fallbackCont = await supabase
        .from('contatos')
        .select('id, nome, email, telefone_whatsapp, empresa_id, campos_personalizados')
        .eq('id', contatoId)
        .maybeSingle();
      contato = fallbackCont.data;
    }

    if (!contato) {
      return NextResponse.json(
        { erro: 'Contato selecionado não encontrado.' },
        { status: 404 }
      );
    }

    // Tenta inserir direto em atividades (caso migration 015 já tenha sido aplicada)
    const payloadContatoAtiv = {
      id: tarefaId,
      organizacao_id: ORG_PADRAO_ID,
      negocio_id: null,
      contato_id: contato.id,
      empresa_id: contato.empresa_id || null,
      tipo: tipoFinal,
      titulo,
      descricao,
      data_vencimento: dataVencimento,
      concluida_em: concluidaEm,
      criado_por: criadoPorId,
      criado_em: agoraIso,
    };

    const tentativaAtiv = await supabase
      .from('atividades')
      .insert(payloadContatoAtiv)
      .select(
        '*, contato:contatos(id, nome, email, telefone_whatsapp, empresa:empresas(nome)), autor:perfis(id, nome_completo, avatar_url)'
      )
      .single();

    if (!tentativaAtiv.error && tentativaAtiv.data) {
      return NextResponse.json(
        {
          sucesso: true,
          tarefa: mapearAtividadeParaTarefa(tentativaAtiv.data, mapaPerfis),
        },
        { status: 201 }
      );
    }

    // Fallback seguro quando negocio_id ainda é NOT NULL no banco: armazena em campos_personalizados._tarefas_contato
    const cpAtual =
      contato.campos_personalizados && typeof contato.campos_personalizados === 'object'
        ? { ...contato.campos_personalizados }
        : {};
    const listaAtual = Array.isArray(cpAtual._tarefas_contato)
      ? [...cpAtual._tarefas_contato]
      : [];

    const perfilAutor = mapaPerfis.get(criadoPorId);
    const novoItemJson = {
      id: tarefaId,
      tipo: tipoFinal,
      titulo,
      descricao,
      data_vencimento: dataVencimento,
      concluida_em: concluidaEm,
      criado_por_id: criadoPorId,
      criado_por_nome:
        perfilAutor?.nome || usuarioSessao.nome || 'Membro da Equipe',
      criado_em: agoraIso,
    };

    cpAtual._tarefas_contato = [novoItemJson, ...listaAtual];

    const { error: errUpdateContato } = await supabase
      .from('contatos')
      .update({
        campos_personalizados: cpAtual,
        atualizado_em: agoraIso,
      })
      .eq('id', contato.id);

    if (errUpdateContato) {
      return NextResponse.json(
        { erro: `Não foi possível salvar a tarefa no contato: ${errUpdateContato.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        sucesso: true,
        tarefa: mapearJsonbContatoParaTarefa(novoItemJson, contato, mapaPerfis),
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { erro: 'Erro interno ao criar tarefa.' },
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
    const tarefaId = typeof body?.id === 'string' ? body.id.trim() : '';

    if (!tarefaId) {
      return NextResponse.json(
        { erro: 'ID da tarefa é obrigatório para atualização.' },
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

    const agoraIso = new Date().toISOString();
    const mapaPerfis = await carregarMapaPerfis(supabase);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const updatePayload: Record<string, any> = {
      atualizado_em: agoraIso,
    };

    if (typeof body?.concluida === 'boolean') {
      updatePayload.concluida_em = body.concluida ? agoraIso : null;
    } else if (body?.concluida_em !== undefined) {
      updatePayload.concluida_em = body.concluida_em || null;
    }

    if (body?.titulo !== undefined) {
      const t = String(body.titulo).trim();
      if (!t) {
        return NextResponse.json(
          { erro: 'O título da tarefa não pode ficar vazio.' },
          { status: 400 }
        );
      }
      updatePayload.titulo = t;
    }

    if (body?.descricao !== undefined) {
      updatePayload.descricao =
        typeof body.descricao === 'string' && body.descricao.trim()
          ? body.descricao.trim()
          : null;
    }

    if (body?.data_vencimento !== undefined) {
      updatePayload.data_vencimento =
        typeof body.data_vencimento === 'string' && body.data_vencimento.trim()
          ? body.data_vencimento.trim()
          : null;
    }

    if (typeof body?.responsavel_id === 'string' && body.responsavel_id.trim()) {
      const respValido = await resolverCriadoPorId(supabase, body.responsavel_id);
      updatePayload.criado_por = respValido;
    }

    if (body?.origem !== 'contato_jsonb') {
      const { data: ativAtualizada, error: errAtiv } = await supabase
        .from('atividades')
        .update(updatePayload)
        .eq('id', tarefaId)
        .select(
          '*, negocio:negocios(id, titulo, status, campos_personalizados, empresa:empresas(nome), contato:contatos(id, nome, email, telefone_whatsapp)), contato:contatos(id, nome, email, telefone_whatsapp, empresa:empresas(nome)), autor:perfis(id, nome_completo, avatar_url)'
        )
        .maybeSingle();

      if (!errAtiv && ativAtualizada) {
        return NextResponse.json({
          sucesso: true,
          tarefa: mapearAtividadeParaTarefa(ativAtualizada, mapaPerfis),
        });
      }
    }

    // Procura em contatos.campos_personalizados._tarefas_contato
    const contatoHint =
      typeof body?.contato_id === 'string' ? body.contato_id.trim() : '';
    let queryContatos = supabase
      .from('contatos')
      .select('id, nome, email, telefone_whatsapp, campos_personalizados, empresa:empresas(nome)');
    if (contatoHint) {
      queryContatos = queryContatos.eq('id', contatoHint);
    } else {
      queryContatos = queryContatos.not('campos_personalizados', 'is', null);
    }

    const { data: contatosLista } = await queryContatos;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    for (const contato of contatosLista || []) {
      const cp =
        contato.campos_personalizados && typeof contato.campos_personalizados === 'object'
          ? { ...contato.campos_personalizados }
          : null;
      if (!cp || !Array.isArray(cp._tarefas_contato)) continue;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const idx = cp._tarefas_contato.findIndex((item: any) => item?.id === tarefaId);
      if (idx === -1) continue;

      const atual = { ...cp._tarefas_contato[idx] };
      if (updatePayload.titulo !== undefined) atual.titulo = updatePayload.titulo;
      if (updatePayload.descricao !== undefined) atual.descricao = updatePayload.descricao;
      if (updatePayload.data_vencimento !== undefined) {
        atual.data_vencimento = updatePayload.data_vencimento;
      }
      if (updatePayload.concluida_em !== undefined) {
        atual.concluida_em = updatePayload.concluida_em;
      }
      if (updatePayload.criado_por !== undefined) {
        atual.criado_por_id = updatePayload.criado_por;
        atual.criado_por_nome =
          mapaPerfis.get(updatePayload.criado_por)?.nome || atual.criado_por_nome;
      }

      const novoArr = [...cp._tarefas_contato];
      novoArr[idx] = atual;
      cp._tarefas_contato = novoArr;

      const { error: errUpd } = await supabase
        .from('contatos')
        .update({ campos_personalizados: cp, atualizado_em: agoraIso })
        .eq('id', contato.id);

      if (errUpd) {
        return NextResponse.json(
          { erro: `Não foi possível atualizar a tarefa: ${errUpd.message}` },
          { status: 500 }
        );
      }

      return NextResponse.json({
        sucesso: true,
        tarefa: mapearJsonbContatoParaTarefa(atual, contato, mapaPerfis),
      });
    }

    return NextResponse.json(
      { erro: 'Tarefa não encontrada.' },
      { status: 404 }
    );
  } catch {
    return NextResponse.json(
      { erro: 'Erro interno ao atualizar tarefa.' },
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
    let tarefaId = searchParams.get('id')?.trim() || '';
    let contatoIdHint = searchParams.get('contato_id')?.trim() || '';
    let origemHint = searchParams.get('origem')?.trim() || '';

    if (!tarefaId) {
      try {
        const body = await request.json();
        tarefaId = typeof body?.id === 'string' ? body.id.trim() : '';
        if (!contatoIdHint && typeof body?.contato_id === 'string') {
          contatoIdHint = body.contato_id.trim();
        }
        if (!origemHint && typeof body?.origem === 'string') {
          origemHint = body.origem.trim();
        }
      } catch {
        // ignore invalid/empty JSON body
      }
    }

    if (!tarefaId) {
      return NextResponse.json(
        { erro: 'ID da tarefa é obrigatório para exclusão.' },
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

    if (origemHint !== 'contato_jsonb') {
      const { data: removidaAtiv, error: errDelAtiv } = await supabase
        .from('atividades')
        .delete()
        .eq('id', tarefaId)
        .select('id');

      if (errDelAtiv) {
        return NextResponse.json(
          { erro: `Não foi possível excluir a tarefa: ${errDelAtiv.message}` },
          { status: 500 }
        );
      }

      if (removidaAtiv && removidaAtiv.length > 0) {
        return NextResponse.json({ sucesso: true, id: tarefaId });
      }
    }

    let queryContatos = supabase
      .from('contatos')
      .select('id, campos_personalizados');
    if (contatoIdHint) {
      queryContatos = queryContatos.eq('id', contatoIdHint);
    } else {
      queryContatos = queryContatos.not('campos_personalizados', 'is', null);
    }

    const { data: contatosLista } = await queryContatos;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    for (const contato of contatosLista || []) {
      const cp =
        contato.campos_personalizados && typeof contato.campos_personalizados === 'object'
          ? { ...contato.campos_personalizados }
          : null;
      if (!cp || !Array.isArray(cp._tarefas_contato)) continue;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const filtrado = cp._tarefas_contato.filter((item: any) => item?.id !== tarefaId);
      if (filtrado.length === cp._tarefas_contato.length) continue;

      if (filtrado.length === 0) {
        delete cp._tarefas_contato;
      } else {
        cp._tarefas_contato = filtrado;
      }

      const { error: errUpd } = await supabase
        .from('contatos')
        .update({
          campos_personalizados: cp,
          atualizado_em: new Date().toISOString(),
        })
        .eq('id', contato.id);

      if (errUpd) {
        return NextResponse.json(
          { erro: `Não foi possível excluir a tarefa: ${errUpd.message}` },
          { status: 500 }
        );
      }

      return NextResponse.json({ sucesso: true, id: tarefaId });
    }

    return NextResponse.json({ sucesso: true, id: tarefaId });
  } catch {
    return NextResponse.json(
      { erro: 'Erro interno ao excluir tarefa.' },
      { status: 500 }
    );
  }
}
