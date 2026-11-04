import type { Complication } from "@/lib/types/character";

export const MINIMUM_VALID_COMPLICATIONS = 2;

export type CharacterApprovalMissingReason =
  | "minimum-complications"
  | "motivation";

export interface CharacterApprovalReport {
  status: "approved" | "pending";
  isApproved: boolean;
  validComplicationCount: number;
  hasMotivation: boolean;
  missing: CharacterApprovalMissingReason[];
  validComplications: Complication[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function hasText(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "";
}

export function isValidComplication(value: unknown): value is Complication {
  if (!isRecord(value)) return false;

  return hasText(value.id) && hasText(value.name) && hasText(value.description);
}

function normalizeCategoryName(value: string): string {
  return value
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR");
}

export function isMotivationComplication(value: unknown): boolean {
  if (!isValidComplication(value)) return false;

  const name = normalizeCategoryName(value.name);
  return /^motivacao(?:\s*:|$)/u.test(name);
}

export function evaluateCharacterApproval(
  complications: readonly unknown[] | null | undefined,
): CharacterApprovalReport {
  const validComplications: Complication[] = [];
  const seenIds = new Set<string>();

  for (const candidate of complications ?? []) {
    if (!isValidComplication(candidate)) continue;

    const id = candidate.id.trim();
    if (seenIds.has(id)) continue;

    seenIds.add(id);
    validComplications.push(candidate);
  }

  const validComplicationCount = validComplications.length;
  const hasMotivation = validComplications.some(isMotivationComplication);
  const missing: CharacterApprovalMissingReason[] = [];

  if (validComplicationCount < MINIMUM_VALID_COMPLICATIONS) {
    missing.push("minimum-complications");
  }
  if (!hasMotivation) missing.push("motivation");

  const isApproved = missing.length === 0;

  return {
    status: isApproved ? "approved" : "pending",
    isApproved,
    validComplicationCount,
    hasMotivation,
    missing,
    validComplications,
  };
}
