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
import {
  DADOS_EMPRESAS,
  DADOS_CONTATOS,
  DADOS_MEMBROS,
  DADOS_ETAPAS,
  DADOS_PRODUTOS,
  type Negocio,
  type Produto,
  type EtapaFunil,
  type Empresa,
  type Contato,
  type Membro,
} from '@/lib/mock-data';
import {
  buscarEmpresasDoBanco,
  buscarContatosDoBanco,
  buscarProdutosDoBanco,
  buscarMembrosDoBanco,
} from '@/lib/supabase/service';
import { formatarMoeda } from '@/lib/utils';
import { Package, Plus, Trash2, Search } from 'lucide-react';
import { ModalCadastrarProdutoRapido } from '@/components/produtos/modal-cadastrar-produto-rapido';
import { ModalCatalogoProdutosResumido } from '@/components/produtos/modal-catalogo-produtos-resumido';

interface ModalNovoNegocioProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSalvar: (novoNegocio: Partial<Negocio>) => void;
  etapas?: EtapaFunil[];
  funilId?: string;
}

export function ModalNovoNegocio({
  open,
  onOpenChange,
  onSalvar,
  etapas = DADOS_ETAPAS,
  funilId = 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',
}: ModalNovoNegocioProps) {
  const [empresas, setEmpresas] = React.useState<Empresa[]>(DADOS_EMPRESAS);
  const [contatos, setContatos] = React.useState<Contato[]>(DADOS_CONTATOS);
  const [produtosCatalogo, setProdutosCatalogo] = React.useState<Produto[]>(DADOS_PRODUTOS);
  const [membros, setMembros] = React.useState<Membro[]>(DADOS_MEMBROS);

  const [titulo, setTitulo] = React.useState('');
  const [valorManual, setValorManual] = React.useState('');
  const [empresaId, setEmpresaId] = React.useState(DADOS_EMPRESAS[0]?.id || '');
  const [contatoId, setContatoId] = React.useState(DADOS_CONTATOS[0]?.id || '');
  const [etapaId, setEtapaId] = React.useState(etapas[0]?.id || DADOS_ETAPAS[0]?.id || '');
  const [responsavelId, setResponsavelId] = React.useState(DADOS_MEMBROS[0]?.id || '');
  const [dataFechamento, setDataFechamento] = React.useState('');

  React.useEffect(() => {
    if (etapas && etapas.length > 0) {
      setEtapaId((prev: string) => (etapas.some((e) => e.id === prev) ? prev : etapas[0].id));
    }
  }, [etapas]);

  // Carrega dados reais do Supabase em paralelo ao abrir o modal
  React.useEffect(() => {
    if (!open) return;
    let ativo = true;
    Promise.all([
      buscarEmpresasDoBanco(),
      buscarContatosDoBanco(),
      buscarProdutosDoBanco(),
      buscarMembrosDoBanco(),
    ]).then(([empresasDb, contatosDb, produtosDb, membrosDb]) => {
      if (!ativo) return;
      if (empresasDb && empresasDb.length > 0) {
        setEmpresas(empresasDb);
        setEmpresaId((prev) => (empresasDb.some((e) => e.id === prev) ? prev : empresasDb[0].id));
      }
      if (contatosDb && contatosDb.length > 0) {
        setContatos(contatosDb);
      }
      if (produtosDb) {
        setProdutosCatalogo(produtosDb.filter((p) => p.ativo !== false));
      }
      if (membrosDb && membrosDb.length > 0) {
        setMembros(membrosDb);
        setResponsavelId((prev) => (membrosDb.some((m) => m.id === prev) ? prev : membrosDb[0].id));
      }
    });
    return () => {
      ativo = false;
    };
  }, [open]);

  // Produtos selecionados
  const [produtosSelecionados, setProdutosSelecionados] = React.useState<
    { produto_id: string; nome: string; quantidade: number; valor_unitario: number; subtotal: number }[]
  >([]);

  // Estados para cadastro e consulta de produtos pelo vendedor
  const [modalCadastrarProdutoAberto, setModalCadastrarProdutoAberto] = React.useState(false);
  const [modalVerCatalogoAberto, setModalVerCatalogoAberto] = React.useState(false);
  const [buscaProduto, setBuscaProduto] = React.useState('');

  // Filtrar contatos pela empresa selecionada
  const contatosDaEmpresa = React.useMemo(
    () => contatos.filter((c) => c.empresa_id === empresaId),
    [contatos, empresaId]
  );

  // Calcula total a partir dos produtos ou usa o manual
  const totalProdutos = produtosSelecionados.reduce((acc, p) => acc + p.subtotal, 0);
  const valorFinal = produtosSelecionados.length > 0 ? totalProdutos : parseFloat(valorManual.replace(',', '.')) || 0;

  const handleAdicionarProduto = (prod: Produto) => {
    const jaExiste = produtosSelecionados.find((p) => p.produto_id === prod.id);
    if (jaExiste) {
      setProdutosSelecionados(
        produtosSelecionados.map((p) =>
          p.produto_id === prod.id
            ? { ...p, quantidade: p.quantidade + 1, subtotal: (p.quantidade + 1) * p.valor_unitario }
            : p
        )
      );
    } else {
      setProdutosSelecionados([
        ...produtosSelecionados,
        {
          produto_id: prod.id,
          nome: prod.nome,
          quantidade: 1,
          valor_unitario: prod.valor,
          subtotal: prod.valor,
        },
      ]);
    }
  };

  const handleRemoverProduto = (prodId: string) => {
    setProdutosSelecionados(produtosSelecionados.filter((p) => p.produto_id !== prodId));
  };

  const produtosFiltrados = React.useMemo(() => {
    const termo = buscaProduto.toLowerCase().trim();
    if (!termo) return produtosCatalogo.slice(0, 8);
    return produtosCatalogo.filter(
      (p) =>
        p.nome.toLowerCase().includes(termo) ||
        (p.codigo_sku && p.codigo_sku.toLowerCase().includes(termo))
    );
  }, [produtosCatalogo, buscaProduto]);

  const handleProdutoCriadoRapido = (novoProd: Produto) => {
    setProdutosCatalogo((prev) => [novoProd, ...prev]);
    handleAdicionarProduto(novoProd);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!titulo.trim()) return;

    const empresa = empresas.find((e) => e.id === empresaId);
    const contato = contatos.find((c) => c.id === contatoId);
    const responsavel = membros.find((m) => m.id === responsavelId);

    onSalvar({
      titulo,
      valor: valorFinal,
      moeda: 'BRL',
      funil_id: funilId,
      etapa_id: etapaId,
      empresa_id: empresaId,
      empresa_nome: empresa?.nome || '',
      contato_id: contatoId,
      contato_nome: contato?.nome || '',
      contato_email: contato?.email || '',
      contato_whatsapp: contato?.telefone_whatsapp || '',
      responsavel_id: responsavelId,
      responsavel_nome: responsavel?.nome_completo || '',
      responsavel_avatar: responsavel?.avatar_url || '',
      status: 'aberto',
      data_fechamento_esperada: dataFechamento || new Date(Date.now() + 15 * 86400 * 1000).toISOString().split('T')[0],
      ultima_atividade_em: new Date().toISOString(),
      produtos: produtosSelecionados,
    });

    setTitulo('');
    setValorManual('');
    setProdutosSelecionados([]);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <form onSubmit={handleSubmit} className="max-h-[85vh] overflow-y-auto pr-1">
        <DialogHeader>
          <DialogTitle>Nova Oportunidade de Negócio</DialogTitle>
          <DialogDescription>
            Crie um novo negócio para acompanhar no funil de vendas e vincule produtos do catálogo.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3.5 py-2">
          <div>
            <label className="text-xs font-medium text-foreground mb-1 block">
              Título da Oportunidade *
            </label>
            <Input
              required
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder="Ex: Implantação Software - Acme Corp"
              autoFocus
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-foreground mb-1 block">
                Empresa Cliente *
              </label>
              <select
                value={empresaId}
                onChange={(e) => {
                  setEmpresaId(e.target.value);
                  const primeiroContato = contatos.find((c) => c.empresa_id === e.target.value);
                  setContatoId(primeiroContato ? primeiroContato.id : '');
                }}
                className="flex h-8 w-full rounded-md border border-input bg-background/50 px-2 py-1 text-xs text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                {empresas.map((emp) => (
                  <option key={emp.id} value={emp.id} className="bg-card text-foreground">
                    {emp.nome}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-medium text-foreground mb-1 block">
                Contato Principal
              </label>
              <select
                value={contatoId}
                onChange={(e) => setContatoId(e.target.value)}
                className="flex h-8 w-full rounded-md border border-input bg-background/50 px-2 py-1 text-xs text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                {contatosDaEmpresa.length > 0 ? (
                  contatosDaEmpresa.map((c) => (
                    <option key={c.id} value={c.id} className="bg-card text-foreground">
                      {c.nome} ({c.cargo})
                    </option>
                  ))
                ) : (
                  <option value="" className="bg-card text-foreground">
                    Nenhum contato cadastrado
                  </option>
                )}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-foreground mb-1 block">
                Etapa Inicial do Funil
              </label>
              <select
                value={etapaId}
                onChange={(e) => setEtapaId(e.target.value)}
                className="flex h-8 w-full rounded-md border border-input bg-background/50 px-2 py-1 text-xs text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                {etapas.map((et) => (
                  <option key={et.id} value={et.id} className="bg-card text-foreground">
                    {et.nome} ({et.probabilidade_fechamento}%)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-medium text-foreground mb-1 block">
                Responsável Comercial
              </label>
              <select
                value={responsavelId}
                onChange={(e) => setResponsavelId(e.target.value)}
                className="flex h-8 w-full rounded-md border border-input bg-background/50 px-2 py-1 text-xs text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                {membros.map((m) => (
                  <option key={m.id} value={m.id} className="bg-card text-foreground">
                    {m.nome_completo} ({m.cargo})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Módulo de Produtos Vinculados */}
          <div className="rounded-lg border border-border/70 bg-muted/20 p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <Package className="h-3.5 w-3.5 text-emerald-400" />
                Produtos do Catálogo
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setModalCadastrarProdutoAberto(true)}
                  className="inline-flex items-center gap-1 text-[11px] text-emerald-400 hover:text-emerald-300 font-medium transition-colors"
                  title="Cadastrar um novo produto diretamente no catálogo"
                >
                  <Plus className="h-3 w-3" />
                  + Novo Produto
                </button>
                <button
                  type="button"
                  onClick={() => setModalVerCatalogoAberto(true)}
                  className="inline-flex items-center gap-1 text-[11px] text-indigo-400 hover:text-indigo-300 font-medium transition-colors"
                  title="Consultar catálogo completo de produtos"
                >
                  Ver Catálogo ({produtosCatalogo.length})
                </button>
              </div>
            </div>

            {/* Campo de Busca Rápida de Produtos */}
            <div className="relative">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={buscaProduto}
                onChange={(e) => setBuscaProduto(e.target.value)}
                placeholder="Buscar produto por nome ou SKU..."
                className="pl-8 h-7 text-xs bg-card"
              />
            </div>

            {/* Itens adicionados */}
            {produtosSelecionados.length > 0 && (
              <div className="space-y-1.5 border-b border-border/50 pb-2">
                {produtosSelecionados.map((item) => (
                  <div
                    key={item.produto_id}
                    className="flex items-center justify-between text-xs bg-card/60 p-1.5 rounded border border-border/40"
                  >
                    <span className="truncate text-foreground font-medium">{item.nome}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-muted-foreground text-[11px] font-mono">
                        {item.quantidade}x {formatarMoeda(item.valor_unitario)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoverProduto(item.produto_id)}
                        className="text-muted-foreground hover:text-red-400 p-0.5"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Botões de Adicionar Produtos */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto pr-1">
                {produtosFiltrados.length > 0 ? (
                  produtosFiltrados.map((prod) => (
                    <button
                      key={prod.id}
                      type="button"
                      onClick={() => handleAdicionarProduto(prod)}
                      className="inline-flex items-center gap-1 rounded border border-border bg-card px-2 py-1 text-[11px] text-muted-foreground hover:border-emerald-500/50 hover:text-foreground transition-colors"
                    >
                      <Plus className="h-3 w-3 text-emerald-400" />
                      <span>{prod.nome}</span>
                      <span className="text-emerald-400 font-mono text-[10px]">
                        ({formatarMoeda(prod.valor)})
                      </span>
                    </button>
                  ))
                ) : (
                  <div className="text-[11px] text-muted-foreground py-1">
                    Nenhum produto encontrado.{' '}
                    <button
                      type="button"
                      onClick={() => setModalCadastrarProdutoAberto(true)}
                      className="text-emerald-400 underline font-medium hover:text-emerald-300"
                    >
                      Cadastrar &quot;{buscaProduto}&quot; agora?
                    </button>
                  </div>
                )}
              </div>

              {produtosSelecionados.length > 0 && (
                <div className="text-right text-[11px] text-muted-foreground pt-1 border-t border-border/40">
                  Total de Itens:{' '}
                  <strong className="text-emerald-400 font-mono">
                    {formatarMoeda(valorFinal)}
                  </strong>
                </div>
              )}
            </div>

            {produtosSelecionados.length === 0 && (
              <div className="pt-1">
                <label className="text-[11px] text-muted-foreground mb-1 block">
                  Ou digite o valor manual do negócio (R$):
                </label>
                <Input
                  value={valorManual}
                  onChange={(e) => setValorManual(e.target.value)}
                  placeholder="Ex: 5000.00"
                  className="h-7 text-xs font-mono"
                />
              </div>
            )}
          </div>

          <div>
            <label className="text-xs font-medium text-foreground mb-1 block">
              Previsão de Fechamento
            </label>
            <Input
              type="date"
              value={dataFechamento}
              onChange={(e) => setDataFechamento(e.target.value)}
              className="h-8"
            />
          </div>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
          >
            Cancelar
          </Button>
          <Button type="submit">Criar Negócio</Button>
        </DialogFooter>
      </form>

      <ModalCadastrarProdutoRapido
        open={modalCadastrarProdutoAberto}
        onOpenChange={setModalCadastrarProdutoAberto}
        onProdutoCriado={handleProdutoCriadoRapido}
      />

      <ModalCatalogoProdutosResumido
        open={modalVerCatalogoAberto}
        onOpenChange={setModalVerCatalogoAberto}
        onSelecionarProduto={(prod) => {
          handleAdicionarProduto(prod);
        }}
      />
    </Dialog>
  );
}
