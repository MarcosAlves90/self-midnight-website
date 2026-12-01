"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { useId } from "react";
import { Label } from "@/components/ui/label";
import type { EffectOptions } from "../types";

export function LuckControlOptions({ options, rank, onChange }: {
  options: EffectOptions; rank: number; onChange: (next: EffectOptions) => void;
}) {
  const id = useId();
  if (rank !== 1) return <p className="text-sm text-muted-foreground">O encontro automatiza apenas Conceder ponto heróico na graduação 1.</p>;
  return <div className="grid gap-2">
    <Label htmlFor={id}>Capacidade de Controle de Sorte</Label>
    <NativeSelect id={id} value={options.luckControlOption === "bestow" ? "bestow" : ""}
      className="h-9 rounded-md border bg-background px-2 text-sm"
      onChange={(event) => onChange({ ...options, luckControlOption: event.target.value })}>
      <option value="">Selecione a capacidade</option>
      <option value="bestow">Conceder ponto heróico</option>
    </NativeSelect>
  </div>;
}
