import { NativeSelect } from "@/components/ui/native-select";
import React, { useState } from "react";
import {
  AlertTriangle,
  BadgeCheck,
  Clock3,
  Plus,
  Trash2,
  Info,
  Pencil,
  X,
  Check,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormInput } from "@/components/ui/form-input";
import { Tip } from "@/components/ui/tip";
import { useIdentityActions } from "@/contexts/IdentityContext";
import type { Complication } from "@/lib/types/character";
import { useIdentityField } from "@/hooks/use-identity-field";
import { cn } from "@/lib/utils";
import {
  evaluateCharacterApproval,
  MINIMUM_VALID_COMPLICATIONS,
} from "@/modules/character-approval";

const COMPLICATION_TYPES = [
  "Motivação: Aceitação",
  "Motivação: Adrenalina",
  "Motivação: Cobiça",
  "Motivação: Fazer o Bem",
  "Motivação: Justiça",
  "Motivação: Patriotismo",
  "Motivação: Reconhecimento",
  "Motivação: Responsabilidade",
  "Acidente",
  "Deficiência",
  "Fama",
  "Fobia",
  "Fraqueza",
  "Honra",
  "Identidade",
  "Inimigo",
  "Irritação",
  "Obsessão",
  "Ódio",
  "Peculiaridade",
  "Perda de Poder",
  "Preconceito",
  "Relacionamento",
  "Reputação",
  "Responsabilidade",
  "Rivalidade",
  "Segredo",
  "Vício",
];

const COMPLICATION_PLACEHOLDERS: Record<string, string> = {
  "Motivação: Aceitação":
    "Por que o herói busca aceitação? Ele se sente diferente ou isolado?",
  "Motivação: Adrenalina":
    "Como a busca por emoção e perigo afeta as decisões do herói?",
  "Motivação: Cobiça":
    "O que o herói busca ganhar? Dinheiro, fama ou recursos?",
  "Motivação: Fazer o Bem":
    "O que impulsiona o senso moral do herói? Alguma promessa ou crença?",
  "Motivação: Justiça":
    "Até onde o herói vai para punir os culpados? Ele opera fora da lei?",
  "Motivação: Patriotismo":
    "A qual nação ou ideal o herói é devoto? Isso entra em conflito com outros deveres?",
  "Motivação: Reconhecimento":
    "Por que o herói precisa ser notado? Ele teme o esquecimento?",
  "Motivação: Responsabilidade":
    "Qual é o dever que o herói sente que deve cumprir?",
  Acidente: "Que tipo de acidente o herói costuma causar ou sofrer?",
  Deficiência: "Qual é a limitação física e como ela desafia o herói?",
  Fama: "Como a atenção da mídia e dos fãs atrapalha a vida do herói?",
  Fobia: "Do que o herói tem medo irracional? Como ele reage?",
  Fraqueza: "O que supera as defesas do herói? (Ex: Kriptonita, Prata, Magia)",
  Honra: "Qual código o herói segue que limita suas ações contra vilões?",
  Identidade:
    "Quem é o herói na vida civil e por que isso deve ser mantido em segredo?",
  Inimigo: "Quem quer prejudicar o herói e por quê?",
  Irritação: "O que tira o herói do sério e o faz perder o controle?",
  Obsessão: "Pelo que ou quem o herói é obcecado? Como isso o distrai?",
  Ódio: "O que o herói odeia irracionalmente e ataca sem pensar?",
  Peculiaridade: "Qual hábito estranho ou neurose o herói possui?",
  "Perda de Poder":
    "O que faz os poderes do herói falharem? (Ex: Falta de sol, objeto roubado)",
  Preconceito:
    "Por que o herói sofre preconceito? Aparência, origem ou crença?",
  Relacionamento:
    "Quem são as pessoas importantes que podem ser usadas contra o herói?",
  Reputação: "Por que as pessoas desconfiam ou temem o herói?",
  Responsabilidade:
    "Quais obrigações (trabalho, família) conflitam com a vida de herói?",
  Rivalidade: "Com quem o herói compete e tenta superar a todo custo?",
  Segredo: "O que o herói esconde que poderia arruiná-lo se descoberto?",
  Vício: "Do que o herói depende física ou psicologicamente?",
};

