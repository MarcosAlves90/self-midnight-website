import { getPowerEffectProfile } from "@/modules/powers/domain/power-effect-profile";
import type { Effect, ModifierInstance, Power } from "@/modules/powers";
import { MIN_PUBLISHED_TIME_RANK, type QuicknessScope } from "./quickness-task-duration";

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
  return powers.flatMap((power: Power) => {
    if (!power || typeof power !== "object" || typeof power.id !== "string" ||
        typeof power.name !== "string" || !Array.isArray(power.effects) ||
        !power.effects.every((effect: Effect) => effect && typeof effect.id === "string") ||
        !power.effects.some(({ id }: Effect) => id === "rapidez") || !Array.isArray(power.modifiers) ||
        !power.modifiers.every((instance: ModifierInstance) => instance && typeof instance.modifierId === "string" &&
          instance.modifier && typeof instance.modifier === "object" &&
          (instance.appliesTo === undefined || Array.isArray(instance.appliesTo)) &&
          (instance.modifier.appliesTo === undefined || Array.isArray(instance.modifier.appliesTo)))) return [];
    let rank: number;
    try {
      rank = getPowerEffectProfile(power, "rapidez").rank;
    } catch {
      return []; // An invalid stored power must not break unrelated skill checks.
    }
    // Any offered baseline can be subtracted without leaving the safe integer range.
    if (!Number.isSafeInteger(rank) || rank <= 0 ||
        !Number.isSafeInteger(MIN_PUBLISHED_TIME_RANK - rank)) return [];
    const options = power.effectOptions?.rapidez;
    const mode = options?.quicknessScope;
    const task = typeof options?.quicknessTask === "string" ? normalizeQuicknessTaskId(options.quicknessTask) : "";
    const hasUnspecifiedLimit = power.modifiers.some((instance: ModifierInstance) => {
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
