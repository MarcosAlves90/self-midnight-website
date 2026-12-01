"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { useId } from "react";
import { Label } from "@/components/ui/label";
import { BASIC_IMMUNITIES } from "@/modules/power-uses/domain/immunity-profile";
import type { EffectOptions } from "../types";

export function ImmunityOptions({ options, rank, onChange }: {
  options: EffectOptions; rank: number; onChange: (next: EffectOptions) => void;
}) {
  const id = useId();
  const entries = Object.entries(BASIC_IMMUNITIES).filter(([, profile]) => profile.rank === rank);
  if (!entries.length) return (
    <p className="text-sm text-muted-foreground">Os perfis automatizados usam 1, 2, 5 ou 10 graduações. Outras coberturas ficam com o mestre.</p>
  );
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>Cobertura de Imunidade</Label>
      <NativeSelect id={id} className="h-9 rounded-md border bg-background px-2 text-sm"
        value={entries.some(([code]) => code === options.immunityProfile) ? String(options.immunityProfile) : ""}
        onChange={(event) => onChange({ ...options, immunityProfile: event.target.value })}>
        <option value="">Selecione a cobertura</option>
        {entries.map(([code, profile]) => <option key={code} value={code}>{profile.label}</option>)}
      </NativeSelect>
    </div>
  );
}
