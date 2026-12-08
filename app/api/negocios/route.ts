import { NextRequest, NextResponse } from 'next/server';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { createServerClient } from '@supabase/ssr';
import { verificarAutorizacaoApi } from '@/lib/security/api-auth';
import {
  DADOS_MEMBROS,
  type Negocio,
  type Atividade,
  type Funil,
  type EtapaFunil,
} from '@/lib/mock-data';

const ORG_PADRAO_ID = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
const FUNIL_PADRAO_ID = 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';

const SELECT_NEGOCIO_COMPLETO = `
  *,
  empresa:empresas(nome),
  contato:contatos(nome, email, telefone_whatsapp),
  responsavel:perfis(nome_completo, avatar_url),
  atividades:atividades(id, negocio_id, tipo, titulo, descricao, concluida_em, data_vencimento, criado_por, criado_em, autor:perfis(nome_completo)),
  produtos_vinculados:negocios_produtos(
    produto_id,
    quantidade,
    valor_unitario,
    subtotal,
    produto:produtos(nome)
  )
`;

const SELECT_NEGOCIO_INTERMEDIARIO = `
  *,
  empresa:empresas(nome),
  contato:contatos(nome, email, telefone_whatsapp),
  responsavel:perfis(nome_completo, avatar_url)
`;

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
async function calcularProximoCodigo(supabase: any): Promise<string> {
  const { data: existentes } = await supabase
    .from('negocios')
    .select('campos_personalizados')
    .eq('organizacao_id', ORG_PADRAO_ID);

  let maxNum = 1000;
  for (const row of existentes || []) {
    const cp = row?.campos_personalizados as Record<string, unknown> | null;
    const cod = cp?.codigo;
    if (typeof cod === 'string') {
      const num = parseInt(cod.replace(/\D/g, ''), 10);
      if (!isNaN(num) && num > maxNum) maxNum = num;
    }
  }
  return `#${maxNum + 1}`;
}

