import { isValidEncounterPosition } from "./area-geometry";
import type { EncounterPosition } from "./types";

export type SceneEnvironmentKind = "heat" | "cold" | "light" | "visibility" | "impeded-movement";
export type SceneEnvironmentTier = 1 | 2;

// Environment 1 has a 30-foot radius. It grows by distance ranks in
// the Measurements Table, not by doubling the Area modifier value (pp. 11, 159).
const fieldRadiusFeet = [
  30, 60, 120, 250, 500, 900, 1800, 2640, 5280, 10560, 21120, 42240,
  84480, 158400, 316800, 633600, 1320000, 2640000, 5280000, 10560000,
] as const;

export function getEnvironmentRadiusFeet(rank: number): number | undefined {
  return Number.isSafeInteger(rank) && rank > 0 ? fieldRadiusFeet[rank - 1] : undefined;
}

export function isInsideEnvironmentField(
  source: EncounterPosition | undefined, subject: EncounterPosition | undefined, rank: number,
): boolean {
  const feet = getEnvironmentRadiusFeet(rank);
  if (feet === undefined || !isValidEncounterPosition(source) || !isValidEncounterPosition(subject)) return false;
  const x = BigInt(source.x) - BigInt(subject.x);
  const y = BigInt(source.y) - BigInt(subject.y);
  const radius = BigInt(feet);
  return x * x + y * y <= radius * radius;
}

export type SceneEnvironmentConsequence =
  | { kind: "cold" | "heat"; exposure: "intense" | "extreme" }
  | { kind: "impeded-movement"; speedRankReduction: 1 | 2 }
  | { kind: "visibility"; perceptionModifier: -2 | -5 }
  | { kind: "light"; naturalDarkness: "lower-one-step" | "remove" };

export function getEnvironmentConsequence(kind: SceneEnvironmentKind, tier: SceneEnvironmentTier): SceneEnvironmentConsequence {
  if (tier !== 1 && tier !== 2) throw new Error("Intensidade de Ambiente inválida.");
  switch (kind) {
    case "heat": case "cold": return { kind, exposure: tier === 1 ? "intense" : "extreme" };
    case "impeded-movement": return { kind, speedRankReduction: tier };
    case "visibility": return { kind, perceptionModifier: tier === 1 ? -2 : -5 };
    case "light": return { kind, naturalDarkness: tier === 1 ? "lower-one-step" : "remove" };
  }
}

/** Ordinary light does not counter an authored darkness power automatically. */
export function reduceNaturalDarknessWithEnvironment(
  darkness: "none" | "partial" | "total", source: "natural" | "power" | "other", light: SceneEnvironmentTier,
): "none" | "partial" | "total" {
  if (source !== "natural") return darkness;
  if (light === 2 || darkness === "partial") return "none";
  return darkness === "total" ? "partial" : "none";
}