const ComplicationsSectionInner: React.FC = () => {
  const { updateIdentity } = useIdentityActions();
  const complications = useIdentityField("complications") || [];
  const [selectedType, setSelectedType] = useState(COMPLICATION_TYPES[0]);
  const [description, setDescription] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);

  React.useEffect(() => {
    if (process.env.NODE_ENV === "development") {
      console.debug("[dev-complications] render");
    }
  });

  const handleAddOrUpdate = () => {
    if (!description.trim()) return;

    let updatedComplications = [...(complications || [])];

    if (editingId) {
      updatedComplications = updatedComplications.map((comp) =>
        comp.id === editingId
          ? { ...comp, name: selectedType, description: description }
          : comp,
      );
      setEditingId(null);
    } else {
      const newComplication: Complication = {
        id: crypto.randomUUID(),
        name: selectedType,
        description: description,
      };
      updatedComplications.push(newComplication);
    }

    writeComplications(updatedComplications);
    setDescription("");
    setSelectedType(COMPLICATION_TYPES[0]);
  };

  const handleEdit = (comp: Complication) => {
    setEditingId(comp.id);
    setSelectedType(comp.name);
    setDescription(comp.description);
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setDescription("");
    setSelectedType(COMPLICATION_TYPES[0]);
  };

  const writeComplications = (next: Complication[]) =>
    updateIdentity("complications", next);

  const handleRemove = (id: string) => {
    const updatedComplications = (complications || []).filter(
      (c) => c.id !== id,
    );
    writeComplications(updatedComplications);

    if (editingId === id) {
      handleCancelEdit();
    }
  };

  const approval = evaluateCharacterApproval(complications);

  return (
    <div className="min-w-0 rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex items-center gap-2 mb-4 pb-2 border-b border-border/40">
        <AlertTriangle className="w-4 h-4 text-primary" aria-hidden="true" />
        <Tip
          content={
            <div className="max-w-xs text-xs space-y-2">
              <p>
                As Complicações representam desafios, problemas pessoais ou
                vulnerabilidades que os heróis devem superar.
              </p>
              <p>
                Quando uma Complicação afeta o herói no jogo, o jogador recebe{" "}
                <strong>Pontos Heróicos</strong>.
              </p>
              <p>
                Você deve escolher pelo menos duas Complicações, sendo uma delas
                a <strong>Motivação</strong>.
              </p>
            </div>
          }
          side="top"
          align="start"
        >
          <h2 className="text-base font-semibold cursor-help decoration-dotted underline underline-offset-2 w-fit">
            Complicações
          </h2>
        </Tip>
      </div>

      <div
        className={cn(
          "mb-4 flex items-center justify-between gap-3 rounded-md border px-3 py-2",
          approval.isApproved
            ? "border-emerald-500/25 bg-emerald-500/5"
            : "border-amber-500/20 bg-amber-500/5",
        )}
        role="status"
        aria-label="Status da aprovação da ficha"
        data-approval-status={approval.status}
      >
        <div className="flex min-w-0 items-center gap-2">
          {approval.isApproved ? (
            <BadgeCheck
              className="h-4 w-4 shrink-0 text-emerald-500"
              aria-hidden="true"
            />
          ) : (
            <Clock3
              className="h-4 w-4 shrink-0 text-amber-500"
              aria-hidden="true"
            />
          )}
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider">
              {approval.isApproved ? "Ficha aprovada" : "Ficha pendente"}
            </p>
            <p className="truncate text-[10px] text-muted-foreground">
              {approval.validComplicationCount}/{MINIMUM_VALID_COMPLICATIONS}{" "}
              complicações válidas
              {approval.hasMotivation
                ? " · Motivação presente"
                : " · Motivação ausente"}
            </p>
          </div>
        </div>
      </div>

      <div className="@container mb-4 space-y-3 rounded-lg border border-border/20 bg-muted/10 p-3">
        <div className="grid min-w-0 gap-3 @min-[30rem]:grid-cols-[minmax(11rem,2fr)_minmax(0,3fr)]">
          <div className="min-w-0">
            <label
              htmlFor="complication-type"
              className="text-[10px] font-medium text-muted-foreground uppercase mb-1 block"
            >
              Tipo
            </label>
            <NativeSelect
              id="complication-type"
              name="complication-type"
              className="min-h-10 w-full rounded-md border-transparent focus:bg-background bg-background/50 px-2 py-1 text-xs shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
            >
              {COMPLICATION_TYPES.map((type) => (
                <option
                  key={type}
                  value={type}
                  className="bg-background text-foreground"
                >
                  {type}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="min-w-0">
            <label
              htmlFor="complication-description"
              className="text-[10px] font-medium text-muted-foreground uppercase mb-1 block"
            >
              Descrição
            </label>
            <FormInput
              id="complication-description"
              name="complication-description"
              debounceMs={300}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                COMPLICATION_PLACEHOLDERS[selectedType] ||
                "Descreva a complicação..."
              }
              className="min-h-10 text-sm bg-muted/20 border-transparent focus:bg-background"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          {editingId && (
            <Button
              onClick={handleCancelEdit}
              variant="ghost"
              size="sm"
              className="h-7 text-xs"
            >
              <X className="w-3 h-3 mr-1.5" />
              Cancelar
            </Button>
          )}
          <Button
            onClick={handleAddOrUpdate}
            disabled={!description.trim()}
            className={cn(
              "h-7 text-xs px-3",
              editingId
                ? "bg-primary text-primary-foreground"
                : "bg-secondary text-secondary-foreground",
            )}
            size="sm"
          >
            {editingId ? (
              <>
                <Check className="w-3 h-3 mr-1.5" />
                Atualizar
              </>
            ) : (
              <>
                <Plus className="w-3 h-3 mr-1.5" />
                Adicionar
              </>
            )}
          </Button>
        </div>
      </div>

      <div className="space-y-2">
        {complications.map((comp) => (
          <div
            key={comp.id}
            className={cn(
              "rounded-md p-2 border flex justify-between items-start gap-2 group transition-all duration-200",
              editingId === comp.id
                ? "border-primary/50 bg-primary/5 shadow-[0_0_10px_rgba(var(--primary),0.1)]"
                : "border-border/30 bg-muted/20 hover:bg-muted/40",
            )}
          >
            <div className="space-y-0.5 flex-1 min-w-0">
              <div className="font-medium text-xs text-primary truncate">
                {comp.name}
              </div>
              <p className="text-[11px] text-muted-foreground leading-snug break-words">
                {comp.description}
              </p>
            </div>
            <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6 text-muted-foreground hover:text-primary"
                onClick={() => handleEdit(comp)}
                title="Editar"
              >
                <Pencil className="w-3 h-3" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6 text-muted-foreground hover:text-destructive"
                onClick={() => handleRemove(comp.id)}
                title="Remover"
              >
                <Trash2 className="w-3 h-3" />
              </Button>
            </div>
          </div>
        ))}

        {complications.length === 0 && (
          <div className="text-center py-6 text-muted-foreground/50 text-[10px] border border-dashed border-border/20 rounded-md bg-muted/5">
            Nenhuma complicação adicionada.
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {approval.missing.includes("minimum-complications") && (
          <div className="flex items-center gap-1.5 text-amber-500 text-[10px] bg-amber-500/5 px-2 py-1 rounded border border-amber-500/10">
            <Info className="w-3 h-3" />
            <span>
              Mínimo {MINIMUM_VALID_COMPLICATIONS} complicações válidas (
              {approval.validComplicationCount}/{MINIMUM_VALID_COMPLICATIONS})
            </span>
          </div>
        )}
        {approval.missing.includes("motivation") && (
          <div className="flex items-center gap-1.5 text-amber-500 text-[10px] bg-amber-500/5 px-2 py-1 rounded border border-amber-500/10">
            <Info className="w-3 h-3" />
            <span>Adicione uma Motivação</span>
          </div>
        )}
      </div>
    </div>
  );
};

export const ComplicationsSection = React.memo(ComplicationsSectionInner);
