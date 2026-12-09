'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  FileSpreadsheet,
  Search,
  Eye,
  CopyPlus,
  FileDown,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Lock,
  Layers,
  ExternalLink,
  History,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Sidebar } from '@/components/layout/sidebar';
import { Topbar } from '@/components/layout/topbar';
import { CommandPalette } from '@/components/layout/command-palette';
import { ModalPropostaBrinday } from '@/components/negocio/modal-proposta-brinday';
import {
  OPCOES_STATUS_PROPOSTA,
  type PropostaComercial,
  type StatusProposta,
  type Membro,
} from '@/lib/mock-data';
import {
  buscarPropostasDoBanco,
  buscarMembrosDoBanco,
  atualizarStatusPropostaNoBanco,
  exportarPropostaWordDoSnapshot,
} from '@/lib/supabase/service';
import { formatarDataHora, formatarMoeda } from '@/lib/utils';

export default function PaginaPropostas() {
  const [propostas, setPropostas] = React.useState<PropostaComercial[]>([]);
  const [membros, setMembros] = React.useState<Membro[]>([]);
  const [carregando, setCarregando] = React.useState(true);

  const [busca, setBusca] = React.useState('');
  const [filtroStatus, setFiltroStatus] = React.useState<'todos' | StatusProposta>('todos');
  const [filtroResponsavel, setFiltroResponsavel] = React.useState('todos');
  const [mostrarVersoesAnteriores, setMostrarVersoesAnteriores] = React.useState(true);

  const [atualizandoStatusId, setAtualizandoStatusId] = React.useState<string | null>(null);
  const [baixandoId, setBaixandoId] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<{
    tipo: 'sucesso' | 'erro';
    texto: string;
  } | null>(null);

  const [propostaModal, setPropostaModal] = React.useState<PropostaComercial | null>(null);
  const [modoModal, setModoModal] = React.useState<'visualizar' | 'nova_versao'>(
    'visualizar'
  );
  const [modalAberta, setModalAberta] = React.useState(false);

  const exibirFeedback = (texto: string, tipo: 'sucesso' | 'erro' = 'sucesso') => {
    setFeedback({ tipo, texto });
    setTimeout(() => setFeedback(null), 5000);
  };

  const carregarDados = React.useCallback(async () => {
    setCarregando(true);
    try {
      const [listaProps, listaMembros] = await Promise.all([
        buscarPropostasDoBanco(),
        buscarMembrosDoBanco(),
      ]);
      if (Array.isArray(listaProps)) setPropostas(listaProps);
      if (Array.isArray(listaMembros)) setMembros(listaMembros);
    } finally {
      setCarregando(false);
    }
  }, []);

  React.useEffect(() => {
    carregarDados();
    const handler = () => {
      carregarDados();
    };
    window.addEventListener('propostas-atualizadas', handler);
    return () => window.removeEventListener('propostas-atualizadas', handler);
  }, [carregarDados]);

  const kpis = React.useMemo(() => {
    const atuais = propostas.filter((p) => p.versao_atual);
    const emAberto = atuais.filter(
      (p) => p.status === 'emitida' || p.status === 'enviada'
    );
    const aprovadas = atuais.filter((p) => p.status === 'aprovada');
    const valorAtualTotal = atuais.reduce((acc, p) => acc + (p.total_geral || 0), 0);
    const valorAprovadas = aprovadas.reduce((acc, p) => acc + (p.total_geral || 0), 0);

    return {
      totalVersoes: propostas.length,
      totalAtuais: atuais.length,
      qtdEmAberto: emAberto.length,
      qtdAprovadas: aprovadas.length,
      valorAtualTotal,
      valorAprovadas,
    };
  }, [propostas]);

  const termoBusca = busca.trim().toLowerCase();
  const propostasFiltradas = React.useMemo(() => {
    return propostas.filter((p) => {
      if (!mostrarVersoesAnteriores && !p.versao_atual) return false;
      if (filtroStatus !== 'todos' && p.status !== filtroStatus) return false;
      if (filtroResponsavel !== 'todos') {
        const matchResp =
          p.responsavel_id === filtroResponsavel ||
          p.responsavel_nome.toLowerCase() === filtroResponsavel.toLowerCase();
        if (!matchResp) return false;
      }
      if (termoBusca) {
        const emProdutos = (p.dados_snapshot?.produtos || []).some(
          (item) =>
            item.nome.toLowerCase().includes(termoBusca) ||
            item.codigo.toLowerCase().includes(termoBusca)
        );
        const matchTexto =
          p.numero_proposta.toLowerCase().includes(termoBusca) ||
          (p.negocio_titulo || '').toLowerCase().includes(termoBusca) ||
          (p.empresa_nome || '').toLowerCase().includes(termoBusca) ||
          (p.contato_nome || '').toLowerCase().includes(termoBusca) ||
          (p.responsavel_nome || '').toLowerCase().includes(termoBusca) ||
          (p.dados_snapshot?.empresaNome || '').toLowerCase().includes(termoBusca) ||
          (p.dados_snapshot?.contatoNome || '').toLowerCase().includes(termoBusca) ||
          emProdutos;
        if (!matchTexto) return false;
      }
      return true;
    });
  }, [propostas, mostrarVersoesAnteriores, filtroStatus, filtroResponsavel, termoBusca]);

  const handleAlterarStatus = async (
    prop: PropostaComercial,
    novoStatus: StatusProposta
  ) => {
    setAtualizandoStatusId(prop.id);
    try {
      const atualizada = await atualizarStatusPropostaNoBanco(
        prop.id,
        novoStatus,
        prop.negocio_id
      );
      setPropostas((prev) =>
        prev.map((item) => (item.id === atualizada.id ? atualizada : item))
      );
      exibirFeedback(
        `Status da proposta ${prop.numero_proposta} (v${prop.versao}) atualizado.`
      );
    } catch (err) {
      exibirFeedback(
        err instanceof Error ? err.message : 'Não foi possível atualizar o status.',
        'erro'
      );
    } finally {
      setAtualizandoStatusId(null);
    }
  };

  const handleBaixarWord = async (prop: PropostaComercial) => {
    setBaixandoId(prop.id);
    try {
      await exportarPropostaWordDoSnapshot(prop.dados_snapshot, prop.versao);
    } catch {
      exibirFeedback('Não foi possível exportar o arquivo Word desta proposta.', 'erro');
    } finally {
      setBaixandoId(null);
    }
  };

  return (
    <div className="flex h-screen w-full overflow-hidden bg-background">
      <Sidebar />
      <div className="flex flex-1 min-w-0 flex-col overflow-hidden">
        <Topbar />
        <CommandPalette />

        {/* Cabeçalho */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card/40 px-6 py-4">
          <div>
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="h-5 w-5 text-emerald-400" />
              <h1 className="text-base font-semibold text-foreground tracking-tight">
                Propostas Comerciais
              </h1>
              <Badge variant="secondary" className="font-mono">
                {propostas.length}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Histórico imutável de todas as propostas salvas pela equipe, com controle de versões e condições exatas.
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5">
              <Lock className="h-3.5 w-3.5 text-amber-400" />
              <span>Registros protegidos (edição gera nova versão)</span>
            </span>
          </div>
        </div>

        {/* Feedback */}
        {feedback && (
          <div
            className={`mx-6 mt-3 flex items-center gap-2 rounded-lg border px-4 py-2 text-xs ${
              feedback.tipo === 'sucesso'
                ? 'border-emerald-700/50 bg-emerald-950/50 text-emerald-300'
                : 'border-rose-700/50 bg-rose-950/50 text-rose-300'
            }`}
          >
            {feedback.tipo === 'sucesso' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.texto}</span>
          </div>
        )}

        {/* KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 px-6 pt-4">
          <div className="rounded-xl border border-border bg-card/60 p-3.5">
            <span className="text-[11px] text-muted-foreground">Versões Salvas</span>
            <div className="mt-1 flex items-baseline justify-between">
              <strong className="text-xl font-bold font-mono text-foreground">
                {kpis.totalVersoes}
              </strong>
              <span className="text-[11px] text-muted-foreground">
                {kpis.totalAtuais} atuais
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-card/60 p-3.5">
            <span className="text-[11px] text-muted-foreground">Em Aberto (Emitida/Enviada)</span>
            <div className="mt-1 flex items-baseline justify-between">
              <strong className="text-xl font-bold font-mono text-sky-400">
                {kpis.qtdEmAberto}
              </strong>
              <span className="text-[11px] text-muted-foreground">versões atuais</span>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-card/60 p-3.5">
            <span className="text-[11px] text-muted-foreground">Aprovadas</span>
            <div className="mt-1 flex items-baseline justify-between">
              <strong className="text-xl font-bold font-mono text-emerald-400">
                {kpis.qtdAprovadas}
              </strong>
              <span className="text-[11px] font-mono text-emerald-400">
                {formatarMoeda(kpis.valorAprovadas)}
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-card/60 p-3.5">
            <span className="text-[11px] text-muted-foreground">Volume (Versões Atuais)</span>
            <div className="mt-1 flex items-baseline justify-between">
              <strong className="text-lg font-bold font-mono text-foreground">
                {formatarMoeda(kpis.valorAtualTotal)}
              </strong>
              <Layers className="h-4 w-4 text-muted-foreground" />
            </div>
          </div>
        </div>

        {/* Filtros */}
        <div className="flex flex-wrap items-center gap-2.5 px-6 py-3 border-b border-border/60">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar por #orçamento, cliente, contato, produto ou vendedor..."
              className="pl-8 h-8 text-xs"
            />
          </div>

          <select
            value={filtroStatus}
            onChange={(e) => setFiltroStatus(e.target.value as 'todos' | StatusProposta)}
            className="h-8 rounded-md border border-input bg-background px-2.5 text-xs text-foreground"
          >
            <option value="todos">Todos os status</option>
            {OPCOES_STATUS_PROPOSTA.map((op) => (
              <option key={op.valor} value={op.valor}>
                {op.label}
              </option>
            ))}
          </select>

          <select
            value={filtroResponsavel}
            onChange={(e) => setFiltroResponsavel(e.target.value)}
            className="h-8 rounded-md border border-input bg-background px-2.5 text-xs text-foreground"
          >
            <option value="todos">Todos os responsáveis</option>
            {membros.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nome_completo}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setMostrarVersoesAnteriores((v) => !v)}
            className={`inline-flex items-center gap-1.5 h-8 rounded-md border px-3 text-xs font-medium transition-colors ${
              mostrarVersoesAnteriores
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
                : 'border-border bg-card text-muted-foreground hover:text-foreground'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            <span>
              {mostrarVersoesAnteriores
                ? 'Exibindo todas as versões'
                : 'Apenas versões atuais'}
            </span>
          </button>
        </div>

        {/* Tabela Responsiva com Rolagem Horizontal e Vertical */}
        <div className="flex-1 overflow-auto px-6 py-4">
          <table className="min-w-full w-max text-left border-collapse rounded-xl border border-border bg-card/50">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                <th className="py-2.5 px-4 whitespace-nowrap">Proposta / Versão</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Oportunidade</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Cliente / Contato</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Itens</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Subtotal</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Frete</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Total Geral</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Status</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Responsável</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Emitida em</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60 text-xs">
              {carregando ? (
                <tr>
                  <td colSpan={11} className="py-12 text-center text-muted-foreground">
                    <Loader2 className="h-6 w-6 mx-auto animate-spin text-emerald-400 mb-2" />
                    Carregando histórico de propostas...
                  </td>
                </tr>
              ) : propostasFiltradas.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-12 text-center text-muted-foreground">
                    <FileSpreadsheet className="h-8 w-8 mx-auto text-muted-foreground/40 mb-2" />
                    <p className="font-medium text-foreground">
                      Nenhuma proposta encontrada com os filtros atuais.
                    </p>
                    <p className="text-[11px] mt-1">
                      Abra uma negociação no Pipeline, clique em &quot;Proposta Comercial&quot; e
                      depois em &quot;Salvar Proposta&quot;.
                    </p>
                  </td>
                </tr>
              ) : (
                propostasFiltradas.map((prop) => {
                  const itens = prop.dados_snapshot?.produtos || [];
                  const primeiroItem = itens[0];
                  const freteResumo =
                    prop.frete_valor > 0
                      ? `${formatarMoeda(prop.frete_valor)} (${prop.frete_tipo})`
                      : prop.frete_tipo;

                  return (
                    <tr
                      key={prop.id}
                      className="hover:bg-accent/30 transition-colors"
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-foreground">
                            {prop.numero_proposta}
                          </span>
                          <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold">
                            v{prop.versao}
                          </span>
                          {prop.versao_atual ? (
                            <Badge variant="success" className="text-[10px]">
                              Atual
                            </Badge>
                          ) : (
                            <Badge variant="warning" className="text-[10px]">
                              Anterior
                            </Badge>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        {prop.negocio_id ? (
                          <Link
                            href={`/?negocioId=${prop.negocio_id}`}
                            className="inline-flex items-center gap-1 font-medium text-sky-400 hover:underline max-w-[220px] truncate"
                            title={prop.negocio_titulo || 'Abrir oportunidade no Pipeline'}
                          >
                            <span className="truncate">
                              {prop.negocio_titulo || `Negócio ${prop.numero_proposta}`}
                            </span>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </Link>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-medium text-foreground max-w-[220px] truncate">
                          {prop.empresa_nome || prop.dados_snapshot?.empresaNome}
                        </div>
                        <div className="text-[11px] text-muted-foreground max-w-[220px] truncate">
                          {prop.contato_nome || prop.dados_snapshot?.contatoNome}
                        </div>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="text-foreground max-w-[200px] truncate">
                          {primeiroItem
                            ? `${primeiroItem.nome}${itens.length > 1 ? ` (+${itens.length - 1})` : ''}`
                            : '—'}
                        </div>
                        <div className="text-[10px] text-muted-foreground">
                          {itens.length} item(ns)
                        </div>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap font-mono text-muted-foreground">
                        {formatarMoeda(prop.subtotal)}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="text-[11px] text-foreground max-w-[190px] block truncate" title={freteResumo}>
                          {freteResumo}
                        </span>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap font-mono font-bold text-emerald-400">
                        {formatarMoeda(prop.total_geral)}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <select
                          value={prop.status}
                          disabled={atualizandoStatusId === prop.id}
                          onChange={(e) =>
                            handleAlterarStatus(prop, e.target.value as StatusProposta)
                          }
                          className="h-7 rounded-md border border-input bg-background px-2 text-[11px] font-medium text-foreground"
                        >
                          {OPCOES_STATUS_PROPOSTA.map((op) => (
                            <option key={op.valor} value={op.valor}>
                              {op.label}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          {prop.responsavel_avatar && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={prop.responsavel_avatar}
                              alt={prop.responsavel_nome}
                              className="h-5 w-5 rounded-full object-cover border border-border shrink-0"
                            />
                          )}
                          <span className="text-[11px] text-foreground">
                            {prop.responsavel_nome}
                          </span>
                        </div>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap text-[11px] text-muted-foreground">
                        {formatarDataHora(prop.criado_em)}
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setPropostaModal(prop);
                              setModoModal('visualizar');
                              setModalAberta(true);
                            }}
                            className="h-7 px-2 text-[11px] gap-1"
                            title="Visualizar proposta exatamente como emitida"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Visualizar</span>
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setPropostaModal(prop);
                              setModoModal('nova_versao');
                              setModalAberta(true);
                            }}
                            className="h-7 px-2 text-[11px] gap-1"
                            title="Criar nova versão preservando esta"
                          >
                            <CopyPlus className="h-3.5 w-3.5" />
                            <span>Nova Versão</span>
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={baixandoId === prop.id}
                            onClick={() => handleBaixarWord(prop)}
                            className="h-7 px-2 text-[11px] gap-1"
                            title="Baixar Word (.docx) desta versão"
                          >
                            {baixandoId === prop.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <FileDown className="h-3.5 w-3.5" />
                            )}
                            <span>Word</span>
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <ModalPropostaBrinday
          open={modalAberta}
          onOpenChange={setModalAberta}
          propostaInicial={propostaModal}
          modoInicial={modoModal}
          onPropostaSalva={(propostaSalva) => {
            carregarDados();
            setPropostaModal(propostaSalva);
            setModoModal('visualizar');
          }}
        />
      </div>
    </div>
  );
}
