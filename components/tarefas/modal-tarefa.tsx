'use client';

import * as React from 'react';
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { CheckSquare, Briefcase, Users, Search, Loader2 } from 'lucide-react';
import {
  OPCOES_TAREFAS_PIPELINE,
  type TarefaCentral,
  type NegocioResumoTarefa,
  type Contato,
  type Membro,
} from '@/lib/mock-data';
import {
  buscarNegociosResumoParaTarefas,
  buscarContatosDoBanco,
  buscarMembrosDoBanco,
  criarTarefaCentralNoBanco,
  atualizarTarefaCentralNoBanco,
} from '@/lib/supabase/service';
import { createClient } from '@/lib/supabase/client';

interface ModalTarefaProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onTarefaSalva: (tarefa: TarefaCentral, edicao: boolean) => void;
  tarefaEditando?: TarefaCentral | null;
}

function formatarIsoParaInputLocal(iso?: string): string {
  if (!iso) return '';
  const data = new Date(iso);
  if (isNaN(data.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${data.getFullYear()}-${pad(data.getMonth() + 1)}-${pad(data.getDate())}T${pad(
    data.getHours()
  )}:${pad(data.getMinutes())}`;
}

function sugerirVencimentoPadrao(): string {
  const amanha = new Date();
  amanha.setDate(amanha.getDate() + 1);
  amanha.setHours(9, 0, 0, 0);
  return formatarIsoParaInputLocal(amanha.toISOString());
}

export function ModalTarefa({
  open,
  onOpenChange,
  onTarefaSalva,
  tarefaEditando,
}: ModalTarefaProps) {
  const [titulo, setTitulo] = React.useState<string>(OPCOES_TAREFAS_PIPELINE[0]);
  const [dataVencimento, setDataVencimento] = React.useState('');
  const [descricao, setDescricao] = React.useState('');
  const [tipoVinculo, setTipoVinculo] = React.useState<'negocio' | 'contato'>('negocio');
  const [buscaVinculo, setBuscaVinculo] = React.useState('');
  const [negocioId, setNegocioId] = React.useState('');
  const [contatoId, setContatoId] = React.useState('');
  const [responsavelId, setResponsavelId] = React.useState('');

  const [negocios, setNegocios] = React.useState<NegocioResumoTarefa[]>([]);
  const [contatos, setContatos] = React.useState<Contato[]>([]);
  const [membros, setMembros] = React.useState<Membro[]>([]);
  const [carregandoOpcoes, setCarregandoOpcoes] = React.useState(false);
  const [salvando, setSalvando] = React.useState(false);
  const [erro, setErro] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    let ativo = true;
    setErro(null);
    setBuscaVinculo('');
    setCarregandoOpcoes(true);

    if (tarefaEditando) {
      setTitulo(tarefaEditando.titulo || OPCOES_TAREFAS_PIPELINE[0]);
      setDataVencimento(formatarIsoParaInputLocal(tarefaEditando.data_vencimento));
      setDescricao(tarefaEditando.descricao || '');
      setTipoVinculo(tarefaEditando.negocio_id ? 'negocio' : 'contato');
      setNegocioId(tarefaEditando.negocio_id || '');
      setContatoId(tarefaEditando.contato_id || '');
      setResponsavelId(tarefaEditando.criado_por_id || '');
    } else {
      setTitulo(OPCOES_TAREFAS_PIPELINE[0]);
      setDataVencimento(sugerirVencimentoPadrao());
      setDescricao('');
      setTipoVinculo('negocio');
      setNegocioId('');
      setContatoId('');
      setResponsavelId('');
    }

    const supabase = createClient();
    Promise.all([
      buscarNegociosResumoParaTarefas(),
      buscarContatosDoBanco(),
      buscarMembrosDoBanco(),
      supabase.auth.getUser().catch(() => ({ data: { user: null } })),
    ])
      .then(([listaNegocios, listaContatos, listaMembros, authRes]) => {
        if (!ativo) return;
        const userId = authRes?.data?.user?.id || '';

        if (Array.isArray(listaNegocios)) {
          setNegocios(listaNegocios);
          if (!tarefaEditando && listaNegocios.length > 0) {
            setNegocioId((prev) => prev || listaNegocios[0].id);
          }
        }
        if (Array.isArray(listaContatos)) {
          setContatos(listaContatos);
          if (!tarefaEditando && listaContatos.length > 0) {
            setContatoId((prev) => prev || listaContatos[0].id);
          }
        }
        if (Array.isArray(listaMembros)) {
          setMembros(listaMembros);
          if (!tarefaEditando) {
            setResponsavelId((prev) => {
              if (prev && listaMembros.some((m) => m.id === prev)) return prev;
              if (userId && listaMembros.some((m) => m.id === userId)) return userId;
              return listaMembros[0]?.id || '';
            });
          }
        }
      })
      .finally(() => {
        if (ativo) setCarregandoOpcoes(false);
      });

    return () => {
      ativo = false;
    };
  }, [open, tarefaEditando]);

  const opcoesTituloDisponiveis = React.useMemo(() => {
    const base = [...OPCOES_TAREFAS_PIPELINE] as string[];
    if (tarefaEditando?.titulo && !base.includes(tarefaEditando.titulo)) {
      return [tarefaEditando.titulo, ...base];
    }
    return base;
  }, [tarefaEditando]);

  const termoBusca = buscaVinculo.toLowerCase().trim();

  const negociosFiltrados = React.useMemo(() => {
    if (!termoBusca) return negocios;
    return negocios.filter(
      (n) =>
        (n.titulo || '').toLowerCase().includes(termoBusca) ||
        (n.codigo || '').toLowerCase().includes(termoBusca) ||
        (n.empresa_nome || '').toLowerCase().includes(termoBusca) ||
        (n.contato_nome || '').toLowerCase().includes(termoBusca)
    );
  }, [negocios, termoBusca]);

  const contatosFiltrados = React.useMemo(() => {
    if (!termoBusca) return contatos;
    return contatos.filter(
      (c) =>
        (c.nome || '').toLowerCase().includes(termoBusca) ||
        (c.email || '').toLowerCase().includes(termoBusca) ||
        (c.empresa_nome || '').toLowerCase().includes(termoBusca)
    );
  }, [contatos, termoBusca]);

  React.useEffect(() => {
    if (tarefaEditando) return;
    if (tipoVinculo === 'negocio' && negociosFiltrados.length > 0) {
      if (!negociosFiltrados.some((n) => n.id === negocioId)) {
        setNegocioId(negociosFiltrados[0].id);
      }
    }
    if (tipoVinculo === 'contato' && contatosFiltrados.length > 0) {
      if (!contatosFiltrados.some((c) => c.id === contatoId)) {
        setContatoId(contatosFiltrados[0].id);
      }
    }
  }, [
    tipoVinculo,
    negociosFiltrados,
    contatosFiltrados,
    negocioId,
    contatoId,
    tarefaEditando,
  ]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!titulo.trim() || salvando) return;

    setErro(null);
    const vencimentoIso = dataVencimento
      ? new Date(dataVencimento).toISOString()
      : undefined;

    if (tarefaEditando) {
      setSalvando(true);
      try {
        const atualizada = await atualizarTarefaCentralNoBanco(tarefaEditando.id, {
          titulo,
          descricao: descricao.trim(),
          data_vencimento: vencimentoIso || '',
          responsavel_id: responsavelId || undefined,
          contato_id: tarefaEditando.contato_id,
          origem: tarefaEditando.origem,
        });
        onTarefaSalva(atualizada, true);
        onOpenChange(false);
      } catch (err) {
        setErro(
          err instanceof Error ? err.message : 'Não foi possível atualizar a tarefa.'
        );
      } finally {
        setSalvando(false);
      }
      return;
    }

    if (tipoVinculo === 'negocio' && !negocioId) {
      setErro('Selecione uma negociação para atribuir esta tarefa.');
      return;
    }
    if (tipoVinculo === 'contato' && !contatoId) {
      setErro('Selecione um contato cadastrado para atribuir esta tarefa.');
      return;
    }

    setSalvando(true);
    try {
      const criada = await criarTarefaCentralNoBanco({
        titulo,
        descricao: descricao.trim() || undefined,
        data_vencimento: vencimentoIso,
        negocio_id: tipoVinculo === 'negocio' ? negocioId : undefined,
        contato_id: tipoVinculo === 'contato' ? contatoId : undefined,
        responsavel_id: responsavelId || undefined,
      });
      onTarefaSalva(criada, false);
      onOpenChange(false);
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não foi possível criar a tarefa.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-500">
              <CheckSquare className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle>
                {tarefaEditando ? 'Editar Tarefa' : 'Nova Tarefa Comercial'}
              </DialogTitle>
              <DialogDescription>
                {tarefaEditando
                  ? 'Atualize o tipo de tarefa, prazo, responsável ou observações.'
                  : 'Escolha a tarefa e atribua a uma negociação do Pipeline ou a um contato cadastrado.'}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-3.5 py-1">
          <div>
            <label className="text-xs font-medium text-foreground mb-1 block">
              Tarefa a realizar *
            </label>
            <select
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              required
              className="flex h-9 w-full rounded-md border border-input bg-background/50 px-2.5 py-1 text-xs text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              {opcoesTituloDisponiveis.map((opcao) => (
                <option key={opcao} value={opcao} className="bg-card text-foreground">
                  {opcao}
                </option>
              ))}
            </select>
          </div>

          {!tarefaEditando ? (
            <div className="rounded-xl border border-border bg-muted/20 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-foreground">
                  Atribuir tarefa a *
                </label>
                <div className="inline-flex rounded-lg border border-border bg-card p-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setTipoVinculo('negocio');
                      setBuscaVinculo('');
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      tipoVinculo === 'negocio'
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <Briefcase className="h-3 w-3" />
                    <span>Negociação</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTipoVinculo('contato');
                      setBuscaVinculo('');
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      tipoVinculo === 'contato'
                        ? 'bg-sky-600 text-white shadow-sm'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <Users className="h-3 w-3" />
                    <span>Contato Cadastrado</span>
                  </button>
                </div>
              </div>

              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  value={buscaVinculo}
                  onChange={(e) => setBuscaVinculo(e.target.value)}
                  placeholder={
                    tipoVinculo === 'negocio'
                      ? 'Pesquisar negociação por título, código ou empresa...'
                      : 'Pesquisar contato por nome, e-mail ou empresa...'
                  }
                  className="pl-8 h-8 text-xs"
                />
              </div>

              {tipoVinculo === 'negocio' ? (
                <select
                  value={negocioId}
                  onChange={(e) => setNegocioId(e.target.value)}
                  disabled={carregandoOpcoes}
                  className="flex h-9 w-full rounded-md border border-input bg-card px-2.5 py-1 text-xs text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  {negociosFiltrados.length === 0 ? (
                    <option value="">
                      {carregandoOpcoes
                        ? 'Carregando negociações...'
                        : 'Nenhuma negociação encontrada'}
                    </option>
                  ) : (
                    negociosFiltrados.map((n) => (
                      <option key={n.id} value={n.id} className="bg-card text-foreground">
                        {n.codigo ? `[${n.codigo}] ` : ''}
                        {n.titulo}
                        {n.empresa_nome ? ` — ${n.empresa_nome}` : ''}
                      </option>
                    ))
                  )}
                </select>
              ) : (
                <select
                  value={contatoId}
                  onChange={(e) => setContatoId(e.target.value)}
                  disabled={carregandoOpcoes}
                  className="flex h-9 w-full rounded-md border border-input bg-card px-2.5 py-1 text-xs text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  {contatosFiltrados.length === 0 ? (
                    <option value="">
                      {carregandoOpcoes
                        ? 'Carregando contatos...'
                        : 'Nenhum contato encontrado'}
                    </option>
                  ) : (
                    contatosFiltrados.map((c) => (
                      <option key={c.id} value={c.id} className="bg-card text-foreground">
                        {c.nome}
                        {c.empresa_nome ? ` — ${c.empresa_nome}` : ''}
                        {c.email ? ` (${c.email})` : ''}
                      </option>
                    ))
                  )}
                </select>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-border bg-muted/20 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-muted-foreground font-medium">Vínculo atual:</span>
              <div className="flex items-center gap-2">
                {tarefaEditando.negocio_id ? (
                  <Badge variant="secondary" className="gap-1">
                    <Briefcase className="h-3 w-3 text-emerald-500" />
                    <span>
                      {tarefaEditando.negocio_codigo ? `${tarefaEditando.negocio_codigo} • ` : ''}
                      {tarefaEditando.negocio_titulo || 'Negociação'}
                    </span>
                  </Badge>
                ) : (
                  <Badge variant="secondary" className="gap-1">
                    <Users className="h-3 w-3 text-sky-500" />
                    <span>{tarefaEditando.contato_nome || 'Contato'}</span>
                  </Badge>
                )}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-foreground mb-1 block">
                Data e Hora de Vencimento
              </label>
              <Input
                type="datetime-local"
                value={dataVencimento}
                onChange={(e) => setDataVencimento(e.target.value)}
                className="h-9 text-xs"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-foreground mb-1 block">
                Responsável
              </label>
              <select
                value={responsavelId}
                onChange={(e) => setResponsavelId(e.target.value)}
                disabled={carregandoOpcoes}
                className="flex h-9 w-full rounded-md border border-input bg-background/50 px-2.5 py-1 text-xs text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                {membros.length === 0 ? (
                  <option value="">Equipe Comercial</option>
                ) : (
                  membros.map((m) => (
                    <option key={m.id} value={m.id} className="bg-card text-foreground">
                      {m.nome_completo} ({m.cargo})
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-foreground mb-1 block">
              Observações / Detalhes (opcional)
            </label>
            <textarea
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              rows={3}
              placeholder="Informações extras para lembrar na execução desta tarefa..."
              className="w-full rounded-md border border-input bg-background/50 p-2.5 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
          </div>

          {erro && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
              {erro}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={salvando}
          >
            Cancelar
          </Button>
          <Button type="submit" disabled={salvando} className="gap-1.5">
            {salvando && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>{tarefaEditando ? 'Salvar Alterações' : 'Criar Tarefa'}</span>
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
