'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  CheckSquare,
  Plus,
  Search,
  Clock,
  Calendar,
  CheckCircle2,
  AlertCircle,
  Briefcase,
  Users,
  MessageCircle,
  Pencil,
  Trash2,
  Loader2,
  Check,
  RotateCcw,
  ExternalLink,
  Building2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Sidebar } from '@/components/layout/sidebar';
import { Topbar } from '@/components/layout/topbar';
import { CommandPalette } from '@/components/layout/command-palette';
import { ModalTarefa } from '@/components/tarefas/modal-tarefa';
import {
  type TarefaCentral,
  type Membro,
} from '@/lib/mock-data';
import {
  buscarTodasTarefasDoBanco,
  buscarMembrosDoBanco,
  atualizarTarefaCentralNoBanco,
  excluirTarefaCentralNoBanco,
} from '@/lib/supabase/service';
import { formatarDataHora, formatarTelefoneWhatsApp } from '@/lib/utils';

type FiltroStatusTarefa = 'todas' | 'pendentes' | 'atrasadas' | 'hoje' | 'concluidas';
type FiltroVinculoTarefa = 'todos' | 'negocios' | 'contatos';

function classificarStatusTarefa(
  tarefa: TarefaCentral
): 'concluida' | 'atrasada' | 'hoje' | 'futura' {
  if (tarefa.concluida_em) return 'concluida';
  if (!tarefa.data_vencimento) return 'futura';

  const vencimento = new Date(tarefa.data_vencimento);
  if (isNaN(vencimento.getTime())) return 'futura';

  const agora = new Date();
  const hojeStr = agora.toISOString().slice(0, 10);
  const vencStr = vencimento.toISOString().slice(0, 10);

  if (vencimento.getTime() < agora.getTime() && vencStr !== hojeStr) {
    return 'atrasada';
  }
  if (vencimento.getTime() < agora.getTime()) {
    return 'atrasada';
  }
  if (vencStr === hojeStr) {
    return 'hoje';
  }
  return 'futura';
}

