"use client";

import { useId, useState, type ReactNode } from "react";
import { FormInput } from "@/components/ui/form-input";
import {
  parseManualDefenseBonus,
  MAX_MANUAL_DEFENSE_BONUS,
} from "@/modules/character-defense/domain/manual-bonuses";

export const DEFENSE_NUMBER_FIELD =
  "mx-auto h-9 w-full max-w-16 px-0.5 text-center font-mono text-xs tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none";

export interface ManualDefenseBonusProps {
  targetKey: string;
  title: string;
  value: number;
  isEditMode: boolean;
  describedBy: string;
  exceptional: boolean;
  onCommit: (value: number) => boolean;
}

export function ManualDefenseBonus({
  title,
  value,
  isEditMode,
  describedBy,
  exceptional,
  onCommit,
  children,
}: ManualDefenseBonusProps & {
  children: (control: ReactNode, details: ReactNode) => ReactNode;
}) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const [rejected, setRejected] = useState(false);
  const explanationId = id + "-exception";
  const errorId = id + "-error";
  const formatted = value > 0 ? `+${value}` : value === 0 ? "" : String(value);

  function commit() {
    if (draft === null) return;
    const parsed = parseManualDefenseBonus(draft);
    setRejected(
      parsed === undefined || (parsed !== value && !onCommit(parsed)),
    );
    setDraft(null);
  }

  const control = isEditMode ? (
    <FormInput
      aria-label={`Bônus manual: ${title}`}
      aria-describedby={[
        describedBy,
        exceptional && explanationId,
        rejected && errorId,
      ]
        .filter(Boolean)
        .join(" ")}
      aria-invalid={rejected || undefined}
      type="text"
      value={draft ?? formatted}
      onChange={(event) => {
        setDraft(event.target.value);
        setRejected(false);
      }}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === "Escape") {
          event.preventDefault();
          if (event.key === "Enter") commit();
          else {
            setDraft(null);
            setRejected(false);
          }
        }
      }}
      autoComplete="off"
      spellCheck={false}
      placeholder="0"
      className={DEFENSE_NUMBER_FIELD}
    />
  ) : formatted ? (
    <strong className="font-mono text-xs text-foreground">{formatted}</strong>
  ) : (
    <span className="text-xs text-muted-foreground">
      <span aria-hidden="true">–</span>
      <span className="sr-only">Sem bônus manual</span>
    </span>
  );
  const error = rejected && isEditMode && (
    <p id={errorId} role="status" className="text-xs text-destructive">
      {title}: o bônus não pôde ser aplicado. Use um inteiro entre -
      {MAX_MANUAL_DEFENSE_BONUS} e {MAX_MANUAL_DEFENSE_BONUS}. O valor anterior
      foi mantido.
    </p>
  );
  const explanation = exceptional && (
    <>
      <span id={explanationId} className="sr-only">
        Bônus excepcional de Resistência: não compra graduações e não gasta PP.
      </span>
      <details className="text-xs text-muted-foreground">
        <summary className="w-fit cursor-pointer rounded px-1 py-1 focus-visible:outline-2 focus-visible:outline-ring">
          {value !== 0 ? "Ajuste excepcional ativo" : "Ajuste excepcional"}
        </summary>
        <p className="mt-1">
          Resistência normalmente vem de Vigor, Proteção e Rolamento Defensivo.
          Use este bônus manual apenas como exceção: não compra graduações e não
          gasta PP.
        </p>
      </details>
    </>
  );

  return children(
    control,
    explanation || error ? (
      <>
        {explanation}
        {error}
      </>
    ) : null,
  );
}
