'use client';

import * as React from 'react';
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Package, Search, Plus, ExternalLink, Tag } from 'lucide-react';
import { type Produto, DADOS_PRODUTOS } from '@/lib/mock-data';
import { buscarProdutosDoBanco } from '@/lib/supabase/service';
import { formatarMoeda } from '@/lib/utils';
import { ModalCadastrarProdutoRapido } from './modal-cadastrar-produto-rapido';
import Link from 'next/link';

interface ModalCatalogoProdutosResumidoProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelecionarProduto?: (produto: Produto) => void;
}

export function ModalCatalogoProdutosResumido({
  open,
  onOpenChange,
  onSelecionarProduto,
}: ModalCatalogoProdutosResumidoProps) {
  const [produtos, setProdutos] = React.useState<Produto[]>(DADOS_PRODUTOS);
  const [busca, setBusca] = React.useState('');
  const [modalNovoAberto, setModalNovoAberto] = React.useState(false);
  const [categoriaFiltro, setCategoriaFiltro] = React.useState<string>('todas');

  React.useEffect(() => {
    if (!open) return;
    buscarProdutosDoBanco().then((lista) => {
      if (lista && lista.length > 0) {
        setProdutos(lista);
      }
    });
  }, [open]);

  const categorias = React.useMemo(() => {
    const cats = new Set<string>();
    produtos.forEach((p) => {
      if (p.categoria_nome) cats.add(p.categoria_nome);
    });
    return Array.from(cats);
  }, [produtos]);

  const produtosFiltrados = React.useMemo(() => {
    const termo = busca.toLowerCase().trim();
    return produtos.filter((p) => {
      const matchTexto =
        !termo ||
        p.nome.toLowerCase().includes(termo) ||
        (p.codigo_sku && p.codigo_sku.toLowerCase().includes(termo)) ||
        (p.descricao && p.descricao.toLowerCase().includes(termo));

      const matchCat =
        categoriaFiltro === 'todas' || p.categoria_nome === categoriaFiltro;

      return matchTexto && matchCat;
    });
  }, [produtos, busca, categoriaFiltro]);

  const handleProdutoCriado = (novo: Produto) => {
    setProdutos((prev) => [novo, ...prev]);
    if (onSelecionarProduto) {
      onSelecionarProduto(novo);
      onOpenChange(false);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <div className="space-y-4 max-h-[85vh] flex flex-col">
          <DialogHeader className="shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400">
                  <Package className="h-5 w-5" />
                </div>
                <div>
                  <DialogTitle className="text-base font-semibold flex items-center gap-2">
                    Catálogo de Produtos Cadastrados
                    <Badge variant="secondary" className="font-mono text-xs">
                      {produtos.length}
                    </Badge>
                  </DialogTitle>
                  <DialogDescription className="text-xs text-muted-foreground">
                    Consulte os preços, SKUs e selecione produtos para suas negociações.
                  </DialogDescription>
                </div>
              </div>

              <Button
                size="sm"
                onClick={() => setModalNovoAberto(true)}
                className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs gap-1.5 h-8 shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Cadastrar Produto</span>
              </Button>
            </div>
          </DialogHeader>

          {/* Filtros e Busca */}
          <div className="flex flex-col sm:flex-row gap-2 shrink-0">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Pesquisar por nome ou SKU..."
                className="pl-8 h-8 text-xs"
                autoFocus
              />
            </div>

            {categorias.length > 0 && (
              <select
                value={categoriaFiltro}
                onChange={(e) => setCategoriaFiltro(e.target.value)}
                className="h-8 rounded-md border border-input bg-card px-2.5 text-xs text-foreground shadow-sm"
              >
                <option value="todas">Todas as Categorias ({produtos.length})</option>
                {categorias.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Lista de Produtos com Rolagem */}
          <div className="flex-1 overflow-y-auto space-y-2 pr-1 max-h-[50vh] divide-y divide-border/40">
            {produtosFiltrados.length > 0 ? (
              produtosFiltrados.map((prod) => (
                <div
                  key={prod.id}
                  className="pt-2 first:pt-0 flex items-center justify-between gap-3 p-2 rounded-lg hover:bg-accent/40 transition-colors group"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {prod.imagem_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={prod.imagem_url}
                        alt={prod.nome}
                        className="h-9 w-9 rounded-md object-cover border border-border bg-muted shrink-0"
                      />
                    ) : (
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-border bg-muted/40 text-muted-foreground">
                        <Package className="h-4 w-4" />
                      </div>
                    )}

                    <div className="min-w-0">
                      <div className="font-medium text-xs text-foreground truncate">
                        {prod.nome}
                      </div>
                      <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground mt-0.5">
                        {prod.codigo_sku && (
                          <span className="font-mono bg-muted/60 px-1 py-0.2 rounded text-[10px]">
                            {prod.codigo_sku}
                          </span>
                        )}
                        <span>•</span>
                        <span>{prod.categoria_nome || 'Geral'}</span>
                        <span>•</span>
                        <span>{prod.unidade_medida || 'Unidade'}</span>
                        {prod.campos_personalizados?._criado_por_nome && (
                          <>
                            <span>•</span>
                            <span className="truncate">
                              por {prod.campos_personalizados._criado_por_nome}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <div className="font-semibold text-xs text-emerald-400 font-mono">
                        {formatarMoeda(prod.valor)}
                      </div>
                      <div className="text-[10px] text-muted-foreground">
                        por {prod.unidade_medida || 'un'}
                      </div>
                    </div>

                    {onSelecionarProduto && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          onSelecionarProduto(prod);
                          onOpenChange(false);
                        }}
                        className="h-7 text-xs px-2.5 hover:bg-emerald-600 hover:text-white transition-colors"
                      >
                        Selecionar
                      </Button>
                    )}
                  </div>
                </div>
              ))
            ) : (
              <div className="py-8 text-center text-xs text-muted-foreground">
                Nenhum produto encontrado para &quot;{busca}&quot;.
              </div>
            )}
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-border/40 text-[11px] text-muted-foreground shrink-0">
            <span>
              Exibindo <strong>{produtosFiltrados.length}</strong> de{' '}
              <strong>{produtos.length}</strong> itens cadastrados
            </span>
            <Link
              href="/produtos"
              onClick={() => onOpenChange(false)}
              className="inline-flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300 font-medium"
            >
              <span>Gerenciar Catálogo Completo</span>
              <ExternalLink className="h-3 w-3" />
            </Link>
          </div>
        </div>
      </Dialog>

      <ModalCadastrarProdutoRapido
        open={modalNovoAberto}
        onOpenChange={setModalNovoAberto}
        onProdutoCriado={handleProdutoCriado}
      />
    </>
  );
}