function mapearNegocioLinha(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  n: any,
  agora: Date,
  hojeStr: string,
  codigoOverride?: string
): Negocio {
  const cp =
    n.campos_personalizados && typeof n.campos_personalizados === 'object'
      ? { ...n.campos_personalizados }
      : {};

  const codigoCard: string = codigoOverride || n.codigo || cp.codigo || '';
  if (codigoCard && !cp.codigo) {
    cp.codigo = codigoCard;
  }

  const atividadesList = Array.isArray(n.atividades) ? n.atividades : [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pendentes = atividadesList.filter((a: any) => !a.concluida_em);
  let statusAtividade: 'atrasada' | 'hoje' | 'futura' | 'sem_atividade' = 'sem_atividade';

  if (pendentes.length > 0) {
    const temAtrasada = pendentes.some(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (a: any) => a.data_vencimento && new Date(a.data_vencimento) < agora
    );
    const temHoje = pendentes.some(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (a: any) => a.data_vencimento && String(a.data_vencimento).startsWith(hojeStr)
    );
    if (temAtrasada) statusAtividade = 'atrasada';
    else if (temHoje) statusAtividade = 'hoje';
    else statusAtividade = 'futura';
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const atividadesFormatadas: Atividade[] = atividadesList.map((a: any) => ({
    id: a.id,
    negocio_id: a.negocio_id || n.id,
    tipo: a.tipo || 'nota',
    titulo: a.titulo || '',
    descricao: a.descricao || undefined,
    data_vencimento: a.data_vencimento || undefined,
    concluida_em: a.concluida_em || undefined,
    criado_por: a.autor?.nome_completo || 'Equipe Comercial',
    criado_em: a.criado_em || new Date().toISOString(),
  }));

  const produtosVinculados = Array.isArray(n.produtos_vinculados)
    ? n.produtos_vinculados
    : [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const prodsList = produtosVinculados.map((pv: any) => ({
    produto_id: pv.produto_id,
    nome: pv.produto?.nome || 'Item',
    quantidade: Number(pv.quantidade) || 1,
    valor_unitario: Number(pv.valor_unitario) || 0,
    subtotal: Number(pv.subtotal) || Number(pv.quantidade) * Number(pv.valor_unitario),
  }));

  return {
    id: n.id,
    codigo: codigoCard,
    titulo: n.titulo || 'Negócio sem título',
    valor: Number(n.valor) || 0,
    moeda: n.moeda || 'BRL',
    funil_id: n.funil_id || FUNIL_PADRAO_ID,
    etapa_id: n.etapa_id,
    empresa_id: n.empresa_id || '',
    empresa_nome: n.empresa?.nome || n.lead_empresa || cp.lead_empresa || '',
    contato_id: n.contato_id || '',
    contato_nome: n.contato?.nome || n.lead_nome || cp.lead_nome || '',
    contato_email: n.contato?.email || n.lead_email || cp.lead_email || '',
    contato_whatsapp:
      n.contato?.telefone_whatsapp || n.lead_celular || cp.lead_celular || '',
    lead_nome: n.lead_nome || cp.lead_nome || undefined,
    lead_email: n.lead_email || cp.lead_email || undefined,
    lead_empresa: n.lead_empresa || cp.lead_empresa || undefined,
    lead_celular: n.lead_celular || cp.lead_celular || undefined,
    origem_lead: n.origem_lead || cp.origem_lead || undefined,
    url_conversao: n.url_conversao || cp.url_conversao || undefined,
    campanha: n.campanha || cp.campanha || undefined,
    midia: n.midia || cp.midia || undefined,
    conjunto_anuncios: n.conjunto_anuncios || cp.conjunto_anuncios || undefined,
    utm_source: n.utm_source || cp.utm_source || undefined,
    utm_medium: n.utm_medium || cp.utm_medium || undefined,
    utm_campaign: n.utm_campaign || cp.utm_campaign || undefined,
    utm_content: n.utm_content || cp.utm_content || undefined,
    utm_term: n.utm_term || cp.utm_term || undefined,
    produto_interesse: n.produto_interesse || cp.produto_interesse || undefined,
    data_hora_cadastro:
      n.data_hora_cadastro || cp.data_hora_cadastro || n.criado_em || undefined,
    responsavel_id: n.responsavel_id || DADOS_MEMBROS[0].id,
    responsavel_nome: n.responsavel?.nome_completo || DADOS_MEMBROS[0].nome_completo,
    responsavel_avatar:
      n.responsavel?.avatar_url || DADOS_MEMBROS[0].avatar_url,
    status: n.status || 'aberto',
    motivo_perda: n.motivo_perda || undefined,
    data_fechamento_esperada: n.data_fechamento_esperada || undefined,
    ultima_atividade_em: n.ultima_atividade_em || n.criado_em || new Date().toISOString(),
    automacoes_pausadas:
      n.automacoes_pausadas ?? cp.automacoes_pausadas ?? false,
    automacoes_pausadas_por:
      n.automacoes_pausadas_por || cp.automacoes_pausadas_por || undefined,
    automacoes_pausadas_em:
      n.automacoes_pausadas_em || cp.automacoes_pausadas_em || undefined,
    consentimento_email: n.consentimento_email ?? cp.consentimento_email ?? true,
    descadastrado_email: n.descadastrado_email ?? cp.descadastrado_email ?? false,
    campos_personalizados: cp,
    atividades: atividadesFormatadas,
    atividades_count: atividadesList.length,
    atividades_pendentes: pendentes.length,
    status_atividade: statusAtividade,
    produtos: prodsList,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function buscarNegocioMapeadoPorId(supabase: any, negocioId: string): Promise<Negocio | null> {
  const agora = new Date();
  const hojeStr = agora.toISOString().split('T')[0];

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let row: any = null;
  const res1 = await supabase
    .from('negocios')
    .select(SELECT_NEGOCIO_COMPLETO)
    .eq('id', negocioId)
    .maybeSingle();

  if (!res1.error && res1.data) {
    row = res1.data;
  } else {
    const res2 = await supabase
      .from('negocios')
      .select(SELECT_NEGOCIO_INTERMEDIARIO)
      .eq('id', negocioId)
      .maybeSingle();
    if (!res2.error && res2.data) {
      row = res2.data;
    } else {
      const res3 = await supabase
        .from('negocios')
        .select('*')
        .eq('id', negocioId)
        .maybeSingle();
      row = res3.data;
    }
  }

  return row ? mapearNegocioLinha(row, agora, hojeStr) : null;
}

// GET /api/negocios (ou ?acao=proximo_codigo | ?somente=funis | ?somente=etapas)
export async function GET(request: NextRequest) {
  try {
    const auth = await verificarAutorizacaoApi(request);
    if (!auth.autorizado) {
      return NextResponse.json({ erro: auth.motivo }, { status: 401 });
    }

    const supabase = criarClienteDados(request);
    if (!supabase) {
      return NextResponse.json({ erro: 'Serviço indisponível' }, { status: 500 });
    }

    const { searchParams } = new URL(request.url);
    const acao = searchParams.get('acao');
    const somente = searchParams.get('somente');

    if (acao === 'proximo_codigo') {
      const proximoCodigo = await calcularProximoCodigo(supabase);
      return NextResponse.json(
        {
          sucesso: true,
          proximo_codigo: proximoCodigo,
        },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    if (somente === 'funis') {
      const { data, error } = await supabase
        .from('funis')
        .select('*')
        .order('criado_em', { ascending: true });

      if (error) {
        return NextResponse.json({ erro: error.message }, { status: 500 });
      }

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const funis: Funil[] = (data || []).map((f: any) => ({
        id: f.id,
        nome: f.nome,
        descricao: f.descricao || '',
        padrao: f.padrao ?? false,
        criado_em: f.criado_em,
      }));

      return NextResponse.json(
        { sucesso: true, funis },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    if (somente === 'etapas') {
      const funilId = searchParams.get('funilId')?.trim() || '';
      let query = supabase
        .from('etapas_funil')
        .select('*')
        .order('ordem', { ascending: true })
        .order('criado_em', { ascending: true });

      if (funilId) {
        query = query.eq('funil_id', funilId);
      }

      const { data, error } = await query;
      if (error) {
        return NextResponse.json({ erro: error.message }, { status: 500 });
      }

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const etapas: EtapaFunil[] = (data || []).map((e: any, idx: number) => ({
        id: e.id,
        funil_id: e.funil_id,
        nome: e.nome,
        ordem: funilId ? idx + 1 : e.ordem,
        probabilidade_fechamento: e.probabilidade_fechamento,
        dias_estagnacao: e.dias_estagnacao,
        cor: e.cor || '#64748b',
      }));

      return NextResponse.json(
        { sucesso: true, etapas },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    // Padrão: lista TODOS os negócios do sistema para qualquer usuário autenticado
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let data: any[] | null = null;
    const res1 = await supabase
      .from('negocios')
      .select(SELECT_NEGOCIO_COMPLETO)
      .order('criado_em', { ascending: false });

    let error = res1.error;
    data = res1.data;

    if (error) {
      const res2 = await supabase
        .from('negocios')
        .select(SELECT_NEGOCIO_INTERMEDIARIO)
        .order('criado_em', { ascending: false });
      data = res2.data;
      error = res2.error;
    }

    if (error) {
      const res3 = await supabase
        .from('negocios')
        .select('*')
        .order('criado_em', { ascending: false });
      data = res3.data;
      error = res3.error;
    }

    if (error) {
      return NextResponse.json({ erro: error.message }, { status: 500 });
    }

    const rows = data || [];
    const agora = new Date();
    const hojeStr = agora.toISOString().split('T')[0];

    let maxSeq = 1000;
    for (const item of rows) {
      const codExistente = item.codigo || item.campos_personalizados?.codigo;
      if (typeof codExistente === 'string') {
        const num = parseInt(codExistente.replace(/\D/g, ''), 10);
        if (!isNaN(num) && num > maxSeq) maxSeq = num;
      }
    }

    const negocios: Negocio[] = rows.map((n) => {
      const cp = n.campos_personalizados || {};
      let codigoCard: string = n.codigo || cp.codigo || '';
      if (!codigoCard) {
        maxSeq += 1;
        codigoCard = `#${maxSeq}`;
        supabase
          .from('negocios')
          .update({ campos_personalizados: { ...cp, codigo: codigoCard } })
          .eq('id', n.id)
          .then(() => {});
      }
      return mapearNegocioLinha(n, agora, hojeStr, codigoCard);
    });

    return NextResponse.json(
      {
        sucesso: true,
        total: negocios.length,
        negocios,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err: any) {
    return NextResponse.json(
      { erro: err?.message || 'Erro interno ao consultar negócios' },
      { status: 500 }
    );
  }
}

// POST /api/negocios
export async function POST(request: NextRequest) {
  try {
    const auth = await verificarAutorizacaoApi(request);
    if (!auth.autorizado) {
      return NextResponse.json({ erro: auth.motivo }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { erro: 'Dados inválidos para criação do negócio.' },
        { status: 400 }
      );
    }

    const supabase = criarClienteDados(request);
    if (!supabase) {
      return NextResponse.json({ erro: 'Serviço indisponível' }, { status: 500 });
    }

    const titulo =
      typeof body.titulo === 'string' && body.titulo.trim()
        ? body.titulo.trim()
        : 'Nova Oportunidade';

    const codigoInformado =
      (typeof body.codigo === 'string' && body.codigo.trim()) ||
      (typeof body.campos_personalizados?.codigo === 'string' &&
        body.campos_personalizados.codigo.trim()) ||
      '';
    const proximoCodigo = codigoInformado || (await calcularProximoCodigo(supabase));

    const negocioId =
      typeof body.id === 'string' && body.id.trim()
        ? body.id.trim()
        : crypto.randomUUID();

    let empresaIdValido: string | null = null;
    if (typeof body.empresa_id === 'string' && body.empresa_id.trim()) {
      const { data: emp } = await supabase
        .from('empresas')
        .select('id')
        .eq('id', body.empresa_id.trim())
        .maybeSingle();
      if (emp?.id) empresaIdValido = emp.id;
    }

    let contatoIdValido: string | null = null;
    if (typeof body.contato_id === 'string' && body.contato_id.trim()) {
      const { data: cont } = await supabase
        .from('contatos')
        .select('id')
        .eq('id', body.contato_id.trim())
        .maybeSingle();
      if (cont?.id) contatoIdValido = cont.id;
    }

    let responsavelIdValido: string | null = null;
    if (typeof body.responsavel_id === 'string' && body.responsavel_id.trim()) {
      const { data: resp } = await supabase
        .from('perfis')
        .select('id')
        .eq('id', body.responsavel_id.trim())
        .maybeSingle();
      if (resp?.id) responsavelIdValido = resp.id;
    }

    const funilId =
      typeof body.funil_id === 'string' && body.funil_id.trim()
        ? body.funil_id.trim()
        : FUNIL_PADRAO_ID;

    let etapaId =
      typeof body.etapa_id === 'string' && body.etapa_id.trim()
        ? body.etapa_id.trim()
        : '';
    if (!etapaId) {
      const { data: primeiraEtapa } = await supabase
        .from('etapas_funil')
        .select('id')
        .eq('funil_id', funilId)
        .order('ordem', { ascending: true })
        .limit(1)
        .maybeSingle();
      etapaId = primeiraEtapa?.id || 'eeeeeeee-eeee-4eee-eeee-eeeeeeeeeee1';
    }

    const agoraIso = new Date().toISOString();
    const valorNum = Number(body.valor);
    const camposPersonalizados = {
      ...(body.campos_personalizados && typeof body.campos_personalizados === 'object'
        ? body.campos_personalizados
        : {}),
      codigo: proximoCodigo,
    };

    const payload = {
      id: negocioId,
      organizacao_id: ORG_PADRAO_ID,
      titulo,
      valor: Number.isFinite(valorNum) && valorNum >= 0 ? valorNum : 0,
      moeda: 'BRL',
      funil_id: funilId,
      etapa_id: etapaId,
      empresa_id: empresaIdValido,
      contato_id: contatoIdValido,
      responsavel_id: responsavelIdValido,
      status: body.status || 'aberto',
      data_fechamento_esperada: body.data_fechamento_esperada || null,
      ultima_atividade_em: agoraIso,
      campos_personalizados: camposPersonalizados,
    };

    const { error: errInsert } = await supabase.from('negocios').insert(payload);
    if (errInsert) {
      return NextResponse.json(
        { erro: `Não foi possível cadastrar o negócio: ${errInsert.message}` },
        { status: 500 }
      );
    }

    if (Array.isArray(body.produtos) && body.produtos.length > 0) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const itensInsert = body.produtos.map((p: any) => ({
        organizacao_id: ORG_PADRAO_ID,
        negocio_id: negocioId,
        produto_id: p.produto_id,
        quantidade: Math.max(1, Number(p.quantidade) || 1),
        valor_unitario: Math.max(0, Number(p.valor_unitario) || 0),
      }));
      await supabase
        .from('negocios_produtos')
        .upsert(itensInsert, { onConflict: 'negocio_id,produto_id' });
    }

    const negocioCriado = await buscarNegocioMapeadoPorId(supabase, negocioId);
    if (!negocioCriado) {
      return NextResponse.json(
        { erro: 'Negócio inserido, mas não foi possível recarregar seus dados.' },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        sucesso: true,
        negocio: negocioCriado,
      },
      { status: 201 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { erro: err?.message || 'Erro interno ao criar negócio' },
      { status: 500 }
    );
  }
}

// PATCH /api/negocios
export async function PATCH(request: NextRequest) {
  try {
    const auth = await verificarAutorizacaoApi(request);
    if (!auth.autorizado) {
      return NextResponse.json({ erro: auth.motivo }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const negocioId =
      (typeof body?.id === 'string' && body.id.trim()) ||
      (typeof body?.negocioId === 'string' && body.negocioId.trim()) ||
      '';
    const campos =
      body?.campos && typeof body.campos === 'object' ? body.campos : body;

    if (!negocioId || !campos || typeof campos !== 'object') {
      return NextResponse.json(
        { erro: 'ID e campos do negócio são obrigatórios para atualização.' },
        { status: 400 }
      );
    }

    const supabase = criarClienteDados(request);
    if (!supabase) {
      return NextResponse.json({ erro: 'Serviço indisponível' }, { status: 500 });
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const updateData: Record<string, any> = {
      atualizado_em: new Date().toISOString(),
    };

    if (campos.titulo !== undefined) updateData.titulo = String(campos.titulo).trim();
    if (campos.valor !== undefined) {
      const val = Number(campos.valor);
      updateData.valor = Number.isFinite(val) ? Math.max(0, val) : 0;
    }
    if (campos.etapa_id !== undefined) updateData.etapa_id = campos.etapa_id;
    if (campos.funil_id !== undefined) updateData.funil_id = campos.funil_id;
    if (campos.empresa_id !== undefined) updateData.empresa_id = campos.empresa_id || null;
    if (campos.contato_id !== undefined) updateData.contato_id = campos.contato_id || null;
    if (campos.responsavel_id !== undefined) {
      updateData.responsavel_id = campos.responsavel_id || null;
    }
    if (campos.status !== undefined) updateData.status = campos.status;
    if (campos.motivo_perda !== undefined) updateData.motivo_perda = campos.motivo_perda;
    if (campos.data_fechamento_esperada !== undefined) {
      updateData.data_fechamento_esperada = campos.data_fechamento_esperada || null;
    }
    if (campos.ultima_atividade_em !== undefined) {
      updateData.ultima_atividade_em = campos.ultima_atividade_em;
    }
    if (campos.lead_nome !== undefined) updateData.lead_nome = campos.lead_nome;
    if (campos.lead_email !== undefined) updateData.lead_email = campos.lead_email;
    if (campos.lead_empresa !== undefined) updateData.lead_empresa = campos.lead_empresa;
    if (campos.lead_celular !== undefined) updateData.lead_celular = campos.lead_celular;
    if (campos.origem_lead !== undefined) updateData.origem_lead = campos.origem_lead;
    if (campos.automacoes_pausadas !== undefined) {
      updateData.automacoes_pausadas = Boolean(campos.automacoes_pausadas);
    }
    if (campos.automacoes_pausadas_por !== undefined) {
      updateData.automacoes_pausadas_por = campos.automacoes_pausadas_por;
    }
    if (campos.automacoes_pausadas_em !== undefined) {
      updateData.automacoes_pausadas_em = campos.automacoes_pausadas_em;
    }
    if (campos.consentimento_email !== undefined) {
      updateData.consentimento_email = Boolean(campos.consentimento_email);
    }
    if (campos.descadastrado_email !== undefined) {
      updateData.descadastrado_email = Boolean(campos.descadastrado_email);
    }

    if (
      campos.campos_personalizados !== undefined &&
      campos.campos_personalizados &&
      typeof campos.campos_personalizados === 'object'
    ) {
      const { data: atualRow } = await supabase
        .from('negocios')
        .select('campos_personalizados')
        .eq('id', negocioId)
        .maybeSingle();

      const cpExistente =
        atualRow?.campos_personalizados &&
        typeof atualRow.campos_personalizados === 'object'
          ? atualRow.campos_personalizados
          : {};

      updateData.campos_personalizados = {
        ...cpExistente,
        ...campos.campos_personalizados,
      };
    }

    const { error: errUpdate } = await supabase
      .from('negocios')
      .update(updateData)
      .eq('id', negocioId);

    if (errUpdate) {
      return NextResponse.json(
        { erro: `Não foi possível atualizar o negócio: ${errUpdate.message}` },
        { status: 500 }
      );
    }

    const negocioAtualizado = await buscarNegocioMapeadoPorId(supabase, negocioId);
    if (!negocioAtualizado) {
      return NextResponse.json(
        { erro: 'Negócio não encontrado.' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      sucesso: true,
      negocio: negocioAtualizado,
    });
  } catch (err: any) {
    return NextResponse.json(
      { erro: err?.message || 'Erro interno ao atualizar negócio' },
      { status: 500 }
    );
  }
}

// DELETE /api/negocios?id=...
export async function DELETE(request: NextRequest) {
  try {
    const auth = await verificarAutorizacaoApi(request);
    if (!auth.autorizado) {
      return NextResponse.json({ erro: auth.motivo }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    let negocioId = searchParams.get('id') || '';

    if (!negocioId) {
      try {
        const body = await request.json();
        negocioId = typeof body?.id === 'string' ? body.id.trim() : '';
      } catch {
        // ignore body parse error
      }
    }

    if (!negocioId) {
      return NextResponse.json(
        { erro: 'ID do negócio é obrigatório para exclusão.' },
        { status: 400 }
      );
    }

    const supabase = criarClienteDados(request);
    if (!supabase) {
      return NextResponse.json({ erro: 'Serviço indisponível' }, { status: 500 });
    }

    // 1. Remove dependências vinculadas (produtos, atividades, histórico)
    await supabase.from('negocios_produtos').delete().eq('negocio_id', negocioId);
    await supabase.from('atividades').delete().eq('negocio_id', negocioId);
    await supabase.from('historico_etapas').delete().eq('negocio_id', negocioId);

    // 2. Remove o negócio
    const { error: errNegocio } = await supabase
      .from('negocios')
      .delete()
      .eq('id', negocioId);

    if (errNegocio) {
      console.error('Erro ao excluir negócio no Supabase:', errNegocio);
      return NextResponse.json({ erro: errNegocio.message }, { status: 500 });
    }

    return NextResponse.json({
      sucesso: true,
      mensagem: 'Negócio excluído com sucesso do banco de dados.',
      id: negocioId,
    });
  } catch (err: any) {
    console.error('Erro na rota DELETE /api/negocios:', err);
    return NextResponse.json({ erro: err?.message || 'Erro interno' }, { status: 500 });
  }
}
