import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import type { CharacterDocument } from "@/lib/types/character";
import { hasPositiveAdvantage } from "@/modules/advantages";
import type { D20Roller } from "@/modules/check-resolution";
import { getEncounterParticipantUserId, type EncounterState } from "@/modules/encounter-state";
import { arePositionsAdjacent, isLineOfEffectBlocked, isValidEncounterPosition } from "@/modules/encounter-state/domain/area-geometry";
import { getRedirectAttackWindow } from "@/modules/encounter-state/domain/redirect-trick";
import { assertSessionActionAllowed } from "@/modules/session-state/domain/session-action-restriction";
import type { SessionState } from "@/modules/session-state";
import type { DirectAttackInterposeContext } from "./interpose-damage";
import { resolveFrozenDirectAttack } from "./resolve-frozen-direct-attack";
import { assessDirectSpatialTarget } from "./spatial-target-eligibility";

export interface RedirectAttackRequest {
  tricksterId: string;
  targetId: string;
  expectedVersion: number;
}

export function listRedirectTargetIds(encounter: EncounterState, session: SessionState, tricksterId: string, expectedVersion: number) {
  const window = getRedirectAttackWindow(encounter, tricksterId, expectedVersion);
  const trickster = encounter.participants[tricksterId]?.position;
  if (!window || !isValidEncounterPosition(trickster)) return [];
  return Object.values(encounter.participants).filter((target) =>
    target.id !== tricksterId && target.id !== window.attackerId && target.kind !== "object" &&
    !!target.characterId && session.participants[target.id]?.kind === "character" &&
    isValidEncounterPosition(target.position) && arePositionsAdjacent(trickster, target.position) &&
    !isLineOfEffectBlocked(trickster, target.position, encounter.lineOfEffectBlockers) &&
    assessDirectSpatialTarget(encounter, window.attackerId, target.id, window.range, []).status === "verified",
  ).map(({ id }) => id);
}

/** Deluxe p. 139: the new target is adjacent to the trickster and in the old
 * attack's range; the original attacker rolls again with the same modifiers. */
export function executeRedirectAttack(
  encounter: EncounterState, session: SessionState, request: RedirectAttackRequest,
  tricksterSheet: CharacterDocument, targetSheet: CharacterDocument, roll: D20Roller,
  interpose?: DirectAttackInterposeContext,
) {
  assertEncounterMutationAllowed(encounter);
  const { tricksterId, targetId, expectedVersion } = request;
  const window = getRedirectAttackWindow(encounter, tricksterId, expectedVersion);
  if (!window) throw new Error("Não há um ataque recente para redirecionar.");
  if (!listRedirectTargetIds(encounter, session, tricksterId, expectedVersion).includes(targetId))
    throw new Error("O novo alvo precisa estar adjacente e no alcance do ataque original.");
  for (const [id, sheet] of [[tricksterId, tricksterSheet], [targetId, targetSheet]] as const) {
    const participant = encounter.participants[id];
    if (!participant || participant.kind === "object" || participant.characterId !== sheet.id ||
      getEncounterParticipantUserId(participant) !== sheet.userId || session.participants[id]?.kind !== "character")
      throw new Error("Redirecionar exige as fichas vinculadas ao encontro.");
  }
  if (!hasPositiveAdvantage(tricksterSheet.advantages, "redirecionar"))
    throw new Error("A ficha não possui Redirecionar.");
  assertSessionActionAllowed(session, tricksterId, "reaction", "physical");

  const next = { ...encounter };
  delete next.redirectAttackWindow;
  const resolved = resolveFrozenDirectAttack({ encounter: next, session, attack: window,
    attackerId: window.attackerId, targetId, target: targetSheet, roller: roll, interpose });
  return {
    encounter: { ...resolved.encounter, lastRedirect: {
      tricksterId, attackerId: window.attackerId, targetId, round: encounter.round,
      outcome: resolved.outcome, attackTotal: resolved.total,
    } },
    session: resolved.session,
  };
}
