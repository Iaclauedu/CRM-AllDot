import { NextRequest, NextResponse } from 'next/server';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { createServerClient } from '@supabase/ssr';
import { verificarAutorizacaoApi } from '@/lib/security/api-auth';
import {
  DADOS_UNIDADES_MEDIDAS,
  DADOS_CATEGORIAS_PRODUTO,
  type Produto,
  type CampoPersonalizadoDefinicao,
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

function normalizarSku(sku?: unknown): string {
  return typeof sku === 'string' ? sku.trim() : '';
}

async function buscarProdutoComMesmoSku(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  sku: string,
  ignorarProdutoId?: string
): Promise<{ id: string; nome: string; codigo_sku: string } | null> {
  const skuAlvo = normalizarSku(sku).toLowerCase();
  if (!skuAlvo) return null;

  const { data, error } = await supabase
    .from('produtos')
    .select('id, nome, codigo_sku')
    .eq('organizacao_id', ORG_PADRAO_ID);

  if (error || !Array.isArray(data)) return null;

  const encontrado = data.find((p) => {
    if (!p?.id || (ignorarProdutoId && p.id === ignorarProdutoId)) return false;
    return normalizarSku(p.codigo_sku).toLowerCase() === skuAlvo;
  });

  return encontrado
    ? {
        id: String(encontrado.id),
        nome: String(encontrado.nome || 'Produto existente'),
        codigo_sku: normalizarSku(encontrado.codigo_sku),
      }
    : null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function gerarSkuUnico(supabase: any): Promise<string> {
  const { data } = await supabase
    .from('produtos')
    .select('codigo_sku')
    .eq('organizacao_id', ORG_PADRAO_ID);

  const skusExistentes = new Set(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (data || []).map((p: any) => normalizarSku(p?.codigo_sku).toLowerCase()).filter(Boolean)
  );

  for (let tentativa = 0; tentativa < 20; tentativa++) {
    const candidato = `SKU-${Math.floor(Math.random() * 9000 + 1000)}`;
    if (!skusExistentes.has(candidato.toLowerCase())) {
      return candidato;
    }
  }

  return `SKU-${Date.now().toString().slice(-6)}`;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapearProdutoLinha(p: any): Produto {
  const rawCustom =
    p.campos_personalizados && typeof p.campos_personalizados === 'object'
      ? { ...p.campos_personalizados }
      : {};

  const imagemSalva =
    typeof rawCustom._imagem_url === 'string' ? rawCustom._imagem_url : undefined;
  delete rawCustom._imagem_url;
  delete rawCustom._unidade_medida;
  delete rawCustom.unidade_medida;

  const unidadeId = p.unidades_medidas || DADOS_UNIDADES_MEDIDAS[0].id;
  const unidadeItem = DADOS_UNIDADES_MEDIDAS.find(
    (u) => u.id === unidadeId || u.nome === p.unidade_ref?.nome
  );
  const nomeUnidade =
    p.unidade_ref?.nome || unidadeItem?.nome || DADOS_UNIDADES_MEDIDAS[0].nome;

  const categoriaId = p.categoria_produto || DADOS_CATEGORIAS_PRODUTO[0].id;
  const categoriaItem = DADOS_CATEGORIAS_PRODUTO.find(
    (c) => c.id === categoriaId || c.nome === p.categoria_ref?.nome
  );
  const nomeCategoria =
    p.categoria_ref?.nome || categoriaItem?.nome || DADOS_CATEGORIAS_PRODUTO[0].nome;

  return {
    id: p.id,
    nome: p.nome,
    descricao: p.descricao || '',
    codigo_sku: p.codigo_sku || '',
    valor: Number(p.valor) || 0,
    unidades_medidas: unidadeId,
    unidade_medida: nomeUnidade,
    categoria_produto: categoriaId,
    categoria_nome: nomeCategoria,
    ativo: p.ativo ?? true,
    imagem_url: imagemSalva,
    campos_personalizados: rawCustom,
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
    if (searchParams.get('somente') === 'campos') {
      const { data: camposData, error: camposError } = await supabase
        .from('campos_definicoes')
        .select('*')
        .eq('entidade', 'produto')
        .order('ordem', { ascending: true });

      if (camposError) {
        return NextResponse.json(
          { erro: `Erro ao consultar campos personalizados: ${camposError.message}` },
          { status: 500 }
        );
      }

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const formatados: CampoPersonalizadoDefinicao[] = (camposData || []).map((c: any) => ({
        id: c.id,
        entidade: 'produto',
        nome_chave: c.nome_chave,
        label: c.label,
        tipo: c.tipo || 'texto',
        opcoes_json: Array.isArray(c.opcoes_json) ? c.opcoes_json : [],
        obrigatorio: Boolean(c.obrigatorio),
        ordem: Number(c.ordem) || 0,
      }));

      return NextResponse.json(
        { sucesso: true, campos: formatados },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const selectCompleto =
      '*, unidade_ref:unidades_medidas(id, nome, sigla), categoria_ref:categoria_produto(id, nome)';

    let { data, error } = await supabase
      .from('produtos')
      .select(selectCompleto)
      .order('criado_em', { ascending: false });

    if (error) {
      const resSecundario = await supabase
        .from('produtos')
        .select('*, unidade_ref:unidades_medidas(id, nome, sigla)')
        .order('criado_em', { ascending: false });
      data = resSecundario.data;
      error = resSecundario.error;
    }

    if (error) {
      const resBasico = await supabase
        .from('produtos')
        .select('*')
        .order('criado_em', { ascending: false });
      data = resBasico.data;
      error = resBasico.error;
    }

    if (error) {
      return NextResponse.json(
        { erro: `Erro ao listar produtos: ${error.message}` },
        { status: 500 }
      );
    }

    const produtosMapeados = (data || []).map(mapearProdutoLinha);

    return NextResponse.json(
      {
        sucesso: true,
        total: produtosMapeados.length,
        produtos: produtosMapeados,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json(
      { erro: 'Erro interno ao listar produtos.' },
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
        { erro: 'O nome do produto é obrigatório.' },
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
    const camposCustomLimpos =
      body?.campos_personalizados && typeof body.campos_personalizados === 'object'
        ? { ...body.campos_personalizados }
        : {};
    delete camposCustomLimpos._imagem_url;
    delete camposCustomLimpos._unidade_medida;
    delete camposCustomLimpos.unidade_medida;

    if (autor.id) camposCustomLimpos._criado_por_id = autor.id;
    if (autor.nome) camposCustomLimpos._criado_por_nome = autor.nome;
    if (typeof body?.imagem_url === 'string' && body.imagem_url.trim()) {
      camposCustomLimpos._imagem_url = body.imagem_url.trim();
    }

    const unidadeEncontrada = DADOS_UNIDADES_MEDIDAS.find(
      (u) => u.id === body?.unidades_medidas || u.nome === body?.unidade_medida
    );
    const unidadeId =
      (typeof body?.unidades_medidas === 'string' && body.unidades_medidas.trim()) ||
      unidadeEncontrada?.id ||
      DADOS_UNIDADES_MEDIDAS[0].id;

    const categoriaEncontrada = DADOS_CATEGORIAS_PRODUTO.find(
      (c) => c.id === body?.categoria_produto || c.nome === body?.categoria_nome
    );
    const categoriaId =
      (typeof body?.categoria_produto === 'string' && body.categoria_produto.trim()) ||
      categoriaEncontrada?.id ||
      DADOS_CATEGORIAS_PRODUTO[0].id;

    const skuInformado = normalizarSku(body?.codigo_sku);
    if (skuInformado) {
      const produtoConflitante = await buscarProdutoComMesmoSku(supabase, skuInformado);
      if (produtoConflitante) {
        return NextResponse.json(
          {
            erro: `Já existe um produto cadastrado com o SKU "${skuInformado}" (${produtoConflitante.nome}). Informe um código SKU diferente.`,
            codigo: 'SKU_DUPLICADO',
          },
          { status: 409 }
        );
      }
    }

    const skuFinal = skuInformado || (await gerarSkuUnico(supabase));

    const valorNum = Number(body?.valor);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const insertPayload: Record<string, any> = {
      ...(typeof body?.id === 'string' && body.id.trim() ? { id: body.id.trim() } : {}),
      organizacao_id: ORG_PADRAO_ID,
      nome,
      descricao: typeof body?.descricao === 'string' ? body.descricao.trim() : '',
      codigo_sku: skuFinal,
      valor: Number.isFinite(valorNum) && valorNum >= 0 ? valorNum : 0,
      unidades_medidas: unidadeId,
      categoria_produto: categoriaId,
      ativo: body?.ativo !== false,
      campos_personalizados: camposCustomLimpos,
    };

    const selectCompleto =
      '*, unidade_ref:unidades_medidas(id, nome, sigla), categoria_ref:categoria_produto(id, nome)';

    let { data, error } = await supabase
      .from('produtos')
      .insert(insertPayload)
      .select(selectCompleto)
      .single();

    if (error?.code === '23505') {
      return NextResponse.json(
        {
          erro: `Já existe um produto cadastrado com o SKU "${skuFinal}". Informe um código SKU diferente.`,
          codigo: 'SKU_DUPLICADO',
        },
        { status: 409 }
      );
    }

    if (
      error &&
      (error.message?.includes('unidades_medidas') ||
        error.message?.includes('categoria_produto'))
    ) {
      const {
        unidades_medidas: _omitUn,
        categoria_produto: _omitCat,
        ...payloadSemFk
      } = insertPayload;

      const retryNoFk = await supabase
        .from('produtos')
        .insert(payloadSemFk)
        .select('*')
        .single();
      data = retryNoFk.data;
      error = retryNoFk.error;
    } else if (error) {
      const retrySelectBasico = await supabase
        .from('produtos')
        .insert(insertPayload)
        .select('*')
        .single();
      if (!retrySelectBasico.error && retrySelectBasico.data) {
        data = retrySelectBasico.data;
        error = null;
      }
    }

    if (error?.code === '23505') {
      return NextResponse.json(
        {
          erro: `Já existe um produto cadastrado com o SKU "${skuFinal}". Informe um código SKU diferente.`,
          codigo: 'SKU_DUPLICADO',
        },
        { status: 409 }
      );
    }

    if (error || !data) {
      return NextResponse.json(
        { erro: `Não foi possível cadastrar o produto: ${error?.message || 'erro desconhecido'}` },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        sucesso: true,
        produto: mapearProdutoLinha(data),
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { erro: 'Erro interno ao cadastrar produto.' },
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

    const body = await request.json();
    const produtoId = typeof body?.produtoId === 'string' ? body.produtoId.trim() : '';
    const dados = body?.dados;

    if (!produtoId || !dados || typeof dados !== 'object') {
      return NextResponse.json(
        { erro: 'Dados inválidos para atualizar o produto.' },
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

    const camposCustomLimpos = { ...(dados.campos_personalizados || {}) };
    delete camposCustomLimpos._imagem_url;
    delete camposCustomLimpos._unidade_medida;
    delete camposCustomLimpos.unidade_medida;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const updatePayload: Record<string, any> = {
      atualizado_em: new Date().toISOString(),
    };

    if (dados.nome !== undefined) updatePayload.nome = dados.nome;
    if (dados.descricao !== undefined) updatePayload.descricao = dados.descricao;
    if (dados.codigo_sku !== undefined) {
      const skuNormalizado = normalizarSku(dados.codigo_sku);
      if (skuNormalizado) {
        const produtoConflitante = await buscarProdutoComMesmoSku(
          supabase,
          skuNormalizado,
          produtoId
        );
        if (produtoConflitante) {
          return NextResponse.json(
            {
              erro: `Já existe outro produto cadastrado com o SKU "${skuNormalizado}" (${produtoConflitante.nome}). Informe um código SKU diferente.`,
              codigo: 'SKU_DUPLICADO',
            },
            { status: 409 }
          );
        }
      }
      updatePayload.codigo_sku = skuNormalizado;
    }
    if (dados.valor !== undefined) updatePayload.valor = dados.valor;
    if (dados.ativo !== undefined) updatePayload.ativo = dados.ativo;
    if (dados.unidades_medidas !== undefined) {
      updatePayload.unidades_medidas = dados.unidades_medidas;
    }
    if (dados.categoria_produto !== undefined) {
      updatePayload.categoria_produto = dados.categoria_produto;
    }
    if (dados.campos_personalizados !== undefined || dados.imagem_url !== undefined) {
      updatePayload.campos_personalizados = {
        ...camposCustomLimpos,
        ...(dados.imagem_url ? { _imagem_url: dados.imagem_url } : {}),
      };
    }

    const { data, error } = await supabase
      .from('produtos')
      .update(updatePayload)
      .eq('id', produtoId)
      .select('id, unidades_medidas, categoria_produto');

    if (error) {
      if (error.code === '23505') {
        return NextResponse.json(
          {
            erro: `Já existe outro produto cadastrado com este código SKU. Informe um código diferente.`,
            codigo: 'SKU_DUPLICADO',
          },
          { status: 409 }
        );
      }
      return NextResponse.json(
        { erro: `Não foi possível salvar as alterações do produto: ${error.message}` },
        { status: 500 }
      );
    }

    if (!data || data.length === 0) {
      return NextResponse.json(
        { erro: 'Produto não encontrado ou sem permissão para alteração.' },
        { status: 403 }
      );
    }

    return NextResponse.json({
      sucesso: true,
      produto: data[0],
    });
  } catch {
    return NextResponse.json(
      { erro: 'Erro interno ao atualizar produto.' },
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
    let produtoId = searchParams.get('id')?.trim() || '';

    if (!produtoId) {
      try {
        const body = await request.json();
        produtoId = typeof body?.id === 'string' ? body.id.trim() : '';
      } catch {
        // ignore missing/invalid JSON body
      }
    }

    if (!produtoId) {
      return NextResponse.json(
        { erro: 'ID do produto é obrigatório para exclusão.' },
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

    const { error } = await supabase.from('produtos').delete().eq('id', produtoId);
    if (error) {
      return NextResponse.json(
        { erro: `Não foi possível excluir o produto: ${error.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({
      sucesso: true,
      id: produtoId,
    });
  } catch {
    return NextResponse.json(
      { erro: 'Erro interno ao excluir produto.' },
      { status: 500 }
    );
  }
}
