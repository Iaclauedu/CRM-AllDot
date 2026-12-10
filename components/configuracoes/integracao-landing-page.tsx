'use client';

import * as React from 'react';
import {
  Globe,
  Copy,
  Check,
  Sparkles,
  Send,
  Loader2,
  CheckCircle2,
  Code2,
  Sliders,
  Layers,
  Plus,
  Search,
  Pencil,
  Trash2,
  ExternalLink,
  AlertCircle,
  ListChecks,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  DADOS_FUNIS,
  DADOS_ETAPAS,
  DADOS_MEMBROS,
  type Funil,
  type EtapaFunil,
  type Membro,
  type ConfiguracaoIntegracaoLP,
  type RegraCriacaoNegocioLP,
} from '@/lib/mock-data';
import {
  buscarListaIntegracoesLP,
  criarIntegracaoLPNoBanco,
  atualizarIntegracaoLPNoBanco,
  excluirIntegracaoLPNoBanco,
  buscarFunisDoBanco,
  buscarEtapasDoBanco,
  buscarMembrosDoBanco,
} from '@/lib/supabase/service';

function formatarRegraCurta(regra: RegraCriacaoNegocioLP): string {
  if (regra === 'sempre_criar') return 'Sempre criar card';
  if (regra === 'bloquear_duplicado') return 'Bloquear duplicado';
  return 'Atualizar card aberto';
}

function construirWebhookUrl(originUrl: string, lpId?: string): string {
  return `${originUrl}/api/webhooks/landing-page${lpId ? `?lp_id=${encodeURIComponent(lpId)}` : ''}`;
}

function gerarScriptPlugAndPlay(
  lp: ConfiguracaoIntegracaoLP,
  originUrl: string
): string {
  const nomeSeguro = (lp.nome || lp.origem_padrao || 'Landing Page').replace(/--/g, '- -');
  const urlSegura = (lp.url_landing_page || '').replace(/--/g, '- -');
  const webhookEndpoint = construirWebhookUrl(originUrl, lp.id);

  return `<!-- Script AllDot CRM para WordPress & Elementor — ${nomeSeguro} (${urlSegura}) -->
<script>
(function() {
  const WEBHOOK_URL = ${JSON.stringify(webhookEndpoint)};
  const LP_ID = ${JSON.stringify(lp.id || '')};
  const LP_URL_PADRAO = ${JSON.stringify(lp.url_landing_page || '')};
  const ORIGEM_PADRAO = ${JSON.stringify(lp.origem_padrao || 'Landing Page')};
  const REGRA_NEGOCIO = ${JSON.stringify(lp.regra_criacao_negocio || 'atualizar_aberto')};

  function getParam(name) {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get(name) || "";
    } catch(e) { return ""; }
  }

  function findVal(form, keywords, types) {
    if (!form || !form.elements) return "";
    types = types || [];
    for (let i = 0; i < form.elements.length; i++) {
      const el = form.elements[i];
      if (!el) continue;
      const name = (el.name || "").toLowerCase();
      const id = (el.id || "").toLowerCase();
      const placeholder = (el.placeholder || "").toLowerCase();
      for (let k = 0; k < keywords.length; k++) {
        const kw = keywords[k].toLowerCase();
        if (name.includes(kw) || id.includes(kw) || placeholder.includes(kw)) {
          if (el.value && el.value.trim()) return el.value.trim();
        }
      }
    }
    if (types.length > 0) {
      for (let i = 0; i < form.elements.length; i++) {
        const el = form.elements[i];
        if (!el) continue;
        const type = (el.type || "").toLowerCase();
        if (types.includes(type)) {
          if (el.value && el.value.trim()) return el.value.trim();
        }
      }
    }
    return "";
  }

  function processarFormulario(form) {
    if (!form) return;
    const nome = findVal(form, ["nome", "name", "nome_completo"]);
    const email = findVal(form, ["email", "e-mail", "mail"], ["email"]);
    const empresa = findVal(form, ["empresa", "company", "organizacao"]);
    const celular = findVal(form, ["celular", "whatsapp", "telefone", "phone", "tel"], ["tel"]);

    if (!nome && !email && !celular) return;

    const payload = {
      lp_id: LP_ID,
      nome: nome,
      email: email,
      empresa: empresa,
      celular: celular,
      origem_lead: ORIGEM_PADRAO,
      url_conversao: window.location.href || LP_URL_PADRAO,
      regra_criacao_negocio: REGRA_NEGOCIO,
      campanha: getParam("campanha") || getParam("utm_campaign"),
      midia: getParam("midia") || getParam("utm_medium"),
      conjunto_anuncios: getParam("conjunto_anuncios") || getParam("adset") || getParam("utm_content"),
      utm_source: getParam("utm_source"),
      utm_medium: getParam("utm_medium"),
      utm_campaign: getParam("utm_campaign"),
      utm_content: getParam("utm_content"),
      utm_term: getParam("utm_term"),
      produto_interesse: findVal(form, ["produto", "interesse"]) || getParam("produto") || "",
      data_hora_cadastro: new Date().toISOString()
    };

    fetch(WEBHOOK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      keepalive: true
    }).catch(function(err) {
      console.warn("AllDot CRM Webhook:", err);
    });
  }

  document.addEventListener("submit", function(e) {
    const form = e.target;
    if (form && form.tagName === "FORM") {
      processarFormulario(form);
    }
  }, true);

  if (typeof window !== "undefined") {
    window.addEventListener("load", function() {
      if (window.jQuery) {
        window.jQuery(document).on("submit_success", function(event) {
          const form = event.target || (event.currentTarget && event.currentTarget.activeElement ? event.currentTarget.activeElement.closest("form") : null);
          if (form) processarFormulario(form);
        });
      }
    });
  }
})();
</script>`;
}

