'use client';

import * as React from 'react';
import {
  DollarSign,
  Calendar,
  Layers,
  User,
  Package,
  Edit2,
  Check,
  Building2,
  Tag,
  Plus,
  Trash2,
  Loader2,
  X,
  Search,
} from 'lucide-react';
import { ModalCadastrarProdutoRapido } from '@/components/produtos/modal-cadastrar-produto-rapido';
import { ModalCatalogoProdutosResumido } from '@/components/produtos/modal-catalogo-produtos-resumido';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  DADOS_ETAPAS,
  DADOS_MEMBROS,
  DADOS_PRODUTOS,
  type Negocio,
  type Produto,
  type EtapaFunil,
  type Membro,
} from '@/lib/mock-data';
import {
  buscarProdutosDoBanco,
  buscarMembrosDoBanco,
  adicionarProdutoAoNegocio,
  removerProdutoDoNegocio,
  atualizarProdutoNoNegocio,
} from '@/lib/supabase/service';
import { formatarMoeda, formatarData } from '@/lib/utils';

interface ColunaPropriedadesProps {
  negocio: Negocio;
  onAtualizarNegocio: (atualizado: Partial<Negocio>) => void;
  etapas?: EtapaFunil[];
}

export function ColunaPropriedades({
  negocio,
  onAtualizarNegocio,
  etapas = DADOS_ETAPAS,
}: ColunaPropriedadesProps) {
  // Inline edit states
  const [editandoValor, setEditandoValor] = React.useState(false);
  const [valorTemp, setValorTemp] = React.useState(negocio.valor.toString());

  const [origemLead, setOrigemLead] = React.useState(
    (negocio.campos_personalizados?.origem_lead as string) || 'Outbound SDR'
  );
  const [membros, setMembros] = React.useState<Membro[]>(DADOS_MEMBROS);

  const [previsaoFechamento, setPrevisaoFechamento] = React.useState(
    negocio.data_fechamento_esperada || ''
  );

  // Catálogo de produtos & formulário de adicionar
  const [catalogoProdutos, setCatalogoProdutos] = React.useState<Produto[]>(DADOS_PRODUTOS);
  const [adicionandoProduto, setAdicionandoProduto] = React.useState(false);
  const [produtoSelecionadoId, setProdutoSelecionadoId] = React.useState<string>(
    DADOS_PRODUTOS[0]?.id || ''
  );
  const [quantidade, setQuantidade] = React.useState<number>(1);
  const [valorUnitarioCustom, setValorUnitarioCustom] = React.useState<number>(
    DADOS_PRODUTOS[0]?.valor || 0
  );
  const [salvandoAcao, setSalvandoAcao] = React.useState(false);
  const [removendoId, setRemovendoId] = React.useState<string | null>(null);

  // Estados para edição direta de item já existente no card
  const [editandoItemId, setEditandoItemId] = React.useState<string | null>(null);
  const [editandoQtd, setEditandoQtd] = React.useState<number>(1);
  const [editandoValorUnitario, setEditandoValorUnitario] = React.useState<number>(0);

  // Estados para cadastro e consulta rápida de produtos pelo vendedor
  const [modalCadastrarProdutoAberto, setModalCadastrarProdutoAberto] = React.useState(false);
  const [modalVerCatalogoAberto, setModalVerCatalogoAberto] = React.useState(false);
  const [filtroBuscaProduto, setFiltroBuscaProduto] = React.useState('');

  const catalogoFiltrado = React.useMemo(() => {
    const termo = filtroBuscaProduto.toLowerCase().trim();
    if (!termo) return catalogoProdutos;
    return catalogoProdutos.filter(
      (p) =>
        p.nome.toLowerCase().includes(termo) ||
        (p.codigo_sku && p.codigo_sku.toLowerCase().includes(termo))
    );
  }, [catalogoProdutos, filtroBuscaProduto]);

  const handleProdutoCriadoRapido = (novoProd: Produto) => {
    setCatalogoProdutos((prev) => [novoProd, ...prev]);
    setProdutoSelecionadoId(novoProd.id);
    setValorUnitarioCustom(novoProd.valor);
    setAdicionandoProduto(true);
  };

  // Sincroniza valorTemp e origemLead caso o negócio mude externamente
  React.useEffect(() => {
    setValorTemp(negocio.valor.toString());
    setOrigemLead((negocio.campos_personalizados?.origem_lead as string) || 'Outbound SDR');
  }, [negocio.valor, negocio.campos_personalizados]);

  // Carrega catálogo de produtos (apenas ativos) e membros do Supabase
  React.useEffect(() => {
    buscarProdutosDoBanco().then((prods) => {
      if (prods) {
        const ativos = prods.filter((p) => p.ativo !== false);
        setCatalogoProdutos(ativos);
        setProdutoSelecionadoId((prev) =>
          ativos.some((p) => p.id === prev) ? prev : ativos[0]?.id || ''
        );
      }
    });
    buscarMembrosDoBanco().then((lista) => {
      if (lista && lista.length > 0) setMembros(lista);
    });
  }, [adicionandoProduto]);

  const etapaAtual = etapas.find((e) => e.id === negocio.etapa_id);
  const responsavelAtual = membros.find(
    (m) => m.id === negocio.responsavel_id
  );

  const salvarValor = () => {
    const valNumerico = parseFloat(valorTemp.replace(',', '.'));
    if (!isNaN(valNumerico)) {
      onAtualizarNegocio({ valor: valNumerico });
    }
    setEditandoValor(false);
  };

  const handleTrocarEtapa = (novaEtapaId: string) => {
    onAtualizarNegocio({ etapa_id: novaEtapaId });
  };

  const handleTrocarResponsavel = (novoRespId: string) => {
    const resp = membros.find((m) => m.id === novoRespId);
    if (resp) {
      onAtualizarNegocio({
        responsavel_id: resp.id,
        responsavel_nome: resp.nome_completo,
        responsavel_avatar: resp.avatar_url,
      });
    }
  };

  const handleAbrirAdicionar = () => {
    const prod = catalogoProdutos.find((p) => p.id === produtoSelecionadoId) || catalogoProdutos[0];
    if (prod) {
      setProdutoSelecionadoId(prod.id);
      setValorUnitarioCustom(prod.valor);
    }
    setQuantidade(1);
    setAdicionandoProduto(true);
  };

  const handleTrocarProdutoSelecionado = (pId: string) => {
    setProdutoSelecionadoId(pId);
    const prod = catalogoProdutos.find((p) => p.id === pId);
    if (prod) {
      setValorUnitarioCustom(prod.valor);
    }
  };

  // Adicionar produto ao negócio com valor negociado (sem alterar o catálogo de produtos)
  const handleConfirmarAdicionarProduto = async () => {
    const prod = catalogoProdutos.find((p) => p.id === produtoSelecionadoId);
    if (!prod || quantidade <= 0) return;

    setSalvandoAcao(true);
    try {
      const precoUnit = Number(valorUnitarioCustom) >= 0 ? Number(valorUnitarioCustom) : prod.valor;

      // Salva no Supabase (negocios_produtos) com o valor customizado do negócio
      await adicionarProdutoAoNegocio(
        negocio.id,
        prod.id,
        prod.nome,
        quantidade,
        precoUnit
      );

      // Atualiza estado local do negócio
      const produtosAtuais = negocio.produtos ? [...negocio.produtos] : [];
      const indexExistente = produtosAtuais.findIndex((p) => p.produto_id === prod.id);

      if (indexExistente >= 0) {
        const itemExistente = produtosAtuais[indexExistente];
        const novaQtd = Number(itemExistente.quantidade) + Number(quantidade);
        produtosAtuais[indexExistente] = {
          ...itemExistente,
          quantidade: novaQtd,
          valor_unitario: precoUnit,
          subtotal: novaQtd * precoUnit,
        };
      } else {
        produtosAtuais.push({
          produto_id: prod.id,
          nome: prod.nome,
          quantidade: Number(quantidade),
          valor_unitario: precoUnit,
          subtotal: Number(quantidade) * precoUnit,
        });
      }

      const novoValorTotal = produtosAtuais.reduce(
        (acc, p) => acc + (p.subtotal || p.quantidade * p.valor_unitario),
        0
      );

      onAtualizarNegocio({
        produtos: produtosAtuais,
        valor: novoValorTotal,
      });

      setAdicionandoProduto(false);
      setQuantidade(1);
    } catch (err) {
      console.error('Erro ao adicionar produto:', err);
    } finally {
      setSalvandoAcao(false);
    }
  };

  // Iniciar e salvar edição de preço/quantidade de item já no card
  const handleIniciarEdicaoItem = (item: {
    produto_id: string;
    quantidade: number;
    valor_unitario: number;
  }) => {
    setEditandoItemId(item.produto_id);
    setEditandoQtd(item.quantidade);
    setEditandoValorUnitario(item.valor_unitario);
  };

  const handleSalvarEdicaoItem = async (produtoId: string) => {
    setSalvandoAcao(true);
    try {
      const novaQtd = Math.max(1, Number(editandoQtd) || 1);
      const novoPreco = Math.max(0, Number(editandoValorUnitario) || 0);

      await atualizarProdutoNoNegocio(
        negocio.id,
        produtoId,
        novaQtd,
        novoPreco
      );

      const produtosAtuais = (negocio.produtos || []).map((p) => {
        if (p.produto_id === produtoId) {
          return {
            ...p,
            quantidade: novaQtd,
            valor_unitario: novoPreco,
            subtotal: novaQtd * novoPreco,
          };
        }
        return p;
      });

      const novoValorTotal = produtosAtuais.reduce(
        (acc, p) => acc + (p.subtotal || p.quantidade * p.valor_unitario),
        0
      );

      onAtualizarNegocio({
        produtos: produtosAtuais,
        valor: novoValorTotal,
      });

      setEditandoItemId(null);
    } catch (err) {
      console.error('Erro ao editar item no negócio:', err);
    } finally {
      setSalvandoAcao(false);
    }
  };

  // Remover produto do negócio (funciona em QUALQUER etapa do funil)
  const handleRemoverProduto = async (produtoId: string) => {
    setRemovendoId(produtoId);
    try {
      await removerProdutoDoNegocio(negocio.id, produtoId);

      const novaLista = (negocio.produtos || []).filter(
        (p) => p.produto_id !== produtoId
      );
      const novoValorTotal = novaLista.reduce(
        (acc, p) => acc + (p.subtotal || p.quantidade * p.valor_unitario),
        0
      );

      onAtualizarNegocio({
        produtos: novaLista,
        valor: novoValorTotal,
      });
    } catch (err) {
      console.error('Erro ao remover produto:', err);
    } finally {
      setRemovendoId(null);
    }
  };

  const produtoSelecionado = catalogoProdutos.find((p) => p.id === produtoSelecionadoId);
  const subtotalPrevia = (Number(valorUnitarioCustom) || 0) * (quantidade || 1);

  return (
    <div className="space-y-5 text-xs text-foreground p-1 select-none">
      {/* Bloco de Valor e Status */}
      <div className="rounded-xl border border-border/80 bg-muted/20 p-4 space-y-3">
        <span className="text-[10px] text-muted-foreground uppercase font-mono tracking-wider block">
          Valor da Oportunidade
        </span>

        {editandoValor ? (
          <div className="flex items-center gap-2">
            <Input
              autoFocus
              value={valorTemp}
              onChange={(e) => setValorTemp(e.target.value)}
              onBlur={salvarValor}
              onKeyDown={(e) => e.key === 'Enter' && salvarValor()}
              className="h-8 text-sm font-bold font-mono"
            />
            <Button size="iconSm" onClick={salvarValor} variant="success">
              <Check className="h-3.5 w-3.5" />
            </Button>
          </div>
        ) : (
          <div
            onClick={() => {
              setValorTemp(negocio.valor.toString());
              setEditandoValor(true);
            }}
            className="group flex items-center justify-between cursor-pointer rounded-lg p-1.5 -m-1.5 hover:bg-accent/40 transition-colors"
            title="Clique para editar o valor manual (ou gerencie os produtos abaixo)"
          >
            <span className="text-xl font-bold font-mono text-emerald-400">
              {formatarMoeda(negocio.valor)}
            </span>
            <Edit2 className="h-3.5 w-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
          </div>
        )}

        <div className="flex items-center justify-between pt-2 border-t border-border/40 text-[11px]">
          <span className="text-muted-foreground">Status do Negócio:</span>
          <Badge
            variant={
              negocio.status === 'ganho'
                ? 'success'
                : negocio.status === 'perdido'
                  ? 'destructive'
                  : 'info'
            }
            className="capitalize"
          >
            {negocio.status}
          </Badge>
        </div>
      </div>

      {/* Propriedades Principais com Edição Inline */}
      <div className="space-y-3.5">
        <h4 className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
          Propriedades Gerais
        </h4>

        {/* Etapa do Pipeline */}
        <div>
          <label className="text-muted-foreground text-[11px] block mb-1">
            Etapa do Pipeline
          </label>
          <select
            value={negocio.etapa_id}
            onChange={(e) => handleTrocarEtapa(e.target.value)}
            className="flex h-8 w-full rounded-md border border-input bg-card/60 px-2 py-1 text-xs text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            {etapas.map((et) => (
              <option key={et.id} value={et.id} className="bg-card">
                {et.nome} ({et.probabilidade_fechamento}%)
              </option>
            ))}
          </select>
        </div>

        {/* Responsável Comercial */}
        <div>
          <label className="text-muted-foreground text-[11px] block mb-1">
            Vendedor Responsável
          </label>
          <select
            value={negocio.responsavel_id}
            onChange={(e) => handleTrocarResponsavel(e.target.value)}
            className="flex h-8 w-full rounded-md border border-input bg-card/60 px-2 py-1 text-xs text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            {membros.map((m) => (
              <option key={m.id} value={m.id} className="bg-card">
                {m.nome_completo} ({m.cargo})
              </option>
            ))}
          </select>
        </div>

        {/* Data Prevista de Fechamento */}
        <div>
          <label className="text-muted-foreground text-[11px] block mb-1">
            Previsão de Fechamento
          </label>
          <Input
            type="date"
            value={previsaoFechamento}
            onChange={(e) => {
              setPrevisaoFechamento(e.target.value);
              onAtualizarNegocio({ data_fechamento_esperada: e.target.value });
            }}
            className="h-8 font-mono text-[11px]"
          />
        </div>

        {/* Campo Personalizado: Origem do Lead (Salvo em campos_personalizados no Supabase) */}
        <div>
          <label className="text-muted-foreground text-[11px] block mb-1">
            Origem do Lead
          </label>
          <select
            value={origemLead}
            onChange={(e) => {
              const novaOrigem = e.target.value;
              setOrigemLead(novaOrigem);
              onAtualizarNegocio({
                origem_lead: novaOrigem,
                campos_personalizados: {
                  ...(negocio.campos_personalizados || {}),
                  origem_lead: novaOrigem,
                },
              });
            }}
            className="flex h-8 w-full rounded-md border border-input bg-card/60 px-2 py-1 text-xs text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <option value="Landing Page Brinday" className="bg-card">Landing Page Brinday</option>
            <option value="Google" className="bg-card">Google</option>
            <option value="Instagram" className="bg-card">Instagram</option>
            <option value="Indicação" className="bg-card">Indicação</option>
            <option value="Feira" className="bg-card">Feira</option>
            <option value="Prospecção Ativa" className="bg-card">Prospecção Ativa</option>
            <option value="Outbound SDR" className="bg-card">Outbound SDR</option>
            <option value="Inbound Ads" className="bg-card">Inbound Ads</option>
            <option value="LinkedIn Direct" className="bg-card">LinkedIn Direct</option>
          </select>
        </div>

        {/* Bloco Provisionado: Dados de Conversão, Campanha e UTMs da Landing Page */}
        <div className="rounded-xl border border-border/70 bg-muted/20 p-3 space-y-2">
          <div className="flex items-center justify-between border-b border-border/50 pb-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
              <Tag className="h-3 w-3 text-[#E42358]" />
              Rastreamento & Conversão (LP / UTMs)
            </span>
          </div>

          <div className="space-y-1.5 text-[11px]">
            <div>
              <span className="text-[10px] text-muted-foreground block">
                URL de Conversão:
              </span>
              <Input
                value={
                  negocio.url_conversao ||
                  (negocio.campos_personalizados?.url_conversao as string) ||
                  ''
                }
                onChange={(e) =>
                  onAtualizarNegocio({
                    url_conversao: e.target.value,
                    campos_personalizados: {
                      ...(negocio.campos_personalizados || {}),
                      url_conversao: e.target.value,
                    },
                  })
                }
                placeholder="https://brindes.brindaypersonalizados.com.br/"
                className="h-7 text-[11px] font-mono mt-0.5"
              />
            </div>

            <div>
              <span className="text-[10px] text-muted-foreground block">
                Produto ou Categoria de Interesse:
              </span>
              <Input
                value={
                  negocio.produto_interesse ||
                  (negocio.campos_personalizados?.produto_interesse as string) ||
                  ''
                }
                onChange={(e) =>
                  onAtualizarNegocio({
                    produto_interesse: e.target.value,
                    campos_personalizados: {
                      ...(negocio.campos_personalizados || {}),
                      produto_interesse: e.target.value,
                    },
                  })
                }
                placeholder="Ex: Crachás, Cordões, Kits Corporativos"
                className="h-7 text-[11px] mt-0.5"
              />
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <div>
                <span className="text-[10px] text-muted-foreground block">Campanha:</span>
                <Input
                  value={
                    negocio.campanha ||
                    (negocio.campos_personalizados?.campanha as string) ||
                    ''
                  }
                  onChange={(e) =>
                    onAtualizarNegocio({
                      campanha: e.target.value,
                      campos_personalizados: {
                        ...(negocio.campos_personalizados || {}),
                        campanha: e.target.value,
                      },
                    })
                  }
                  placeholder="Campanha"
                  className="h-7 text-[10px] mt-0.5"
                />
              </div>
              <div>
                <span className="text-[10px] text-muted-foreground block">Mídia:</span>
                <Input
                  value={
                    negocio.midia ||
                    (negocio.campos_personalizados?.midia as string) ||
                    ''
                  }
                  onChange={(e) =>
                    onAtualizarNegocio({
                      midia: e.target.value,
                      campos_personalizados: {
                        ...(negocio.campos_personalizados || {}),
                        midia: e.target.value,
                      },
                    })
                  }
                  placeholder="CPC / Social / Orgânico"
                  className="h-7 text-[10px] mt-0.5"
                />
              </div>
            </div>

            <div>
              <span className="text-[10px] text-muted-foreground block">
                Conjunto de Anúncios (Ad Set):
              </span>
              <Input
                value={
                  negocio.conjunto_anuncios ||
                  (negocio.campos_personalizados?.conjunto_anuncios as string) ||
                  ''
                }
                onChange={(e) =>
                  onAtualizarNegocio({
                    conjunto_anuncios: e.target.value,
                    campos_personalizados: {
                      ...(negocio.campos_personalizados || {}),
                      conjunto_anuncios: e.target.value,
                    },
                  })
                }
                placeholder="Conjunto de anúncios"
                className="h-7 text-[10px] mt-0.5"
              />
            </div>

            <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-border/40">
              <div>
                <span className="text-[9px] font-mono text-muted-foreground block">
                  utm_source
                </span>
                <Input
                  value={
                    negocio.utm_source ||
                    (negocio.campos_personalizados?.utm_source as string) ||
                    ''
                  }
                  onChange={(e) =>
                    onAtualizarNegocio({
                      utm_source: e.target.value,
                      campos_personalizados: {
                        ...(negocio.campos_personalizados || {}),
                        utm_source: e.target.value,
                      },
                    })
                  }
                  placeholder="google / meta"
                  className="h-6 text-[10px] font-mono"
                />
              </div>
              <div>
                <span className="text-[9px] font-mono text-muted-foreground block">
                  utm_medium
                </span>
                <Input
                  value={
                    negocio.utm_medium ||
                    (negocio.campos_personalizados?.utm_medium as string) ||
                    ''
                  }
                  onChange={(e) =>
                    onAtualizarNegocio({
                      utm_medium: e.target.value,
                      campos_personalizados: {
                        ...(negocio.campos_personalizados || {}),
                        utm_medium: e.target.value,
                      },
                    })
                  }
                  placeholder="cpc / stories"
                  className="h-6 text-[10px] font-mono"
                />
              </div>
              <div>
                <span className="text-[9px] font-mono text-muted-foreground block">
                  utm_campaign
                </span>
                <Input
                  value={
                    negocio.utm_campaign ||
                    (negocio.campos_personalizados?.utm_campaign as string) ||
                    ''
                  }
                  onChange={(e) =>
                    onAtualizarNegocio({
                      utm_campaign: e.target.value,
                      campos_personalizados: {
                        ...(negocio.campos_personalizados || {}),
                        utm_campaign: e.target.value,
                      },
                    })
                  }
                  placeholder="brindes_2026"
                  className="h-6 text-[10px] font-mono"
                />
              </div>
              <div>
                <span className="text-[9px] font-mono text-muted-foreground block">
                  utm_content
                </span>
                <Input
                  value={
                    negocio.utm_content ||
                    (negocio.campos_personalizados?.utm_content as string) ||
                    ''
                  }
                  onChange={(e) =>
                    onAtualizarNegocio({
                      utm_content: e.target.value,
                      campos_personalizados: {
                        ...(negocio.campos_personalizados || {}),
                        utm_content: e.target.value,
                      },
                    })
                  }
                  placeholder="criativo_01"
                  className="h-6 text-[10px] font-mono"
                />
              </div>
              <div className="col-span-2">
                <span className="text-[9px] font-mono text-muted-foreground block">
                  utm_term
                </span>
                <Input
                  value={
                    negocio.utm_term ||
                    (negocio.campos_personalizados?.utm_term as string) ||
                    ''
                  }
                  onChange={(e) =>
                    onAtualizarNegocio({
                      utm_term: e.target.value,
                      campos_personalizados: {
                        ...(negocio.campos_personalizados || {}),
                        utm_term: e.target.value,
                      },
                    })
                  }
                  placeholder="palavra-chave"
                  className="h-6 text-[10px] font-mono"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-1.5 border-t border-border/40 text-[10px] text-muted-foreground">
              <span>Data/Hora Cadastro:</span>
              <span className="font-mono text-foreground">
                {formatarData(
                  negocio.data_hora_cadastro ||
                  (negocio.campos_personalizados?.data_hora_cadastro as string) ||
                  negocio.ultima_atividade_em
                )}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Produtos Vinculados ao Negócio */}
      <div className="space-y-3 pt-3 border-t border-border/60">
        <div className="flex items-center justify-between">
          <h4 className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
            <Package className="h-3.5 w-3.5 text-emerald-400" />
            Produtos / Itens ({negocio.produtos?.length || 0})
          </h4>

          {/* Botões de Ação de Produtos */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setModalVerCatalogoAberto(true)}
              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              title="Visualizar catálogo completo de produtos cadastrados"
            >
              <Package className="h-3 w-3 text-emerald-400" />
              Ver Catálogo
            </button>

            {!adicionandoProduto && (
              <button
                type="button"
                onClick={handleAbrirAdicionar}
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium bg-[#E42358]/10 text-[#E42358] hover:bg-[#E42358]/20 transition-colors"
                title="Adicionar produto ou serviço a este negócio"
              >
                <Plus className="h-3 w-3" />
                Adicionar
              </button>
            )}
          </div>
        </div>

        {/* Formulário Inline para Adicionar Produto */}
        {adicionandoProduto && (
          <div className="rounded-xl border border-[#E42358]/30 bg-[#E42358]/5 p-3 space-y-3 animate-in fade-in-0 duration-200">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-foreground text-xs flex items-center gap-1">
                <Plus className="h-3.5 w-3.5 text-[#E42358]" />
                Adicionar Produto ao Negócio
              </span>
              <button
                onClick={() => {
                  setAdicionandoProduto(false);
                  setFiltroBuscaProduto('');
                }}
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="space-y-2">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-muted-foreground text-[10px]">
                    Item / Produto do Catálogo
                  </label>
                  <button
                    type="button"
                    onClick={() => setModalCadastrarProdutoAberto(true)}
                    className="inline-flex items-center gap-1 text-[10px] text-emerald-400 hover:text-emerald-300 font-medium transition-colors"
                    title="Cadastrar um novo produto que ainda não está no catálogo"
                  >
                    <Plus className="h-2.5 w-2.5" />
                    + Cadastrar Novo Produto
                  </button>
                </div>

                <div className="space-y-1.5">
                  <div className="relative">
                    <Search className="absolute left-2 top-2 h-3.5 w-3.5 text-muted-foreground" />
                    <Input
                      value={filtroBuscaProduto}
                      onChange={(e) => setFiltroBuscaProduto(e.target.value)}
                      placeholder="Filtrar por nome ou SKU..."
                      className="pl-7 h-7 text-xs bg-card"
                    />
                  </div>

                  <select
                    value={produtoSelecionadoId}
                    onChange={(e) => handleTrocarProdutoSelecionado(e.target.value)}
                    className="flex h-8 w-full rounded-md border border-input bg-card px-2 py-1 text-xs text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    {catalogoFiltrado.length > 0 ? (
                      catalogoFiltrado.map((prod) => (
                        <option key={prod.id} value={prod.id} className="bg-card">
                          {prod.nome} ({prod.unidade_medida || 'Unidade'}) — Catálogo: {formatarMoeda(prod.valor)} {prod.codigo_sku ? `[${prod.codigo_sku}]` : ''}
                        </option>
                      ))
                    ) : (
                      <option value="" className="bg-card">
                        Nenhum produto encontrado com este nome
                      </option>
                    )}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="text-muted-foreground text-[10px] block mb-0.5">
                    Quantidade
                  </label>
                  <Input
                    type="number"
                    min="1"
                    value={quantidade}
                    onChange={(e) => setQuantidade(Math.max(1, parseInt(e.target.value) || 1))}
                    className="h-8 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="text-muted-foreground text-[10px] block mb-0.5">
                    Valor Unitário Negociado (R$)
                  </label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    value={valorUnitarioCustom}
                    onChange={(e) => setValorUnitarioCustom(parseFloat(e.target.value) || 0)}
                    className="h-8 text-xs font-mono font-medium text-emerald-400"
                    title="Altere o valor do item exclusivamente para este negócio sem alterar o cadastro geral do produto"
                  />
                </div>

                <div>
                  <label className="text-muted-foreground text-[10px] block mb-0.5">
                    Subtotal Estimado
                  </label>
                  <div className="h-8 flex items-center font-mono font-bold text-xs text-emerald-400">
                    {formatarMoeda(subtotalPrevia)}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1 border-t border-border/40">
              <button
                type="button"
                onClick={() => setAdicionandoProduto(false)}
                className="px-2.5 py-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                Cancelar
              </button>
              <Button
                size="sm"
                onClick={handleConfirmarAdicionarProduto}
                disabled={salvandoAcao || catalogoProdutos.length === 0 || !produtoSelecionadoId}
                className="bg-[#E42358] hover:bg-[#c91848] text-white text-xs h-7 px-3"
              >
                {salvandoAcao ? (
                  <>
                    <Loader2 className="h-3 w-3 animate-spin mr-1" />
                    Salvando...
                  </>
                ) : (
                  <>
                    <Check className="h-3 w-3 mr-1" />
                    Adicionar
                  </>
                )}
              </Button>
            </div>
          </div>
        )}

        {/* Lista de Produtos Vinculados */}
        {negocio.produtos && negocio.produtos.length > 0 ? (
          <div className="space-y-2">
            {negocio.produtos.map((item) =>
              editandoItemId === item.produto_id ? (
                <div
                  key={item.produto_id}
                  className="rounded-lg border border-[#E42358]/40 bg-[#E42358]/5 p-2.5 space-y-2 animate-in fade-in-0 duration-150"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground truncate text-xs" title={item.nome}>
                      {item.nome}
                    </span>
                    <span className="text-[10px] text-muted-foreground font-mono">Editar Valor/Qtd</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-muted-foreground text-[10px] block mb-0.5">Quantidade</label>
                      <Input
                        type="number"
                        min="1"
                        value={editandoQtd}
                        onChange={(e) => setEditandoQtd(Math.max(1, parseInt(e.target.value) || 1))}
                        className="h-7 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-muted-foreground text-[10px] block mb-0.5">
                        Preço Unitário (R$)
                      </label>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        value={editandoValorUnitario}
                        onChange={(e) => setEditandoValorUnitario(parseFloat(e.target.value) || 0)}
                        className="h-7 text-xs font-mono font-medium text-emerald-400"
                        title="Altera o valor apenas neste card"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-1 border-t border-border/40">
                    <span className="font-mono text-emerald-400 font-semibold text-xs">
                      Total: {formatarMoeda((editandoQtd || 1) * (editandoValorUnitario || 0))}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditandoItemId(null)}
                        className="px-2 py-0.5 text-[11px] text-muted-foreground hover:text-foreground"
                      >
                        Cancelar
                      </button>
                      <Button
                        size="sm"
                        onClick={() => handleSalvarEdicaoItem(item.produto_id)}
                        disabled={salvandoAcao}
                        className="bg-[#E42358] hover:bg-[#c91848] text-white text-[11px] h-6 px-2.5"
                      >
                        {salvandoAcao ? (
                          <Loader2 className="h-3 w-3 animate-spin mr-1" />
                        ) : (
                          <Check className="h-3 w-3 mr-1" />
                        )}
                        Salvar
                      </Button>
                    </div>
                  </div>
                </div>
              ) : (
                <div
                  key={item.produto_id}
                  className="group rounded-lg border border-border/60 bg-muted/20 p-2.5 space-y-1.5 transition-colors hover:border-border"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground truncate" title={item.nome}>
                      {item.nome}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="font-mono text-emerald-400 font-semibold text-xs mr-1">
                        {formatarMoeda(item.subtotal || item.quantidade * item.valor_unitario)}
                      </span>
                      <button
                        onClick={() => handleIniciarEdicaoItem(item)}
                        className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                        title="Editar quantidade ou valor negociado deste item"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => handleRemoverProduto(item.produto_id)}
                        disabled={removendoId === item.produto_id}
                        className="p-1 rounded text-muted-foreground hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                        title="Excluir este produto do negócio"
                      >
                        {removendoId === item.produto_id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-rose-500" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground font-mono">
                    <span>Qtd: {item.quantidade}</span>
                    <span>Unit: {formatarMoeda(item.valor_unitario)}</span>
                  </div>
                </div>
              )
            )}
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-border/60 p-3 text-center text-muted-foreground text-[11px]">
            Nenhum produto cadastrado neste negócio.
          </div>
        )}
      </div>

      <ModalCadastrarProdutoRapido
        open={modalCadastrarProdutoAberto}
        onOpenChange={setModalCadastrarProdutoAberto}
        onProdutoCriado={handleProdutoCriadoRapido}
      />

      <ModalCatalogoProdutosResumido
        open={modalVerCatalogoAberto}
        onOpenChange={setModalVerCatalogoAberto}
        onSelecionarProduto={(prod) => {
          handleTrocarProdutoSelecionado(prod.id);
          setAdicionandoProduto(true);
        }}
      />
    </div>
  );
}
