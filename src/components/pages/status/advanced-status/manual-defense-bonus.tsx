"use client";

import { useId, useState } from "react";
import { FormInput } from "@/components/ui/form-input";
import { parseManualDefenseBonus, MAX_MANUAL_DEFENSE_BONUS } from "@/modules/character-defense/domain/manual-bonuses";

export function ManualDefenseBonus({
  title, value, isEditMode, describedBy, exceptional, onCommit,
}: {
  targetKey: string;
  title: string;
  value: number;
  isEditMode: boolean;
  describedBy: string;
  exceptional: boolean;
  onCommit: (value: number) => boolean;
}) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const [rejected, setRejected] = useState(false);
  const explanationId = id + "-exception";
  const errorId = id + "-error";
  const formatted = value > 0 ? `+${value}` : value === 0 ? "" : String(value);
  if (!isEditMode && value === 0) return null;

  function commit() {
    if (draft === null) return;
    const parsed = parseManualDefenseBonus(draft);
    setRejected(parsed === undefined || (parsed !== value && !onCommit(parsed)));
    setDraft(null);
  }

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
      {isEditMode ? (
        <label className="flex items-center gap-1.5">
          Bônus manual
          <FormInput
            aria-label={`Bônus manual: ${title}`}
            aria-describedby={[describedBy, exceptional && explanationId, rejected && errorId].filter(Boolean).join(" ")}
            aria-invalid={rejected || undefined}
            type="text"
            value={draft ?? formatted}
            onChange={(event) => { setDraft(event.target.value); setRejected(false); }}
            onBlur={commit}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === "Escape") {
                event.preventDefault();
                if (event.key === "Enter") commit();
                else { setDraft(null); setRejected(false); }
              }
            }}
            autoComplete="off"
            spellCheck={false}
            placeholder="0"
            className="h-8 w-[4.5rem] px-1 text-center font-mono"
          />
        </label>
      ) : (
        <span>Bônus manual <strong className="text-foreground">{formatted}</strong></span>
      )}
      {exceptional && (
        <details className="text-xs max-w-[16rem]">
          <summary className="cursor-pointer px-1 py-1">{value !== 0 ? "Ajuste excepcional ativo" : "Ajuste excepcional"}</summary>
          <p id={explanationId}>
            Resistência normalmente vem de Vigor, Proteção e Rolamento Defensivo. Use este bônus apenas como exceção: não compra graduações e não gasta PP.
          </p>
        </details>
      )}
      {rejected && isEditMode && (
        <span id={errorId} role="status" className="basis-full text-destructive">
          O bônus não pôde ser aplicado. Use um inteiro entre -{MAX_MANUAL_DEFENSE_BONUS} e {MAX_MANUAL_DEFENSE_BONUS}. O valor anterior foi mantido.
        </span>
      )}
    </div>
  );
}
