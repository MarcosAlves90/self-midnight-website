"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { NativeSelect } from "@/components/ui/native-select";
import {
  calculatePowerTotalCostDomain,
  hasSupportedRemovableScope,
  isRemovableModifier,
} from "../domain/power-cost";
import type { Power } from "./types";

export type RemovablePricingControlsProps = {
  power: Power;
  onChange: (mode: "normal" | "easy" | null, indestructible: boolean) => void;
};

export function RemovablePricingControls({
  power,
  onChange,
}: RemovablePricingControlsProps) {
  if (power.effects.length === 0) return null;
  const entries = power.modifiers.filter(isRemovableModifier);
  const entry = entries[0];
  const savedMode = entry?.options?.removableMode;
  const mode = !entry ? "none" : savedMode === "easy" ? "easy" : "normal";
  const supported = !power.alternatives?.length;
  const valid =
    entries.length === 1 &&
    hasSupportedRemovableScope(power.effects, entry) &&
    (savedMode === undefined ||
      savedMode === "normal" ||
      savedMode === "easy") &&
    (entry.options?.indestructible === undefined ||
      typeof entry.options.indestructible === "boolean");
  const indestructible = entry?.options?.indestructible === true;
  const gross = calculatePowerTotalCostDomain({
    ...power,
    modifiers: power.modifiers.filter(
      (modifier) => !isRemovableModifier(modifier),
    ),
  });
  const net = calculatePowerTotalCostDomain(power);

  return (
    <fieldset className="border-b border-border px-3 py-2 text-xs">
      <legend className="sr-only">Preço do dispositivo</legend>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <label>
          Removibilidade do poder{" "}
          <NativeSelect
            className="bg-background"
            value={!entry ? "none" : !valid ? "review" : mode}
            onChange={(event) => {
              const value = event.target.value;
              if (value === "none") onChange(null, false);
              else if (value === "normal" || value === "easy")
                onChange(value, indestructible);
            }}
          >
            {!valid && entry && (
              <option value="review" disabled>
                Revisar configuração
              </option>
            )}
            <option value="none">Sem falha</option>
            <option value="normal" disabled={!supported}>
              Removível
            </option>
            <option value="easy" disabled={!supported}>
              Facilmente removível
            </option>
          </NativeSelect>
        </label>
        {entry && valid && supported && (
          <>
            <label>
              <Checkbox
                checked={indestructible}
                onCheckedChange={(state) => onChange(
                    mode === "easy" ? "easy" : "normal",
                    (state === true),
                  )
                }
              />{" "}
              Indestrutível
            </label>
            <output>
              {gross} PP antes da falha · {gross - net} PP de desconto · {net}{" "}
              PP final
            </output>
          </>
        )}
      </div>
      {!supported && (
        <p>Desconto não calculado para poderes com alternativas.</p>
      )}
      {entry && !valid && supported && (
        <p>Desconto não calculado: confirme a falha para o poder inteiro.</p>
      )}
    </fieldset>
  );
}
