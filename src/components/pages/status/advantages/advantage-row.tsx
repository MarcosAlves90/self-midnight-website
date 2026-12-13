"use client";

import { AlertTriangle, Settings2, StickyNote } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { TableCell, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import AdvantageDetails, {
  getAdvantageCategoryLabel,
  type AdvantageDetailsProps,
} from "./advantage-details";
import { AdvantagePopover } from "./advantage-popover";

const configuredAdvantages = new Set([
  "maestria_em_pericia",
  "atordoar",
  "segunda_chance",
  "beneficio",
  "inimigo_favorito",
  "ambiente_favorito",
  "fascinar",
  "critico_aprimorado",
  "ataque_preciso",
  "esforco_supremo",
  "linguista",
]);
const triggerFocus =
  "rounded-sm focus-visible:outline-2 focus-visible:outline-ring";
const iconTrigger = cn(
  triggerFocus,
  "grid size-11 shrink-0 place-items-center text-muted-foreground hover:text-foreground sm:size-7",
);

function textPreview(text: string, fallback: string) {
  return text.length > 160 || text.split("\n").length > 4 ? fallback : text;
}

export default function AdvantageRow({
  onNotesChange,
  ...details
}: AdvantageDetailsProps & { onNotesChange: (notes: string) => void }) {
  const { advantage, definition, violations, isEditMode } = details;
  const displayName =
    definition?.name ?? `Vantagem desconhecida: ${advantage.advantageId}`;
  const category = definition
    ? getAdvantageCategoryLabel(definition.category)
    : "Desconhecida";
  const description =
    definition?.summary ??
    "Vantagem não encontrada no catálogo; a instância foi preservada para revisão.";
  // Older persisted records are not decoded field by field. Reading a bad
  // value must not crash neighboring rows or silently replace it in storage.
  const storedNote = typeof advantage.notes === "string" ? advantage.notes : "";
  const note = storedNote.trim() ? storedNote : undefined;
  const noteLabel = `Notas de ${displayName}`;
  const hasWarnings = violations.length > 0;

  return (
    <TableRow>
      <th
        scope="row"
        className="min-w-0 px-2 py-1 text-left text-xs font-medium"
      >
        <div className="flex min-w-0 items-center gap-1">
          <div className="min-w-0">
            <AdvantagePopover
              label={displayName}
              tooltip={textPreview(description, "Abrir descrição completa")}
              className={cn(
                triggerFocus,
                "min-h-11 text-left whitespace-normal wrap-anywhere hover:underline sm:min-h-7",
              )}
              trigger={displayName}
            >
              <p className="text-xs leading-relaxed whitespace-pre-wrap wrap-anywhere">
                {description}
              </p>
            </AdvantagePopover>
            <span className="block text-[10px] text-muted-foreground sm:hidden">
              {category}
            </span>
          </div>
          {(isEditMode || note) && (
            <AdvantagePopover
              key={isEditMode ? "note-editor" : "note-reader"}
              label={noteLabel}
              tooltip={
                note
                  ? textPreview(note, "Abrir nota completa")
                  : "Adicionar nota"
              }
              className={iconTrigger}
              trigger={<StickyNote className="size-3.5" aria-hidden="true" />}
            >
              {isEditMode ? (
                <Textarea
                  aria-label={noteLabel}
                  data-advantage-initial-focus
                  value={storedNote}
                  onChange={(event) => onNotesChange(event.target.value)}
                  rows={4}
                  className="max-h-40 min-w-0 resize-y"
                />
              ) : (
                <p className="text-xs leading-relaxed whitespace-pre-wrap wrap-anywhere">
                  {note}
                </p>
              )}
            </AdvantagePopover>
          )}
          {(isEditMode ||
            hasWarnings ||
            configuredAdvantages.has(advantage.advantageId)) && (
            <AdvantagePopover
              key={isEditMode ? "settings-editor" : "settings-reader"}
              label={
                hasWarnings
                  ? `Configuração e avisos de ${displayName}`
                  : `Configuração de ${displayName}`
              }
              tooltip={
                hasWarnings
                  ? violations[0].message
                  : isEditMode
                    ? "Editar configuração"
                    : "Consultar configuração"
              }
              className={cn(iconTrigger, hasWarnings && "text-amber-300")}
              trigger={
                hasWarnings ? (
                  <AlertTriangle className="size-3.5" aria-hidden="true" />
                ) : (
                  <Settings2 className="size-3.5" aria-hidden="true" />
                )
              }
            >
              <AdvantageDetails {...details} />
            </AdvantagePopover>
          )}
        </div>
      </th>
      <TableCell className="hidden whitespace-normal text-xs text-muted-foreground sm:table-cell">
        {category}
      </TableCell>
      <TableCell className="whitespace-normal wrap-anywhere px-1 text-center text-xs tabular-nums">
        {advantage.ranks}
      </TableCell>
      <TableCell className="whitespace-normal wrap-anywhere px-1 text-center text-xs tabular-nums">
        {definition ? (
          advantage.ranks
        ) : (
          <span aria-label="Custo não avaliado">—</span>
        )}
      </TableCell>
    </TableRow>
  );
}
