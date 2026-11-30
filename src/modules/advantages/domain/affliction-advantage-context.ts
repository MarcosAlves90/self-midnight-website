import type { Power } from "../../powers/domain/types";
import { hasPositiveAdvantage } from "./ids";
import type { AdvantageInstance } from "./types";
import type { CheckModifier } from "../../check-resolution";

export type AfflictionContextualNature = "fear" | "memory-alteration";

export function isAfflictionContextualNature(value: unknown): value is AfflictionContextualNature {
  return value === "fear" || value === "memory-alteration";
}

/** Explicit per-effect classification, never a name, free descriptor, or condition label. */
export function getAfflictionAdvantageContext(
  power: Power,
  effectId: string,
  advantages: readonly AdvantageInstance[] | undefined,
): { fearless: boolean; modifiers: CheckModifier[] } {
  const nature = effectId === "aflicao" ? power.effectOptions?.[effectId]?.aflicaoContextualNature : undefined;
  return {
    fearless: nature === "fear" && hasPositiveAdvantage(advantages, "impassivel"),
    modifiers: nature === "memory-alteration" && hasPositiveAdvantage(advantages, "memoria_eidetica")
      ? [{ label: "Memória Eidética (resistência)", value: 5 }] : [],
  };
}
