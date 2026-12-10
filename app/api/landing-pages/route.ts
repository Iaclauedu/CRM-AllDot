import { NextRequest, NextResponse } from 'next/server';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { createServerClient } from '@supabase/ssr';
import { verificarAutorizacaoApi } from '@/lib/security/api-auth';
import {
  DADOS_MEMBROS,
  DADOS_ETAPAS,
  type ConfiguracaoIntegracaoLP,
  type RegraCriacaoNegocioLP,
} from '@/lib/mock-data';

const ORG_PADRAO_ID = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
const FUNIL_PADRAO_ID = 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
const FALLBACK_CHAVE_LISTA_LPS = '_lista_integracoes_lp';

const REGRAS_VALIDAS: RegraCriacaoNegocioLP[] = [
  'sempre_criar',
  'atualizar_aberto',
  'bloquear_duplicado',
];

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

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalizarLp(raw: any): ConfiguracaoIntegracaoLP {
  const agora = new Date().toISOString();
  const regra = REGRAS_VALIDAS.includes(raw?.regra_criacao_negocio)
    ? raw.regra_criacao_negocio
    : 'atualizar_aberto';

  return {
    id: raw?.id ? String(raw.id) : undefined,
    nome:
      typeof raw?.nome === 'string' && raw.nome.trim()
        ? raw.nome.trim()
        : typeof raw?.origem_padrao === 'string' && raw.origem_padrao.trim()
          ? raw.origem_padrao.trim()
          : 'Landing Page Principal',
    url_landing_page:
      typeof raw?.url_landing_page === 'string' && raw.url_landing_page.trim()
        ? raw.url_landing_page.trim()
        : 'https://brindes.brindaypersonalizados.com.br/',
    origem_padrao:
      typeof raw?.origem_padrao === 'string' && raw.origem_padrao.trim()
        ? raw.origem_padrao.trim()
        : 'Landing Page Brinday',
    funil_id:
      typeof raw?.funil_id === 'string' && raw.funil_id.trim()
        ? raw.funil_id.trim()
        : FUNIL_PADRAO_ID,
    etapa_id:
      typeof raw?.etapa_id === 'string' && raw.etapa_id.trim()
        ? raw.etapa_id.trim()
        : DADOS_ETAPAS[0].id,
    responsavel_id:
      typeof raw?.responsavel_id === 'string' && raw.responsavel_id.trim()
        ? raw.responsavel_id.trim()
        : DADOS_MEMBROS[0].id,
    regra_criacao_negocio: regra,
    atualizar_contato_existente: raw?.atualizar_contato_existente ?? true,
    ativo: raw?.ativo ?? true,
    criado_em: raw?.criado_em || raw?.atualizado_em || agora,
    atualizado_em: raw?.atualizado_em || raw?.criado_em || agora,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function lerFallbackLista(supabase: any): Promise<ConfiguracaoIntegracaoLP[]> {
  try {
    const { data } = await supabase
      .from('campos_definicoes')
      .select('opcoes_json')
      .eq('organizacao_id', ORG_PADRAO_ID)
      .eq('entidade', 'negocio')
      .eq('nome_chave', FALLBACK_CHAVE_LISTA_LPS)
      .maybeSingle();

    if (Array.isArray(data?.opcoes_json)) {
      return data.opcoes_json.map(normalizarLp);
    }
  } catch {
    // ignore fallback error
  }
  return [];
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function salvarFallbackLista(supabase: any, lista: ConfiguracaoIntegracaoLP[]) {
  const { error } = await supabase.from('campos_definicoes').upsert(
    {
      organizacao_id: ORG_PADRAO_ID,
      entidade: 'negocio',
      nome_chave: FALLBACK_CHAVE_LISTA_LPS,
      label: 'Lista de Integrações de Landing Pages',
      tipo: 'texto',
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      opcoes_json: lista as any,
      obrigatorio: false,
      ordem: 997,
    },
    { onConflict: 'organizacao_id,entidade,nome_chave' }
  );
  if (error) {
    throw new Error(error.message);
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function carregarTodasLpsMescladas(supabase: any): Promise<ConfiguracaoIntegracaoLP[]> {
  const mapa = new Map<string, ConfiguracaoIntegracaoLP>();

  const { data: rowsTabela, error } = await supabase
    .from('configuracoes_integracao_lp')
    .select('*')
    .eq('organizacao_id', ORG_PADRAO_ID);

  if (!error && Array.isArray(rowsTabela)) {
    for (const r of rowsTabela) {
      const item = normalizarLp(r);
      if (item.id) mapa.set(item.id, item);
    }
  }

  const listaFallback = await lerFallbackLista(supabase);
  for (const itemFb of listaFallback) {
    if (itemFb.id && !mapa.has(itemFb.id)) {
      mapa.set(itemFb.id, itemFb);
    }
  }

  // Verifica legado single-config em _config_integracao_lp caso tabela e lista ainda estejam vazias
  if (mapa.size === 0) {
    try {
      const { data: legacyRow } = await supabase
        .from('campos_definicoes')
        .select('opcoes_json')
        .eq('organizacao_id', ORG_PADRAO_ID)
        .eq('entidade', 'negocio')
        .eq('nome_chave', '_config_integracao_lp')
        .maybeSingle();

      if (
        legacyRow?.opcoes_json &&
        typeof legacyRow.opcoes_json === 'object' &&
        !Array.isArray(legacyRow.opcoes_json)
      ) {
        const legacyNorm = normalizarLp({
          id: 'default-lp-legacy',
          nome: 'Landing Page Principal',
          ...(legacyRow.opcoes_json as Record<string, unknown>),
        });
        mapa.set(legacyNorm.id!, legacyNorm);
      }
    } catch {
      // ignore
    }
  }

  return Array.from(mapa.values()).sort((a, b) => {
    const tB = new Date(b.atualizado_em || b.criado_em || 0).getTime();
    const tA = new Date(a.atualizado_em || a.criado_em || 0).getTime();
    return tB - tA;
  });
}

export async function GET(request: NextRequest) {
  const auth = await verificarAutorizacaoApi(request);
  if (!auth.autorizado) {
    return NextResponse.json({ erro: auth.motivo || 'Não autorizado' }, { status: 401 });
  }

  const supabase = criarClienteDados(request);
  if (!supabase) {
    return NextResponse.json(
      { erro: 'Serviço Supabase indisponível.' },
      { status: 500 }
    );
  }

  try {
    const landingPages = await carregarTodasLpsMescladas(supabase);
    return NextResponse.json(
      {
        sucesso: true,
        total: landingPages.length,
        landing_pages: landingPages,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        erro:
          err instanceof Error
            ? err.message
            : 'Erro ao listar landing pages configuradas.',
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const auth = await verificarAutorizacaoApi(request);
  if (!auth.autorizado) {
    return NextResponse.json({ erro: auth.motivo || 'Não autorizado' }, { status: 401 });
  }

  const supabase = criarClienteDados(request);
  if (!supabase) {
    return NextResponse.json(
      { erro: 'Serviço Supabase indisponível.' },
      { status: 500 }
    );
  }

  try {
    const body = await request.json().catch(() => null);
    const urlLp =
      typeof body?.url_landing_page === 'string' ? body.url_landing_page.trim() : '';
    const origemPadrao =
      typeof body?.origem_padrao === 'string' ? body.origem_padrao.trim() : '';

    if (!urlLp) {
      return NextResponse.json(
        { erro: 'A URL da Landing Page é obrigatória.' },
        { status: 400 }
      );
    }
    if (!origemPadrao) {
      return NextResponse.json(
        { erro: 'A origem padrão do lead é obrigatória.' },
        { status: 400 }
      );
    }

    const agora = new Date().toISOString();
    const lpId =
      typeof body?.id === 'string' && body.id.trim()
        ? body.id.trim()
        : crypto.randomUUID();

    const novaLp = normalizarLp({
      ...body,
      id: lpId,
      url_landing_page: urlLp,
      origem_padrao: origemPadrao,
      criado_em: agora,
      atualizado_em: agora,
    });

    // Tenta gravar diretamente na tabela configuracoes_integracao_lp
    const { data: inserida, error } = await supabase
      .from('configuracoes_integracao_lp')
      .insert({
        id: novaLp.id,
        organizacao_id: ORG_PADRAO_ID,
        nome: novaLp.nome,
        url_landing_page: novaLp.url_landing_page,
        origem_padrao: novaLp.origem_padrao,
        funil_id: novaLp.funil_id || null,
        etapa_id: novaLp.etapa_id || null,
        responsavel_id: novaLp.responsavel_id || null,
        regra_criacao_negocio: novaLp.regra_criacao_negocio,
        atualizar_contato_existente: novaLp.atualizar_contato_existente,
        ativo: novaLp.ativo,
        criado_em: agora,
        atualizado_em: agora,
      })
      .select('*')
      .single();

    if (!error && inserida) {
      return NextResponse.json(
        {
          sucesso: true,
          landing_page: normalizarLp(inserida),
          origem: 'tabela',
        },
        { status: 201 }
      );
    }

    // Se a migration 018 ainda não foi rodada (constraint UNIQUE antiga 23505 ou coluna ausente 42703/PGRST204), usa fallback JSONB
    const listaAtual = await lerFallbackLista(supabase);
    const atualizadaLista = [novaLp, ...listaAtual.filter((item) => item.id !== novaLp.id)];
    await salvarFallbackLista(supabase, atualizadaLista);

    return NextResponse.json(
      {
        sucesso: true,
        landing_page: novaLp,
        origem: 'fallback_lista',
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        erro:
          err instanceof Error
            ? err.message
            : 'Erro interno ao cadastrar landing page.',
      },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await verificarAutorizacaoApi(request);
  if (!auth.autorizado) {
    return NextResponse.json({ erro: auth.motivo || 'Não autorizado' }, { status: 401 });
  }

  const supabase = criarClienteDados(request);
  if (!supabase) {
    return NextResponse.json(
      { erro: 'Serviço Supabase indisponível.' },
      { status: 500 }
    );
  }

  try {
    const body = await request.json().catch(() => null);
    const id = typeof body?.id === 'string' ? body.id.trim() : '';

    if (!id) {
      return NextResponse.json(
        { erro: 'O ID da landing page é obrigatório para atualização.' },
        { status: 400 }
      );
    }

    const todas = await carregarTodasLpsMescladas(supabase);
    const existente = todas.find((item) => item.id === id);
    if (!existente) {
      return NextResponse.json(
        { erro: 'Landing page não encontrada para atualização.' },
        { status: 404 }
      );
    }

    const agora = new Date().toISOString();
    const lpAtualizada = normalizarLp({
      ...existente,
      ...body,
      id,
      criado_em: existente.criado_em || agora,
      atualizado_em: agora,
    });

    // Tenta atualizar na tabela dedicada (com e sem coluna 'nome' caso migration 018 esteja pendente)
    let atualizouNaTabela = false;
    const { data: updComNome, error: errComNome } = await supabase
      .from('configuracoes_integracao_lp')
      .update({
        nome: lpAtualizada.nome,
        url_landing_page: lpAtualizada.url_landing_page,
        origem_padrao: lpAtualizada.origem_padrao,
        funil_id: lpAtualizada.funil_id || null,
        etapa_id: lpAtualizada.etapa_id || null,
        responsavel_id: lpAtualizada.responsavel_id || null,
        regra_criacao_negocio: lpAtualizada.regra_criacao_negocio,
        atualizar_contato_existente: lpAtualizada.atualizar_contato_existente,
        ativo: lpAtualizada.ativo,
        atualizado_em: agora,
      })
      .eq('id', id)
      .eq('organizacao_id', ORG_PADRAO_ID)
      .select('*')
      .maybeSingle();

    if (!errComNome && updComNome) {
      atualizouNaTabela = true;
    } else if (errComNome) {
      const { data: updSemNome, error: errSemNome } = await supabase
        .from('configuracoes_integracao_lp')
        .update({
          url_landing_page: lpAtualizada.url_landing_page,
          origem_padrao: lpAtualizada.origem_padrao,
          funil_id: lpAtualizada.funil_id || null,
          etapa_id: lpAtualizada.etapa_id || null,
          responsavel_id: lpAtualizada.responsavel_id || null,
          regra_criacao_negocio: lpAtualizada.regra_criacao_negocio,
          atualizar_contato_existente: lpAtualizada.atualizar_contato_existente,
          ativo: lpAtualizada.ativo,
          atualizado_em: agora,
        })
        .eq('id', id)
        .eq('organizacao_id', ORG_PADRAO_ID)
        .select('*')
        .maybeSingle();

      if (!errSemNome && updSemNome) {
        atualizouNaTabela = true;
      }
    }

    // Mantém também sincronizado no fallback caso exista lá ou tabela não tenha aceitado 'nome'
    const listaFallback = await lerFallbackLista(supabase);
    const existeNoFallback = listaFallback.some((item) => item.id === id);
    if (!atualizouNaTabela || existeNoFallback || errComNome) {
      const novaLista = existeNoFallback
        ? listaFallback.map((item) => (item.id === id ? lpAtualizada : item))
        : [lpAtualizada, ...listaFallback];
      await salvarFallbackLista(supabase, novaLista);
    }

    return NextResponse.json({
      sucesso: true,
      landing_page: lpAtualizada,
      origem: atualizouNaTabela && !errComNome ? 'tabela' : 'fallback_lista',
    });
  } catch (err) {
    return NextResponse.json(
      {
        erro:
          err instanceof Error
            ? err.message
            : 'Erro interno ao atualizar landing page.',
      },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const auth = await verificarAutorizacaoApi(request);
  if (!auth.autorizado) {
    return NextResponse.json({ erro: auth.motivo || 'Não autorizado' }, { status: 401 });
  }

  const supabase = criarClienteDados(request);
  if (!supabase) {
    return NextResponse.json(
      { erro: 'Serviço Supabase indisponível.' },
      { status: 500 }
    );
  }

  try {
    let id = request.nextUrl.searchParams.get('id')?.trim() || '';
    if (!id) {
      const body = await request.json().catch(() => null);
      if (typeof body?.id === 'string') id = body.id.trim();
    }

    if (!id) {
      return NextResponse.json(
        { erro: 'O ID da landing page é obrigatório para exclusão.' },
        { status: 400 }
      );
    }

    await supabase
      .from('configuracoes_integracao_lp')
      .delete()
      .eq('id', id)
      .eq('organizacao_id', ORG_PADRAO_ID);

    const listaFallback = await lerFallbackLista(supabase);
    const filtrada = listaFallback.filter((item) => item.id !== id);
    if (filtrada.length !== listaFallback.length) {
      await salvarFallbackLista(supabase, filtrada);
    }

    return NextResponse.json({
      sucesso: true,
      id,
    });
  } catch (err) {
    return NextResponse.json(
      {
        erro:
          err instanceof Error
            ? err.message
            : 'Erro interno ao remover landing page.',
      },
      { status: 500 }
    );
  }
}