export function IntegracaoLandingPage() {
  const [funis, setFunis] = React.useState<Funil[]>(DADOS_FUNIS);
  const [todasEtapas, setTodasEtapas] = React.useState<EtapaFunil[]>(DADOS_ETAPAS);
  const [etapas, setEtapas] = React.useState<EtapaFunil[]>(DADOS_ETAPAS);
  const [membros, setMembros] = React.useState<Membro[]>(DADOS_MEMBROS);
  const [carregandoEtapas, setCarregandoEtapas] = React.useState(false);

  // Lista completa de LPs salvas + LP atualmente salva vinculada ao script
  const [lpsSalvas, setLpsSalvas] = React.useState<ConfiguracaoIntegracaoLP[]>([]);
  const [carregandoLista, setCarregandoLista] = React.useState(true);
  const [buscaLp, setBuscaLp] = React.useState('');
  const [lpEditandoId, setLpEditandoId] = React.useState<string | null>(null);
  const [lpSalvaAtiva, setLpSalvaAtiva] = React.useState<ConfiguracaoIntegracaoLP | null>(
    null
  );
  const [excluindoLpId, setExcluindoLpId] = React.useState<string | null>(null);
  const [copiadoItemLista, setCopiadoItemLista] = React.useState<{
    id: string;
    tipo: 'script' | 'webhook';
  } | null>(null);

  // Estados do formulário
  const [nomeLp, setNomeLp] = React.useState('Landing Page Principal');
  const [urlLandingPage, setUrlLandingPage] = React.useState(
    'https://brindes.brindaypersonalizados.com.br/'
  );
  const [origemPadrao, setOrigemPadrao] = React.useState('Landing Page Brinday');
  const [funilId, setFunilId] = React.useState(DADOS_FUNIS[0].id);
  const [etapaId, setEtapaId] = React.useState(DADOS_ETAPAS[0].id);
  const [responsavelId, setResponsavelId] = React.useState(DADOS_MEMBROS[0].id);
  const [regraCriacao, setRegraCriacao] =
    React.useState<RegraCriacaoNegocioLP>('atualizar_aberto');
  const [atualizarContatoExistente, setAtualizarContatoExistente] =
    React.useState(true);
  const [ativoLp, setAtivoLp] = React.useState(true);

  const [salvandoConfig, setSalvandoConfig] = React.useState(false);
  const [feedbackConfig, setFeedbackConfig] = React.useState<{
    tipo: 'sucesso' | 'erro';
    texto: string;
  } | null>(null);
  const [copiadoWebhook, setCopiadoWebhook] = React.useState(false);
  const [copiadoScript, setCopiadoScript] = React.useState(false);

  // Estados do Simulador de Envio da Landing Page
  const [simNome, setSimNome] = React.useState('Fernanda Costa');
  const [simEmail, setSimEmail] = React.useState('fernanda.costa@eventoscorp.com.br');
  const [simEmpresa, setSimEmpresa] = React.useState('EventosCorp Brasil');
  const [simCelular, setSimCelular] = React.useState('+55 (11) 99123-4567');
  const [simProdutoInteresse, setSimProdutoInteresse] = React.useState(
    'Cordões Personalizados & Crachás'
  );
  const [simCampanha, setSimCampanha] = React.useState('Brindes Corporativos Q4');
  const [simMidia, setSimMidia] = React.useState('Google Ads Search');
  const [simConjunto, setSimConjunto] = React.useState('Compradores B2B SP');
  const [simUtmSource, setSimUtmSource] = React.useState('google');
  const [simUtmMedium, setSimUtmMedium] = React.useState('cpc');
  const [simUtmCampaign, setSimUtmCampaign] = React.useState('brindes_personalizados');
  const [simUtmContent, setSimUtmContent] = React.useState('anuncio_kit_vip');
  const [simUtmTerm, setSimUtmTerm] = React.useState('brindes personalizados empresas');
  const [enviandoTeste, setEnviandoTeste] = React.useState(false);
  const [resultadoTeste, setResultadoTeste] = React.useState<string | null>(null);

  const originUrl =
    typeof window !== 'undefined'
      ? window.location.origin.includes('localhost')
        ? 'https://alldot-crm.vercel.app'
        : window.location.origin
      : 'https://alldot-crm.vercel.app';

  const aplicarEtapasDoFunilLocal = React.useCallback(
    (
      novoFunilId: string,
      listaFunis: Funil[],
      listaEtapas: EtapaFunil[],
      etapaPreferida?: string
    ) => {
      const funilValido =
        listaFunis.find((f) => f.id === novoFunilId) ||
        listaFunis.find((f) => f.padrao) ||
        listaFunis[0];
      const fId = funilValido?.id || novoFunilId;
      setFunilId(fId);

      const etapasDoFunil = listaEtapas
        .filter((e) => e.funil_id === fId)
        .map((e, idx) => ({ ...e, ordem: idx + 1 }));

      if (etapasDoFunil.length > 0) {
        setEtapas(etapasDoFunil);
        const existe = etapasDoFunil.some((e) => e.id === etapaPreferida);
        setEtapaId(existe && etapaPreferida ? etapaPreferida : etapasDoFunil[0].id);
      }
    },
    []
  );

  const preencherFormularioComLp = React.useCallback(
    (
      lp: ConfiguracaoIntegracaoLP,
      listaFunisArg: Funil[],
      listaEtapasArg: EtapaFunil[],
      listaMembrosArg: Membro[]
    ) => {
      setLpEditandoId(lp.id || null);
      setLpSalvaAtiva(lp);
      setNomeLp(lp.nome || lp.origem_padrao || 'Landing Page');
      setUrlLandingPage(lp.url_landing_page || '');
      setOrigemPadrao(lp.origem_padrao || '');
      setRegraCriacao(lp.regra_criacao_negocio || 'atualizar_aberto');
      setAtualizarContatoExistente(lp.atualizar_contato_existente ?? true);
      setAtivoLp(lp.ativo ?? true);

      if (listaMembrosArg.some((m) => m.id === lp.responsavel_id)) {
        setResponsavelId(lp.responsavel_id);
      } else if (listaMembrosArg.length > 0) {
        setResponsavelId(listaMembrosArg[0].id);
      }

      aplicarEtapasDoFunilLocal(lp.funil_id, listaFunisArg, listaEtapasArg, lp.etapa_id);
      setFeedbackConfig(null);
    },
    [aplicarEtapasDoFunilLocal]
  );

  const selecionarLpNoFormulario = React.useCallback(
    (lp: ConfiguracaoIntegracaoLP) => {
      preencherFormularioComLp(lp, funis, todasEtapas, membros);
    },
    [preencherFormularioComLp, funis, todasEtapas, membros]
  );

  const iniciarNovaLandingPage = () => {
    setLpEditandoId(null);
    setLpSalvaAtiva(null);
    setNomeLp('');
    setUrlLandingPage('');
    setOrigemPadrao('');
    setRegraCriacao('atualizar_aberto');
    setAtualizarContatoExistente(true);
    setAtivoLp(true);

    const funilPadrao = funis.find((f) => f.padrao) || funis[0];
    if (funilPadrao) {
      aplicarEtapasDoFunilLocal(funilPadrao.id, funis, todasEtapas);
    }
    if (membros.length > 0) {
      setResponsavelId(membros[0].id);
    }
    setFeedbackConfig(null);
  };

  // Carrega LPs cadastradas, funis, etapas reais e membros do Supabase
  React.useEffect(() => {
    let montado = true;
    setCarregandoEtapas(true);
    setCarregandoLista(true);

    Promise.all([
      buscarListaIntegracoesLP(),
      buscarFunisDoBanco(),
      buscarEtapasDoBanco(),
      buscarMembrosDoBanco(),
    ])
      .then(async ([listaLps, listaFunis, listaTodasEtapas, listaMembros]) => {
        if (!montado) return;

        const funisReais =
          listaFunis && listaFunis.length > 0 ? listaFunis : DADOS_FUNIS;
        const etapasReais =
          listaTodasEtapas && listaTodasEtapas.length > 0
            ? listaTodasEtapas
            : DADOS_ETAPAS;
        const membrosReais =
          listaMembros && listaMembros.length > 0 ? listaMembros : DADOS_MEMBROS;

        setFunis(funisReais);
        setTodasEtapas(etapasReais);
        setMembros(membrosReais);

        const lpsValidas = Array.isArray(listaLps) ? listaLps : [];
        setLpsSalvas(lpsValidas);

        if (lpsValidas.length > 0) {
          const primeira = lpsValidas[0];
          preencherFormularioComLp(primeira, funisReais, etapasReais, membrosReais);

          // Garante etapas frescas do funil selecionado
          const etapasDoFunil = await buscarEtapasDoBanco(primeira.funil_id);
          if (montado && etapasDoFunil && etapasDoFunil.length > 0) {
            setEtapas(etapasDoFunil);
            if (etapasDoFunil.some((e) => e.id === primeira.etapa_id)) {
              setEtapaId(primeira.etapa_id);
            }
          }
        } else {
          const funilPadrao = funisReais.find((f) => f.padrao) || funisReais[0];
          aplicarEtapasDoFunilLocal(funilPadrao.id, funisReais, etapasReais);
          setResponsavelId(membrosReais[0].id);
        }
      })
      .finally(() => {
        if (montado) {
          setCarregandoEtapas(false);
          setCarregandoLista(false);
        }
      });

    return () => {
      montado = false;
    };
    // Carrega apenas na montagem para não resetar o formulário durante edição
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleTrocarFunilDestino = async (novoFunilId: string) => {
    setFunilId(novoFunilId);

    const etapasEmMemoria = todasEtapas
      .filter((e) => e.funil_id === novoFunilId)
      .map((e, idx) => ({ ...e, ordem: idx + 1 }));

    if (etapasEmMemoria.length > 0) {
      setEtapas(etapasEmMemoria);
      setEtapaId(etapasEmMemoria[0].id);
    }

    setCarregandoEtapas(true);
    try {
      const etapasFunil = await buscarEtapasDoBanco(novoFunilId);
      if (etapasFunil && etapasFunil.length > 0) {
        setEtapas(etapasFunil);
        setEtapaId((atual) =>
          etapasFunil.some((e) => e.id === atual) ? atual : etapasFunil[0].id
        );
      }
    } finally {
      setCarregandoEtapas(false);
    }
  };

  const handleSalvarConfiguracoes = async (): Promise<ConfiguracaoIntegracaoLP | null> => {
    const nomeLimpo = nomeLp.trim();
    const urlLimpa = urlLandingPage.trim();
    const origemLimpa = origemPadrao.trim();

    if (!nomeLimpo) {
      setFeedbackConfig({
        tipo: 'erro',
        texto: 'Informe um nome para identificar a Landing Page.',
      });
      return null;
    }
    if (!urlLimpa) {
      setFeedbackConfig({
        tipo: 'erro',
        texto: 'Informe a URL da Landing Page integrada.',
      });
      return null;
    }
    if (!origemLimpa) {
      setFeedbackConfig({
        tipo: 'erro',
        texto: 'Informe a Origem Padrão do Lead para esta Landing Page.',
      });
      return null;
    }

    setSalvandoConfig(true);
    setFeedbackConfig(null);
    try {
      const payload = {
        nome: nomeLimpo,
        url_landing_page: urlLimpa,
        origem_padrao: origemLimpa,
        funil_id: funilId,
        etapa_id: etapaId,
        responsavel_id: responsavelId,
        regra_criacao_negocio: regraCriacao,
        atualizar_contato_existente: atualizarContatoExistente,
        ativo: ativoLp,
      };

      const lpSalva = lpEditandoId
        ? await atualizarIntegracaoLPNoBanco(lpEditandoId, payload)
        : await criarIntegracaoLPNoBanco(payload);

      setLpsSalvas((prev) => {
        const existe = prev.some((item) => item.id === lpSalva.id);
        if (existe) {
          return prev.map((item) => (item.id === lpSalva.id ? lpSalva : item));
        }
        return [lpSalva, ...prev];
      });

      setLpEditandoId(lpSalva.id || null);
      setLpSalvaAtiva(lpSalva);
      setNomeLp(lpSalva.nome || nomeLimpo);
      setUrlLandingPage(lpSalva.url_landing_page);
      setOrigemPadrao(lpSalva.origem_padrao);

      setFeedbackConfig({
        tipo: 'sucesso',
        texto: `Landing Page "${lpSalva.nome || lpSalva.origem_padrao}" salva! O Webhook e o Script Plug & Play abaixo já foram atualizados.`,
      });
      setTimeout(() => setFeedbackConfig(null), 5000);
      return lpSalva;
    } catch (err) {
      setFeedbackConfig({
        tipo: 'erro',
        texto:
          err instanceof Error
            ? err.message
            : 'Não foi possível salvar a configuração da Landing Page.',
      });
      return null;
    } finally {
      setSalvandoConfig(false);
    }
  };

  const handleExcluirLp = async (lp: ConfiguracaoIntegracaoLP) => {
    if (!lp.id) return;
    if (
      !confirm(
        `Deseja remover a Landing Page "${lp.nome || lp.url_landing_page}" da lista?`
      )
    ) {
      return;
    }

    setExcluindoLpId(lp.id);
    try {
      const ok = await excluirIntegracaoLPNoBanco(lp.id);
      if (!ok) {
        setFeedbackConfig({
          tipo: 'erro',
          texto: 'Não foi possível excluir a Landing Page selecionada.',
        });
        return;
      }

      const restantes = lpsSalvas.filter((item) => item.id !== lp.id);
      setLpsSalvas(restantes);

      if (lpEditandoId === lp.id || lpSalvaAtiva?.id === lp.id) {
        if (restantes.length > 0) {
          selecionarLpNoFormulario(restantes[0]);
        } else {
          setLpSalvaAtiva(null);
          iniciarNovaLandingPage();
        }
      }
    } finally {
      setExcluindoLpId(null);
    }
  };

  // LP efetiva exibida no bloco Webhook & Script Plug & Play (sempre sincronizada com a LP salva)
  const lpParaScript: ConfiguracaoIntegracaoLP = React.useMemo(() => {
    if (lpSalvaAtiva) return lpSalvaAtiva;
    return {
      nome: nomeLp.trim() || 'Nova Landing Page',
      url_landing_page: urlLandingPage.trim() || 'https://sua-landing-page.com.br/',
      origem_padrao: origemPadrao.trim() || 'Landing Page',
      funil_id: funilId,
      etapa_id: etapaId,
      responsavel_id: responsavelId,
      regra_criacao_negocio: regraCriacao,
      atualizar_contato_existente: atualizarContatoExistente,
      ativo: ativoLp,
    };
  }, [
    lpSalvaAtiva,
    nomeLp,
    urlLandingPage,
    origemPadrao,
    funilId,
    etapaId,
    responsavelId,
    regraCriacao,
    atualizarContatoExistente,
    ativoLp,
  ]);

  const temAlteracoesNaoSalvas = React.useMemo(() => {
    if (!lpEditandoId || !lpSalvaAtiva) {
      return Boolean(nomeLp.trim() || urlLandingPage.trim() || origemPadrao.trim());
    }
    return (
      (lpSalvaAtiva.nome || '') !== nomeLp.trim() ||
      lpSalvaAtiva.url_landing_page !== urlLandingPage.trim() ||
      lpSalvaAtiva.origem_padrao !== origemPadrao.trim() ||
      lpSalvaAtiva.funil_id !== funilId ||
      lpSalvaAtiva.etapa_id !== etapaId ||
      lpSalvaAtiva.responsavel_id !== responsavelId ||
      lpSalvaAtiva.regra_criacao_negocio !== regraCriacao ||
      lpSalvaAtiva.atualizar_contato_existente !== atualizarContatoExistente ||
      lpSalvaAtiva.ativo !== ativoLp
    );
  }, [
    lpEditandoId,
    lpSalvaAtiva,
    nomeLp,
    urlLandingPage,
    origemPadrao,
    funilId,
    etapaId,
    responsavelId,
    regraCriacao,
    atualizarContatoExistente,
    ativoLp,
  ]);

  const webhookEndpoint = React.useMemo(
    () => construirWebhookUrl(originUrl, lpSalvaAtiva?.id),
    [originUrl, lpSalvaAtiva?.id]
  );

  const scriptIntegracao = React.useMemo(
    () => gerarScriptPlugAndPlay(lpParaScript, originUrl),
    [lpParaScript, originUrl]
  );

  const lpsFiltradas = React.useMemo(() => {
    const termo = buscaLp.trim().toLowerCase();
    if (!termo) return lpsSalvas;
    return lpsSalvas.filter(
      (lp) =>
        (lp.nome || '').toLowerCase().includes(termo) ||
        (lp.url_landing_page || '').toLowerCase().includes(termo) ||
        (lp.origem_padrao || '').toLowerCase().includes(termo)
    );
  }, [lpsSalvas, buscaLp]);

  const handleTestarWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnviandoTeste(true);
    setResultadoTeste(null);
    try {
      const lpSalva = await handleSalvarConfiguracoes();
      const lpAlvo = lpSalva || lpSalvaAtiva;
      if (!lpAlvo) {
        setResultadoTeste('Salve uma Landing Page válida antes de simular o envio.');
        return;
      }

      const res = await fetch(
        lpAlvo.id
          ? `/api/webhooks/landing-page?lp_id=${encodeURIComponent(lpAlvo.id)}`
          : '/api/webhooks/landing-page',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            lp_id: lpAlvo.id,
            nome: simNome,
            email: simEmail,
            empresa: simEmpresa,
            celular: simCelular,
            origem_lead: lpAlvo.origem_padrao,
            url_conversao: lpAlvo.url_landing_page,
            campanha: simCampanha,
            midia: simMidia,
            conjunto_anuncios: simConjunto,
            utm_source: simUtmSource,
            utm_medium: simUtmMedium,
            utm_campaign: simUtmCampaign,
            utm_content: simUtmContent,
            utm_term: simUtmTerm,
            produto_interesse: simProdutoInteresse,
            data_hora_cadastro: new Date().toISOString(),
            regra_criacao_negocio: lpAlvo.regra_criacao_negocio,
          }),
        }
      );

      const data = await res.json();
      if (res.ok && data.sucesso) {
        setResultadoTeste(data.mensagem);
      } else {
        setResultadoTeste(`Erro: ${data.erro || 'Falha ao enviar lead.'}`);
      }
    } catch {
      setResultadoTeste('Erro de conexão ao testar webhook.');
    } finally {
      setEnviandoTeste(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Bloco 1: Lista de Landing Pages Cadastradas (Resgate rápido a qualquer momento) */}
      <div className="rounded-xl border border-border bg-card p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xs font-semibold text-foreground uppercase tracking-wider flex items-center gap-1.5">
              <ListChecks className="h-4 w-4 text-emerald-400" />
              Landing Pages Cadastradas
              <Badge variant="secondary" className="font-mono text-[10px] ml-1">
                {lpsSalvas.length}
              </Badge>
            </h2>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Selecione qualquer Landing Page salva para editar suas regras ou resgatar imediatamente seu Script Plug & Play e URL de Webhook.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-56">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={buscaLp}
                onChange={(e) => setBuscaLp(e.target.value)}
                placeholder="Buscar LP por nome, URL..."
                className="h-8 pl-8 text-xs"
              />
            </div>

            <Button
              type="button"
              size="sm"
              onClick={iniciarNovaLandingPage}
              className="h-8 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold gap-1.5"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Nova Landing Page</span>
            </Button>
          </div>
        </div>

        {carregandoLista ? (
          <div className="py-6 text-center text-xs text-muted-foreground">
            <Loader2 className="h-5 w-5 mx-auto animate-spin text-emerald-400 mb-1.5" />
            Carregando Landing Pages cadastradas...
          </div>
        ) : lpsFiltradas.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border p-5 text-center text-xs text-muted-foreground">
            {lpsSalvas.length === 0
              ? 'Nenhuma Landing Page salva ainda. Preencha o formulário abaixo e clique em "Salvar Landing Page".'
              : 'Nenhuma Landing Page encontrada com o termo pesquisado.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 max-h-80 overflow-y-auto pr-1">
            {lpsFiltradas.map((lp) => {
              const funilLp = funis.find((f) => f.id === lp.funil_id);
              const etapaLp = todasEtapas.find((e) => e.id === lp.etapa_id);
              const respLp = membros.find((m) => m.id === lp.responsavel_id);
              const selecionada = Boolean(lp.id && lpSalvaAtiva?.id === lp.id);
              const copiouScript =
                copiadoItemLista?.id === lp.id && copiadoItemLista?.tipo === 'script';
              const copiouWebhook =
                copiadoItemLista?.id === lp.id && copiadoItemLista?.tipo === 'webhook';

              return (
                <div
                  key={lp.id || lp.url_landing_page}
                  className={`rounded-xl border p-3.5 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                    selecionada
                      ? 'border-emerald-500/50 bg-emerald-500/5'
                      : 'border-border/80 bg-background/40 hover:bg-accent/30'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-foreground">
                        {lp.nome || lp.origem_padrao}
                      </span>
                      <Badge
                        variant={lp.ativo !== false ? 'success' : 'secondary'}
                        className="text-[10px]"
                      >
                        {lp.ativo !== false ? 'Ativa' : 'Inativa'}
                      </Badge>
                      {selecionada && (
                        <Badge variant="outline" className="text-[10px] border-emerald-500/40 text-emerald-400">
                          Selecionada no Script
                        </Badge>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-sky-400 font-mono">
                      <a
                        href={lp.url_landing_page}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 hover:underline truncate max-w-md"
                      >
                        <span className="truncate">{lp.url_landing_page}</span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                      <span>
                        Origem: <strong className="text-foreground">{lp.origem_padrao}</strong>
                      </span>
                      <span>•</span>
                      <span>
                        {funilLp?.nome || 'Funil Padrão'} →{' '}
                        <strong className="text-foreground">
                          {etapaLp?.nome || 'Etapa Inicial'}
                        </strong>
                      </span>
                      {respLp && (
                        <>
                          <span>•</span>
                          <span>Resp.: {respLp.nome_completo}</span>
                        </>
                      )}
                      <span>•</span>
                      <span>{formatarRegraCurta(lp.regra_criacao_negocio)}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      variant={selecionada ? 'default' : 'outline'}
                      onClick={() => selecionarLpNoFormulario(lp)}
                      className="h-7 px-2.5 text-[11px] gap-1"
                    >
                      <Pencil className="h-3 w-3" />
                      <span>{selecionada ? 'Em edição' : 'Selecionar / Editar'}</span>
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        navigator.clipboard.writeText(
                          gerarScriptPlugAndPlay(lp, originUrl)
                        );
                        setCopiadoItemLista({ id: lp.id || '', tipo: 'script' });
                        setTimeout(() => setCopiadoItemLista(null), 2500);
                      }}
                      className="h-7 px-2.5 text-[11px] gap-1"
                    >
                      {copiouScript ? (
                        <Check className="h-3 w-3 text-emerald-400" />
                      ) : (
                        <Code2 className="h-3 w-3" />
                      )}
                      <span>{copiouScript ? 'Script Copiado!' : 'Copiar Script'}</span>
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        navigator.clipboard.writeText(
                          construirWebhookUrl(originUrl, lp.id)
                        );
                        setCopiadoItemLista({ id: lp.id || '', tipo: 'webhook' });
                        setTimeout(() => setCopiadoItemLista(null), 2500);
                      }}
                      className="h-7 px-2.5 text-[11px] gap-1"
                    >
                      {copiouWebhook ? (
                        <Check className="h-3 w-3 text-emerald-400" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span>{copiouWebhook ? 'Webhook Copiado!' : 'Copiar Webhook'}</span>
                    </Button>

                    {lp.id && (
                      <button
                        type="button"
                        disabled={excluindoLpId === lp.id}
                        onClick={() => handleExcluirLp(lp)}
                        title="Excluir Landing Page"
                        className="p-1.5 rounded-md text-muted-foreground hover:bg-rose-500/10 hover:text-rose-400 transition-colors disabled:opacity-50"
                      >
                        {excluindoLpId === lp.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bloco 2: Formulário — Destino no Funil, Etapa Inicial e Regra de Negociação */}
      <div className="rounded-xl border border-border bg-card p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xs font-semibold text-foreground uppercase tracking-wider flex items-center gap-1.5">
              <Globe className="h-4 w-4 text-emerald-400" />
              Integração Landing Page & Regras do Funil
            </h2>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              {lpEditandoId
                ? `Editando "${lpSalvaAtiva?.nome || nomeLp}" — ao salvar, o Webhook e o Script Plug & Play serão atualizados automaticamente.`
                : 'Cadastrando nova Landing Page — preencha os dados abaixo e salve para gerar seu Script Plug & Play exclusivo.'}
            </p>
          </div>

          <Badge
            variant={lpEditandoId ? 'success' : 'warning'}
            className="uppercase font-mono text-[10px]"
          >
            {lpEditandoId ? 'Editando LP Salva' : 'Nova Landing Page'}
          </Badge>
        </div>

        {feedbackConfig && (
          <div
            className={`flex items-center gap-2 rounded-lg border p-2.5 text-xs ${
              feedbackConfig.tipo === 'sucesso'
                ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-400'
            }`}
          >
            {feedbackConfig.tipo === 'sucesso' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{feedbackConfig.texto}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="text-xs font-medium text-foreground block mb-1">
              Nome / Identificação da LP *
            </label>
            <Input
              value={nomeLp}
              onChange={(e) => setNomeLp(e.target.value)}
              placeholder="Ex: LP Brindes Corporativos"
              className="text-xs"
            />
          </div>

          <div>
            <label className="text-xs font-medium text-foreground block mb-1">
              URL da Landing Page Integrada *
            </label>
            <Input
              value={urlLandingPage}
              onChange={(e) => setUrlLandingPage(e.target.value)}
              placeholder="https://brindes.brindaypersonalizados.com.br/"
              className="font-mono text-xs"
            />
          </div>

          <div>
            <label className="text-xs font-medium text-foreground block mb-1">
              Origem Padrão do Lead *
            </label>
            <Input
              value={origemPadrao}
              onChange={(e) => setOrigemPadrao(e.target.value)}
              placeholder="Landing Page Brinday"
              className="text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="text-xs font-medium text-foreground block mb-1">
              Funil de Destino do Card
            </label>
            <select
              value={funilId}
              onChange={(e) => handleTrocarFunilDestino(e.target.value)}
              className="h-8 w-full rounded-lg border border-input bg-background px-2.5 py-1 text-xs font-bold text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
            >
              {funis.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.nome} {f.padrao ? '(Padrão)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-medium text-foreground flex items-center justify-between mb-1">
              <span>Etapa Inicial no Funil</span>
              {carregandoEtapas && (
                <Loader2 className="h-3 w-3 animate-spin text-emerald-400" />
              )}
            </label>
            <select
              value={etapaId}
              disabled={carregandoEtapas}
              onChange={(e) => setEtapaId(e.target.value)}
              className="h-8 w-full rounded-lg border border-input bg-background px-2.5 py-1 text-xs font-bold text-foreground focus:outline-none focus:ring-1 focus:ring-ring disabled:opacity-50"
            >
              {etapas.map((et) => (
                <option key={et.id} value={et.id}>
                  {et.nome}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-medium text-foreground block mb-1">
              Vendedor Responsável Padrão
            </label>
            <select
              value={responsavelId}
              onChange={(e) => setResponsavelId(e.target.value)}
              className="h-8 w-full rounded-lg border border-input bg-background px-2.5 py-1 text-xs font-bold text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
            >
              {membros.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nome_completo} ({m.cargo})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Regra Configurável de Criação de Nova Negociação & Deduplicação */}
        <div className="rounded-xl border border-border/80 bg-muted/20 p-4 space-y-3">
          <div className="flex items-center gap-1.5">
            <Sliders className="h-3.5 w-3.5 text-amber-500" />
            <span className="text-xs font-semibold text-foreground uppercase tracking-wider">
              Regra de Criação de Nova Negociação & Deduplicação
            </span>
          </div>

          <div>
            <label className="text-xs font-medium text-foreground block mb-1">
              Quando o mesmo Lead (E-mail ou Celular) converter novamente na Landing Page:
            </label>
            <select
              value={regraCriacao}
              onChange={(e) =>
                setRegraCriacao(e.target.value as RegraCriacaoNegocioLP)
              }
              className="h-8 w-full rounded-lg border border-input bg-background px-2.5 py-1 text-xs font-semibold text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
            >
              <option value="atualizar_aberto">
                Atualizar negociação aberta existente com novos dados/UTMs (Recomendado)
              </option>
              <option value="sempre_criar">
                Sempre criar um novo card no funil a cada preenchimento do formulário
              </option>
              <option value="bloquear_duplicado">
                Manter card aberto existente sem duplicar (apenas registrar tentativa no histórico)
              </option>
            </select>
          </div>

          <label className="flex items-center gap-2.5 text-xs text-muted-foreground cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={atualizarContatoExistente}
              onChange={(e) => setAtualizarContatoExistente(e.target.checked)}
              className="h-4 w-4 rounded border-border accent-[#E42358]"
            />
            <span>
              Localizar contatos existentes por <strong className="text-foreground">E-mail e/ou Telefone</strong> para reduzir duplicidades e atualizar seus dados (sem criar novos registros de empresa/contato quando não existirem).
            </span>
          </label>

          <label className="flex items-center gap-2.5 text-xs text-muted-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={ativoLp}
              onChange={(e) => setAtivoLp(e.target.checked)}
              className="h-4 w-4 rounded border-border accent-emerald-500"
            />
            <span>
              Integração <strong className="text-foreground">Ativa</strong> para esta Landing Page
            </span>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Layers className="h-3.5 w-3.5 text-amber-500" />
            <span>
              Os cards entram automaticamente na etapa selecionada sem criar Empresa ou Contato até a qualificação do vendedor.
            </span>
          </div>

          <div className="flex items-center gap-2">
            {lpEditandoId && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={iniciarNovaLandingPage}
                className="text-xs h-8.5"
              >
                Cancelar / Criar Outra
              </Button>
            )}

            <Button
              type="button"
              size="sm"
              onClick={handleSalvarConfiguracoes}
              disabled={salvandoConfig}
              className="bg-[#0B132B] hover:bg-[#1C2541] text-white text-xs font-bold gap-1.5 px-4 h-8.5"
            >
              {salvandoConfig ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Salvando Landing Page...</span>
                </>
              ) : (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>
                    {lpEditandoId ? 'Salvar Alterações da LP' : 'Salvar Landing Page'}
                  </span>
                </>
              )}
            </Button>
          </div>
        </div>
      </div>

      {/* Bloco 3: Endpoint do Webhook & Script Plug & Play (sempre atualizado após salvar a LP) */}
      <div className="rounded-xl border border-border bg-card p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-xs font-semibold text-foreground uppercase tracking-wider flex items-center gap-1.5">
              <Code2 className="h-4 w-4 text-sky-400" />
              Webhook & Script de Captura Automática
            </h2>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Utilize a URL do Webhook ou cole o script automático na sua Landing Page para enviar os leads e UTMs ao CRM.
            </p>
          </div>

          {lpSalvaAtiva && (
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="outline" className="text-[10px] border-sky-500/40 text-sky-400">
                LP vinculada: {lpSalvaAtiva.nome || lpSalvaAtiva.origem_padrao}
              </Badge>
              {temAlteracoesNaoSalvas && (
                <Badge variant="warning" className="text-[10px]">
                  Salve o formulário acima para atualizar este script
                </Badge>
              )}
            </div>
          )}
        </div>

        {!lpSalvaAtiva && (
          <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-300">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>
              Você está preenchendo uma nova Landing Page. Clique em{' '}
              <strong>Salvar Landing Page</strong> acima para gerar e vincular o Webhook e o
              Script Plug & Play com o ID exclusivo desta página.
            </span>
          </div>
        )}

        <div>
          <label className="text-xs font-medium text-foreground block mb-1">
            URL do Webhook (Método POST)
          </label>
          <div className="flex items-center gap-2">
            <Input
              readOnly
              value={webhookEndpoint}
              className="font-mono text-xs bg-muted/20"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                navigator.clipboard.writeText(webhookEndpoint);
                setCopiadoWebhook(true);
                setTimeout(() => setCopiadoWebhook(false), 2500);
              }}
              className="text-xs gap-1.5 shrink-0"
            >
              {copiadoWebhook ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span>{copiadoWebhook ? 'Copiado!' : 'Copiar Link'}</span>
            </Button>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-medium text-foreground">
              Script Plug & Play para a Landing Page
            </label>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                navigator.clipboard.writeText(scriptIntegracao);
                setCopiadoScript(true);
                setTimeout(() => setCopiadoScript(false), 2500);
              }}
              className="h-7 text-xs gap-1.5"
            >
              {copiadoScript ? (
                <Check className="h-3 w-3 text-emerald-400" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
              <span>{copiadoScript ? 'Script Copiado!' : 'Copiar Script'}</span>
            </Button>
          </div>
          <pre className="rounded-xl border border-border/80 bg-muted/20 p-3.5 text-[11px] font-mono text-foreground overflow-x-auto max-h-56">
            {scriptIntegracao}
          </pre>
        </div>
      </div>

      {/* Bloco 4: Simulador de Conversão da Landing Page */}
      <form
        onSubmit={handleTestarWebhook}
        className="rounded-xl border border-border bg-card p-6 shadow-sm space-y-4"
      >
        <div>
          <h2 className="text-xs font-semibold text-foreground uppercase tracking-wider flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 text-amber-500" />
            Simulador de Conversão da Landing Page
          </h2>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Dispare um teste com os 4 campos obrigatórios e as UTMs provisionadas para criar o card imediatamente no funil da Landing Page configurada acima.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div>
            <label className="text-[10px] text-muted-foreground uppercase font-bold block mb-1">
              Nome (Obrigatório) *
            </label>
            <Input
              required
              value={simNome}
              onChange={(e) => setSimNome(e.target.value)}
              className="h-8 text-xs font-semibold"
            />
          </div>
          <div>
            <label className="text-[10px] text-muted-foreground uppercase font-bold block mb-1">
              E-mail (Obrigatório) *
            </label>
            <Input
              required
              type="email"
              value={simEmail}
              onChange={(e) => setSimEmail(e.target.value)}
              className="h-8 text-xs"
            />
          </div>
          <div>
            <label className="text-[10px] text-muted-foreground uppercase font-bold block mb-1">
              Empresa (Obrigatório) *
            </label>
            <Input
              required
              value={simEmpresa}
              onChange={(e) => setSimEmpresa(e.target.value)}
              className="h-8 text-xs font-semibold"
            />
          </div>
          <div>
            <label className="text-[10px] text-muted-foreground uppercase font-bold block mb-1">
              Celular (Obrigatório) *
            </label>
            <Input
              required
              value={simCelular}
              onChange={(e) => setSimCelular(e.target.value)}
              className="h-8 text-xs font-mono"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div>
            <label className="text-[10px] text-muted-foreground uppercase font-bold block mb-1">
              Produto / Categoria de Interesse
            </label>
            <Input
              value={simProdutoInteresse}
              onChange={(e) => setSimProdutoInteresse(e.target.value)}
              className="h-8 text-xs"
            />
          </div>
          <div>
            <label className="text-[10px] text-muted-foreground uppercase font-bold block mb-1">
              Campanha
            </label>
            <Input
              value={simCampanha}
              onChange={(e) => setSimCampanha(e.target.value)}
              className="h-8 text-xs"
            />
          </div>
          <div>
            <label className="text-[10px] text-muted-foreground uppercase font-bold block mb-1">
              Mídia
            </label>
            <Input
              value={simMidia}
              onChange={(e) => setSimMidia(e.target.value)}
              className="h-8 text-xs"
            />
          </div>
          <div>
            <label className="text-[10px] text-muted-foreground uppercase font-bold block mb-1">
              Conjunto de Anúncios
            </label>
            <Input
              value={simConjunto}
              onChange={(e) => setSimConjunto(e.target.value)}
              className="h-8 text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 p-3 rounded-xl border border-border/80 bg-muted/20">
          <div>
            <label className="text-[10px] font-mono text-muted-foreground uppercase font-bold mb-1 block">
              utm_source
            </label>
            <Input
              value={simUtmSource}
              onChange={(e) => setSimUtmSource(e.target.value)}
              className="h-8 font-mono text-xs"
            />
          </div>
          <div>
            <label className="text-[10px] font-mono text-muted-foreground uppercase font-bold mb-1 block">
              utm_medium
            </label>
            <Input
              value={simUtmMedium}
              onChange={(e) => setSimUtmMedium(e.target.value)}
              className="h-8 font-mono text-xs"
            />
          </div>
          <div>
            <label className="text-[10px] font-mono text-muted-foreground uppercase font-bold mb-1 block">
              utm_campaign
            </label>
            <Input
              value={simUtmCampaign}
              onChange={(e) => setSimUtmCampaign(e.target.value)}
              className="h-8 font-mono text-xs"
            />
          </div>
          <div>
            <label className="text-[10px] font-mono text-muted-foreground uppercase font-bold mb-1 block">
              utm_content
            </label>
            <Input
              value={simUtmContent}
              onChange={(e) => setSimUtmContent(e.target.value)}
              className="h-8 font-mono text-xs"
            />
          </div>
          <div>
            <label className="text-[10px] font-mono text-muted-foreground uppercase font-bold mb-1 block">
              utm_term
            </label>
            <Input
              value={simUtmTerm}
              onChange={(e) => setSimUtmTerm(e.target.value)}
              className="h-8 font-mono text-xs"
            />
          </div>
        </div>

        {resultadoTeste && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-2.5 text-xs text-emerald-400">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{resultadoTeste}</span>
          </div>
        )}

        <div className="flex justify-end pt-2 border-t border-border">
          <Button
            type="submit"
            size="sm"
            disabled={enviandoTeste}
            className="bg-[#E42358] hover:bg-[#c91848] text-white text-xs font-bold gap-1.5 px-4 h-8.5"
          >
            {enviandoTeste ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Enviando Lead...</span>
              </>
            ) : (
              <>
                <Send className="h-3.5 w-3.5" />
                <span>Simular Envio da Landing Page e Criar Card</span>
              </>
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}
