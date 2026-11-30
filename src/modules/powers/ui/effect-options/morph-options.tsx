"use client";

import { useId } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { EffectOptions } from "../types";

export function MorphOptions({ options, rank, onChange }: {
  options: EffectOptions;
  rank: number;
  onChange: (next: EffectOptions) => void;
}) {
  const field = useId();
  if (rank !== 1) return (
    <p className="text-sm text-muted-foreground">Grupos e outras formas nas graduações superiores são adjudicados pelo mestre.</p>
  );
  const label = typeof options.alternateAppearance === "string" ? options.alternateAppearance : "";
  return (
    <div className="space-y-2">
      <Label htmlFor={field}>Aparência alternativa</Label>
      <Input id={field} value={label} maxLength={80} placeholder="Ex.: Guarda do porto" aria-describedby={field + "-help"}
        onChange={(event) => onChange({ ...options, alternateAppearance: event.target.value })} />
      <p id={field + "-help"} className="text-xs text-muted-foreground">
        Morfar 1 tem uma forma alternativa. Isso não altera atributos, tamanho nem habilidades.
      </p>
    </div>
  );
}
