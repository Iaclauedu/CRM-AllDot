'use client';

import * as React from 'react';
import {
  Users,
  Plus,
  Search,
  MessageCircle,
  Copy,
  Check,
  Building2,
  Pencil,
  Trash2,
  Loader2,
  CheckCircle2,
  AlertCircle,
  FileSpreadsheet,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Sidebar } from '@/components/layout/sidebar';
import { Topbar } from '@/components/layout/topbar';
import { CommandPalette } from '@/components/layout/command-palette';
import { ModalCriarContato } from '@/components/contatos/modal-criar-contato';
import { ModalHistoricoCliente } from '@/components/propostas/modal-historico-cliente';
import {
  type Contato,
  type Membro,
} from '@/lib/mock-data';
import {
  buscarContatosDoBanco,
  criarContatoNoBanco,
  atualizarContatoNoBanco,
  excluirContatoNoBanco,
  buscarMembrosDoBanco,
} from '@/lib/supabase/service';
import { formatarData, formatarTelefoneWhatsApp } from '@/lib/utils';

export default function PaginaContatos() {
  const [contatos, setContatos] = React.useState<Contato[]>([]);
  const [membros, setMembros] = React.useState<Membro[]>([]);
  const [carregandoContatos, setCarregandoContatos] = React.useState(true);
  const [busca, setBusca] = React.useState('');
  const [modalAberta, setModalAberta] = React.useState(false);
  const [contatoEditando, setContatoEditando] = React.useState<Contato | null>(null);
  const [contatoPropostas, setContatoPropostas] = React.useState<Contato | null>(null);
  const [excluindoId, setExcluindoId] = React.useState<string | null>(null);
  const [copiadoId, setCopiadoId] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<{
    tipo: 'sucesso' | 'erro';
    texto: string;
  } | null>(null);

  const exibirFeedback = (texto: string, tipo: 'sucesso' | 'erro' = 'sucesso') => {
    setFeedback({ tipo, texto });
    setTimeout(() => setFeedback(null), 5000);
  };

  // Carrega contatos e membros reais do Supabase via API autenticada
  React.useEffect(() => {
    let ativo = true;
    Promise.all([buscarContatosDoBanco(), buscarMembrosDoBanco()])
      .then(([listaContatos, listaMembros]) => {
        if (!ativo) return;
        if (Array.isArray(listaContatos)) setContatos(listaContatos);
        if (Array.isArray(listaMembros)) setMembros(listaMembros);
      })
      .finally(() => {
        if (ativo) setCarregandoContatos(false);
      });
    return () => {
      ativo = false;
    };
  }, []);

  const termoBusca = busca.toLowerCase().trim();
  const contatosFiltrados = contatos.filter(
    (c) =>
      !termoBusca ||
      (c.nome || '').toLowerCase().includes(termoBusca) ||
      (c.email || '').toLowerCase().includes(termoBusca) ||
      (c.cargo || '').toLowerCase().includes(termoBusca) ||
      (c.empresa_nome || '').toLowerCase().includes(termoBusca) ||
      (c.telefone_whatsapp || '').toLowerCase().includes(termoBusca)
  );

  const copiarEmail = (email: string, id: string) => {
    navigator.clipboard.writeText(email);
    setCopiadoId(id);
    setTimeout(() => setCopiadoId(null), 2000);
  };

  const abrirModalNovoContato = () => {
    setContatoEditando(null);
    setModalAberta(true);
  };

  const abrirModalEditarContato = (contato: Contato) => {
    setContatoEditando(contato);
    setModalAberta(true);
  };

  const handleSalvarContato = async (dados: Partial<Contato>) => {
    if (contatoEditando) {
      const contatoAtualizado = await atualizarContatoNoBanco(contatoEditando.id, dados);
      setContatos((prev) =>
        prev.map((c) => (c.id === contatoAtualizado.id ? contatoAtualizado : c))
      );
      setContatoEditando(null);
      exibirFeedback(`Contato "${contatoAtualizado.nome}" atualizado com sucesso!`);
      return;
    }

    const contatoCriado = await criarContatoNoBanco(dados);
    setContatos((prev) => [contatoCriado, ...prev]);
    exibirFeedback(`Contato "${contatoCriado.nome}" cadastrado com sucesso!`);
  };

  const handleExcluirContato = async (contato: Contato) => {
    if (!confirm(`Tem certeza que deseja excluir o contato "${contato.nome}"?`)) return;

    setExcluindoId(contato.id);
    try {
      const res = await excluirContatoNoBanco(contato.id);
      if (!res.sucesso) {
        exibirFeedback(
          res.erro || `Não foi possível excluir o contato "${contato.nome}".`,
          'erro'
        );
        return;
      }
      setContatos((prev) => prev.filter((c) => c.id !== contato.id));
      exibirFeedback(`Contato "${contato.nome}" removido com sucesso.`);
    } finally {
      setExcluindoId(null);
    }
  };

  return (
    <div className="flex h-screen w-full overflow-hidden bg-background">
      <Sidebar />
      <div className="flex flex-1 min-w-0 flex-col overflow-hidden">
        <Topbar onAbrirNovoNegocio={() => { }} />
        <CommandPalette />

        {/* Header do Módulo */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card/40 px-6 py-4">
          <div>
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-sky-400" />
              <h1 className="text-base font-semibold text-foreground tracking-tight">
                Contatos & Pessoas Chave
              </h1>
              <Badge variant="secondary" className="font-mono">
                {contatos.length}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Decisores, influenciadores e pontos de contato nas empresas clientes.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-64">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Filtrar por nome, e-mail, cargo..."
                className="pl-8"
              />
            </div>
            <Button
              id="btn-novo-contato"
              onClick={abrirModalNovoContato}
              size="sm"
              className="gap-1.5"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Novo Contato</span>
            </Button>
          </div>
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

        {/* Tabela de Contatos */}
        <div className="flex-1 overflow-auto p-6">
          <div className="min-w-full w-max rounded-lg border border-border bg-card/60 shadow-sm">
            <table className="w-full min-w-[1080px] text-left text-xs">
              <thead className="border-b border-border bg-muted/30 text-muted-foreground select-none whitespace-nowrap">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Nome do Contato</th>
                  <th className="py-2.5 px-4 font-medium">Empresa Vinculada</th>
                  <th className="py-2.5 px-4 font-medium">Cargo</th>
                  <th className="py-2.5 px-4 font-medium">E-mail</th>
                  <th className="py-2.5 px-4 font-medium">WhatsApp / Telefone</th>
                  <th className="py-2.5 px-4 font-medium">Responsável</th>
                  <th className="py-2.5 px-4 font-medium">Adicionado em</th>
                  <th className="py-2.5 px-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {contatosFiltrados.length > 0 ? (
                  contatosFiltrados.map((contato) => {
                    const responsavel = membros.find(
                      (m) => m.id === contato.responsavel_id
                    );
                    const nomeResponsavel =
                      responsavel?.nome_completo || contato.responsavel_nome || '';
                    const avatarResponsavel =
                      responsavel?.avatar_url ||
                      contato.responsavel_avatar ||
                      (nomeResponsavel
                        ? `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(
                            nomeResponsavel
                          )}&backgroundColor=0284c7,0ea5e9,10b981,6366f1`
                        : '');
                    const whatsappNumeroLimpo = (contato.telefone_whatsapp || '').replace(/\D/g, '');
                    const inicialContato = (contato.nome || '?').trim().charAt(0).toUpperCase();
                    const excluindoAtual = excluindoId === contato.id;

                    return (
                      <tr
                        key={contato.id}
                        className="hover:bg-accent/40 transition-colors group"
                      >
                        <td className="py-2.5 px-4 font-medium text-foreground whitespace-nowrap">
                          <div className="flex items-center gap-2.5">
                            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-zinc-800 text-[11px] font-semibold text-zinc-300 border border-zinc-700 shrink-0">
                              {inicialContato}
                            </div>
                            <span className="font-medium text-foreground">
                              {contato.nome}
                            </span>
                          </div>
                        </td>

                        <td className="py-2.5 px-4 text-foreground/90">
                          <div
                            className="flex items-center gap-1.5 max-w-[260px]"
                            title={contato.empresa_nome || ''}
                          >
                            <Building2 className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                            <span className="truncate">{contato.empresa_nome || '-'}</span>
                          </div>
                        </td>

                        <td className="py-2.5 px-4 text-muted-foreground whitespace-nowrap">
                          {contato.cargo || '-'}
                        </td>

                        <td className="py-2.5 px-4 whitespace-nowrap">
                          {contato.email ? (
                            <div className="flex items-center gap-1.5">
                              <a
                                href={`mailto:${contato.email}`}
                                className="text-foreground hover:text-sky-400 transition-colors"
                              >
                                {contato.email}
                              </a>
                              <button
                                onClick={() => copiarEmail(contato.email, contato.id)}
                                className="p-1 text-muted-foreground hover:text-foreground rounded transition-colors shrink-0"
                                title="Copiar e-mail"
                              >
                                {copiadoId === contato.id ? (
                                  <Check className="h-3 w-3 text-emerald-400" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                              </button>
                            </div>
                          ) : (
                            <span className="text-muted-foreground">-</span>
                          )}
                        </td>

                        <td className="py-2.5 px-4 whitespace-nowrap">
                          {contato.telefone_whatsapp ? (
                            <a
                              href={`https://wa.me/${whatsappNumeroLimpo}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-emerald-900/60 bg-emerald-950/30 px-2 py-0.5 text-[11px] font-medium text-emerald-400 hover:bg-emerald-950/60 transition-colors shadow-sm"
                              title="Abrir WhatsApp Web"
                            >
                              <MessageCircle className="h-3 w-3 shrink-0" />
                              <span>{formatarTelefoneWhatsApp(contato.telefone_whatsapp)}</span>
                            </a>
                          ) : (
                            <span className="text-muted-foreground">-</span>
                          )}
                        </td>

                        <td className="py-2.5 px-4 whitespace-nowrap">
                          {nomeResponsavel ? (
                            <div className="flex items-center gap-2">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={avatarResponsavel}
                                alt={nomeResponsavel}
                                className="h-5 w-5 rounded-full object-cover border border-border shrink-0"
                              />
                              <span className="text-foreground text-[11px] whitespace-nowrap">
                                {nomeResponsavel}
                              </span>
                            </div>
                          ) : (
                            <span className="text-muted-foreground">-</span>
                          )}
                        </td>

                        <td className="py-2.5 px-4 text-muted-foreground text-[11px] whitespace-nowrap">
                          {formatarData(contato.criado_em)}
                        </td>

                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setContatoPropostas(contato)}
                              disabled={excluindoAtual}
                              className="rounded p-1.5 text-muted-foreground hover:bg-emerald-500/10 hover:text-emerald-400 transition-colors disabled:opacity-50"
                              title="Histórico de propostas"
                            >
                              <FileSpreadsheet className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => abrirModalEditarContato(contato)}
                              disabled={excluindoAtual}
                              className="rounded p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground transition-colors disabled:opacity-50"
                              title="Editar contato"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleExcluirContato(contato)}
                              disabled={excluindoAtual}
                              className="rounded p-1.5 text-muted-foreground hover:bg-rose-500/10 hover:text-rose-400 transition-colors disabled:opacity-50"
                              title="Excluir contato"
                            >
                              {excluindoAtual ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-rose-400" />
                              ) : (
                                <Trash2 className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                ) : carregandoContatos ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="py-12 text-center text-xs text-muted-foreground"
                    >
                      <Loader2 className="h-6 w-6 mx-auto animate-spin text-sky-400 mb-2" />
                      <p className="font-medium text-foreground">
                        Carregando contatos & pessoas chave...
                      </p>
                    </td>
                  </tr>
                ) : (
                  <tr>
                    <td
                      colSpan={8}
                      className="py-12 text-center text-xs text-muted-foreground"
                    >
                      <Users className="h-8 w-8 mx-auto text-muted-foreground/40 mb-2" />
                      <p className="font-medium text-foreground">
                        {busca
                          ? 'Nenhum contato encontrado com os termos pesquisados.'
                          : 'Nenhum contato cadastrado ainda.'}
                      </p>
                      {busca ? (
                        <button
                          type="button"
                          onClick={() => setBusca('')}
                          className="text-xs text-sky-400 underline hover:text-sky-300 mt-1 inline-block"
                        >
                          Limpar busca
                        </button>
                      ) : (
                        <Button
                          size="sm"
                          onClick={abrirModalNovoContato}
                          className="text-xs h-8 gap-1.5 mt-2"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Cadastrar Novo Contato</span>
                        </Button>
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <ModalCriarContato
          open={modalAberta}
          onOpenChange={(aberto) => {
            setModalAberta(aberto);
            if (!aberto) setContatoEditando(null);
          }}
          onSalvar={handleSalvarContato}
          contatoEditando={contatoEditando}
        />

        <ModalHistoricoCliente
          open={Boolean(contatoPropostas)}
          onOpenChange={(aberto) => {
            if (!aberto) setContatoPropostas(null);
          }}
          tituloContexto={contatoPropostas?.nome || 'Contato'}
          contatoId={contatoPropostas?.id}
        />
      </div>
    </div>
  );
}
