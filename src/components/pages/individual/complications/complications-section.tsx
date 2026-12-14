import { NativeSelect } from "@/components/ui/native-select";
import React, { useState } from "react";
import {
  AlertTriangle,
  BadgeCheck,
  Clock3,
  Plus,
  Trash2,
  Pencil,
  X,
  Check,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Tip } from "@/components/ui/tip";
import { useIdentityActions } from "@/contexts/IdentityContext";
import type { Complication } from "@/lib/types/character";
import { useIdentityField } from "@/hooks/use-identity-field";
import { cn } from "@/lib/utils";
import {
  evaluateCharacterApproval,
  MINIMUM_VALID_COMPLICATIONS,
} from "@/modules/character-approval";

import { COMPLICATION_CATALOG } from "./complication-catalog";

const ComplicationsSectionInner: React.FC = () => {
  const { updateIdentity } = useIdentityActions();
  const complications = useIdentityField("complications") || [];
  const [selectedType, setSelectedType] = useState(COMPLICATION_CATALOG[0].name);
  const [description, setDescription] = useState("");
  const [editingTarget, setEditingTarget] = useState<{
    id: string;
    ordinal: number;
    siblings: readonly Pick<Complication, "name" | "description">[];
  } | null>(null);
  const matchingRows = editingTarget
    ? complications.flatMap((entry, index) => entry.id === editingTarget.id ? [{ entry, index }] : [])
    : [];
  // Imported rows may share an ID. An ordinal is safe only against the same
  // ordered group; a refreshed or shortened group must not retarget the draft.
  const editingIndex = editingTarget && matchingRows.length === editingTarget.siblings.length &&
    matchingRows.every(({ entry }, i) =>
      entry.name === editingTarget.siblings[i].name &&
      entry.description === editingTarget.siblings[i].description)
    ? matchingRows[editingTarget.ordinal]?.index ?? -1
    : -1;
  const staleEdit = editingTarget !== null && editingIndex === -1;

  const id = React.useId();
  const typeId = id + "-type";
  const descriptionId = id + "-description";
  const selected = COMPLICATION_CATALOG.find((type) => type.name === selectedType);
  // Keep the original imported label selectable for the whole edit, including
  // while the user previews guidance for a different type.
  const originalName = editingTarget?.siblings[editingTarget.ordinal]?.name;
  const legacyOptions = [...new Set([originalName, selectedType])].filter(
    (name): name is string => name !== undefined && !COMPLICATION_CATALOG.some((type) => type.name === name),
  );

  const textarea = React.useRef<HTMLTextAreaElement>(null);
  const selector = React.useRef<HTMLSelectElement>(null);
  const composing = React.useRef(false);

  const handleAddOrUpdate = () => {
    if (composing.current || !description.trim()) return;

    let updatedComplications = [...(complications || [])];

    if (editingTarget) {
      if (editingIndex === -1) return;
      updatedComplications = updatedComplications.map((comp, index) =>
        index === editingIndex
          ? { ...comp, name: selectedType, description: description }
          : comp,
      );
      setEditingTarget(null);
    } else {
      const newComplication: Complication = {
        id: crypto.randomUUID(),
        name: selectedType,
        description: description,
      };
      updatedComplications.push(newComplication);
    }

    writeComplications(updatedComplications);
    selector.current?.focus();
    setDescription("");
    setSelectedType(COMPLICATION_CATALOG[0].name);
  };

  const handleEdit = (comp: Complication, index: number) => {
    setEditingTarget({
      id: comp.id,
      ordinal: complications.slice(0, index).filter((entry) => entry.id === comp.id).length,
      siblings: complications.filter((entry) => entry.id === comp.id)
        .map(({ name, description }) => ({ name, description })),
    });
    setSelectedType(comp.name);
    setDescription(comp.description);
    textarea.current?.focus();
  };

  const handleCancelEdit = () => {
    setEditingTarget(null);
    setDescription("");
    setSelectedType(COMPLICATION_CATALOG[0].name);
  };

  const writeComplications = (next: Complication[]) =>
    updateIdentity("complications", next);

  const handleRemove = (index: number) => {
    selector.current?.focus();
    const updatedComplications = (complications || []).filter(
      (_, entryIndex) => entryIndex !== index,
    );
    writeComplications(updatedComplications);

    if (editingIndex === index) {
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
                Quando o Mestre usa uma Complicação para criar um problema no jogo, o jogador recebe{" "}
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
            <p className="text-[10px] text-muted-foreground">
              {approval.validComplicationCount}/{MINIMUM_VALID_COMPLICATIONS}{" "}
              complicações válidas
              {approval.hasMotivation
                ? " · Motivação presente"
                : " · Motivação ausente"}
            </p>
            {approval.missing.length > 0 && (
              <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                {approval.missing.includes("minimum-complications") && (
                  <li>Mínimo {MINIMUM_VALID_COMPLICATIONS} complicações válidas</li>
                )}
                {approval.missing.includes("motivation") && (
                  <li>Adicione uma Motivação</li>
                )}
              </ul>
            )}
          </div>
        </div>
      </div>

      <div className="@container mb-4 space-y-3 rounded-lg border border-border/20 bg-muted/10 p-3">
        <div className="grid min-w-0 gap-3">
          <div className="min-w-0">
            <label
              htmlFor={typeId}
              className="text-[10px] font-medium text-muted-foreground uppercase mb-1 block"
            >
              Tipo
            </label>
            <NativeSelect
              id={typeId}
              ref={selector}
              aria-describedby={id + "-definition"}
              name="complication-type"
              className="min-h-10 w-full rounded-md border-transparent focus:bg-background bg-background/50 px-2 py-1 text-xs shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
            >
              {legacyOptions.map((name) => <option key={name} value={name}>{name}</option>)}
              {(["motivation", "other"] as const).map((category) => (
                <optgroup key={category} label={category === "motivation" ? "Motivações" : "Outras complicações"}>
                  {COMPLICATION_CATALOG.filter((type) => type.category === category).map((type) => (
                    <option key={type.name} value={type.name}>{type.name}</option>
                  ))}
                </optgroup>
              ))}
            </NativeSelect>
            <p id={id + "-definition"} className="mt-1.5 wrap-anywhere text-xs text-muted-foreground">
              {selected?.definition ?? "Complicação personalizada já registrada na ficha."}
            </p>
          </div>
          <div className="min-w-0">
            <label
              htmlFor={descriptionId}
              className="text-[10px] font-medium text-muted-foreground uppercase mb-1 block"
            >
              Descrição
            </label>
            <p id={id + "-guidance"} className="mb-1.5 wrap-anywhere text-xs text-muted-foreground">
              {selected?.guidance ?? "Como essa situação dificulta a vida do herói?"}
            </p>
            <Textarea
              ref={textarea}
              id={descriptionId}
              name="complication-description"
              aria-describedby={id + "-guidance"}
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              onCompositionStart={() => { composing.current = true; }}
              onCompositionEnd={() => { composing.current = false; }}
              placeholder="Descreva a complicação..."
              className="max-h-64 resize-y border-transparent bg-muted/20 focus:bg-background"
            />
            <details key={JSON.stringify([editingTarget, selectedType])} className="mt-1 text-xs text-muted-foreground">
              <summary className="w-fit cursor-pointer rounded px-1 py-2 focus-visible:outline-ring">
                Exemplo de preenchimento
              </summary>
              <p className="wrap-anywhere px-1 pb-1">
                {selected?.example ?? "Um compromisso anterior impede o herói de acompanhar a equipe."}
              </p>
            </details>
          </div>
        </div>

        {staleEdit && (
          <p role="status" className="text-xs text-muted-foreground">
            A complicação mudou desde o início da edição. Seu rascunho ainda está aqui; copie o texto antes de iniciar outra edição.
          </p>
        )}
        <div className="flex justify-end gap-2 pt-1">
          {editingTarget && (
            <Button
              onClick={() => { handleCancelEdit(); selector.current?.focus(); }}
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
            disabled={!description.trim() || staleEdit}
            className={cn(
              "h-7 text-xs px-3",
              editingTarget
                ? "bg-primary text-primary-foreground"
                : "bg-secondary text-secondary-foreground",
            )}
            size="sm"
          >
            {editingTarget ? (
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
        {complications.map((comp, index) => (
          <div
            key={complications.filter((entry) => entry.id === comp.id).length === 1
              ? comp.id : JSON.stringify([comp.id, index])}
            className={cn(
              "rounded-md p-2 border flex justify-between items-start gap-2 group transition-all duration-200",
              editingIndex === index
                ? "border-primary/50 bg-primary/5 shadow-[0_0_10px_rgba(var(--primary),0.1)]"
                : "border-border/30 bg-muted/20 hover:bg-muted/40",
            )}
          >
            <div className="space-y-0.5 flex-1 min-w-0">
              <div className="font-medium text-xs text-primary wrap-anywhere">
                {comp.name}
              </div>
              <p className="text-[11px] text-muted-foreground leading-snug whitespace-pre-wrap wrap-anywhere">
                {comp.description}
              </p>
            </div>
            <div className="flex items-center gap-0.5 shrink-0">
              <Button
                variant="ghost"
                size="icon"
                className="size-11 text-muted-foreground hover:text-primary"
                onClick={() => handleEdit(comp, index)}
                aria-label={`Editar ${comp.name}`}
              >
                <Pencil className="w-3 h-3" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="size-11 text-muted-foreground hover:text-destructive"
                onClick={() => handleRemove(index)}
                aria-label={`Remover ${comp.name}`}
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


    </div>
  );
};

export const ComplicationsSection = React.memo(ComplicationsSectionInner);
