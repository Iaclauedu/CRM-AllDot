import { NextRequest, NextResponse } from 'next/server';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { createServerClient } from '@supabase/ssr';
import { verificarAutorizacaoApi } from '@/lib/security/api-auth';
import {
  DADOS_MEMBROS,
  type PropostaComercial,
  type PropostaSnapshot,
  type StatusProposta,
} from '@/lib/mock-data';
import { obterCodigoNegocio } from '@/lib/utils';

const ORG_PADRAO_ID = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';

const STATUS_VALIDOS: StatusProposta[] = [
  'emitida',
  'enviada',
  'aprovada',
  'recusada',
  'substituida',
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

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function isTabelaAusenteErro(error: any): boolean {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the table') ||
    msg.includes('relation')
  );
}

function avatarPorNome(nome: string): string {
  return `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(
    nome || 'CRM'
  )}&backgroundColor=0284c7,0ea5e9,10b981,6366f1`;
}

function formatarMoedaBr(val: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(Number(val) || 0);
}

function normalizarSnapshot(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  raw: any,
  numeroFallback = '#1001',
  responsavelFallback = 'Equipe Comercial'
): PropostaSnapshot {
  const produtosBrutos = Array.isArray(raw?.produtos) ? raw.produtos : [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const produtos = produtosBrutos.map((item: any, idx: number) => {
    const quantidade = Number(item?.quantidade) || 1;
    const valorUnitario = Number(item?.valorUnitario ?? item?.valor_unitario) || 0;
    const subtotalItem =
      typeof item?.subtotal === 'number' && !isNaN(item.subtotal)
        ? Number(item.subtotal)
        : Number((quantidade * valorUnitario).toFixed(2));
    return {
      id: String(item?.id || idx + 1),
      codigo: String(item?.codigo || `SKU-${String(idx + 1).padStart(3, '0')}`),
      nome: String(item?.nome || 'Item Comercial'),
      descricao: String(
        item?.descricao || 'Produto / serviço personalizado conforme negociação comercial.'
      ),
      dimensoes: item?.dimensoes ? String(item.dimensoes) : undefined,
      quantidade,
      valorUnitario,
      subtotal: subtotalItem,
      imagemUrl: item?.imagemUrl || item?.imagem_url || undefined,
    };
  });

  const subtotalCalculado = Number(
    produtos
      .reduce((acc: number, item: { subtotal: number }) => acc + item.subtotal, 0)
      .toFixed(2)
  );
  const freteValor = Number(raw?.freteValor ?? raw?.frete_valor) || 0;
  const totalGeral = Number((subtotalCalculado + freteValor).toFixed(2));

  return {
    numeroCard: String(raw?.numeroCard || numeroFallback),
    data: String(raw?.data || new Date().toLocaleDateString('pt-BR')),
    vendedor: String(raw?.vendedor || responsavelFallback),
    empresaNome: String(raw?.empresaNome || 'Cliente BrinDay'),
    empresaDoc: String(raw?.empresaDoc || 'Não informado'),
    empresaEndereco: String(raw?.empresaEndereco || 'São Paulo - SP'),
    contatoNome: String(raw?.contatoNome || 'A/C Departamento de Compras'),
    contatoTelefone: String(raw?.contatoTelefone || ''),
    contatoEmail: String(raw?.contatoEmail || ''),
    subtotal: subtotalCalculado,
    freteValor,
    tipoFrete: String(raw?.tipoFrete || 'FOB - Por conta do cliente'),
    totalGeral,
    formaPagamento: String(
      raw?.formaPagamento || '50% de entrada no pedido e 50% no faturamento (ou à vista via Pix)'
    ),
    prazoEntrega: String(
      raw?.prazoEntrega || '7 a 10 dias úteis após aprovação do layout virtual'
    ),
    validadeProposta: String(raw?.validadeProposta || '7 dias úteis'),
    faturamento: String(raw?.faturamento || 'BrinDay Personalizados Ltda.'),
    observacoes: String(
      raw?.observacoes ||
        'Personalização conforme layout virtual aprovado. Amostra física sob consulta.'
    ),
    produtos,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function carregarContextoRelacionado(supabase: any) {
  const [{ data: negocios }, { data: empresas }, { data: contatos }, { data: perfis }] =
    await Promise.all([
      supabase
        .from('negocios')
        .select('id, titulo, empresa_id, contato_id, campos_personalizados, lead_empresa, lead_nome')
        .eq('organizacao_id', ORG_PADRAO_ID),
      supabase.from('empresas').select('id, nome, razao_social').eq('organizacao_id', ORG_PADRAO_ID),
      supabase.from('contatos').select('id, nome').eq('organizacao_id', ORG_PADRAO_ID),
      supabase.from('perfis').select('id, nome_completo, avatar_url'),
    ]);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mapaNegocios = new Map<string, any>();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (negocios || []).forEach((n: any) => {
    if (n?.id) mapaNegocios.set(n.id, n);
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mapaEmpresas = new Map<string, any>();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (empresas || []).forEach((e: any) => {
    if (e?.id) mapaEmpresas.set(e.id, e);
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mapaContatos = new Map<string, any>();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (contatos || []).forEach((c: any) => {
    if (c?.id) mapaContatos.set(c.id, c);
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mapaPerfis = new Map<string, any>();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (perfis || []).forEach((p: any) => {
    if (p?.id) mapaPerfis.set(p.id, p);
  });
  DADOS_MEMBROS.forEach((m) => {
    if (!mapaPerfis.has(m.id)) {
      mapaPerfis.set(m.id, {
        id: m.id,
        nome_completo: m.nome_completo,
        avatar_url: m.avatar_url,
      });
    }
  });

  return {
    negocios: negocios || [],
    mapaNegocios,
    mapaEmpresas,
    mapaContatos,
    mapaPerfis,
  };
}

function enriquecerProposta(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  row: any,
  contexto: Awaited<ReturnType<typeof carregarContextoRelacionado>>
): PropostaComercial {
  const neg = row.negocio_id ? contexto.mapaNegocios.get(row.negocio_id) : null;
  const empId = row.empresa_id || neg?.empresa_id || null;
  const contId = row.contato_id || neg?.contato_id || null;
  const emp = empId ? contexto.mapaEmpresas.get(empId) : null;
  const cont = contId ? contexto.mapaContatos.get(contId) : null;
  const perf = row.responsavel_id ? contexto.mapaPerfis.get(row.responsavel_id) : null;

  const snapshot = normalizarSnapshot(
    row.dados_snapshot,
    row.numero_proposta || (neg ? obterCodigoNegocio(neg) : '#1001'),
    row.responsavel_nome || perf?.nome_completo || 'Equipe Comercial'
  );

  const responsavelNome =
    row.responsavel_nome || perf?.nome_completo || snapshot.vendedor || 'Equipe Comercial';

  return {
    id: String(row.id),
    organizacao_id: row.organizacao_id || ORG_PADRAO_ID,
    negocio_id: row.negocio_id || null,
    empresa_id: empId,
    contato_id: contId,
    responsavel_id: row.responsavel_id || null,
    responsavel_nome: responsavelNome,
    responsavel_avatar: perf?.avatar_url || avatarPorNome(responsavelNome),
    numero_proposta: String(row.numero_proposta || snapshot.numeroCard || '#1001'),
    versao: Number(row.versao) || 1,
    versao_atual: Boolean(row.versao_atual ?? true),
    status: (STATUS_VALIDOS.includes(row.status) ? row.status : 'emitida') as StatusProposta,
    subtotal: Number(row.subtotal ?? snapshot.subtotal) || 0,
    frete_tipo: String(row.frete_tipo || snapshot.tipoFrete || 'FOB - Por conta do cliente'),
    frete_valor: Number(row.frete_valor ?? snapshot.freteValor) || 0,
    total_geral: Number(row.total_geral ?? snapshot.totalGeral) || 0,
    forma_pagamento: String(row.forma_pagamento || snapshot.formaPagamento || ''),
    prazo_entrega: String(row.prazo_entrega || snapshot.prazoEntrega || ''),
    validade_proposta: String(row.validade_proposta || snapshot.validadeProposta || '7 dias úteis'),
    faturamento: String(row.faturamento || snapshot.faturamento || 'BrinDay Personalizados Ltda.'),
    observacoes: String(row.observacoes || snapshot.observacoes || ''),
    dados_snapshot: snapshot,
    criado_em: row.criado_em || new Date().toISOString(),
    atualizado_em: row.atualizado_em || row.criado_em || new Date().toISOString(),
    negocio_titulo: neg?.titulo || undefined,
    negocio_codigo: neg ? obterCodigoNegocio(neg) : String(row.numero_proposta || snapshot.numeroCard),
    empresa_nome:
      emp?.razao_social ||
      emp?.nome ||
      snapshot.empresaNome ||
      neg?.lead_empresa ||
      undefined,
    contato_nome: cont?.nome || snapshot.contatoNome || neg?.lead_nome || undefined,
  };
}

function aplicarFiltrosPropostas(
  lista: PropostaComercial[],
  params: URLSearchParams
): PropostaComercial[] {
  const negocioId = params.get('negocio_id')?.trim();
  const empresaId = params.get('empresa_id')?.trim();
  const contatoId = params.get('contato_id')?.trim();
  const status = params.get('status')?.trim();
  const responsavelId = params.get('responsavel_id')?.trim();
  const apenasAtuais =
    params.get('apenas_atuais') === '1' || params.get('apenas_atuais') === 'true';
  const busca = params.get('busca')?.trim().toLowerCase();

  return lista
    .filter((p) => {
      if (negocioId && p.negocio_id !== negocioId) return false;
      if (empresaId && p.empresa_id !== empresaId) return false;
      if (contatoId && p.contato_id !== contatoId) return false;
      if (status && status !== 'todos' && p.status !== status) return false;
      if (responsavelId && responsavelId !== 'todos' && p.responsavel_id !== responsavelId) {
        return false;
      }
      if (apenasAtuais && !p.versao_atual) return false;

      if (busca) {
        const emProdutos = (p.dados_snapshot?.produtos || []).some(
          (item) =>
            item.nome.toLowerCase().includes(busca) ||
            item.codigo.toLowerCase().includes(busca)
        );
        const match =
          p.numero_proposta.toLowerCase().includes(busca) ||
          (p.negocio_titulo || '').toLowerCase().includes(busca) ||
          (p.negocio_codigo || '').toLowerCase().includes(busca) ||
          (p.empresa_nome || '').toLowerCase().includes(busca) ||
          (p.contato_nome || '').toLowerCase().includes(busca) ||
          (p.responsavel_nome || '').toLowerCase().includes(busca) ||
          (p.dados_snapshot?.empresaNome || '').toLowerCase().includes(busca) ||
          (p.dados_snapshot?.contatoNome || '').toLowerCase().includes(busca) ||
          emProdutos;
        if (!match) return false;
      }

      return true;
    })
    .sort((a, b) => {
      const diffTempo = new Date(b.criado_em).getTime() - new Date(a.criado_em).getTime();
      if (diffTempo !== 0) return diffTempo;
      return b.versao - a.versao;
    });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function lerPropostasFallbackDeNegocios(negocios: any[]): any[] {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const todas: any[] = [];
  for (const n of negocios || []) {
    const cp = n?.campos_personalizados;
    if (cp && Array.isArray(cp._propostas)) {
      for (const prop of cp._propostas) {
        if (prop && prop.id) {
          todas.push({
            ...prop,
            negocio_id: prop.negocio_id || n.id,
            empresa_id: prop.empresa_id || n.empresa_id || null,
            contato_id: prop.contato_id || n.contato_id || null,
          });
        }
      }
    }
  }
  return todas;
}

export async function GET(request: NextRequest) {
  const auth = await verificarAutorizacaoApi(request);
  if (!auth.autorizado) {
    return NextResponse.json({ erro: auth.motivo || 'Não autorizado' }, { status: 401 });
  }

  const supabase = criarClienteDados(request);
  if (!supabase) {
    return NextResponse.json(
      { erro: 'Cliente Supabase não configurado no servidor.' },
      { status: 500 }
    );
  }

  try {
    const contexto = await carregarContextoRelacionado(supabase);

    const { data, error } = await supabase
      .from('propostas_comerciais')
      .select('*')
      .eq('organizacao_id', ORG_PADRAO_ID)
      .order('criado_em', { ascending: false })
      .order('versao', { ascending: false });

    let rows: unknown[] = [];
    let origem: 'tabela' | 'fallback_negocio' = 'tabela';

    if (error) {
      if (!isTabelaAusenteErro(error)) {
        return NextResponse.json({ erro: error.message }, { status: 400 });
      }
      origem = 'fallback_negocio';
      rows = lerPropostasFallbackDeNegocios(contexto.negocios);
    } else {
      rows = data || [];
      // Mescla eventuais propostas gravadas anteriormente no fallback para não perder nada na transição
      const idsTabela = new Set(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        rows.map((r: any) => String(r.id))
      );
      const fallbackRows = lerPropostasFallbackDeNegocios(contexto.negocios).filter(
        (r) => !idsTabela.has(String(r.id))
      );
      if (fallbackRows.length > 0) {
        rows = [...rows, ...fallbackRows];
      }
    }

    const enriquecidas = rows.map((row) => enriquecerProposta(row, contexto));
    const filtradas = aplicarFiltrosPropostas(enriquecidas, request.nextUrl.searchParams);

    return NextResponse.json({
      propostas: filtradas,
      origem,
      total: filtradas.length,
    });
  } catch (err) {
    return NextResponse.json(
      {
        erro:
          err instanceof Error
            ? err.message
            : 'Erro ao carregar histórico de propostas.',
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
      { erro: 'Cliente Supabase não configurado no servidor.' },
      { status: 500 }
    );
  }

  try {
    const body = await request.json();
    const usuario = await obterUsuarioAutenticado(request);

    const negocioId: string | null =
      typeof body?.negocio_id === 'string' && body.negocio_id.trim()
        ? body.negocio_id.trim()
        : null;

    if (!negocioId) {
      return NextResponse.json(
        { erro: 'negocio_id é obrigatório para salvar uma versão da proposta.' },
        { status: 400 }
      );
    }

    const { data: negocioAtual } = await supabase
      .from('negocios')
      .select('id, titulo, empresa_id, contato_id, campos_personalizados')
      .eq('id', negocioId)
      .maybeSingle();

    const empresaId: string | null =
      (typeof body?.empresa_id === 'string' && body.empresa_id.trim()) ||
      negocioAtual?.empresa_id ||
      null;
    const contatoId: string | null =
      (typeof body?.contato_id === 'string' && body.contato_id.trim()) ||
      negocioAtual?.contato_id ||
      null;

    const responsavelId: string | null = usuario.id || null;
    const responsavelNome: string =
      usuario.nome ||
      (typeof body?.dados_snapshot?.vendedor === 'string' &&
        body.dados_snapshot.vendedor.trim()) ||
      'Equipe Comercial';

    const numeroProposta = String(
      body?.numero_proposta ||
        body?.dados_snapshot?.numeroCard ||
        (negocioAtual ? obterCodigoNegocio(negocioAtual) : '#1001')
    );

    const statusInicial: StatusProposta = STATUS_VALIDOS.includes(body?.status)
      ? body.status
      : 'emitida';

    const snapshot = normalizarSnapshot(
      body?.dados_snapshot || {},
      numeroProposta,
      responsavelNome
    );

    const agoraIso = new Date().toISOString();
    const propostaId = crypto.randomUUID();
    let origem: 'tabela' | 'fallback_negocio' = 'tabela';
    let versaoCalculada = 1;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let rowSalva: any = null;

    // 1. Tenta gravar na tabela dedicada public.propostas_comerciais
    const { data: existentesTabela, error: errBuscaTabela } = await supabase
      .from('propostas_comerciais')
      .select('id, versao, status, versao_atual')
      .eq('organizacao_id', ORG_PADRAO_ID)
      .eq('negocio_id', negocioId)
      .order('versao', { ascending: false });

    if (errBuscaTabela && isTabelaAusenteErro(errBuscaTabela)) {
      origem = 'fallback_negocio';
    } else if (errBuscaTabela) {
      return NextResponse.json({ erro: errBuscaTabela.message }, { status: 400 });
    } else {
      const listaExistente = existentesTabela || [];
      const maxVersaoTabela = listaExistente.reduce(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (max: number, item: any) => Math.max(max, Number(item.versao) || 0),
        0
      );

      // Considera também eventual histórico legado no fallback do negócio
      const cpLegacy = negocioAtual?.campos_personalizados;
      const listaLegacy = Array.isArray(cpLegacy?._propostas) ? cpLegacy._propostas : [];
      const maxVersaoLegacy = listaLegacy.reduce(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (max: number, item: any) => Math.max(max, Number(item.versao) || 0),
        0
      );

      versaoCalculada = Math.max(maxVersaoTabela, maxVersaoLegacy) + 1;

      if (listaExistente.length > 0) {
        await supabase
          .from('propostas_comerciais')
          .update({
            versao_atual: false,
            atualizado_em: agoraIso,
          })
          .eq('organizacao_id', ORG_PADRAO_ID)
          .eq('negocio_id', negocioId)
          .eq('versao_atual', true);

        await supabase
          .from('propostas_comerciais')
          .update({
            status: 'substituida',
            atualizado_em: agoraIso,
          })
          .eq('organizacao_id', ORG_PADRAO_ID)
          .eq('negocio_id', negocioId)
          .in('status', ['emitida', 'enviada']);
      }

      const payloadInsert = {
        id: propostaId,
        organizacao_id: ORG_PADRAO_ID,
        negocio_id: negocioId,
        empresa_id: empresaId,
        contato_id: contatoId,
        responsavel_id: responsavelId,
        responsavel_nome: responsavelNome,
        numero_proposta: numeroProposta,
        versao: versaoCalculada,
        versao_atual: true,
        status: statusInicial,
        subtotal: snapshot.subtotal,
        frete_tipo: snapshot.tipoFrete,
        frete_valor: snapshot.freteValor,
        total_geral: snapshot.totalGeral,
        forma_pagamento: snapshot.formaPagamento,
        prazo_entrega: snapshot.prazoEntrega,
        validade_proposta: snapshot.validadeProposta,
        faturamento: snapshot.faturamento,
        observacoes: snapshot.observacoes,
        dados_snapshot: snapshot,
        criado_em: agoraIso,
        atualizado_em: agoraIso,
      };

      const { data: inserida, error: errInsert } = await supabase
        .from('propostas_comerciais')
        .insert(payloadInsert)
        .select('*')
        .single();

      if (errInsert) {
        if (isTabelaAusenteErro(errInsert)) {
          origem = 'fallback_negocio';
        } else {
          return NextResponse.json({ erro: errInsert.message }, { status: 400 });
        }
      } else {
        rowSalva = inserida;
      }
    }

    // 2. Fallback automático em negocios.campos_personalizados._propostas quando a tabela 017 ainda não existir
    if (origem === 'fallback_negocio') {
      if (!negocioAtual) {
        return NextResponse.json(
          { erro: 'Negócio não encontrado para vincular a proposta.' },
          { status: 404 }
        );
      }

      const cpAtual =
        negocioAtual.campos_personalizados &&
        typeof negocioAtual.campos_personalizados === 'object'
          ? { ...negocioAtual.campos_personalizados }
          : {};

      const atuais = Array.isArray(cpAtual._propostas) ? [...cpAtual._propostas] : [];
      const maxVersao = atuais.reduce(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (max: number, item: any) => Math.max(max, Number(item.versao) || 0),
        0
      );
      versaoCalculada = maxVersao + 1;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const anterioresAtualizadas = atuais.map((item: any) => ({
        ...item,
        versao_atual: false,
        status:
          item.status === 'emitida' || item.status === 'enviada'
            ? 'substituida'
            : item.status,
        atualizado_em: agoraIso,
      }));

      rowSalva = {
        id: propostaId,
        organizacao_id: ORG_PADRAO_ID,
        negocio_id: negocioId,
        empresa_id: empresaId,
        contato_id: contatoId,
        responsavel_id: responsavelId,
        responsavel_nome: responsavelNome,
        numero_proposta: numeroProposta,
        versao: versaoCalculada,
        versao_atual: true,
        status: statusInicial,
        subtotal: snapshot.subtotal,
        frete_tipo: snapshot.tipoFrete,
        frete_valor: snapshot.freteValor,
        total_geral: snapshot.totalGeral,
        forma_pagamento: snapshot.formaPagamento,
        prazo_entrega: snapshot.prazoEntrega,
        validade_proposta: snapshot.validadeProposta,
        faturamento: snapshot.faturamento,
        observacoes: snapshot.observacoes,
        dados_snapshot: snapshot,
        criado_em: agoraIso,
        atualizado_em: agoraIso,
      };

      const { error: errUpdateNeg } = await supabase
        .from('negocios')
        .update({
          campos_personalizados: {
            ...cpAtual,
            _propostas: [rowSalva, ...anterioresAtualizadas],
          },
        })
        .eq('id', negocioId);

      if (errUpdateNeg) {
        return NextResponse.json({ erro: errUpdateNeg.message }, { status: 400 });
      }
    }

    // 3. Registra evento automático na timeline do negócio (best-effort)
    const freteResumo =
      snapshot.freteValor > 0
        ? `${formatarMoedaBr(snapshot.freteValor)} (${snapshot.tipoFrete})`
        : snapshot.tipoFrete;
    const tituloAtividade = `📄 Proposta Comercial ${numeroProposta} (v${versaoCalculada}) salva por ${responsavelNome} — Total: ${formatarMoedaBr(
      snapshot.totalGeral
    )} | Frete: ${freteResumo}`;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let atividadeRegistrada: any = null;
    try {
      const atividadeId = crypto.randomUUID();
      const { data: ativDb, error: errAtiv } = await supabase
        .from('atividades')
        .insert({
          id: atividadeId,
          organizacao_id: ORG_PADRAO_ID,
          negocio_id: negocioId,
          tipo: 'nota',
          titulo: tituloAtividade,
          descricao: `Itens: ${snapshot.produtos.length} | Subtotal: ${formatarMoedaBr(
            snapshot.subtotal
          )} | Pagamento: ${snapshot.formaPagamento}`,
          concluida_em: agoraIso,
          criado_por: responsavelId,
          criado_em: agoraIso,
        })
        .select('id, negocio_id, tipo, titulo, descricao, concluida_em, criado_em')
        .single();

      if (!errAtiv && ativDb) {
        atividadeRegistrada = {
          ...ativDb,
          criado_por: responsavelNome,
        };
      }
    } catch {
      // Não bloqueia a gravação da proposta se a timeline falhar
    }

    const contexto = await carregarContextoRelacionado(supabase);
    const propostaEnriquecida = enriquecerProposta(rowSalva, contexto);

    return NextResponse.json(
      {
        proposta: propostaEnriquecida,
        atividade: atividadeRegistrada,
        origem,
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        erro:
          err instanceof Error ? err.message : 'Erro ao salvar proposta comercial.',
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
      { erro: 'Cliente Supabase não configurado no servidor.' },
      { status: 500 }
    );
  }

  try {
    const body = await request.json();
    const id = typeof body?.id === 'string' ? body.id.trim() : '';
    const status = body?.status as StatusProposta;

    if (!id) {
      return NextResponse.json({ erro: 'ID da proposta é obrigatório.' }, { status: 400 });
    }
    if (!STATUS_VALIDOS.includes(status)) {
      return NextResponse.json({ erro: 'Status de proposta inválido.' }, { status: 400 });
    }

    // Imutabilidade: PATCH atualiza exclusivamente status e atualizado_em.
    const agoraIso = new Date().toISOString();
    const { data: atualizada, error } = await supabase
      .from('propostas_comerciais')
      .update({
        status,
        atualizado_em: agoraIso,
      })
      .eq('id', id)
      .eq('organizacao_id', ORG_PADRAO_ID)
      .select('*')
      .maybeSingle();

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let rowAtualizada: any = atualizada;
    let origem: 'tabela' | 'fallback_negocio' = 'tabela';

    if (error && !isTabelaAusenteErro(error)) {
      return NextResponse.json({ erro: error.message }, { status: 400 });
    }

    // Se tabela ausente ou registro estava no fallback do negócio, atualiza no fallback
    if ((error && isTabelaAusenteErro(error)) || !rowAtualizada) {
      origem = 'fallback_negocio';
      const { data: negocios, error: errNegs } = await supabase
        .from('negocios')
        .select('id, campos_personalizados')
        .eq('organizacao_id', ORG_PADRAO_ID);

      if (errNegs) {
        return NextResponse.json({ erro: errNegs.message }, { status: 400 });
      }

      for (const n of negocios || []) {
        const cp =
          n.campos_personalizados && typeof n.campos_personalizados === 'object'
            ? { ...n.campos_personalizados }
            : {};
        if (!Array.isArray(cp._propostas)) continue;

        let encontrou = false;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const novasProps = cp._propostas.map((item: any) => {
          if (item?.id === id) {
            encontrou = true;
            rowAtualizada = {
              ...item,
              status,
              atualizado_em: agoraIso,
            };
            return rowAtualizada;
          }
          return item;
        });

        if (encontrou) {
          const { error: errUpd } = await supabase
            .from('negocios')
            .update({
              campos_personalizados: {
                ...cp,
                _propostas: novasProps,
              },
            })
            .eq('id', n.id);

          if (errUpd) {
            return NextResponse.json({ erro: errUpd.message }, { status: 400 });
          }
          break;
        }
      }
    }

    if (!rowAtualizada) {
      return NextResponse.json(
        { erro: 'Proposta não encontrada para atualização de status.' },
        { status: 404 }
      );
    }

    const contexto = await carregarContextoRelacionado(supabase);
    const propostaEnriquecida = enriquecerProposta(rowAtualizada, contexto);

    return NextResponse.json({
      proposta: propostaEnriquecida,
      origem,
    });
  } catch (err) {
    return NextResponse.json(
      {
        erro:
          err instanceof Error
            ? err.message
            : 'Erro ao atualizar status da proposta.',
      },
      { status: 500 }
    );
  }
}
