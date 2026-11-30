import type { AdvantageInstance } from "./types";

export const BENEFIT_KINDS = {
  "alternate-identity": "Identidade alternativa",
  ambidexterity: "Ambidestria",
  cipher: "Histórico oculto",
  "diplomatic-immunity": "Imunidade diplomática",
  "security-clearance": "Credencial de segurança",
  status: "Posição social",
  wealth: "Riqueza",
  "table-agreement": "Outro acordo de mesa",
} as const;

export type BenefitKind = keyof typeof BENEFIT_KINDS;
export type BenefitSelection = { kind: BenefitKind; ranks: number };

export function isBenefitKind(candidate: unknown): candidate is BenefitKind {
  return typeof candidate === "string" && Object.hasOwn(BENEFIT_KINDS, candidate);
}

export function isBenefitSelection(value: unknown, ranks: unknown): value is BenefitSelection[] {
  if (typeof ranks !== "number" || !Number.isSafeInteger(ranks) || ranks < 1 ||
      !Array.isArray(value) || value.length > Object.keys(BENEFIT_KINDS).length) return false;
  const seen = new Set<BenefitKind>();
  let points = 0;
  for (const candidate of value as unknown[]) {
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) return false;
    const item = candidate as Record<string, unknown>;
    if (Object.keys(item).length !== 2 || !Object.hasOwn(item, "kind") || !Object.hasOwn(item, "ranks") ||
        !isBenefitKind(item.kind) || seen.has(item.kind) || typeof item.ranks !== "number" ||
        !Number.isSafeInteger(item.ranks) || item.ranks < 1 || item.ranks > ranks - points) return false;
    seen.add(item.kind);
    points += item.ranks;
  }
  return true;
}

export function getBenefitSelections(entry: AdvantageInstance): readonly BenefitSelection[] {
  return entry.advantageId === "beneficio" && isBenefitSelection(entry.benefitSelections, entry.ranks)
    ? entry.benefitSelections : [];
}

export function resizeBenefitSelections(selections: readonly BenefitSelection[], budget: number): BenefitSelection[] {
  let remaining = budget;
  return selections.flatMap((entry) => {
    const ranks = Math.min(entry.ranks, remaining);
    remaining -= ranks;
    return ranks ? [{ ...entry, ranks }] : [];
  });
}
