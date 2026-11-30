import type { CharacterDocument } from "@/lib/types/character";
import type { EncounterState } from "@/modules/encounter-state";
import { createMaintainedMovementOptions } from "@/modules/power-uses/domain/maintained-movement";
import { createProtectionEffectOptions } from "@/modules/power-uses/domain/maintained-protection";
import { findAlternateArrayMembership } from "@/modules/powers/domain/alternate-array-membership";
import type { SessionState } from "@/modules/session-state";
import { projectEncounterPowerOptions } from "./project-encounter-power-options";

/** Persist the available movement and protection profiles with the changed
 * array state; an excluded member cannot be reactivated from stale session rows. */
export function reconcileArrayMaintenance(
  previousEncounter: EncounterState,
  encounter: EncounterState,
  session: SessionState,
  participantId: string,
  character: CharacterDocument,
  arrayId: string,
): SessionState {
  const participant = session.participants[participantId];
  const membership = findAlternateArrayMembership(character.powers, arrayId);
  if (!participant || membership?.arrayId !== arrayId) return session;
  const ids = new Set(membership.memberIds);
  const active = projectEncounterPowerOptions(encounter, session, participantId, character).powers
    .filter((power) => ids.has(power.id));

  const previousIds = new Set(projectEncounterPowerOptions(previousEncounter, session, participantId, character)
    .powers.map((power) => power.id));
  const currentMovement = participant.movementEffects ?? [];
  const currentProtection = participant.protectionEffects ?? [];
  const optionsMovement = createMaintainedMovementOptions(active).filter((effect) => effect.duration !== "permanente");
  const optionsProtection = createProtectionEffectOptions(active);
  if (!optionsMovement.length && !optionsProtection.length && !currentMovement.some((effect) => ids.has(effect.powerId)) &&
      !currentProtection.some((effect) => ids.has(effect.powerId))) return session;

  const movementEffects = [
    ...currentMovement.filter((effect) => !ids.has(effect.powerId)),
    ...optionsMovement.map((effect) => {
      const previous = previousIds.has(effect.powerId) && currentMovement.find((entry) => entry.powerId === effect.powerId &&
        entry.effectId === effect.effectId && entry.duration === effect.duration);
      // Only an already projected, maintained option can stay active at its new rank.
      return previous ? { ...previous, label: effect.label, rank: effect.rank } : effect;
    }),
  ];
  const protectionEffects = [
    ...currentProtection.filter((effect) => !ids.has(effect.powerId)),
    ...optionsProtection.map((effect) => {
      const previous = previousIds.has(effect.powerId) && currentProtection.find((entry) =>
        entry.powerId === effect.powerId && entry.duration === effect.duration);
      return previous ? {
        ...previous, label: effect.label, rank: effect.rank, impervious: effect.impervious,
      } : effect;
    }),
  ];
  return {
    ...session,
    participants: { ...session.participants, [participantId]: { ...participant, movementEffects, protectionEffects } },
  };
}
