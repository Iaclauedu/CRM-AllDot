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
import { Loader2 } from 'lucide-react';
import {
  type Contato,
  type Empresa,
  type Membro,
} from '@/lib/mock-data';
import { buscarEmpresasDoBanco, buscarMembrosDoBanco } from '@/lib/supabase/service';
import { createClient } from '@/lib/supabase/client';

interface ModalCriarContatoProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSalvar: (novoContato: Partial<Contato>) => Promise<void> | void;
  contatoEditando?: Contato | null;
}

export function ModalCriarContato({
  open,
  onOpenChange,
  onSalvar,
  contatoEditando,
}: ModalCriarContatoProps) {
  const [empresas, setEmpresas] = React.useState<Empresa[]>([]);
  const [membros, setMembros] = React.useState<Membro[]>([]);
  const [nome, setNome] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [telefone, setTelefone] = React.useState('');
  const [cargo, setCargo] = React.useState('');
  const [empresaId, setEmpresaId] = React.useState('');
  const [responsavelId, setResponsavelId] = React.useState('');
  const [carregandoOpcoes, setCarregandoOpcoes] = React.useState(false);
  const [salvando, setSalvando] = React.useState(false);
  const [erro, setErro] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    let ativo = true;
    setErro(null);
    setCarregandoOpcoes(true);

    if (contatoEditando) {
      setNome(contatoEditando.nome || '');
      setEmail(contatoEditando.email || '');
      setTelefone(contatoEditando.telefone_whatsapp || '');
      setCargo(contatoEditando.cargo || '');
      setEmpresaId(contatoEditando.empresa_id || '');
      setResponsavelId(contatoEditando.responsavel_id || '');
    } else {
      setNome('');
      setEmail('');
      setTelefone('');
      setCargo('');
      setEmpresaId('');
      setResponsavelId('');
    }

    const supabase = createClient();
    Promise.all([
      buscarEmpresasDoBanco(),
      buscarMembrosDoBanco(),
      supabase.auth.getUser().catch(() => ({ data: { user: null } })),
    ])
      .then(([listaEmpresas, listaMembros, authRes]) => {
        if (!ativo) return;
        const userId = authRes?.data?.user?.id || '';

        if (Array.isArray(listaEmpresas)) {
          setEmpresas(listaEmpresas);
        }
        if (Array.isArray(listaMembros)) {
          setMembros(listaMembros);
          if (!contatoEditando) {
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
  }, [open, contatoEditando]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim() || salvando) return;

    const empresaSelecionada = empresas.find((emp) => emp.id === empresaId);
    setErro(null);
    setSalvando(true);

    try {
      await onSalvar({
        nome: nome.trim(),
        email: email.trim(),
        telefone_whatsapp: telefone.trim(),
        cargo: cargo.trim(),
        empresa_id: empresaId || '',
        empresa_nome: empresaSelecionada?.nome || '',
        responsavel_id: responsavelId || '',
      });

      setNome('');
      setEmail('');
      setTelefone('');
      setCargo('');
      setEmpresaId('');
      onOpenChange(false);
    } catch (err) {
      setErro(
        err instanceof Error
          ? err.message
          : contatoEditando
            ? 'Não foi possível atualizar o contato.'
            : 'Não foi possível cadastrar o contato.'
      );
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <form onSubmit={handleSubmit}>
        <DialogHeader>
          <DialogTitle>
            {contatoEditando ? 'Editar Contato / Pessoa Chave' : 'Novo Contato / Lead'}
          </DialogTitle>
          <DialogDescription>
            {contatoEditando
              ? 'Atualize os dados do contato, empresa vinculada e vendedor responsável.'
              : 'Adicione uma pessoa de contato chave vinculada a uma empresa ou conta comercial.'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3.5 py-2">
          <div>
            <label className="text-xs font-medium text-foreground mb-1 block">
              Nome Completo *
            </label>
            <Input
              required
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex: Beatriz Mendes"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-foreground mb-1 block">
                E-mail Corporativo
              </label>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nome@empresa.com.br"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-foreground mb-1 block">
                WhatsApp / Telefone
              </label>
              <Input
                value={telefone}
                onChange={(e) => setTelefone(e.target.value)}
                placeholder="+5511988881234"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-foreground mb-1 block">
                Cargo / Função
              </label>
              <Input
                value={cargo}
                onChange={(e) => setCargo(e.target.value)}
                placeholder="Ex: Diretora de Operações"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-foreground mb-1 block">
                Empresa Vinculada
              </label>
              <select
                value={empresaId}
                onChange={(e) => setEmpresaId(e.target.value)}
                disabled={carregandoOpcoes}
                className="flex h-8 w-full rounded-md border border-input bg-background/50 px-2 py-1 text-xs text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="" className="bg-card text-foreground">
                  Sem empresa vinculada (Contato avulso)
                </option>
                {empresas.map((emp) => (
                  <option key={emp.id} value={emp.id} className="bg-card text-foreground">
                    {emp.nome}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-foreground mb-1 block">
              Vendedor Responsável
            </label>
            <select
              value={responsavelId}
              onChange={(e) => setResponsavelId(e.target.value)}
              disabled={carregandoOpcoes}
              className="flex h-8 w-full rounded-md border border-input bg-background/50 px-2 py-1 text-xs text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <option value="" className="bg-card text-foreground">
                Sem responsável definido
              </option>
              {membros.map((m) => (
                <option key={m.id} value={m.id} className="bg-card text-foreground">
                  {m.nome_completo} ({m.cargo})
                </option>
              ))}
            </select>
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
          <Button type="submit" disabled={salvando || !nome.trim()} className="gap-1.5">
            {salvando && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>{contatoEditando ? 'Salvar Alterações' : 'Cadastrar Contato'}</span>
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
