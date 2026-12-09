'use client';

import * as React from 'react';
import {
  Dialog,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  FileDown,
  Printer,
  Share2,
  X,
  Check,
  Loader2,
  Edit3,
  Package,
  Clock,
  ShieldCheck,
  Award,
  Mail,
  Save,
  CopyPlus,
  Lock,
  CheckCircle2,
  AlertCircle,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  type Negocio,
  type Atividade,
  type Produto,
  type PropostaComercial,
  type PropostaSnapshot,
  type StatusProposta,
  DADOS_PRODUTOS,
  OPCOES_STATUS_PROPOSTA,
} from '@/lib/mock-data';
import {
  buscarProdutosDoBanco,
  salvarPropostaNoBanco,
  exportarPropostaWordDoSnapshot,
} from '@/lib/supabase/service';
import { formatarDataHora, obterCodigoNegocio } from '@/lib/utils';

interface ModalPropostaBrindayProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  negocio?: Negocio | null;
  propostaInicial?: PropostaComercial | null;
  modoInicial?: 'novo' | 'visualizar' | 'nova_versao';
  onRegistrarAtividade?: (atividade: Atividade) => void;
  onPropostaSalva?: (proposta: PropostaComercial, atividade?: Atividade | null) => void;
  onCriarNovaVersao?: (propostaBase: PropostaComercial) => void;
}

interface ItemProdutoProposta {
  id: string;
  codigo: string;
  nome: string;
  descricao: string;
  dimensoes?: string;
  quantidade: number;
  valorUnitario: number;
  imagemUrl?: string;
}

const PRODUTOS_PADRAO_BRINDAY: ItemProdutoProposta[] = [
  {
    id: '1',
    codigo: '18501',
    nome: 'Nécessaire de Nylon',
    descricao:
      'Nécessaire multiuso em nylon resistente à água, fechamento em zíper e alça lateral de mão.',
    quantidade: 100,
    valorUnitario: 18.9,
    imagemUrl: '/proposta-template/media/image35.jpeg',
  },
  {
    id: '2',
    codigo: '03007B',
    nome: 'Mouse Pad Ergonômico',
    descricao:
      'Mouse Pad ergonômico, de construção leve em Neoprene e com apoio almofadado em espuma para punho.',
    quantidade: 100,
    valorUnitario: 19.9,
    imagemUrl: '/proposta-template/media/image36.jpeg',
  },
  {
    id: '3',
    codigo: '14092N',
    nome: 'Caderneta Emborrachada',
    descricao:
      'Caderneta emborrachada com porta caneta elástico em nylon, marcador de página em cetim e fita elástica.',
    dimensoes: 'Altura: 21,2 cm | Largura: 14 cm',
    quantidade: 100,
    valorUnitario: 24.9,
    imagemUrl: '/proposta-template/media/image37.jpeg',
  },
  {
    id: '4',
    codigo: '14949',
    nome: 'Caneta Metal Touch',
    descricao:
      'Caneta metálica com touch screen com acabamento emborrachado, carga esferográfica azul 1.0mm e acionamento por clique.',
    quantidade: 200,
    valorUnitario: 3.9,
    imagemUrl: '/proposta-template/media/image44.png',
  },
];

function rotuloStatusProposta(status: StatusProposta): string {
  return OPCOES_STATUS_PROPOSTA.find((item) => item.valor === status)?.label || status;
}

