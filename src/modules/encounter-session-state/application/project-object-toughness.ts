import type { EncounterState } from "@/modules/encounter-state";
import { isEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import { hasSuppressedActivePower } from "@/modules/power-uses/domain/nullify-suppression-ledger";
import { protectionCanTakeFreeAction } from "@/modules/power-uses/domain/maintained-protection";
import { type InanimateObjectProfile, type SessionState } from "@/modules/session-state";
import { getInanimateObjectToughness, INANIMATE_OBJECT_MATERIAL_TOUGHNESS } from "@/modules/session-state/domain/inanimate-object";
import type { SustainedObjectEffect } from "@/modules/power-uses/domain/sustained-object-effects";

export function canSustainObjectEffect(state: EncounterState, session: SessionState, effect: SustainedObjectEffect): boolean {
  const { actorId, powerId, objectId } = effect;
  return Object.hasOwn(state.participants, actorId) && Object.hasOwn(session.participants, actorId) &&
    Object.hasOwn(state.participants, objectId) && state.participants[objectId].kind === "object" &&
    Object.hasOwn(session.participants, objectId) && session.participants[objectId].kind === "object" &&
    isEncounterDevicePowerAvailable(state, session, actorId, powerId) &&
    !hasSuppressedActivePower(state.nullifySuppressions, actorId, powerId) &&
    protectionCanTakeFreeAction(session, actorId);
}

/** Overlay only the active object's material or effect rank. The original profile remains immutable. */
export function getEncounterObjectToughness(
  state: EncounterState, session: SessionState, objectId: string, profile: InanimateObjectProfile,
): number {
  const baseline = getInanimateObjectToughness(profile);
  const effect = state.sustainedObjectEffects?.find((row) => row.objectId === objectId);
  if (!effect) return baseline;
  if (effect.maintainedRound > state.round || state.round > effect.maintainedRound + 1 ||
    !canSustainObjectEffect(state, session, effect)) {
    if (effect.kind === "created") throw new Error("O objeto criado não está mais sustentado.");
    return baseline;
  }
  if (effect.kind === "created") return effect.effectToughness;
  if (effect.originalMaterial !== profile.material || effect.material === "super-alloy") return baseline;
  return INANIMATE_OBJECT_MATERIAL_TOUGHNESS[effect.material] + profile.thicknessRankAdjustment;
}
