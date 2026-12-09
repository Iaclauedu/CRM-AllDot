'use client';

import * as React from 'react';
import {
  FileSpreadsheet,
  Eye,
  CopyPlus,
  FileDown,
  X,
  Loader2,
  Calendar,
  User,
  Lock,
} from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ModalPropostaBrinday } from '@/components/negocio/modal-proposta-brinday';
import {
  OPCOES_STATUS_PROPOSTA,
  type PropostaComercial,
  type StatusProposta,
} from '@/lib/mock-data';
import {
  buscarPropostasDoBanco,
  atualizarStatusPropostaNoBanco,
  exportarPropostaWordDoSnapshot,
} from '@/lib/supabase/service';
import { formatarDataHora, formatarMoeda } from '@/lib/utils';

interface ModalHistoricoClienteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tituloContexto: string;
  subtituloContexto?: string;
  empresaId?: string;
  contatoId?: string;
}

export function ModalHistoricoCliente({
  open,
  onOpenChange,
  tituloContexto,
  subtituloContexto = 'Todas as versões emitidas permanecem preservadas para consulta.',
  empresaId,
  contatoId,
}: ModalHistoricoClienteProps) {
  const [propostas, setPropostas] = React.useState<PropostaComercial[]>([]);
  const [carregando, setCarregando] = React.useState(false);
  const [atualizandoStatusId, setAtualizandoStatusId] = React.useState<string | null>(null);
  const [baixandoId, setBaixandoId] = React.useState<string | null>(null);

  const [propostaModal, setPropostaModal] = React.useState<PropostaComercial | null>(null);
  const [modoModal, setModoModal] = React.useState<'visualizar' | 'nova_versao'>(
    'visualizar'
  );
  const [modalPropostaAberta, setModalPropostaAberta] = React.useState(false);

  const carregarPropostas = React.useCallback(async () => {
    if (!open || (!empresaId && !contatoId)) return;
    setCarregando(true);
    try {
      const lista = await buscarPropostasDoBanco({
        empresa_id: empresaId,
        contato_id: contatoId,
      });
      setPropostas(lista);
    } finally {
      setCarregando(false);
    }
  }, [open, empresaId, contatoId]);

  React.useEffect(() => {
    carregarPropostas();
  }, [carregarPropostas]);

  React.useEffect(() => {
    if (!open) return;
    const handler = () => {
      carregarPropostas();
    };
    window.addEventListener('propostas-atualizadas', handler);
    return () => window.removeEventListener('propostas-atualizadas', handler);
  }, [open, carregarPropostas]);

  const handleAlterarStatus = async (
    proposta: PropostaComercial,
    novoStatus: StatusProposta
  ) => {
    setAtualizandoStatusId(proposta.id);
    try {
      const atualizada = await atualizarStatusPropostaNoBanco(
        proposta.id,
        novoStatus,
        proposta.negocio_id
      );
      setPropostas((prev) =>
        prev.map((item) => (item.id === atualizada.id ? atualizada : item))
      );
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Erro ao atualizar status da proposta.');
    } finally {
      setAtualizandoStatusId(null);
    }
  };

  const handleBaixarWord = async (proposta: PropostaComercial) => {
    setBaixandoId(proposta.id);
    try {
      await exportarPropostaWordDoSnapshot(proposta.dados_snapshot, proposta.versao);
    } catch {
      alert('Não foi possível exportar o Word desta proposta.');
    } finally {
      setBaixandoId(null);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/75 backdrop-blur-sm animate-in fade-in-0">
          <div className="relative flex flex-col max-h-[88vh] w-full max-w-3xl rounded-2xl border border-border bg-card text-foreground shadow-2xl overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4 bg-card/80">
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-9 w-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                  <FileSpreadsheet className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-bold truncate">
                      Histórico de Propostas — {tituloContexto}
                    </h2>
                    <Badge variant="secondary" className="font-mono text-[10px]">
                      {propostas.length}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground truncate">
                    {subtituloContexto}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onOpenChange(false)}
                className="p-1.5 rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
                title="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Conteúdo */}
            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {carregando ? (
                <div className="py-12 text-center text-xs text-muted-foreground">
                  <Loader2 className="h-6 w-6 mx-auto animate-spin text-emerald-400 mb-2" />
                  Carregando histórico de propostas...
                </div>
              ) : propostas.length === 0 ? (
                <div className="py-12 text-center text-xs text-muted-foreground space-y-1.5">
                  <FileSpreadsheet className="h-8 w-8 mx-auto text-muted-foreground/40" />
                  <p className="font-medium text-foreground">
                    Nenhuma proposta salva para este cliente ainda.
                  </p>
                  <p>
                    Abra uma oportunidade vinculada no Pipeline e clique em &quot;Salvar
                    Proposta&quot; para iniciar o histórico.
                  </p>
                </div>
              ) : (
                propostas.map((prop) => {
                  const freteTexto =
                    prop.frete_valor > 0
                      ? `${formatarMoeda(prop.frete_valor)} (${prop.frete_tipo})`
                      : prop.frete_tipo;

                  return (
                    <div
                      key={prop.id}
                      className="rounded-xl border border-border bg-background/50 p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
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
                              Imutável
                            </span>
                          </div>
                          {prop.negocio_titulo && (
                            <p className="text-xs font-medium text-foreground">
                              Oportunidade: {prop.negocio_titulo}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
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
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 rounded-lg border border-border/60 bg-card/50 p-2.5 text-xs">
                        <div>
                          <span className="text-[10px] text-muted-foreground block">Subtotal</span>
                          <strong className="font-mono">{formatarMoeda(prop.subtotal)}</strong>
                        </div>
                        <div>
                          <span className="text-[10px] text-muted-foreground block">Frete</span>
                          <strong className="text-[11px]">{freteTexto}</strong>
                        </div>
                        <div>
                          <span className="text-[10px] text-muted-foreground block">Total Geral</span>
                          <strong className="font-mono text-emerald-400">
                            {formatarMoeda(prop.total_geral)}
                          </strong>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-muted-foreground">
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="inline-flex items-center gap-1">
                            <User className="h-3 w-3" />
                            {prop.responsavel_nome}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3 w-3" />
                            {formatarDataHora(prop.criado_em)}
                          </span>
                          <span>
                            {prop.dados_snapshot?.produtos?.length || 0} item(ns)
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setPropostaModal(prop);
                              setModoModal('visualizar');
                              setModalPropostaAberta(true);
                            }}
                            className="h-7 text-[11px] gap-1"
                          >
                            <Eye className="h-3 w-3" />
                            Visualizar
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setPropostaModal(prop);
                              setModoModal('nova_versao');
                              setModalPropostaAberta(true);
                            }}
                            className="h-7 text-[11px] gap-1"
                          >
                            <CopyPlus className="h-3 w-3" />
                            Nova Versão
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={baixandoId === prop.id}
                            onClick={() => handleBaixarWord(prop)}
                            className="h-7 text-[11px] gap-1"
                          >
                            {baixandoId === prop.id ? (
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
                })
              )}
            </div>
          </div>
        </div>
      </Dialog>

      <ModalPropostaBrinday
        open={modalPropostaAberta}
        onOpenChange={setModalPropostaAberta}
        propostaInicial={propostaModal}
        modoInicial={modoModal}
        onPropostaSalva={() => {
          carregarPropostas();
        }}
      />
    </>
  );
}
