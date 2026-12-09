'use client';

import * as React from 'react';
import {
  FileText,
  FileSpreadsheet,
  CheckSquare,
  PhoneCall,
  MessageCircle,
  Clock,
  Send,
  Calendar,
  CheckCircle2,
  ArrowRight,
  Layers,
  Check,
  Eye,
  CopyPlus,
  FileDown,
  Loader2,
  Plus,
  Lock,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { formatarDataHora, formatarData, formatarMoeda } from '@/lib/utils';
import {
  OPCOES_TAREFAS_PIPELINE,
  OPCOES_STATUS_PROPOSTA,
  type Negocio,
  type Atividade,
  type PropostaComercial,
  type StatusProposta,
} from '@/lib/mock-data';
import { createClient } from '@/lib/supabase/client';
import {
  buscarPropostasDoBanco,
  atualizarStatusPropostaNoBanco,
  exportarPropostaWordDoSnapshot,
} from '@/lib/supabase/service';
import { ModalPropostaBrinday } from '@/components/negocio/modal-proposta-brinday';

interface ColunaTimelineProps {
  negocio: Negocio;
  onAdicionarAtividade: (atividade: Atividade) => void;
  onSincronizarAtividadeLocal?: (atividade: Atividade) => void;
  onConcluirAtividade: (atividadeId: string) => void;
  abaInicial?: 'nota' | 'tarefa' | 'log' | 'propostas';
}

export function ColunaTimeline({
  negocio,
  onAdicionarAtividade,
  onSincronizarAtividadeLocal,
  onConcluirAtividade,
  abaInicial = 'nota',
}: ColunaTimelineProps) {
  const [abaAtiva, setAbaAtiva] = React.useState<'nota' | 'tarefa' | 'log' | 'propostas'>(
    abaInicial
  );
  const [modalPropostaAberta, setModalPropostaAberta] = React.useState(false);
  const [propostaSelecionada, setPropostaSelecionada] =
    React.useState<PropostaComercial | null>(null);
  const [modoModalProposta, setModoModalProposta] = React.useState<
    'novo' | 'visualizar' | 'nova_versao'
  >('novo');
  const [propostasNegocio, setPropostasNegocio] = React.useState<PropostaComercial[]>([]);
  const [carregandoPropostas, setCarregandoPropostas] = React.useState(false);
  const [atualizandoStatusPropId, setAtualizandoStatusPropId] = React.useState<
    string | null
  >(null);
  const [baixandoPropId, setBaixandoPropId] = React.useState<string | null>(null);
  const [nomeUsuarioAtual, setNomeUsuarioAtual] = React.useState('Equipe Comercial');

  const carregarPropostasDoNegocio = React.useCallback(async () => {
    if (!negocio?.id) return;
    setCarregandoPropostas(true);
    try {
      const lista = await buscarPropostasDoBanco({ negocio_id: negocio.id });
      setPropostasNegocio(lista);
    } finally {
      setCarregandoPropostas(false);
    }
  }, [negocio?.id]);

  React.useEffect(() => {
    carregarPropostasDoNegocio();
  }, [carregarPropostasDoNegocio]);

  React.useEffect(() => {
    const handler = () => {
      carregarPropostasDoNegocio();
    };
    window.addEventListener('propostas-atualizadas', handler);
    return () => window.removeEventListener('propostas-atualizadas', handler);
  }, [carregarPropostasDoNegocio]);

  const abrirNovaProposta = () => {
    setPropostaSelecionada(null);
    setModoModalProposta('novo');
    setModalPropostaAberta(true);
  };

  const abrirVisualizarProposta = (prop: PropostaComercial) => {
    setPropostaSelecionada(prop);
    setModoModalProposta('visualizar');
    setModalPropostaAberta(true);
  };

  const abrirNovaVersaoProposta = (prop: PropostaComercial) => {
    setPropostaSelecionada(prop);
    setModoModalProposta('nova_versao');
    setModalPropostaAberta(true);
  };

  const handleAlterarStatusProposta = async (
    prop: PropostaComercial,
    novoStatus: StatusProposta
  ) => {
    setAtualizandoStatusPropId(prop.id);
    try {
      const atualizada = await atualizarStatusPropostaNoBanco(
        prop.id,
        novoStatus,
        prop.negocio_id
      );
      setPropostasNegocio((prev) =>
        prev.map((item) => (item.id === atualizada.id ? atualizada : item))
      );
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Erro ao atualizar status da proposta.');
    } finally {
      setAtualizandoStatusPropId(null);
    }
  };

  const handleBaixarWordProposta = async (prop: PropostaComercial) => {
    setBaixandoPropId(prop.id);
    try {
      await exportarPropostaWordDoSnapshot(prop.dados_snapshot, prop.versao);
    } catch {
      alert('Não foi possível baixar o Word desta versão.');
    } finally {
      setBaixandoPropId(null);
    }
  };

  React.useEffect(() => {
    setAbaAtiva(abaInicial);
  }, [abaInicial, negocio.id]);

  React.useEffect(() => {
    const supabase = createClient();
    supabase.auth
      .getUser()
      .then(({ data }) => {
        const u = data?.user;
        if (!u) return;
        const nome =
          (u.user_metadata?.nome_completo as string | undefined)?.trim() ||
          u.email?.split('@')[0];
        if (nome) setNomeUsuarioAtual(nome);
      })
      .catch(() => { });
  }, []);

  // Estados dos formulários de ação rápida
  const [conteudoNota, setConteudoNota] = React.useState('');

  const [tituloTarefa, setTituloTarefa] = React.useState<string>(OPCOES_TAREFAS_PIPELINE[0]);
  const [observacaoTarefa, setObservacaoTarefa] = React.useState('');
  const [dataVencimento, setDataVencimento] = React.useState('');

  const [tituloLog, setTituloLog] = React.useState('');
  const [tipoLog, setTipoLog] = React.useState<'ligacao' | 'whatsapp'>('whatsapp');
  const [descricaoLog, setDescricaoLog] = React.useState('');

  const handleSalvarNota = (e: React.FormEvent) => {
    e.preventDefault();
    if (!conteudoNota.trim()) return;

    onAdicionarAtividade({
      id: crypto.randomUUID(),
      negocio_id: negocio.id,
      tipo: 'nota',
      titulo: conteudoNota,
      concluida_em: new Date().toISOString(),
      criado_por: nomeUsuarioAtual,
      criado_em: new Date().toISOString(),
    });

    setConteudoNota('');
  };

  const handleSalvarTarefa = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tituloTarefa.trim()) return;

    onAdicionarAtividade({
      id: crypto.randomUUID(),
      negocio_id: negocio.id,
      tipo: 'tarefa',
      titulo: tituloTarefa,
      descricao: observacaoTarefa.trim() || undefined,
      data_vencimento: dataVencimento
        ? new Date(dataVencimento).toISOString()
        : new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
      criado_por: nomeUsuarioAtual,
      criado_em: new Date().toISOString(),
    });

    setTituloTarefa(OPCOES_TAREFAS_PIPELINE[0]);
    setObservacaoTarefa('');
    setDataVencimento('');
  };

  const handleSalvarLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tituloLog.trim()) return;

    onAdicionarAtividade({
      id: crypto.randomUUID(),
      negocio_id: negocio.id,
      tipo: tipoLog,
      titulo: tituloLog,
      descricao: descricaoLog,
      concluida_em: new Date().toISOString(),
      criado_por: nomeUsuarioAtual,
      criado_em: new Date().toISOString(),
    });

    setTituloLog('');
    setDescricaoLog('');
  };

  // Timeline unificada ordenada por data decrescente
  const atividadesOrdenadas = React.useMemo(() => {
    const list = [...(negocio.atividades || [])];
    return list.sort(
      (a, b) => new Date(b.criado_em).getTime() - new Date(a.criado_em).getTime()
    );
  }, [negocio.atividades]);

  return (
    <div className="flex flex-col h-full space-y-4">
      {/* Abas Superiores de Criação Rápida */}
      <div className="rounded-xl border border-border bg-card p-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-1 border-b border-border/60 pb-2 mb-3">
          <button
            onClick={() => setAbaAtiva('nota')}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${abaAtiva === 'nota'
                ? 'bg-accent text-foreground font-semibold'
                : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'
              }`}
          >
            <FileText className="h-3.5 w-3.5 text-amber-400" />
            <span>Criar Nota</span>
          </button>

          <button
            onClick={() => setAbaAtiva('tarefa')}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${abaAtiva === 'tarefa'
                ? 'bg-accent text-foreground font-semibold'
                : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'
              }`}
          >
            <CheckSquare className="h-3.5 w-3.5 text-emerald-400" />
            <span>Agendar Tarefa</span>
          </button>

          <button
            onClick={() => setAbaAtiva('log')}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${abaAtiva === 'log'
                ? 'bg-accent text-foreground font-semibold'
                : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'
              }`}
          >
            <PhoneCall className="h-3.5 w-3.5 text-sky-400" />
            <span>Log Ligação/WhatsApp</span>
          </button>

          <button
            type="button"
            onClick={() => setAbaAtiva('propostas')}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${abaAtiva === 'propostas'
                ? 'bg-accent text-foreground font-semibold'
                : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'
              }`}
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" />
            <span>Propostas ({propostasNegocio.length})</span>
          </button>

          <button
            type="button"
            onClick={abrirNovaProposta}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all bg-[#034550]/10 text-[#034550] dark:bg-[#D4EF2E]/15 dark:text-[#D4EF2E] hover:bg-[#034550]/20 dark:hover:bg-[#D4EF2E]/25 border border-[#034550]/25 dark:border-[#D4EF2E]/40 shadow-sm ml-auto"
            title="Gerar Proposta Comercial Oficial BrinDay"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-[#034550] dark:text-[#D4EF2E]" />
            <span>Proposta Comercial</span>
          </button>
        </div>

        {/* Formulário Aba Nota */}
        {abaAtiva === 'nota' && (
          <form onSubmit={handleSalvarNota} className="space-y-2.5">
            <textarea
              value={conteudoNota}
              onChange={(e) => setConteudoNota(e.target.value)}
              placeholder="Digite anotações importantes sobre a negociação..."
              rows={3}
              className="w-full rounded-lg border border-input bg-background/50 p-2.5 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
            <div className="flex justify-end">
              <Button type="submit" size="sm" className="gap-1.5">
                <Send className="h-3.5 w-3.5" />
                <span>Salvar Nota</span>
              </Button>
            </div>
          </form>
        )}

        {/* Formulário Aba Tarefa */}
        {abaAtiva === 'tarefa' && (
          <form onSubmit={handleSalvarTarefa} className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-2">
                <label className="text-[10px] text-muted-foreground block mb-0.5">
                  Tarefa a realizar *
                </label>
                <select
                  value={tituloTarefa}
                  onChange={(e) => setTituloTarefa(e.target.value)}
                  required
                  className="flex h-8 w-full rounded-md border border-input bg-background/50 px-2 py-1 text-xs text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  {OPCOES_TAREFAS_PIPELINE.map((opcao) => (
                    <option key={opcao} value={opcao} className="bg-card text-foreground">
                      {opcao}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[10px] text-muted-foreground block mb-0.5">
                  Vencimento
                </label>
                <Input
                  type="datetime-local"
                  value={dataVencimento}
                  onChange={(e) => setDataVencimento(e.target.value)}
                  className="h-8 text-[11px]"
                />
              </div>
            </div>
            <Input
              value={observacaoTarefa}
              onChange={(e) => setObservacaoTarefa(e.target.value)}
              placeholder="Observações adicionais (opcional)..."
              className="h-8 text-xs"
            />
            <div className="flex justify-end">
              <Button type="submit" size="sm" className="gap-1.5">
                <Calendar className="h-3.5 w-3.5" />
                <span>Agendar Tarefa</span>
              </Button>
            </div>
          </form>
        )}

        {/* Formulário Aba Log Ligação / WhatsApp */}
        {abaAtiva === 'log' && (
          <form onSubmit={handleSalvarLog} className="space-y-2.5">
            <div className="grid grid-cols-3 gap-2.5">
              <div className="col-span-2">
                <Input
                  value={tituloLog}
                  onChange={(e) => setTituloLog(e.target.value)}
                  placeholder="Resumo da conversa ou ligação..."
                  className="h-8"
                  required
                />
              </div>
              <div>
                <select
                  value={tipoLog}
                  onChange={(e) => setTipoLog(e.target.value as any)}
                  className="flex h-8 w-full rounded-md border border-input bg-background/50 px-2 py-1 text-xs text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <option value="whatsapp" className="bg-card">WhatsApp</option>
                  <option value="ligacao" className="bg-card">Ligação Telefônica</option>
                </select>
              </div>
            </div>
            <textarea
              value={descricaoLog}
              onChange={(e) => setDescricaoLog(e.target.value)}
              placeholder="Principais pontos abordados, objeções ou próximos passos..."
              rows={2}
              className="w-full rounded-lg border border-input bg-background/50 p-2 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
            <div className="flex justify-end">
              <Button type="submit" size="sm" className="gap-1.5">
                <Check className="h-3.5 w-3.5" />
                <span>Registrar Log</span>
              </Button>
            </div>
          </form>
        )}

        {/* Aba Histórico de Propostas */}
        {abaAtiva === 'propostas' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-foreground">
                  Histórico de Propostas Comerciais
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Versões salvas ficam preservadas com condições e valores exatos.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                onClick={abrirNovaProposta}
                className="h-7 text-xs gap-1"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Nova Proposta</span>
              </Button>
            </div>

            {carregandoPropostas ? (
              <div className="py-6 text-center text-xs text-muted-foreground">
                <Loader2 className="h-5 w-5 mx-auto animate-spin text-emerald-400 mb-1.5" />
                Carregando versões salvas...
              </div>
            ) : propostasNegocio.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground space-y-1">
                <p className="font-medium text-foreground">
                  Nenhuma proposta salva nesta oportunidade ainda.
                </p>
                <p>
                  Clique em &quot;Nova Proposta&quot; e utilize o botão &quot;Salvar Proposta&quot;
                  para registrar a versão 1.
                </p>
              </div>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {propostasNegocio.map((prop) => {
                  const freteResumo =
                    prop.frete_valor > 0
                      ? `${formatarMoeda(prop.frete_valor)} (${prop.frete_tipo})`
                      : prop.frete_tipo;

                  return (
                    <div
                      key={prop.id}
                      className="rounded-lg border border-border bg-background/60 p-3 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-xs font-bold text-foreground">
                            {prop.numero_proposta} • v{prop.versao}
                          </span>
                          {prop.versao_atual ? (
                            <Badge variant="success" className="text-[10px]">
                              Versão atual
                            </Badge>
                          ) : (
                            <Badge variant="warning" className="text-[10px]">
                              Versão anterior
                            </Badge>
                          )}
                          <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
                            <Lock className="h-2.5 w-2.5" />
                          </span>
                        </div>

                        <select
                          value={prop.status}
                          disabled={atualizandoStatusPropId === prop.id}
                          onChange={(e) =>
                            handleAlterarStatusProposta(prop, e.target.value as StatusProposta)
                          }
                          className="h-6 rounded border border-input bg-background px-1.5 text-[11px] font-medium text-foreground"
                        >
                          {OPCOES_STATUS_PROPOSTA.map((op) => (
                            <option key={op.valor} value={op.valor}>
                              {op.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-[11px] rounded border border-border/50 bg-card/40 px-2.5 py-1.5">
                        <div>
                          <span className="text-[10px] text-muted-foreground block">Subtotal</span>
                          <strong className="font-mono">{formatarMoeda(prop.subtotal)}</strong>
                        </div>
                        <div className="truncate">
                          <span className="text-[10px] text-muted-foreground block">Frete</span>
                          <strong title={freteResumo}>{freteResumo}</strong>
                        </div>
                        <div className="text-right">
                          <span className="text-[10px] text-muted-foreground block">Total</span>
                          <strong className="font-mono text-emerald-400">
                            {formatarMoeda(prop.total_geral)}
                          </strong>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-muted-foreground">
                        <span>
                          {prop.responsavel_nome} • {formatarDataHora(prop.criado_em)} •{' '}
                          {prop.dados_snapshot?.produtos?.length || 0} item(ns)
                        </span>
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => abrirVisualizarProposta(prop)}
                            className="h-6 px-2 text-[10px] gap-1"
                          >
                            <Eye className="h-3 w-3" />
                            Visualizar
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => abrirNovaVersaoProposta(prop)}
                            className="h-6 px-2 text-[10px] gap-1"
                          >
                            <CopyPlus className="h-3 w-3" />
                            Nova Versão
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={baixandoPropId === prop.id}
                            onClick={() => handleBaixarWordProposta(prop)}
                            className="h-6 px-2 text-[10px] gap-1"
                          >
                            {baixandoPropId === prop.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <FileDown className="h-3 w-3" />
                            )}
                            Word
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Linha do Tempo Unificada (Timeline Reversa) */}
      <div className="flex-1 overflow-y-auto space-y-3 pr-1">
        <h4 className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider px-1">
          Histórico e Atividades ({atividadesOrdenadas.length + 1})
        </h4>

        {/* Evento de Criação da Oportunidade */}
        <div className="rounded-xl border border-border/70 bg-card/60 p-3.5 space-y-1">
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-950/60 text-emerald-400 border border-emerald-900/60">
                <CheckCircle2 className="h-3.5 w-3.5" />
              </span>
              <span className="font-semibold text-foreground">Oportunidade Criada</span>
            </div>
            <span className="text-[11px] text-muted-foreground font-mono">
              {formatarData(negocio.ultima_atividade_em)}
            </span>
          </div>
          <p className="text-xs text-muted-foreground pl-8">
            Negócio criado e adicionado à etapa do funil por Carlos Silva.
          </p>
        </div>

        {/* Eventos Dinâmicos da Timeline */}
        {atividadesOrdenadas.map((ativ) => {
          const isConcluida = !!ativ.concluida_em;

          return (
            <div
              key={ativ.id}
              className={`rounded-xl border p-3.5 transition-colors space-y-2 ${isConcluida
                  ? 'border-border/60 bg-card/40'
                  : 'border-amber-900/40 bg-card shadow-sm'
                }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  {/* Ícone por tipo */}
                  <div className="mt-0.5">
                    {ativ.tipo === 'nota' && (
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-950/60 text-amber-400 border border-amber-900/60">
                        <FileText className="h-3.5 w-3.5" />
                      </span>
                    )}
                    {ativ.tipo === 'reuniao' && (
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-purple-950/60 text-purple-400 border border-purple-900/60">
                        <Calendar className="h-3.5 w-3.5" />
                      </span>
                    )}
                    {ativ.tipo === 'whatsapp' && (
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-950/60 text-emerald-400 border border-emerald-900/60">
                        <MessageCircle className="h-3.5 w-3.5" />
                      </span>
                    )}
                    {ativ.tipo === 'ligacao' && (
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-sky-950/60 text-sky-400 border border-sky-900/60">
                        <PhoneCall className="h-3.5 w-3.5" />
                      </span>
                    )}
                    {ativ.tipo === 'tarefa' && (
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-zinc-800 text-zinc-300 border border-zinc-700">
                        <CheckSquare className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </div>

                  <div>
                    <span
                      className={`text-xs font-semibold ${isConcluida ? 'text-foreground line-through opacity-80' : 'text-foreground'
                        }`}
                    >
                      {ativ.titulo}
                    </span>
                    {ativ.descricao && (
                      <p className="text-xs text-muted-foreground mt-0.5">{ativ.descricao}</p>
                    )}
                  </div>
                </div>

                {/* Checkbox de Conclusão ou Status */}
                <div>
                  {!isConcluida ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => onConcluirAtividade(ativ.id)}
                      className="h-7 text-[11px] gap-1 text-emerald-400 hover:text-emerald-300 hover:bg-emerald-950/40"
                    >
                      <Check className="h-3 w-3" />
                      <span>Concluir</span>
                    </Button>
                  ) : (
                    <Badge variant="secondary" className="text-[10px] text-muted-foreground">
                      Concluída
                    </Badge>
                  )}
                </div>
              </div>

              {/* Data e autor */}
              <div className="flex items-center justify-between text-[10px] text-muted-foreground pl-8 pt-1 border-t border-border/30">
                <span>Por: {ativ.criado_por}</span>
                <span>
                  {ativ.data_vencimento
                    ? `Vencimento: ${formatarDataHora(ativ.data_vencimento)}`
                    : formatarDataHora(ativ.criado_em)}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <ModalPropostaBrinday
        open={modalPropostaAberta}
        onOpenChange={setModalPropostaAberta}
        negocio={negocio}
        propostaInicial={propostaSelecionada}
        modoInicial={modoModalProposta}
        onRegistrarAtividade={onAdicionarAtividade}
        onPropostaSalva={(propostaSalva, atividadeSalva) => {
          carregarPropostasDoNegocio();
          if (atividadeSalva && onSincronizarAtividadeLocal) {
            onSincronizarAtividadeLocal(atividadeSalva);
          }
          setPropostaSelecionada(propostaSalva);
          setModoModalProposta('visualizar');
        }}
      />
    </div>
  );
}
