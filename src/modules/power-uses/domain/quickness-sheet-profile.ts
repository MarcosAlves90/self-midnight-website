import { getPowerEffectProfile } from "@/modules/powers/domain/power-effect-profile";
import type { Power } from "@/modules/powers";
import type { QuicknessScope } from "./quickness-task-duration";

export interface SheetQuicknessOption {
  powerId: string;
  label: string;
  effectiveRank: number;
  scope: QuicknessScope | null;
}

export function normalizeQuicknessTaskId(value: string): string {
  return value.normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase("pt-BR");
}

export function listSheetQuicknessOptions(powers: readonly Power[]): SheetQuicknessOption[] {
  if (!Array.isArray(powers)) return [];
  return powers.flatMap((power) => {
    if (!power || typeof power !== "object" || typeof power.id !== "string" ||
        typeof power.name !== "string" || !Array.isArray(power.effects) ||
        !power.effects.every((effect) => effect && typeof effect.id === "string") ||
        !power.effects.some(({ id }) => id === "rapidez") || !Array.isArray(power.modifiers) ||
        !power.modifiers.every((instance) => instance && typeof instance.modifierId === "string" &&
          instance.modifier && typeof instance.modifier === "object" &&
          (instance.appliesTo === undefined || Array.isArray(instance.appliesTo)) &&
          (instance.modifier.appliesTo === undefined || Array.isArray(instance.modifier.appliesTo)))) return [];
    let rank: number;
    try {
      rank = getPowerEffectProfile(power, "rapidez").rank;
    } catch {
      return []; // An invalid stored power must not break unrelated skill checks.
    }
    if (!Number.isSafeInteger(rank) || rank <= 0) return [];
    const options = power.effectOptions?.rapidez;
    const mode = options?.quicknessScope;
    const task = typeof options?.quicknessTask === "string" ? normalizeQuicknessTaskId(options.quicknessTask) : "";
    const hasUnspecifiedLimit = power.modifiers.some((instance) => {
      const targets = instance.appliesTo ?? instance.modifier.appliesTo;
      return instance.modifierId === "limitado" && (!targets || targets.includes("rapidez"));
    });
    const scope: QuicknessScope | null = mode === "physical" || mode === "mental"
      ? { kind: "type", type: mode }
      : mode === "task" && task ? { kind: "task", taskId: task }
        : (mode === undefined || mode === "any") && !hasUnspecifiedLimit ? { kind: "any" } : null;
    return [{ powerId: power.id, label: power.name, effectiveRank: rank, scope }];
  });
}
