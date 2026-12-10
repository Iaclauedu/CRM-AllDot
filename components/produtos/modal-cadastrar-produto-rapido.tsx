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
import { Package, Plus, Sparkles, Loader2, Check } from 'lucide-react';
import {
  DADOS_UNIDADES_MEDIDAS,
  DADOS_CATEGORIAS_PRODUTO,
  type Produto,
  type UnidadeMedidaItem,
  type CategoriaProdutoItem,
} from '@/lib/mock-data';
import {
  criarProdutoNoBanco,
  buscarProdutosDoBanco,
  buscarUnidadesMedidasDoBanco,
  buscarCategoriasProdutoDoBanco,
} from '@/lib/supabase/service';
import { formatarMoeda } from '@/lib/utils';

interface ModalCadastrarProdutoRapidoProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onProdutoCriado?: (produto: Produto) => void;
}

export function ModalCadastrarProdutoRapido({
  open,
  onOpenChange,
  onProdutoCriado,
}: ModalCadastrarProdutoRapidoProps) {
  const [nome, setNome] = React.useState('');
  const [valor, setValor] = React.useState('');
  const [sku, setSku] = React.useState('');
  const [descricao, setDescricao] = React.useState('');
  const [unidadesMedidas, setUnidadesMedidas] =
    React.useState<UnidadeMedidaItem[]>(DADOS_UNIDADES_MEDIDAS);
  const [categoriasProduto, setCategoriasProduto] =
    React.useState<CategoriaProdutoItem[]>(DADOS_CATEGORIAS_PRODUTO);
  const [unidadeId, setUnidadeId] = React.useState<string>(DADOS_UNIDADES_MEDIDAS[0].id);
  const [categoriaId, setCategoriaId] = React.useState<string>(DADOS_CATEGORIAS_PRODUTO[0].id);
  const [produtosExistentes, setProdutosExistentes] = React.useState<Produto[]>([]);
  const [salvando, setSalvando] = React.useState(false);
  const [erro, setErro] = React.useState<string | null>(null);

  // Carrega unidades, categorias e catálogo atual para evitar duplicidade de SKU
  React.useEffect(() => {
    if (!open) return;
    setErro(null);
    setNome('');
    setValor('');
    setSku('');
    setDescricao('');

    Promise.all([
      buscarUnidadesMedidasDoBanco(),
      buscarCategoriasProdutoDoBanco(),
      buscarProdutosDoBanco(),
    ]).then(([unidades, categorias, produtosCatalogo]) => {
      if (unidades && unidades.length > 0) {
        setUnidadesMedidas(unidades);
        setUnidadeId(unidades[0].id);
      }
      if (categorias && categorias.length > 0) {
        setCategoriasProduto(categorias);
        setCategoriaId(categorias[0].id);
      }
      if (Array.isArray(produtosCatalogo)) {
        setProdutosExistentes(produtosCatalogo);
      }
    });
  }, [open]);

  const skuDuplicadoAtual = React.useMemo(() => {
    const skuAlvo = sku.trim().toLowerCase();
    if (!skuAlvo) return null;
    return (
      produtosExistentes.find(
        (p) => (p.codigo_sku || '').trim().toLowerCase() === skuAlvo
      ) || null
    );
  }, [sku, produtosExistentes]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim()) {
      setErro('O nome do produto é obrigatório.');
      return;
    }

    const valorNumerico = parseFloat(valor.replace(',', '.'));
    if (isNaN(valorNumerico) || valorNumerico < 0) {
      setErro('Informe um valor unitário válido.');
      return;
    }

    if (skuDuplicadoAtual) {
      setErro(
        `Já existe um produto cadastrado com o SKU "${sku.trim()}" (${skuDuplicadoAtual.nome}). Informe um código SKU diferente.`
      );
      return;
    }

    setSalvando(true);
    setErro(null);

    try {
      const unidadeItem = unidadesMedidas.find((u) => u.id === unidadeId);
      const categoriaItem = categoriasProduto.find((c) => c.id === categoriaId);

      const novoProduto = await criarProdutoNoBanco({
        nome: nome.trim(),
        valor: valorNumerico,
        codigo_sku: sku.trim(),
        descricao: descricao.trim(),
        unidades_medidas: unidadeId,
        unidade_medida: unidadeItem?.nome || 'Unidade',
        categoria_produto: categoriaId,
        categoria_nome: categoriaItem?.nome || 'Crachás',
        ativo: true,
      });

      if (onProdutoCriado) {
        onProdutoCriado(novoProduto);
      }

      onOpenChange(false);
    } catch (err: any) {
      console.error('Erro ao cadastrar produto:', err);
      setErro(err?.message || 'Erro ao salvar novo produto.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400">
              <Package className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="text-base font-semibold">
                Cadastrar Novo Produto no Catálogo
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Cadastre o item diretamente para usar em negociações, orçamentos e pedidos.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {erro && (
          <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-400">
            {erro}
          </div>
        )}

        <div className="space-y-3 py-1">
          <div>
            <label className="text-xs font-medium text-foreground block mb-1">
              Nome do Produto / Item *
            </label>
            <Input
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex: Caneca Porcelana Resinada 325ml"
              className="h-9 text-xs"
              autoFocus
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-foreground block mb-1">
                Preço Unitário Base (R$) *
              </label>
              <Input
                type="text"
                value={valor}
                onChange={(e) => setValor(e.target.value)}
                placeholder="Ex: 28,50"
                className="h-9 text-xs font-mono font-semibold text-emerald-400"
                required
              />
            </div>

            <div>
              <label className="text-xs font-medium text-foreground block mb-1">
                Código SKU
              </label>
              <Input
                value={sku}
                onChange={(e) => {
                  setSku(e.target.value);
                  if (erro) setErro(null);
                }}
                placeholder="Ex: CAN-POR-01 (ou deixe vazio)"
                className={`h-9 text-xs font-mono ${
                  skuDuplicadoAtual
                    ? 'border-rose-500 focus-visible:ring-rose-500'
                    : ''
                }`}
              />
              {skuDuplicadoAtual && (
                <p className="mt-1 text-[11px] text-rose-400">
                  SKU já utilizado por &quot;{skuDuplicadoAtual.nome}&quot;.
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-foreground block mb-1">
                Unidade de Medida
              </label>
              <select
                value={unidadeId}
                onChange={(e) => setUnidadeId(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-card px-2.5 py-1 text-xs text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                {unidadesMedidas.map((u) => (
                  <option key={u.id} value={u.id} className="bg-card">
                    {u.nome} ({u.sigla})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-medium text-foreground block mb-1">
                Categoria
              </label>
              <select
                value={categoriaId}
                onChange={(e) => setCategoriaId(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-card px-2.5 py-1 text-xs text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                {categoriasProduto.map((c) => (
                  <option key={c.id} value={c.id} className="bg-card">
                    {c.nome}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-foreground block mb-1">
              Descrição do Produto (opcional)
            </label>
            <textarea
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder="Especificações, material, detalhes de personalização..."
              className="flex w-full rounded-md border border-input bg-card px-3 py-2 text-xs text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring min-h-[64px]"
              rows={2}
            />
          </div>
        </div>

        <DialogFooter className="gap-2 pt-2 border-t border-border/40">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onOpenChange(false)}
            disabled={salvando}
            className="text-xs"
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            size="sm"
            disabled={salvando || !nome.trim()}
            className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs gap-1.5"
          >
            {salvando ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Cadastrando...</span>
              </>
            ) : (
              <>
                <Plus className="h-3.5 w-3.5" />
                <span>Salvar & Usar Produto</span>
              </>
            )}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
