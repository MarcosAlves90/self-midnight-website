"use client";

import { useId, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { STATUS_TABLE_NUMBER_FIELD } from "../status-table";
import { FormInput } from "@/components/ui/form-input";
import {
  parseManualDefenseBonus,
  MAX_MANUAL_DEFENSE_BONUS,
} from "@/modules/character-defense/domain/manual-bonuses";

export const DEFENSE_NUMBER_FIELD = cn(
  STATUS_TABLE_NUMBER_FIELD,
  "mx-auto [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none",
);

export interface ManualDefenseBonusProps {
  targetKey: string;
  title: string;
  value: number;
  isEditMode: boolean;
  describedBy: string;
  onCommit: (value: number) => boolean;
}

export function ManualDefenseBonus({
  title,
  value,
  isEditMode,
  describedBy,
  onCommit,
  children,
}: ManualDefenseBonusProps & {
  children: (control: ReactNode, feedback: ReactNode) => ReactNode;
}) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const [rejected, setRejected] = useState(false);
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
      aria-describedby={rejected ? describedBy + " " + errorId : describedBy}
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
  return children(control, error || null);
}