export default function PaginaTarefas() {
  const [tarefas, setTarefas] = React.useState<TarefaCentral[]>([]);
  const [membros, setMembros] = React.useState<Membro[]>([]);
  const [carregando, setCarregando] = React.useState(true);
  const [busca, setBusca] = React.useState('');
  const [filtroStatus, setFiltroStatus] = React.useState<FiltroStatusTarefa>('pendentes');
  const [filtroVinculo, setFiltroVinculo] = React.useState<FiltroVinculoTarefa>('todos');
  const [filtroResponsavel, setFiltroResponsavel] = React.useState('todos');

  const [modalAberta, setModalAberta] = React.useState(false);
  const [tarefaEditando, setTarefaEditando] = React.useState<TarefaCentral | null>(null);
  const [processandoId, setProcessandoId] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<{
    tipo: 'sucesso' | 'erro';
    texto: string;
  } | null>(null);

  const exibirFeedback = (texto: string, tipo: 'sucesso' | 'erro' = 'sucesso') => {
    setFeedback({ tipo, texto });
    setTimeout(() => setFeedback(null), 5000);
  };

  React.useEffect(() => {
    let ativo = true;
    Promise.all([buscarTodasTarefasDoBanco(), buscarMembrosDoBanco()])
      .then(([listaTarefas, listaMembros]) => {
        if (!ativo) return;
        if (Array.isArray(listaTarefas)) setTarefas(listaTarefas);
        if (Array.isArray(listaMembros)) setMembros(listaMembros);
      })
      .finally(() => {
        if (ativo) setCarregando(false);
      });
    return () => {
      ativo = false;
    };
  }, []);

  const contadores = React.useMemo(() => {
    let pendentes = 0;
    let atrasadas = 0;
    let hoje = 0;
    let concluidas = 0;

    for (const t of tarefas) {
      const st = classificarStatusTarefa(t);
      if (st === 'concluida') {
        concluidas++;
      } else {
        pendentes++;
        if (st === 'atrasada') atrasadas++;
        else if (st === 'hoje') hoje++;
      }
    }
    return { pendentes, atrasadas, hoje, concluidas };
  }, [tarefas]);

  const tarefasFiltradas = React.useMemo(() => {
    const termo = busca.toLowerCase().trim();
    return tarefas.filter((t) => {
      const st = classificarStatusTarefa(t);
      if (filtroStatus === 'pendentes' && st === 'concluida') return false;
      if (filtroStatus === 'atrasadas' && st !== 'atrasada') return false;
      if (filtroStatus === 'hoje' && st !== 'hoje') return false;
      if (filtroStatus === 'concluidas' && st !== 'concluida') return false;

      if (filtroVinculo === 'negocios' && !t.negocio_id) return false;
      if (filtroVinculo === 'contatos' && t.negocio_id) return false;

      if (filtroResponsavel !== 'todos' && t.criado_por_id !== filtroResponsavel) {
        return false;
      }

      if (!termo) return true;
      return (
        (t.titulo || '').toLowerCase().includes(termo) ||
        (t.descricao || '').toLowerCase().includes(termo) ||
        (t.negocio_titulo || '').toLowerCase().includes(termo) ||
        (t.negocio_codigo || '').toLowerCase().includes(termo) ||
        (t.contato_nome || '').toLowerCase().includes(termo) ||
        (t.empresa_nome || '').toLowerCase().includes(termo) ||
        (t.criado_por_nome || '').toLowerCase().includes(termo)
      );
    });
  }, [tarefas, busca, filtroStatus, filtroVinculo, filtroResponsavel]);

  const abrirNovaTarefa = () => {
    setTarefaEditando(null);
    setModalAberta(true);
  };

  const abrirEditarTarefa = (tarefa: TarefaCentral) => {
    setTarefaEditando(tarefa);
    setModalAberta(true);
  };

  const handleTarefaSalva = (tarefa: TarefaCentral, edicao: boolean) => {
    if (edicao) {
      setTarefas((prev) => prev.map((t) => (t.id === tarefa.id ? tarefa : t)));
      exibirFeedback(`Tarefa "${tarefa.titulo}" atualizada com sucesso!`);
    } else {
      setTarefas((prev) => [tarefa, ...prev]);
      exibirFeedback(`Tarefa "${tarefa.titulo}" criada com sucesso!`);
    }
  };

  const handleAlternarConclusao = async (tarefa: TarefaCentral) => {
    const marcarConcluida = !tarefa.concluida_em;
    setProcessandoId(tarefa.id);
    try {
      const atualizada = await atualizarTarefaCentralNoBanco(tarefa.id, {
        concluida: marcarConcluida,
        contato_id: tarefa.contato_id,
        origem: tarefa.origem,
      });
      setTarefas((prev) => prev.map((t) => (t.id === atualizada.id ? atualizada : t)));
      exibirFeedback(
        marcarConcluida
          ? `Tarefa "${tarefa.titulo}" marcada como concluída!`
          : `Tarefa "${tarefa.titulo}" reaberta.`
      );
    } catch (err) {
      exibirFeedback(
        err instanceof Error ? err.message : 'Erro ao alterar status da tarefa.',
        'erro'
      );
    } finally {
      setProcessandoId(null);
    }
  };

  const handleExcluirTarefa = async (tarefa: TarefaCentral) => {
    if (!confirm(`Tem certeza que deseja excluir a tarefa "${tarefa.titulo}"?`)) return;

    setProcessandoId(tarefa.id);
    try {
      const res = await excluirTarefaCentralNoBanco(tarefa.id, {
        contato_id: tarefa.contato_id,
        origem: tarefa.origem,
      });
      if (!res.sucesso) {
        exibirFeedback(
          res.erro || `Não foi possível excluir a tarefa "${tarefa.titulo}".`,
          'erro'
        );
        return;
      }
      setTarefas((prev) => prev.filter((t) => t.id !== tarefa.id));
      exibirFeedback('Tarefa removida com sucesso.');
    } finally {
      setProcessandoId(null);
    }
  };

  return (
    <div className="flex h-screen w-full overflow-hidden bg-background">
      <Sidebar />
      <div className="flex flex-1 min-w-0 flex-col overflow-hidden">
        <Topbar />
        <CommandPalette />

        {/* Header do Módulo */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card/40 px-6 py-4">
          <div>
            <div className="flex items-center gap-2">
              <CheckSquare className="h-5 w-5 text-emerald-500" />
              <h1 className="text-base font-semibold text-foreground tracking-tight">
                Central de Tarefas
              </h1>
              <Badge variant="secondary" className="font-mono">
                {tarefas.length}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Acompanhe todas as ações agendadas e crie tarefas para negociações ou contatos cadastrados.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-64">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar tarefa, negociação ou contato..."
                className="pl-8 h-9 text-xs"
              />
            </div>

            <select
              value={filtroVinculo}
              onChange={(e) => setFiltroVinculo(e.target.value as FiltroVinculoTarefa)}
              className="h-9 rounded-md border border-input bg-card px-2.5 text-xs text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <option value="todos">Todos os Vínculos</option>
              <option value="negocios">Somente Negociações</option>
              <option value="contatos">Somente Contatos</option>
            </select>

            <select
              value={filtroResponsavel}
              onChange={(e) => setFiltroResponsavel(e.target.value)}
              className="h-9 rounded-md border border-input bg-card px-2.5 text-xs text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <option value="todos">Todos os Responsáveis</option>
              {membros.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nome_completo}
                </option>
              ))}
            </select>

            <Button
              id="btn-nova-tarefa"
              onClick={abrirNovaTarefa}
              size="sm"
              className="gap-1.5 h-9 bg-emerald-600 hover:bg-emerald-500 text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Nova Tarefa</span>
            </Button>
          </div>
        </div>

        {/* Cards de Status / Filtros Rápidos */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 px-6 pt-4 shrink-0">
          <button
            type="button"
            onClick={() => setFiltroStatus('pendentes')}
            className={`rounded-xl border p-3 text-left transition-all ${
              filtroStatus === 'pendentes'
                ? 'border-emerald-500/60 bg-emerald-500/10 shadow-sm'
                : 'border-border bg-card/60 hover:bg-accent/40'
            }`}
          >
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span>Pendentes</span>
              <CheckSquare className="h-3.5 w-3.5 text-emerald-500" />
            </div>
            <p className="text-lg font-bold font-mono text-foreground mt-1">
              {contadores.pendentes}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setFiltroStatus('atrasadas')}
            className={`rounded-xl border p-3 text-left transition-all ${
              filtroStatus === 'atrasadas'
                ? 'border-rose-500/60 bg-rose-500/10 shadow-sm'
                : 'border-border bg-card/60 hover:bg-accent/40'
            }`}
          >
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span>Atrasadas</span>
              <Clock className="h-3.5 w-3.5 text-rose-500" />
            </div>
            <p className="text-lg font-bold font-mono text-rose-500 mt-1">
              {contadores.atrasadas}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setFiltroStatus('hoje')}
            className={`rounded-xl border p-3 text-left transition-all ${
              filtroStatus === 'hoje'
                ? 'border-amber-500/60 bg-amber-500/10 shadow-sm'
                : 'border-border bg-card/60 hover:bg-accent/40'
            }`}
          >
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span>Para Hoje</span>
              <Calendar className="h-3.5 w-3.5 text-amber-500" />
            </div>
            <p className="text-lg font-bold font-mono text-amber-500 mt-1">
              {contadores.hoje}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setFiltroStatus('concluidas')}
            className={`rounded-xl border p-3 text-left transition-all ${
              filtroStatus === 'concluidas'
                ? 'border-sky-500/60 bg-sky-500/10 shadow-sm'
                : 'border-border bg-card/60 hover:bg-accent/40'
            }`}
          >
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span>Concluídas</span>
              <CheckCircle2 className="h-3.5 w-3.5 text-sky-500" />
            </div>
            <p className="text-lg font-bold font-mono text-sky-500 mt-1">
              {contadores.concluidas}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setFiltroStatus('todas')}
            className={`col-span-2 lg:col-span-1 rounded-xl border p-3 text-left transition-all ${
              filtroStatus === 'todas'
                ? 'border-primary/60 bg-primary/10 shadow-sm'
                : 'border-border bg-card/60 hover:bg-accent/40'
            }`}
          >
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span>Total Geral</span>
              <CheckSquare className="h-3.5 w-3.5 text-muted-foreground" />
            </div>
            <p className="text-lg font-bold font-mono text-foreground mt-1">
              {tarefas.length}
            </p>
          </button>
        </div>

        {feedback && (
          <div
            className={`mx-6 mt-4 flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs shadow-sm ${
              feedback.tipo === 'erro'
                ? 'border-rose-500/30 bg-rose-500/10 text-rose-400'
                : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
            }`}
          >
            {feedback.tipo === 'erro' ? (
              <AlertCircle className="h-4 w-4 shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            )}
            <span className="font-medium">{feedback.texto}</span>
          </div>
        )}

        {/* Tabela Unificada de Tarefas com rolagem lateral fixa */}
        <div className="flex-1 overflow-auto p-6">
          <div className="min-w-full w-max rounded-lg border border-border bg-card/60 shadow-sm">
            <table className="w-full min-w-[1080px] text-left text-xs">
              <thead className="border-b border-border bg-muted/30 text-muted-foreground select-none whitespace-nowrap">
                <tr>
                  <th className="py-2.5 px-3 w-10 text-center">Feito</th>
                  <th className="py-2.5 px-4 font-medium">Tarefa & Status</th>
                  <th className="py-2.5 px-4 font-medium">Negociação / Contato Atribuído</th>
                  <th className="py-2.5 px-4 font-medium">Vencimento</th>
                  <th className="py-2.5 px-4 font-medium">Responsável</th>
                  <th className="py-2.5 px-4 text-right font-medium">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {tarefasFiltradas.length > 0 ? (
                  tarefasFiltradas.map((tarefa) => {
                    const st = classificarStatusTarefa(tarefa);
                    const isConcluida = st === 'concluida';
                    const processandoAtual = processandoId === tarefa.id;
                    const whatsappLimpo = (tarefa.contato_whatsapp || '').replace(/\D/g, '');

                    return (
                      <tr
                        key={tarefa.id}
                        className="hover:bg-accent/40 transition-colors group"
                      >
                        <td className="py-2.5 px-3 text-center whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleAlternarConclusao(tarefa)}
                            disabled={processandoAtual}
                            title={isConcluida ? 'Reabrir tarefa' : 'Concluir tarefa'}
                            className={`inline-flex h-5 w-5 items-center justify-center rounded-md border transition-colors ${
                              isConcluida
                                ? 'border-emerald-500 bg-emerald-500 text-white'
                                : 'border-input bg-background hover:border-emerald-500 text-transparent hover:text-emerald-500'
                            }`}
                          >
                            {processandoAtual ? (
                              <Loader2 className="h-3 w-3 animate-spin text-current" />
                            ) : (
                              <Check className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </td>

                        <td className="py-2.5 px-4">
                          <div className="flex flex-col gap-1 max-w-[420px]">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span
                                className={`font-semibold text-foreground ${
                                  isConcluida ? 'line-through opacity-60' : ''
                                }`}
                              >
                                {tarefa.titulo}
                              </span>
                              {st === 'atrasada' && (
                                <Badge variant="destructive" className="text-[10px] px-1.5 py-0">
                                  Atrasada
                                </Badge>
                              )}
                              {st === 'hoje' && (
                                <Badge className="bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 text-[10px] px-1.5 py-0">
                                  Hoje
                                </Badge>
                              )}
                              {st === 'futura' && (
                                <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                                  Agendada
                                </Badge>
                              )}
                              {st === 'concluida' && (
                                <Badge variant="success" className="text-[10px] px-1.5 py-0">
                                  Concluída
                                </Badge>
                              )}
                            </div>
                            {tarefa.descricao && (
                              <p className="text-[11px] text-muted-foreground line-clamp-2">
                                {tarefa.descricao}
                              </p>
                            )}
                          </div>
                        </td>

                        <td className="py-2.5 px-4">
                          {tarefa.negocio_id ? (
                            <div className="flex flex-col gap-0.5 max-w-[320px]">
                              <Link
                                href={`/?negocioId=${tarefa.negocio_id}`}
                                className="inline-flex items-center gap-1.5 font-medium text-foreground hover:text-emerald-500 transition-colors"
                              >
                                <Briefcase className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                                {tarefa.negocio_codigo && (
                                  <span className="font-mono text-[10px] bg-muted px-1.5 py-0.5 rounded shrink-0">
                                    {tarefa.negocio_codigo}
                                  </span>
                                )}
                                <span className="truncate">
                                  {tarefa.negocio_titulo || 'Negociação no Pipeline'}
                                </span>
                                <ExternalLink className="h-3 w-3 shrink-0 opacity-60" />
                              </Link>
                              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground pl-5 truncate">
                                <Building2 className="h-3 w-3 shrink-0" />
                                <span className="truncate">
                                  {tarefa.empresa_nome || tarefa.contato_nome || 'Empresa Geral'}
                                </span>
                              </div>
                            </div>
                          ) : (
                            <div className="flex flex-col gap-1 max-w-[320px]">
                              <div className="flex items-center gap-1.5 font-medium text-foreground">
                                <Users className="h-3.5 w-3.5 text-sky-500 shrink-0" />
                                <span className="truncate">
                                  {tarefa.contato_nome || 'Contato Cadastrado'}
                                </span>
                                <Badge variant="outline" className="text-[10px] px-1.5 py-0 shrink-0">
                                  Contato
                                </Badge>
                              </div>
                              <div className="flex items-center gap-2 text-[11px] text-muted-foreground pl-5">
                                {tarefa.empresa_nome && (
                                  <span className="truncate">{tarefa.empresa_nome}</span>
                                )}
                                {tarefa.contato_whatsapp && (
                                  <a
                                    href={`https://wa.me/${whatsappLimpo}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 text-emerald-500 hover:underline shrink-0"
                                  >
                                    <MessageCircle className="h-3 w-3" />
                                    <span>{formatarTelefoneWhatsApp(tarefa.contato_whatsapp)}</span>
                                  </a>
                                )}
                              </div>
                            </div>
                          )}
                        </td>

                        <td className="py-2.5 px-4 whitespace-nowrap font-mono text-[11px] text-muted-foreground">
                          {tarefa.data_vencimento
                            ? formatarDataHora(tarefa.data_vencimento)
                            : formatarDataHora(tarefa.criado_em)}
                        </td>

                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            {tarefa.criado_por_avatar && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={tarefa.criado_por_avatar}
                                alt={tarefa.criado_por_nome}
                                className="h-5 w-5 rounded-full object-cover border border-border shrink-0"
                              />
                            )}
                            <span className="text-foreground text-[11px] whitespace-nowrap">
                              {tarefa.criado_por_nome}
                            </span>
                          </div>
                        </td>

                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleAlternarConclusao(tarefa)}
                              disabled={processandoAtual}
                              title={isConcluida ? 'Reabrir tarefa' : 'Concluir tarefa'}
                              className="rounded p-1.5 text-muted-foreground hover:bg-emerald-500/10 hover:text-emerald-500 transition-colors disabled:opacity-50"
                            >
                              {isConcluida ? (
                                <RotateCcw className="h-3.5 w-3.5" />
                              ) : (
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => abrirEditarTarefa(tarefa)}
                              disabled={processandoAtual}
                              title="Editar tarefa"
                              className="rounded p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground transition-colors disabled:opacity-50"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleExcluirTarefa(tarefa)}
                              disabled={processandoAtual}
                              title="Excluir tarefa"
                              className="rounded p-1.5 text-muted-foreground hover:bg-rose-500/10 hover:text-rose-500 transition-colors disabled:opacity-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                ) : carregando ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-12 text-center text-xs text-muted-foreground"
                    >
                      <Loader2 className="h-6 w-6 mx-auto animate-spin text-emerald-500 mb-2" />
                      <p className="font-medium text-foreground">
                        Carregando tarefas do CRM...
                      </p>
                    </td>
                  </tr>
                ) : (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-12 text-center text-xs text-muted-foreground"
                    >
                      <CheckSquare className="h-8 w-8 mx-auto text-muted-foreground/40 mb-2" />
                      <p className="font-medium text-foreground">
                        Nenhuma tarefa encontrada com os filtros atuais.
                      </p>
                      <div className="mt-2 flex items-center justify-center gap-3">
                        {(busca ||
                          filtroStatus !== 'todas' ||
                          filtroVinculo !== 'todos' ||
                          filtroResponsavel !== 'todos') && (
                          <button
                            type="button"
                            onClick={() => {
                              setBusca('');
                              setFiltroStatus('todas');
                              setFiltroVinculo('todos');
                              setFiltroResponsavel('todos');
                            }}
                            className="text-xs text-sky-400 underline hover:text-sky-300"
                          >
                            Ver todas as tarefas
                          </button>
                        )}
                        <Button
                          size="sm"
                          onClick={abrirNovaTarefa}
                          className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs h-8 gap-1.5"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Nova Tarefa</span>
                        </Button>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <ModalTarefa
          open={modalAberta}
          onOpenChange={(aberto) => {
            setModalAberta(aberto);
            if (!aberto) setTarefaEditando(null);
          }}
          onTarefaSalva={handleTarefaSalva}
          tarefaEditando={tarefaEditando}
        />
      </div>
    </div>
  );
}
