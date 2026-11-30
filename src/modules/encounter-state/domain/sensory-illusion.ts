import { resolveCheck, type D20Roller } from "../../check-resolution";
import type { SenseType } from "./sensory-observation";

export type IllusionRecognition = "out-of-scope" | "not-examined" | "believed" | "recognized";

function assertIllusionRank(rank: number): void {
  if (!Number.isSafeInteger(rank) || rank < 1 || rank > Number.MAX_SAFE_INTEGER - 10)
    throw new Error("Graduação de Ilusão inválida.");
}

/** Handbook pp. 163–164. This is audience-specific and should not be placed
 * in the shared combat log. A belief never produces a physical map blocker. */
export function resolveIllusionRecognition(input: {
  rank: number;
  illusionSenses: readonly SenseType[];
  observerSenses: readonly SenseType[];
  interacting: boolean;
  proof: boolean;
  countersIllusion: boolean;
  informedBySuccessfulObserver: boolean;
  insight: number;
}, roll: D20Roller): IllusionRecognition {
  assertIllusionRank(input.rank);
  if (!Number.isSafeInteger(input.insight)) throw new Error("Intuição inválida.");
  if (!input.illusionSenses.some((type) => input.observerSenses.includes(type))) {
    return "out-of-scope";
  }
  if (input.proof || input.countersIllusion) return "recognized";
  if (!input.interacting && !input.informedBySuccessfulObserver) return "not-examined";
  const check = resolveCheck({
    kind: "pericia", d20: roll(), modifiers: [
      { label: "Intuição", value: input.insight },
      ...(input.informedBySuccessfulObserver ? [{ label: "Aviso de quem desvendou", value: 5 }] : []),
    ], target: { kind: "cd", value: 10 + input.rank, label: "Ilusão" },
  });
  return check.outcome === "success" ? "recognized" : "believed";
}

export function getBasicIllusionMaintenanceAction(illusion: "static" | "active"): "free" | "standard" {
  return illusion === "active" ? "standard" : "free";
}

export function fitsBasicIllusionSize(rank: number, proposedVolumeRank: number): boolean {
  assertIllusionRank(rank);
  return Number.isSafeInteger(proposedVolumeRank) && proposedVolumeRank <= rank;
}
