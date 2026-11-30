import { isEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import { getEffectiveCharacterSizeRank } from "@/modules/encounter-state/domain/character-size";
import type { EncounterState } from "@/modules/encounter-state";
import { hasSuppressedActivePower } from "@/modules/power-uses/domain/nullify-suppression-ledger";
import { protectionCanTakeFreeAction } from "@/modules/power-uses/domain/maintained-protection";
import type { SessionState } from "@/modules/session-state";
import { getCombatMovementFeet } from "./prepare-ground-charge";

/** Deluxe pp.11 & 158: use distance rank (normal size rank + Elongation).
 * The encounter's GM-set size serves as the normal size for this verified
 * profile. Alternative or temporarily varying sizes require table ruling.
 */
export function getActiveElongation(encounter: EncounterState, session: SessionState, actorId: string) {
  if (!encounter.started || !Object.hasOwn(encounter.participants, actorId) ||
      !Object.hasOwn(session.participants, actorId)) return;
  const actor = encounter.participants[actorId];
  const character = session.participants[actorId];
  if (actor.kind === "object" || character.kind !== "character" || !protectionCanTakeFreeAction(session, actorId)) return;
  for (const effect of [...(character.movementEffects ?? [])].sort((a, b) => b.rank - a.rank)) {
    if (effect.mode !== "reach" || effect.effectId !== "alongamento" || effect.status !== "active" ||
      !Number.isSafeInteger(effect.rank) || effect.rank < 1 ||
      effect.maintainedRound === undefined || effect.maintainedRound > encounter.round ||
      encounter.round > effect.maintainedRound + 1 ||
      !isEncounterDevicePowerAvailable(encounter, session, actorId, effect.powerId) ||
      hasSuppressedActivePower(encounter.nullifySuppressions, actorId, effect.powerId)) continue;
    try {
      return { rank: effect.rank, reachFeet: getCombatMovementFeet(getEffectiveCharacterSizeRank(actor.sizeRank) + effect.rank) };
    } catch {
      // Unsupported size/distance must not turn into unbounded physical reach.
    }
  }
}
