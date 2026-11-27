import type { CheckModifier } from "@/modules/check-resolution";
import type { EncounterState } from "@/modules/encounter-state";
import { executeExtraEffortBonus } from "@/modules/extra-effort-uses";
import {
  getSessionActionRestriction,
  hasSessionAbsentAbility,
  type SessionState,
} from "@/modules/session-state";

// Compatible with the Ação integration in #189; one ledger for all benefits.
function turnKey(round: number, actorId: string) {
  return `${round}:${actorId}`;
}

export function canUseDamageExtraEffort(
  encounter: EncounterState,
  session: SessionState | undefined,
  actorId: string,
): boolean {
  const participant = session?.participants[actorId];
  return Boolean(
    encounter.started &&
    encounter.activeParticipantId === actorId &&
    session &&
    participant?.kind === "character" &&
    participant.extraEffort.usedTurnKey !== turnKey(encounter.round, actorId) &&
    getSessionActionRestriction(session, actorId) !== "stunned" &&
    !hasSessionAbsentAbility(session, actorId, "VIG"),
  );
}

export function resolveEncounterDamageExtraEffort(
  encounter: EncounterState,
  session: SessionState,
  actorId: string,
  circumstances: readonly CheckModifier[],
) {
  if (!canUseDamageExtraEffort(encounter, session, actorId)) {
    throw new Error("Bônus de Esforço Extra indisponível para este turno.");
  }
  // Handbook pp. 19–20: affect one circumstance, not ability ranks,
  // Acurado, or the attack/effect tradeoff of Ataque Poderoso.
  const values = circumstances.map(({ value }) => value);
  const applicable = ([-5, 2, -2] as const).find((value) =>
    values.includes(value),
  );
  const base = {
    participantId: actorId,
    turnKey: turnKey(encounter.round, actorId),
    checkKind: "ataque" as const,
  };
  return executeExtraEffortBonus(
    session,
    applicable === undefined
      ? { ...base, mode: "circumstance" }
      : applicable === 2
        ? { ...base, mode: "increase-bonus", currentValue: applicable }
        : { ...base, mode: "reduce-penalty", currentValue: applicable },
  );
}