export function ModalPropostaBrinday({
  open,
  onOpenChange,
  negocio,
  propostaInicial = null,
  modoInicial = 'novo',
  onRegistrarAtividade,
  onPropostaSalva,
  onCriarNovaVersao,
}: ModalPropostaBrindayProps) {
  const [modoAtual, setModoAtual] = React.useState<'novo' | 'visualizar' | 'nova_versao'>(
    modoInicial
  );
  const [propostaAtiva, setPropostaAtiva] = React.useState<PropostaComercial | null>(
    propostaInicial
  );
  const [versaoOrigemNova, setVersaoOrigemNova] = React.useState<number | null>(null);

  const [salvandoProposta, setSalvandoProposta] = React.useState(false);
  const [exportandoWord, setExportandoWord] = React.useState(false);
  const [copiadoWhatsApp, setCopiadoWhatsApp] = React.useState(false);
  const [modoEdicao, setModoEdicao] = React.useState(false);
  const [catalogoDisponivel, setCatalogoDisponivel] = React.useState<Produto[]>(DADOS_PRODUTOS);
  const [produtoSelecionadoCatalogo, setProdutoSelecionadoCatalogo] = React.useState('');
  const [mensagemFeedback, setMensagemFeedback] = React.useState<{
    tipo: 'sucesso' | 'erro';
    texto: string;
  } | null>(null);

  const numeroOrcamentoInicial = React.useMemo(() => {
    if (propostaInicial?.numero_proposta) return propostaInicial.numero_proposta;
    if (propostaInicial?.dados_snapshot?.numeroCard) {
      return propostaInicial.dados_snapshot.numeroCard;
    }
    if (negocio) return obterCodigoNegocio(negocio);
    return '#1001';
  }, [propostaInicial, negocio]);

  const [numeroOrcamento, setNumeroOrcamento] = React.useState(numeroOrcamentoInicial);
  const [dataProposta, setDataProposta] = React.useState(
    new Date().toLocaleDateString('pt-BR')
  );

  // Dados do Cliente / Emissor
  const [vendedor, setVendedor] = React.useState(
    negocio?.responsavel_nome || 'Carlos Eduardo Moreira'
  );
  const [empresaNome, setEmpresaNome] = React.useState(
    negocio?.empresa_nome || negocio?.lead_empresa || 'Cliente BrinDay'
  );
  const [empresaDoc, setEmpresaDoc] = React.useState(
    (negocio?.campos_personalizados?.cnpj as string) ||
      (negocio?.campos_personalizados?.cpf as string) ||
      'Não informado'
  );
  const [empresaEndereco, setEmpresaEndereco] = React.useState(
    (negocio?.campos_personalizados?.endereco as string) || 'São Paulo - SP'
  );
  const [contatoNome, setContatoNome] = React.useState(
    negocio?.contato_nome || negocio?.lead_nome || 'A/C Departamento de Compras'
  );
  const [contatoTelefone, setContatoTelefone] = React.useState(
    negocio?.contato_whatsapp ||
      (negocio?.campos_personalizados?.celular as string) ||
      negocio?.lead_celular ||
      ''
  );
  const [contatoEmail, setContatoEmail] = React.useState(
    negocio?.contato_email ||
      (negocio?.campos_personalizados?.email as string) ||
      negocio?.lead_email ||
      ''
  );

  // Condições Comerciais Editáveis
  const [freteValor, setFreteValor] = React.useState<number>(0);
  const [tipoFrete, setTipoFrete] = React.useState('FOB - Por conta do cliente');
  const [formaPagamento, setFormaPagamento] = React.useState(
    '50% de entrada no pedido e 50% no faturamento (ou à vista via Pix)'
  );
  const [prazoEntrega, setPrazoEntrega] = React.useState(
    '7 a 10 dias úteis após aprovação do layout virtual'
  );
  const [validadeProposta, setValidadeProposta] = React.useState('7 dias úteis');
  const [faturamento, setFaturamento] = React.useState('BrinDay Personalizados Ltda.');
  const [observacoes, setObservacoes] = React.useState(
    'Personalização conforme layout virtual aprovado. Amostra física sob consulta.'
  );

  // Produtos da Proposta
  const [produtos, setProdutos] = React.useState<ItemProdutoProposta[]>(PRODUTOS_PADRAO_BRINDAY);

  const aplicarSnapshotNosCampos = React.useCallback(
    (snap: PropostaSnapshot, manterDataSnapshot: boolean) => {
      setNumeroOrcamento(snap.numeroCard || numeroOrcamentoInicial);
      setDataProposta(
        manterDataSnapshot && snap.data ? snap.data : new Date().toLocaleDateString('pt-BR')
      );
      setVendedor(snap.vendedor || 'Equipe Comercial');
      setEmpresaNome(snap.empresaNome || 'Cliente BrinDay');
      setEmpresaDoc(snap.empresaDoc || 'Não informado');
      setEmpresaEndereco(snap.empresaEndereco || 'São Paulo - SP');
      setContatoNome(snap.contatoNome || 'A/C Departamento de Compras');
      setContatoTelefone(snap.contatoTelefone || '');
      setContatoEmail(snap.contatoEmail || '');
      setFreteValor(Number(snap.freteValor) || 0);
      setTipoFrete(snap.tipoFrete || 'FOB - Por conta do cliente');
      setFormaPagamento(
        snap.formaPagamento ||
          '50% de entrada no pedido e 50% no faturamento (ou à vista via Pix)'
      );
      setPrazoEntrega(
        snap.prazoEntrega || '7 a 10 dias úteis após aprovação do layout virtual'
      );
      setValidadeProposta(snap.validadeProposta || '7 dias úteis');
      setFaturamento(snap.faturamento || 'BrinDay Personalizados Ltda.');
      setObservacoes(
        snap.observacoes ||
          'Personalização conforme layout virtual aprovado. Amostra física sob consulta.'
      );
      setProdutos(
        Array.isArray(snap.produtos) && snap.produtos.length > 0
          ? snap.produtos.map((item, idx) => ({
              id: item.id || String(idx + 1),
              codigo: item.codigo || `SKU-${String(idx + 1).padStart(3, '0')}`,
              nome: item.nome || 'Item Comercial',
              descricao:
                item.descricao ||
                'Produto / serviço personalizado conforme negociação comercial.',
              dimensoes: item.dimensoes,
              quantidade: Number(item.quantidade) || 1,
              valorUnitario: Number(item.valorUnitario) || 0,
              imagemUrl: item.imagemUrl,
            }))
          : PRODUTOS_PADRAO_BRINDAY
      );
    },
    [numeroOrcamentoInicial]
  );

  // Hidrata modal ao abrir (respeitando snapshot imutável quando houver propostaInicial)
  React.useEffect(() => {
    if (!open) return;

    setMensagemFeedback(null);
    const modoEfetivo = modoInicial || 'novo';
    setModoAtual(modoEfetivo);

    // Carrega catálogo para eventual adição manual de itens no editor
    buscarProdutosDoBanco()
      .then((catalogo) => {
        if (catalogo && catalogo.length > 0) {
          setCatalogoDisponivel(catalogo);
        }
      })
      .catch(() => {
        // mantém fallback local
      });

    if (propostaInicial && (modoEfetivo === 'visualizar' || modoEfetivo === 'nova_versao')) {
      setPropostaAtiva(modoEfetivo === 'visualizar' ? propostaInicial : null);
      setVersaoOrigemNova(modoEfetivo === 'nova_versao' ? propostaInicial.versao : null);
      setModoEdicao(modoEfetivo === 'nova_versao');
      aplicarSnapshotNosCampos(
        propostaInicial.dados_snapshot,
        modoEfetivo === 'visualizar'
      );
      return;
    }

    // Modo 'novo' a partir do card da oportunidade
    setPropostaAtiva(null);
    setVersaoOrigemNova(null);
    setModoEdicao(false);
    setNumeroOrcamento(negocio ? obterCodigoNegocio(negocio) : '#1001');
    setDataProposta(new Date().toLocaleDateString('pt-BR'));

    if (!negocio) return;

    setVendedor(negocio.responsavel_nome || 'Carlos Eduardo Moreira');
    setEmpresaNome(negocio.empresa_nome || negocio.lead_empresa || 'Cliente BrinDay');
    setEmpresaDoc(
      (negocio.campos_personalizados?.cnpj as string) ||
        (negocio.campos_personalizados?.cpf as string) ||
        'Não informado'
    );
    setEmpresaEndereco(
      (negocio.campos_personalizados?.endereco as string) || 'São Paulo - SP'
    );
    setContatoNome(
      negocio.contato_nome || negocio.lead_nome || 'A/C Departamento de Compras'
    );
    setContatoTelefone(
      negocio.contato_whatsapp ||
        (negocio.campos_personalizados?.celular as string) ||
        negocio.lead_celular ||
        ''
    );
    setContatoEmail(
      negocio.contato_email ||
        (negocio.campos_personalizados?.email as string) ||
        negocio.lead_email ||
        ''
    );

    // Reset condições comerciais padrão para nova emissão
    setFreteValor(0);
    setTipoFrete('FOB - Por conta do cliente');
    setFormaPagamento(
      '50% de entrada no pedido e 50% no faturamento (ou à vista via Pix)'
    );
    setPrazoEntrega('7 a 10 dias úteis após aprovação do layout virtual');
    setValidadeProposta('7 dias úteis');
    setFaturamento('BrinDay Personalizados Ltda.');
    setObservacoes(
      'Personalização conforme layout virtual aprovado. Amostra física sob consulta.'
    );

    buscarProdutosDoBanco()
      .then((catalogo) => {
        const catalogoCompleto =
          catalogo && catalogo.length > 0 ? catalogo : DADOS_PRODUTOS;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const negocioComVinculados = negocio as Negocio & { produtos_vinculados?: any[] };
        const prodsCard =
          negocio.produtos && negocio.produtos.length > 0
            ? negocio.produtos
            : negocioComVinculados.produtos_vinculados &&
                negocioComVinculados.produtos_vinculados.length > 0
              ? negocioComVinculados.produtos_vinculados
              : [];

        if (prodsCard.length > 0) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const mapeados = prodsCard.map((p: any, idx: number) => {
            const pId = p.produto_id || p.id;
            const itemCat =
              catalogoCompleto.find(
                (c) =>
                  c.id === pId ||
                  c.nome.toLowerCase().trim() ===
                    (p.nome || p.nome_produto || '').toLowerCase().trim()
              ) ||
              DADOS_PRODUTOS.find(
                (c) =>
                  c.id === pId ||
                  c.nome.toLowerCase().trim() ===
                    (p.nome || p.nome_produto || '').toLowerCase().trim()
              );

            const valorUn =
              typeof p.valor_unitario === 'number' && p.valor_unitario > 0
                ? p.valor_unitario
                : typeof p.valorUnitario === 'number' && p.valorUnitario > 0
                  ? p.valorUnitario
                  : itemCat?.valor ||
                    (p.subtotal && p.quantidade ? p.subtotal / p.quantidade : 0);

            return {
              id: pId || String(idx + 1),
              codigo:
                itemCat?.codigo_sku ||
                p.codigo_sku ||
                p.codigo ||
                `SKU-${String(idx + 1).padStart(3, '0')}`,
              nome: p.nome || p.nome_produto || itemCat?.nome || 'Item do Negócio',
              descricao:
                itemCat?.descricao ||
                p.descricao ||
                'Produto / serviço personalizado conforme negociação comercial.',
              dimensoes: p.dimensoes || undefined,
              quantidade: Number(p.quantidade) || 1,
              valorUnitario: Number(valorUn) || 0,
              imagemUrl: p.imagemUrl || p.imagem_url || itemCat?.imagem_url || undefined,
            };
          });
          setProdutos(mapeados);
        } else {
          setProdutos(PRODUTOS_PADRAO_BRINDAY);
        }
      })
      .catch(() => {
        if (negocio.produtos && negocio.produtos.length > 0) {
          setProdutos(
            negocio.produtos.map((p, idx) => {
              const itemCat = DADOS_PRODUTOS.find(
                (c) =>
                  c.id === p.produto_id ||
                  c.nome.toLowerCase().trim() === p.nome.toLowerCase().trim()
              );
              return {
                id: p.produto_id || String(idx + 1),
                codigo: itemCat?.codigo_sku || `SKU-${String(idx + 1).padStart(3, '0')}`,
                nome: p.nome,
                descricao:
                  itemCat?.descricao ||
                  'Produto / serviço personalizado conforme negociação comercial.',
                quantidade: Number(p.quantidade) || 1,
                valorUnitario: Number(p.valor_unitario) || 0,
                imagemUrl: itemCat?.imagem_url,
              };
            })
          );
        } else {
          setProdutos(PRODUTOS_PADRAO_BRINDAY);
        }
      });
  }, [open, negocio, propostaInicial, modoInicial, aplicarSnapshotNosCampos]);

  const subtotal = React.useMemo(() => {
    return produtos.reduce((acc, item) => acc + item.quantidade * item.valorUnitario, 0);
  }, [produtos]);

  const totalGeral = subtotal + freteValor;

  const formatarMoeda = (val: number) => {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    }).format(val);
  };

  const construirSnapshotAtual = (): PropostaSnapshot => ({
    numeroCard: numeroOrcamento,
    data: dataProposta,
    vendedor,
    empresaNome,
    empresaDoc,
    empresaEndereco,
    contatoNome,
    contatoTelefone,
    contatoEmail,
    subtotal: Number(subtotal.toFixed(2)),
    freteValor: Number(freteValor) || 0,
    tipoFrete,
    totalGeral: Number(totalGeral.toFixed(2)),
    formaPagamento,
    prazoEntrega,
    validadeProposta,
    faturamento,
    observacoes,
    produtos: produtos.map((p) => ({
      id: p.id,
      codigo: p.codigo,
      nome: p.nome,
      descricao: p.descricao,
      dimensoes: p.dimensoes,
      quantidade: Number(p.quantidade) || 1,
      valorUnitario: Number(p.valorUnitario) || 0,
      subtotal: Number(((Number(p.quantidade) || 1) * (Number(p.valorUnitario) || 0)).toFixed(2)),
      imagemUrl: p.imagemUrl,
    })),
  });

  // Ação ÚNICA para gravar versão no histórico (conforme solicitação do usuário)
  const handleSalvarProposta = async () => {
    const negocioIdAlvo = negocio?.id || propostaInicial?.negocio_id;
    if (!negocioIdAlvo) {
      setMensagemFeedback({
        tipo: 'erro',
        texto: 'Esta proposta não possui uma oportunidade vinculada para versionamento.',
      });
      return;
    }

    setSalvandoProposta(true);
    setMensagemFeedback(null);
    try {
      const snapshot = construirSnapshotAtual();
      const { proposta, atividade } = await salvarPropostaNoBanco({
        negocio_id: negocioIdAlvo,
        empresa_id: negocio?.empresa_id || propostaInicial?.empresa_id || null,
        contato_id: negocio?.contato_id || propostaInicial?.contato_id || null,
        numero_proposta: numeroOrcamento,
        status: 'emitida',
        dados_snapshot: snapshot,
      });

      setPropostaAtiva(proposta);
      setModoAtual('visualizar');
      setModoEdicao(false);
      setVersaoOrigemNova(null);
      aplicarSnapshotNosCampos(proposta.dados_snapshot, true);

      setMensagemFeedback({
        tipo: 'sucesso',
        texto: `Proposta ${proposta.numero_proposta} (v${proposta.versao}) salva no histórico com sucesso!`,
      });

      if (onPropostaSalva) {
        onPropostaSalva(proposta, atividade);
      }
    } catch (err) {
      setMensagemFeedback({
        tipo: 'erro',
        texto:
          err instanceof Error
            ? err.message
            : 'Erro ao salvar a proposta no histórico.',
      });
    } finally {
      setSalvandoProposta(false);
    }
  };

  const handleIniciarNovaVersaoDaAtual = () => {
    if (!propostaAtiva) return;
    if (onCriarNovaVersao) {
      onCriarNovaVersao(propostaAtiva);
      return;
    }
    setVersaoOrigemNova(propostaAtiva.versao);
    aplicarSnapshotNosCampos(propostaAtiva.dados_snapshot, false);
    setPropostaAtiva(null);
    setModoAtual('nova_versao');
    setModoEdicao(true);
    setMensagemFeedback(null);
  };

  const handleAtualizarItem = (
    itemId: string,
    campo: 'quantidade' | 'valorUnitario' | 'descricao',
    valor: string | number
  ) => {
    setProdutos((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item;
        if (campo === 'quantidade') {
          return { ...item, quantidade: Math.max(1, Number(valor) || 1) };
        }
        if (campo === 'valorUnitario') {
          return { ...item, valorUnitario: Math.max(0, Number(valor) || 0) };
        }
        return { ...item, descricao: String(valor) };
      })
    );
  };

  const handleAdicionarItemDoCatalogo = () => {
    if (!produtoSelecionadoCatalogo) return;
    const prod = catalogoDisponivel.find((p) => p.id === produtoSelecionadoCatalogo);
    if (!prod) return;

    setProdutos((prev) => [
      ...prev,
      {
        id: `${prod.id}-${Date.now()}`,
        codigo: prod.codigo_sku || `SKU-${String(prev.length + 1).padStart(3, '0')}`,
        nome: prod.nome,
        descricao:
          prod.descricao ||
          'Produto / serviço personalizado conforme negociação comercial.',
        quantidade: 1,
        valorUnitario: Number(prod.valor) || 0,
        imagemUrl: prod.imagem_url,
      },
    ]);
    setProdutoSelecionadoCatalogo('');
  };

  const handleRemoverItem = (itemId: string) => {
    setProdutos((prev) => (prev.length > 1 ? prev.filter((item) => item.id !== itemId) : prev));
  };

  // 1. Exportação direta para Word (.docx) — NÃO salva versão no histórico
  const handleBaixarWord = async () => {
    setExportandoWord(true);
    try {
      const snapshot = construirSnapshotAtual();
      await exportarPropostaWordDoSnapshot(snapshot, propostaAtiva?.versao);

      if (onRegistrarAtividade && negocio?.id && modoAtual !== 'visualizar') {
        onRegistrarAtividade({
          id: `ativ-prop-${Date.now()}`,
          negocio_id: negocio.id,
          tipo: 'nota',
          titulo: `📄 Proposta Comercial BrinDay baixada em Word (.docx) para ${empresaNome} (Total: ${formatarMoeda(totalGeral)})`,
          concluida_em: new Date().toISOString(),
          criado_por: vendedor,
          criado_em: new Date().toISOString(),
        });
      }
    } catch (err) {
      console.error(err);
      alert('Não foi possível gerar a proposta Word. Tente imprimir em PDF.');
    } finally {
      setExportandoWord(false);
    }
  };

  // 2. Impressão / Salvar em PDF nativo do navegador via iframe isolado — NÃO salva versão no histórico
  const handleImprimirPDF = () => {
    try {
      const area = document.getElementById('area-impressao-proposta');
      if (!area) {
        window.print();
        return;
      }

      const existingIframe = document.getElementById('iframe-impressao-proposta');
      if (existingIframe) {
        existingIframe.remove();
      }

      const iframe = document.createElement('iframe');
      iframe.id = 'iframe-impressao-proposta';
      iframe.style.position = 'fixed';
      iframe.style.top = '-9999px';
      iframe.style.left = '-9999px';
      iframe.style.width = '800px';
      iframe.style.height = '1131px';
      iframe.style.border = 'none';
      iframe.style.zIndex = '-1';
      document.body.appendChild(iframe);

      const doc = iframe.contentWindow?.document;
      if (!doc) {
        window.print();
        return;
      }

      let compiledCss = '';
      const fallbackLinks: string[] = [];
      for (const sheet of Array.from(document.styleSheets)) {
        try {
          const rules = Array.from(sheet.cssRules || []);
          compiledCss += rules.map((r) => r.cssText).join('\n') + '\n';
        } catch {
          if (sheet.href) {
            fallbackLinks.push(`<link rel="stylesheet" href="${sheet.href}" />`);
          }
        }
      }

      doc.open();
      doc.write(`
        <!DOCTYPE html>
        <html lang="pt-BR">
          <head>
            <meta charset="utf-8" />
            <base href="${window.location.origin}/" />
            <title>Proposta Comercial BrinDay - ${numeroOrcamento}${propostaAtiva ? ` v${propostaAtiva.versao}` : ''}</title>
            ${fallbackLinks.join('\n')}
            <style>${compiledCss}</style>
            <style>
              @page {
                size: A4 portrait;
                margin: 0;
              }
              * {
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
                color-adjust: exact !important;
                box-sizing: border-box;
              }
              html, body.iframe-impressao {
                margin: 0 !important;
                padding: 0 !important;
                background: #ffffff !important;
                width: 800px !important;
                height: auto !important;
                overflow: visible !important;
              }
              @media print {
                html, body.iframe-impressao {
                  zoom: 0.992;
                }
              }
              body.iframe-impressao #area-impressao-proposta {
                display: block !important;
                width: 800px !important;
                max-width: 800px !important;
                margin: 0 !important;
                padding: 0 !important;
                space-y: 0 !important;
              }
              body.iframe-impressao .page-a4 {
                width: 800px !important;
                height: 1131px !important;
                min-height: 1131px !important;
                max-height: 1131px !important;
                aspect-ratio: auto !important;
                page-break-after: always !important;
                break-after: page !important;
                page-break-inside: avoid !important;
                break-inside: avoid !important;
                margin: 0 !important;
                box-shadow: none !important;
                border-radius: 0 !important;
                position: relative !important;
                overflow: hidden !important;
              }
              body.iframe-impressao .page-a4:last-child {
                page-break-after: auto !important;
                break-after: auto !important;
              }
            </style>
          </head>
          <body class="iframe-impressao">
            <div id="area-impressao-proposta" class="w-[800px] mx-auto text-zinc-900">
              ${area.innerHTML}
            </div>
          </body>
        </html>
      `);
      doc.close();

      const dispararImpressao = async () => {
        try {
          const imgs = Array.from(doc.images || []);
          await Promise.all(
            imgs.map((img) =>
              img.complete
                ? Promise.resolve()
                : new Promise<void>((res) => {
                    img.onload = () => res();
                    img.onerror = () => res();
                    setTimeout(res, 1500);
                  })
            )
          );
          if (doc.fonts?.ready) {
            await doc.fonts.ready;
          }
        } catch {
          // Segue mesmo se alguma fonte/imagem demorar
        }
        setTimeout(() => {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
          setTimeout(() => {
            iframe.remove();
          }, 5000);
        }, 300);
      };

      if (doc.readyState === 'complete') {
        dispararImpressao();
      } else {
        iframe.onload = dispararImpressao;
        setTimeout(dispararImpressao, 900);
      }

      if (onRegistrarAtividade && negocio?.id && modoAtual !== 'visualizar') {
        onRegistrarAtividade({
          id: `ativ-pdf-${Date.now()}`,
          negocio_id: negocio.id,
          tipo: 'nota',
          titulo: `🖨️ Proposta Comercial BrinDay visualizada/impressa em PDF (${formatarMoeda(totalGeral)})`,
          concluida_em: new Date().toISOString(),
          criado_por: vendedor,
          criado_em: new Date().toISOString(),
        });
      }
    } catch (e) {
      console.error('Erro na impressão por iframe, acionando fallback:', e);
      window.print();
    }
  };

  // 3. Compartilhar resumo da proposta via WhatsApp — NÃO salva versão no histórico
  const handleCompartilharWhatsApp = () => {
    const textoMensagem =
      `*PROPOSTA COMERCIAL BRINDAY* 🎁\n` +
      `*Orçamento:* ${numeroOrcamento}${propostaAtiva ? ` (v${propostaAtiva.versao})` : ''}\n` +
      `*Cliente:* ${empresaNome}\n` +
      `*A/C:* ${contatoNome}\n\n` +
      `*ITENS DO ORÇAMENTO:*\n` +
      produtos
        .map(
          (p, i) =>
            `${i + 1}. ${p.nome} (${p.quantidade} un) - ${formatarMoeda(
              p.quantidade * p.valorUnitario
            )}`
        )
        .join('\n') +
      `\n\n*SUBTOTAL:* ${formatarMoeda(subtotal)}\n` +
      `*FRETE:* ${freteValor > 0 ? `${formatarMoeda(freteValor)} (${tipoFrete})` : tipoFrete}\n` +
      `*TOTAL:* ${formatarMoeda(totalGeral)}\n\n` +
      `*Pagamento:* ${formaPagamento}\n` +
      `*Prazo de Entrega:* ${prazoEntrega}\n` +
      `*Validade:* ${validadeProposta}\n\n` +
      `_BrinDay Personalizados - Todos os dias são motivos para celebrar!_`;

    navigator.clipboard.writeText(textoMensagem);
    setCopiadoWhatsApp(true);
    setTimeout(() => setCopiadoWhatsApp(false), 3000);

    const foneLimpo = (contatoTelefone || '').replace(/\D/g, '');
    if (foneLimpo.length >= 10) {
      const urlWhats = `https://wa.me/55${foneLimpo}?text=${encodeURIComponent(textoMensagem)}`;
      window.open(urlWhats, '_blank');
    }
  };

  const produtosPagina3 = produtos.slice(0, 3);
  const produtosPagina4 = produtos.slice(3);
  const exibirPagina4Separada = produtosPagina4.length > 0;
  const totalPaginas = exibirPagina4Separada ? 5 : 4;
  const somenteLeitura = modoAtual === 'visualizar';

  const renderResumoEComerciais = (compacto = false) => (
    <div className={compacto ? 'space-y-3 pt-3 border-t border-zinc-200' : 'space-y-4'}>
      <div className="flex justify-end">
        <div
          className={`w-full sm:w-72 rounded-xl bg-zinc-50 border border-zinc-200 text-xs shadow-sm ${
            compacto ? 'space-y-1.5 p-3' : 'space-y-2 p-3.5'
          }`}
        >
          <div className="flex justify-between text-zinc-600">
            <span>SUBTOTAL:</span>
            <strong className="text-zinc-900">{formatarMoeda(subtotal)}</strong>
          </div>
          <div className="flex justify-between text-zinc-600 gap-2">
            <span>FRETE:</span>
            <strong className="text-zinc-900 text-right">
              {freteValor > 0 ? `${formatarMoeda(freteValor)} (${tipoFrete})` : tipoFrete}
            </strong>
          </div>
          <div
            className={`flex justify-between text-sm font-black text-[#034550] border-t-2 border-[#D4EF2E] ${
              compacto ? 'pt-1.5' : 'pt-2'
            }`}
          >
            <span>TOTAL GERAL:</span>
            <span className="text-[#84a900] text-base">{formatarMoeda(totalGeral)}</span>
          </div>
        </div>
      </div>

      <div
        className={`grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px] text-zinc-600 ${
          compacto ? '' : 'pt-2'
        }`}
      >
        <div
          className={`p-3 rounded-xl bg-zinc-50 border border-zinc-200 ${
            compacto ? 'space-y-1' : 'space-y-1.5'
          }`}
        >
          <strong className="text-[#034550] font-bold block text-xs">
            Formas de Pagamento & Frete
          </strong>
          <p>• <strong>Pagamento:</strong> {formaPagamento}</p>
          <p>• <strong>Prazo de Entrega:</strong> {prazoEntrega}</p>
          <p>• <strong>Meio de Envio:</strong> {tipoFrete}</p>
        </div>
        <div
          className={`p-3 rounded-xl bg-zinc-50 border border-zinc-200 ${
            compacto ? 'space-y-1' : 'space-y-1.5'
          }`}
        >
          <strong className="text-[#034550] font-bold block text-xs">
            Informações Adicionais
          </strong>
          <p>• <strong>Validade da Proposta:</strong> {validadeProposta}</p>
          <p>• <strong>Faturamento:</strong> {faturamento}</p>
          <p>• <strong>Observações:</strong> {observacoes}</p>
        </div>
      </div>
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <div className="modal-proposta-overlay fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-sm animate-in fade-in-0">
        <div className="modal-proposta-container relative flex flex-col h-[94vh] w-full max-w-5xl rounded-2xl border border-zinc-700 bg-zinc-950 text-zinc-100 shadow-2xl overflow-hidden">
          {/* Header Superior com Ações */}
          <div className="imprimir-ocultar flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 bg-[#034550] px-4 py-3 text-white">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-lg bg-[#D4EF2E] flex items-center justify-center text-[#034550] font-black text-lg shadow-sm">
                B
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-sm sm:text-base font-bold tracking-tight text-white">
                    Proposta Comercial BrinDay
                  </h2>
                  <span className="rounded bg-[#D4EF2E] px-1.5 py-0.2 text-[10px] font-bold text-[#034550]">
                    {numeroOrcamento}
                  </span>
                  {propostaAtiva ? (
                    <span className="rounded bg-white/15 border border-white/25 px-1.5 py-0.2 text-[10px] font-bold text-white font-mono">
                      v{propostaAtiva.versao} •{' '}
                      {propostaAtiva.versao_atual ? 'Versão atual' : 'Versão anterior'}
                    </span>
                  ) : modoAtual === 'nova_versao' && versaoOrigemNova ? (
                    <span className="rounded bg-amber-400/20 border border-amber-300/40 px-1.5 py-0.2 text-[10px] font-semibold text-amber-200">
                      Nova versão (base v{versaoOrigemNova})
                    </span>
                  ) : null}
                </div>
                <p className="text-xs text-zinc-200 truncate max-w-[280px] sm:max-w-md">
                  {empresaNome} • {totalPaginas} Páginas Oficiais BrinDay
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!somenteLeitura ? (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setModoEdicao(!modoEdicao)}
                    className="h-8 text-xs bg-white/10 hover:bg-white/20 border-white/20 text-white"
                  >
                    <Edit3 className="h-3.5 w-3.5 mr-1" />
                    {modoEdicao ? 'Ocultar Edição' : 'Editar Dados'}
                  </Button>

                  <Button
                    size="sm"
                    onClick={handleSalvarProposta}
                    disabled={salvandoProposta}
                    className="h-8 text-xs bg-emerald-500 hover:bg-emerald-600 text-white font-bold shadow-md"
                  >
                    {salvandoProposta ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                        Salvando...
                      </>
                    ) : (
                      <>
                        <Save className="h-3.5 w-3.5 mr-1" />
                        Salvar Proposta
                      </>
                    )}
                  </Button>
                </>
              ) : (
                <Button
                  size="sm"
                  onClick={handleIniciarNovaVersaoDaAtual}
                  className="h-8 text-xs bg-amber-500 hover:bg-amber-600 text-zinc-950 font-bold shadow-md"
                >
                  <CopyPlus className="h-3.5 w-3.5 mr-1" />
                  Nova Versão a partir desta
                </Button>
              )}

              <Button
                size="sm"
                onClick={handleBaixarWord}
                disabled={exportandoWord}
                className="h-8 text-xs bg-[#D4EF2E] hover:bg-[#bfe01c] text-[#034550] font-bold shadow-md"
              >
                {exportandoWord ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                    Gerando Word...
                  </>
                ) : (
                  <>
                    <FileDown className="h-3.5 w-3.5 mr-1" />
                    Baixar Word (.docx)
                  </>
                )}
              </Button>

              <Button
                size="sm"
                onClick={handleImprimirPDF}
                className="h-8 text-xs bg-[#0284c7] hover:bg-[#0369a1] text-white"
              >
                <Printer className="h-3.5 w-3.5 mr-1" />
                Imprimir / PDF
              </Button>

              <Button
                size="sm"
                onClick={handleCompartilharWhatsApp}
                className="h-8 text-xs bg-[#10b981] hover:bg-[#059669] text-white"
              >
                {copiadoWhatsApp ? (
                  <>
                    <Check className="h-3.5 w-3.5 mr-1" />
                    Copiado!
                  </>
                ) : (
                  <>
                    <Share2 className="h-3.5 w-3.5 mr-1" />
                    WhatsApp
                  </>
                )}
              </Button>

              <button
                onClick={() => onOpenChange(false)}
                className="p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition-colors"
                title="Fechar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Banner de Consulta Histórica / Imutabilidade */}
          {somenteLeitura && propostaAtiva && (
            <div className="imprimir-ocultar flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 bg-zinc-900/95 px-4 py-2 text-xs">
              <div className="flex items-center gap-2 text-zinc-200 flex-wrap">
                <span className="inline-flex items-center gap-1 rounded-md bg-zinc-800 px-2 py-0.5 text-[11px] font-semibold text-amber-300 border border-zinc-700">
                  <Lock className="h-3 w-3" />
                  Registro Imutável
                </span>
                <span>
                  Versão <strong>v{propostaAtiva.versao}</strong> (
                  {propostaAtiva.versao_atual ? 'Versão atual' : 'Versão anterior'}) • Status:{' '}
                  <strong>{rotuloStatusProposta(propostaAtiva.status)}</strong> • Emitida em{' '}
                  {formatarDataHora(propostaAtiva.criado_em)} por{' '}
                  <strong>{propostaAtiva.responsavel_nome}</strong>
                </span>
              </div>
              <span className="text-[11px] text-zinc-400">
                Para alterar condições ou valores, crie uma nova versão sem apagar esta.
              </span>
            </div>
          )}

          {/* Banner informativo para rascunho de nova versão */}
          {!somenteLeitura && modoAtual === 'nova_versao' && (
            <div className="imprimir-ocultar flex items-center justify-between gap-2 border-b border-amber-500/30 bg-amber-950/30 px-4 py-2 text-xs text-amber-200">
              <span>
                Você está preparando uma <strong>nova versão</strong> (baseada na v
                {versaoOrigemNova || 1}). Clique em <strong>Salvar Proposta</strong> para gravá-la
                preservando todas as versões anteriores no histórico.
              </span>
            </div>
          )}

          {/* Feedback de salvamento / erro */}
          {mensagemFeedback && (
            <div
              className={`imprimir-ocultar flex items-center justify-between gap-2 border-b px-4 py-2 text-xs ${
                mensagemFeedback.tipo === 'sucesso'
                  ? 'border-emerald-700/60 bg-emerald-950/60 text-emerald-200'
                  : 'border-rose-700/60 bg-rose-950/60 text-rose-200'
              }`}
            >
              <div className="flex items-center gap-2">
                {mensagemFeedback.tipo === 'sucesso' ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                ) : (
                  <AlertCircle className="h-4 w-4 text-rose-400 shrink-0" />
                )}
                <span className="font-medium">{mensagemFeedback.texto}</span>
              </div>
              <button
                type="button"
                onClick={() => setMensagemFeedback(null)}
                className="text-current/70 hover:text-current"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Drawer Superior de Edição Rápida (desabilitado no modo visualização histórica) */}
          {!somenteLeitura && modoEdicao && (
            <div className="imprimir-ocultar border-b border-zinc-800 bg-zinc-900/95 p-4 text-xs space-y-3 max-h-[42vh] overflow-y-auto animate-in slide-in-from-top-2 duration-200">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="text-[11px] font-medium text-muted-foreground">Vendedor(a)</label>
                  <Input
                    value={vendedor}
                    onChange={(e) => setVendedor(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-muted-foreground">Nome da Empresa</label>
                  <Input
                    value={empresaNome}
                    onChange={(e) => setEmpresaNome(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-muted-foreground">CNPJ/CPF</label>
                  <Input
                    value={empresaDoc}
                    onChange={(e) => setEmpresaDoc(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-muted-foreground">Endereço do Cliente</label>
                  <Input
                    value={empresaEndereco}
                    onChange={(e) => setEmpresaEndereco(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="text-[11px] font-medium text-muted-foreground">Contato / Destinatário</label>
                  <Input
                    value={contatoNome}
                    onChange={(e) => setContatoNome(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-muted-foreground">Telefone / WhatsApp</label>
                  <Input
                    value={contatoTelefone}
                    onChange={(e) => setContatoTelefone(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-muted-foreground">E-mail</label>
                  <Input
                    value={contatoEmail}
                    onChange={(e) => setContatoEmail(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-muted-foreground">Validade da Proposta</label>
                  <Input
                    value={validadeProposta}
                    onChange={(e) => setValidadeProposta(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="text-[11px] font-medium text-muted-foreground">Forma de Pagamento</label>
                  <Input
                    value={formaPagamento}
                    onChange={(e) => setFormaPagamento(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-muted-foreground">Prazo de Entrega</label>
                  <Input
                    value={prazoEntrega}
                    onChange={(e) => setPrazoEntrega(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-muted-foreground">Meio de Envio / Tipo de Frete</label>
                  <Input
                    value={tipoFrete}
                    onChange={(e) => setTipoFrete(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-muted-foreground">Valor do Frete (R$)</label>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={freteValor}
                    onChange={(e) => setFreteValor(Number(e.target.value) || 0)}
                    className="h-8 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-[11px] font-medium text-muted-foreground">Faturamento</label>
                  <Input
                    value={faturamento}
                    onChange={(e) => setFaturamento(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-[11px] font-medium text-muted-foreground">Observações Adicionais</label>
                  <Input
                    value={observacoes}
                    onChange={(e) => setObservacoes(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
              </div>

              {/* Ajuste rápido de itens da proposta (sem alterar o catálogo) */}
              <div className="pt-2 border-t border-zinc-800 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    Itens da Proposta ({produtos.length})
                  </span>
                  <div className="flex items-center gap-2">
                    <select
                      value={produtoSelecionadoCatalogo}
                      onChange={(e) => setProdutoSelecionadoCatalogo(e.target.value)}
                      className="h-7 rounded-md border border-zinc-700 bg-zinc-950 px-2 text-[11px] text-zinc-100"
                    >
                      <option value="">+ Selecionar produto do catálogo...</option>
                      {catalogoDisponivel.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.nome} ({formatarMoeda(p.valor)})
                        </option>
                      ))}
                    </select>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleAdicionarItemDoCatalogo}
                      disabled={!produtoSelecionadoCatalogo}
                      className="h-7 text-[11px] gap-1"
                    >
                      <Plus className="h-3 w-3" />
                      Adicionar
                    </Button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  {produtos.map((item) => (
                    <div
                      key={item.id}
                      className="grid grid-cols-12 gap-2 items-center rounded-lg border border-zinc-800 bg-zinc-950/70 p-2"
                    >
                      <div className="col-span-4 truncate">
                        <div className="font-semibold text-zinc-100 truncate">{item.nome}</div>
                        <div className="text-[10px] font-mono text-zinc-400">SKU: {item.codigo}</div>
                      </div>
                      <div className="col-span-3">
                        <Input
                          value={item.descricao}
                          onChange={(e) =>
                            handleAtualizarItem(item.id, 'descricao', e.target.value)
                          }
                          placeholder="Descrição"
                          className="h-7 text-[11px]"
                        />
                      </div>
                      <div className="col-span-2">
                        <Input
                          type="number"
                          min="1"
                          value={item.quantidade}
                          onChange={(e) =>
                            handleAtualizarItem(item.id, 'quantidade', e.target.value)
                          }
                          className="h-7 text-[11px]"
                          title="Quantidade"
                        />
                      </div>
                      <div className="col-span-2">
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          value={item.valorUnitario}
                          onChange={(e) =>
                            handleAtualizarItem(item.id, 'valorUnitario', e.target.value)
                          }
                          className="h-7 text-[11px]"
                          title="Valor unitário (R$)"
                        />
                      </div>
                      <div className="col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => handleRemoverItem(item.id)}
                          disabled={produtos.length <= 1}
                          className="p-1 text-zinc-400 hover:text-rose-400 disabled:opacity-30"
                          title="Remover item desta proposta"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Visualização da Proposta Formatada A4 */}
          <div className="modal-proposta-scroll flex-1 overflow-y-auto p-4 sm:p-8 bg-zinc-900/60 flex justify-center">
            <div
              id="area-impressao-proposta"
              className="w-full max-w-[800px] space-y-8 print:space-y-0 text-zinc-900"
            >
              {/* PÁGINA 1: CAPA OFICIAL BRINDAY */}
              <div className="page-a4 relative w-full aspect-[1/1.414] bg-[#034550] rounded-lg shadow-xl overflow-hidden flex flex-col justify-between p-8 sm:p-12 text-white print:shadow-none print:rounded-none print:break-after-page">
                <img
                  src="/proposta-template/media/image1.jpeg"
                  alt="Capa BrinDay"
                  className="absolute inset-0 w-full h-full object-cover"
                />

                <div className="relative z-10 flex justify-center pt-2">
                  <img
                    src="/proposta-template/media/image2.png"
                    alt="BrinDay Personalizados para sua empresa"
                    className="h-14 sm:h-16 object-contain"
                  />
                </div>

                <div className="relative z-10 mt-6 mb-auto space-y-3">
                  <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight leading-[1.08]">
                    <span className="text-[#D4EF2E] block">Proposta</span>
                    <span className="text-white block">Comercial</span>
                  </h1>
                  <div className="w-56 sm:w-72 h-1 bg-[#D4EF2E] rounded-full" />
                </div>

                <div className="relative z-10 text-center pb-2">
                  <p className="text-base sm:text-lg font-medium text-[#D4EF2E]">
                    Soluções personalizadas para sua empresa
                  </p>
                </div>
              </div>

              {/* PÁGINA 2: APRESENTAÇÃO INSTITUCIONAL & PILARES */}
              <div className="page-a4 relative w-full aspect-[1/1.414] bg-white rounded-lg shadow-xl overflow-hidden flex flex-col justify-between print:shadow-none print:rounded-none print:break-after-page">
                <div className="pointer-events-none absolute -top-12 -right-8 w-44 h-44 rounded-b-full border-[26px] border-[#D4EF2E]" />
                <div className="pointer-events-none absolute left-[-40px] top-[24%] w-[65%] h-[62%] rounded-r-[90px] border-[44px] border-zinc-100/80" />

                <div className="relative z-10 flex-1 flex flex-col px-8 sm:px-12 pt-10 sm:pt-12">
                  <div className="max-w-lg">
                    <h2 className="text-4xl sm:text-[42px] font-extrabold text-[#034550] tracking-tight leading-[1.1]">
                      Seu Orçamento
                    </h2>
                    <h2 className="text-4xl sm:text-[42px] font-extrabold text-[#D4EF2E] tracking-tight leading-[1.1]">
                      chegou!
                    </h2>
                  </div>

                  <p className="mt-4 text-sm sm:text-[15px] leading-relaxed text-[#034550] max-w-xl font-normal">
                    Na BrinDay, somos parceiros da sua empresa. Mais do que entregar brindes, criamos soluções personalizadas que comunicam o valor da sua marca, transformando cada brinde em uma extensão da sua identidade e em uma lembrança marcante para seus clientes.
                  </p>

                  <div className="relative flex-1 mt-6 flex items-center">
                    <div className="relative z-20 space-y-5 w-[44%] pb-8">
                      <div className="flex items-center gap-3.5">
                        <div className="h-14 w-14 rounded-full bg-[#034550] border-[4px] border-[#D4EF2E] flex items-center justify-center text-white shrink-0 shadow-sm">
                          <ShieldCheck className="h-6 w-6 stroke-[1.75]" />
                        </div>
                        <span className="text-xs sm:text-[13px] font-medium text-[#034550] leading-tight">
                          Atendimento<br />Personalizado
                        </span>
                      </div>

                      <div className="flex items-center gap-3.5">
                        <div className="h-14 w-14 rounded-full bg-[#034550] border-[4px] border-[#D4EF2E] flex items-center justify-center text-white shrink-0 shadow-sm">
                          <Package className="h-6 w-6 stroke-[1.75]" />
                        </div>
                        <span className="text-xs sm:text-[13px] font-medium text-[#034550] leading-tight">
                          Variedade de<br />Produtos
                        </span>
                      </div>

                      <div className="flex items-center gap-3.5">
                        <div className="h-14 w-14 rounded-full bg-[#034550] border-[4px] border-[#D4EF2E] flex items-center justify-center text-white shrink-0 shadow-sm">
                          <Award className="h-6 w-6 stroke-[1.75]" />
                        </div>
                        <span className="text-xs sm:text-[13px] font-medium text-[#034550] leading-tight">
                          Qualidade nos<br />Detalhes
                        </span>
                      </div>

                      <div className="flex items-center gap-3.5">
                        <div className="h-14 w-14 rounded-full bg-[#034550] border-[4px] border-[#D4EF2E] flex items-center justify-center text-white shrink-0 shadow-sm">
                          <Clock className="h-6 w-6 stroke-[1.75]" />
                        </div>
                        <span className="text-xs sm:text-[13px] font-medium text-[#034550] leading-tight">
                          Agilidade na<br />Entrega
                        </span>
                      </div>
                    </div>

                    <div className="absolute right-[-32px] sm:right-[-48px] bottom-0 w-[68%] h-[92%] z-10 pointer-events-none">
                      <div className="relative w-full h-full">
                        <img
                          src="/proposta-template/media/image6.png"
                          alt="Parceria BrinDay"
                          className="w-full h-full object-cover object-left-top rounded-tl-[72px]"
                        />
                        <div className="pointer-events-none absolute right-0 top-[42%] w-[62%] h-[42%] rounded-l-full border-[24px] border-r-0 border-[#D4EF2E]/85 mix-blend-multiply" />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="relative z-20 h-9 sm:h-11 bg-[#034550] w-full shrink-0" />
              </div>

              {/* PÁGINA 3: DADOS CADASTRAIS, CLIENTE & PRODUTOS (1 a 3) */}
              <div className="page-a4 relative w-full aspect-[1/1.414] bg-white rounded-lg shadow-xl overflow-hidden p-6 sm:p-10 flex flex-col justify-between print:shadow-none print:rounded-none print:break-after-page">
                <div className="space-y-4">
                  <div className="flex items-start justify-between border-b border-zinc-200 pb-3">
                    <div>
                      <h4 className="text-sm font-black text-[#034550]">BrinDay Personalizados</h4>
                      <p className="text-[10px] text-zinc-600">
                        BRINDAY PERSONALIZADOS COMERCIO DE BRINDES E SERVIÇOS GRÁFICOS LTDA.
                      </p>
                      <p className="text-[10px] text-zinc-500">
                        CNPJ: 63.942.323/0001-14 • IE: 157.068.175.110
                      </p>
                      <p className="text-[10px] text-zinc-500">
                        R. Damião Fernandes, 133 - Vila Srg. Jose de Paula, Barueri - SP, 06404-000
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="text-lg font-black text-[#034550]">
                        Brin<span className="text-[#84a900]">Day</span>
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 bg-[#034550]/5 border border-[#034550]/15 p-2.5 rounded-lg text-xs">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-zinc-400 block">Orçamento:</span>
                      <strong className="text-sm font-black text-[#034550]">
                        {numeroOrcamento}
                        {propostaAtiva ? ` (v${propostaAtiva.versao})` : ''}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-zinc-400 block">Data:</span>
                      <strong className="text-zinc-800">{dataProposta}</strong>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-zinc-400 block">Vendedor(a):</span>
                      <strong className="text-zinc-800">{vendedor}</strong>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-lg bg-zinc-50 border border-zinc-200 space-y-1">
                      <span className="text-[10px] font-bold uppercase text-[#034550] tracking-wider block">
                        Dados do Cliente:
                      </span>
                      <p className="font-bold text-zinc-900">{empresaNome}</p>
                      <p className="text-zinc-600 text-[11px]">Doc: {empresaDoc}</p>
                      <p className="text-zinc-600 text-[11px] truncate">Endereço: {empresaEndereco}</p>
                    </div>
                    <div className="p-3 rounded-lg bg-zinc-50 border border-zinc-200 space-y-1">
                      <span className="text-[10px] font-bold uppercase text-[#034550] tracking-wider block">
                        Contato:
                      </span>
                      <p className="font-bold text-zinc-900">{contatoNome}</p>
                      <p className="text-zinc-600 text-[11px]">WhatsApp/Tel: {contatoTelefone || 'Não informado'}</p>
                      <p className="text-zinc-600 text-[11px] truncate">E-mail: {contatoEmail || 'Não informado'}</p>
                    </div>
                  </div>

                  <div className="border-t-2 border-[#034550] pt-2">
                    <span className="text-sm font-black tracking-wide text-[#034550] block mb-2">
                      PRODUTOS
                    </span>
                    <div className="space-y-2.5">
                      {produtosPagina3.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-start gap-3 p-2.5 rounded-lg border border-zinc-200 bg-zinc-50/50 text-xs"
                        >
                          <div className="h-14 w-14 rounded-md bg-white border border-zinc-200 overflow-hidden flex-shrink-0 flex items-center justify-center p-1">
                            {item.imagemUrl ? (
                              <img
                                src={item.imagemUrl}
                                alt={item.nome}
                                className="h-full w-full object-contain"
                              />
                            ) : (
                              <Package className="h-5 w-5 text-zinc-400" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0 space-y-0.5">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-zinc-900">{item.nome}</span>
                              <span className="font-mono text-[10px] text-[#034550] font-semibold bg-[#034550]/10 px-1.5 py-0.2 rounded">
                                SKU: {item.codigo}
                              </span>
                            </div>
                            <p className="text-[11px] text-zinc-600 line-clamp-2 leading-relaxed">
                              {item.descricao}
                            </p>
                          </div>
                          <div className="text-right flex-shrink-0 space-y-0.5 pl-2 border-l border-zinc-200">
                            <span className="text-[10px] text-zinc-500 block">Qtd: {item.quantidade}</span>
                            <span className="text-xs font-bold text-zinc-900 block">
                              {formatarMoeda(item.valorUnitario)}
                            </span>
                            <span className="text-[10px] text-[#84a900] font-semibold block">
                              Total: {formatarMoeda(item.quantidade * item.valorUnitario)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {!exibirPagina4Separada && renderResumoEComerciais(true)}
                </div>

                <div className="border-t border-zinc-200 pt-2 flex items-center justify-between text-[10px] text-zinc-400">
                  <span>
                    Orçamento {numeroOrcamento}
                    {propostaAtiva ? ` (v${propostaAtiva.versao})` : ''} • {empresaNome}
                  </span>
                  <span>Página 3 de {totalPaginas}</span>
                </div>
              </div>

              {/* PÁGINA 4: CONTINUAÇÃO PRODUTOS, TOTAIS & CONDIÇÕES */}
              {exibirPagina4Separada && (
                <div className="page-a4 relative w-full aspect-[1/1.414] bg-white rounded-lg shadow-xl overflow-hidden p-6 sm:p-10 flex flex-col justify-between print:shadow-none print:rounded-none print:break-after-page">
                  <div className="space-y-4">
                    <div className="space-y-2 pb-2 border-b border-zinc-200">
                      <span className="text-xs font-black tracking-wide text-[#034550] block">
                        ITENS ADICIONAIS
                      </span>
                      {produtosPagina4.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-start gap-3 p-2.5 rounded-lg border border-zinc-200 bg-zinc-50/50 text-xs"
                        >
                          <div className="h-14 w-14 rounded-md bg-white border border-zinc-200 overflow-hidden flex-shrink-0 flex items-center justify-center p-1">
                            {item.imagemUrl ? (
                              <img
                                src={item.imagemUrl}
                                alt={item.nome}
                                className="h-full w-full object-contain"
                              />
                            ) : (
                              <Package className="h-5 w-5 text-zinc-400" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0 space-y-0.5">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-zinc-900">{item.nome}</span>
                              <span className="font-mono text-[10px] text-[#034550] font-semibold bg-[#034550]/10 px-1.5 py-0.2 rounded">
                                SKU: {item.codigo}
                              </span>
                            </div>
                            <p className="text-[11px] text-zinc-600 line-clamp-2 leading-relaxed">
                              {item.descricao}
                            </p>
                          </div>
                          <div className="text-right flex-shrink-0 space-y-0.5 pl-2 border-l border-zinc-200">
                            <span className="text-[10px] text-zinc-500 block">Qtd: {item.quantidade}</span>
                            <span className="text-xs font-bold text-zinc-900 block">
                              {formatarMoeda(item.valorUnitario)}
                            </span>
                            <span className="text-[10px] text-[#84a900] font-semibold block">
                              Total: {formatarMoeda(item.quantidade * item.valorUnitario)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>

                    {renderResumoEComerciais(false)}
                  </div>

                  <div className="border-t border-zinc-200 pt-2 flex items-center justify-between text-[10px] text-zinc-400">
                    <span>Condições Comerciais BrinDay</span>
                    <span>Página 4 de {totalPaginas}</span>
                  </div>
                </div>
              )}

              {/* PÁGINA 5: CONTRACAPA OFICIAL BRINDAY */}
              <div className="page-a4 relative w-full aspect-[1/1.414] bg-[#034550] rounded-lg shadow-xl overflow-hidden flex flex-col justify-between text-white print:shadow-none print:rounded-none">
                <div className="relative z-20 h-7 bg-[#D4EF2E] w-full shrink-0" />

                <img
                  src="/proposta-template/media/image46.png"
                  alt="Contracapa BrinDay"
                  className="absolute inset-0 w-full h-full object-cover opacity-55"
                />
                <div className="absolute inset-0 bg-gradient-to-br from-[#034550]/90 via-[#034550]/75 to-[#3d6b28]/60" />

                <div className="relative z-10 flex-1 flex flex-col justify-between p-8 sm:p-12">
                  <div className="flex justify-center pt-4">
                    <img
                      src="/proposta-template/media/image2.png"
                      alt="BrinDay Personalizados para sua empresa"
                      className="h-14 sm:h-16 object-contain"
                    />
                  </div>

                  <div className="text-center space-y-3 my-auto">
                    <h3 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight leading-snug">
                      &quot;Todos os dias são <br />
                      motivos para celebrar!&quot;
                    </h3>
                  </div>

                  <div className="flex flex-col sm:flex-row items-center justify-center gap-6 pb-4 text-xs sm:text-sm text-white/95">
                    <span className="flex items-center gap-2 font-medium">
                      <span className="h-7 w-7 rounded-full bg-[#D4EF2E] text-[#034550] flex items-center justify-center shrink-0">
                        <Mail className="h-3.5 w-3.5" />
                      </span>
                      vendas@brindaypersonalizados.com.br
                    </span>
                    <span className="flex items-center gap-2 font-medium">
                      <span className="h-7 w-7 rounded-full bg-[#D4EF2E] text-[#034550] flex items-center justify-center font-bold text-[11px] shrink-0">
                        IG
                      </span>
                      @brinday_personalizados
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
