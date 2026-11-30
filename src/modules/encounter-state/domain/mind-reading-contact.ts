import { resolveCheck, resolveOpposedCheck, type D20Roller } from "../../check-resolution";
import type { ObservationResolution } from "./sensory-observation";

export type MindReadingContact = "surface" | "personal" | "memory" | "subconscious";

type MindReadingAttempt =
  | { readonly kind: "blocked"; readonly reason: "no-precise-perception" | "requires-extra-effort" }
  | { readonly kind: "resisted"; readonly retryRequiresExtraEffort: boolean }
  | { readonly kind: "contact"; readonly contact: MindReadingContact };

const CONTACT_BY_DEGREE = ["surface", "personal", "memory", "subconscious"] as const;

function validateRank(rank: number): void {
  if (!Number.isSafeInteger(rank) || rank < 1 || rank > Number.MAX_SAFE_INTEGER - 10) {
    throw new Error("Graduação de Leitura Mental inválida.");
  }
}

/**
 * Handbook pp. 153 and 169. Initial contact is an opposed effect check.
 * No thoughts, questions, or GM-authored secrets are accepted or returned.
 * The authorized caller enforces the action and spends Extra Effort before
 * passing a verified retry. Contact maintenance belongs to encounter state.
 */
export function resolveMindReadingAttempt(
  input: {
    rank: number;
    targetWill: number;
    perception: ObservationResolution;
    lineOfEffect: boolean;
    previousRetryRequiresExtraEffort: boolean;
    retryEffortSpent: boolean;
  },
  roller?: D20Roller,
): MindReadingAttempt {
  validateRank(input.rank);
  if (!Number.isSafeInteger(input.targetWill)) throw new Error("Vontade do alvo inválida.");
  if (input.perception.state !== "pinpointed" || input.lineOfEffect !== true) {
    return { kind: "blocked", reason: "no-precise-perception" };
  }
  if (input.previousRetryRequiresExtraEffort && input.retryEffortSpent !== true) {
    return { kind: "blocked", reason: "requires-extra-effort" };
  }

  const opposed = resolveOpposedCheck({
    first: { kind: "pericia", label: "Leitura Mental", modifiers: [{ label: "Graduação", value: input.rank }] },
    second: { kind: "salvamento", label: "Vontade", modifiers: [{ label: "Vontade", value: input.targetWill }] },
  }, roller);
  if (opposed.winner === "second") {
    return { kind: "resisted", retryRequiresExtraEffort: opposed.first.margin <= -5 };
  }
  const degree = Math.max(1, Math.min(CONTACT_BY_DEGREE.length, opposed.first.degree));
  return { kind: "contact", contact: CONTACT_BY_DEGREE[degree - 1] };
}

/** Handbook p. 169: success on the target's end-turn Will check ends contact. */
export function canEndMindReadingContact(rank: number, targetWill: number, d20: number): boolean {
  validateRank(rank);
  return resolveCheck({
    kind: "salvamento",
    d20,
    modifiers: [{ label: "Vontade", value: targetWill }],
    target: { label: "Leitura Mental", kind: "cd", value: rank + 10 },
  }).outcome === "success";
}
