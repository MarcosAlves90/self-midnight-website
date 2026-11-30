import { isValidEncounterPosition, type EncounterPosition, type EncounterState } from "@/modules/encounter-state";
import { addSustainedObjectEffect, reconcileSustainedObjectEffects, type SustainedObjectEffect } from "@/modules/power-uses/domain/sustained-object-effects";
import { applySessionEvent, createInanimateObjectParticipantRegistration, type InanimateObjectMaterial, type SessionState } from "@/modules/session-state";
import { INANIMATE_OBJECT_MATERIAL_TOUGHNESS } from "@/modules/session-state/domain/inanimate-object";
import { canSustainObjectEffect } from "./project-object-toughness";

type CreatedObjectEffect = Extract<SustainedObjectEffect, { kind: "created" }>;

interface EncounterWithObjectSession {
  encounter: EncounterState;
  session: SessionState;
}

/** Call only from the verified Create executor after range and standard-action checks. */
export function placeCreatedObjectToken(
  encounter: EncounterState,
  session: SessionState,
  effect: CreatedObjectEffect,
  label: string,
  material: Exclude<InanimateObjectMaterial, "super-alloy">,
  position: EncounterPosition,
): EncounterWithObjectSession {
  const id = effect.objectId;
  if (!encounter.started || effect.maintainedRound !== encounter.round ||
      encounter.activeParticipantId !== effect.actorId ||
      !/^created-object:[a-zA-Z0-9-]{1,80}$/.test(id) ||
      Object.hasOwn(encounter.participants, id) || Object.hasOwn(session.participants, id) ||
      typeof label !== "string" || !label.trim() || label.trim().length > 80 ||
      !isValidEncounterPosition(position) ||
      !Object.hasOwn(INANIMATE_OBJECT_MATERIAL_TOUGHNESS, material) ||
      Object.values(encounter.participants).some((row) =>
        row.position?.x === position.x && row.position.y === position.y)) {
    throw new Error("Criar requer uma posição livre e um novo objeto válido no próprio turno.");
  }
  const effects = encounter.sustainedObjectEffects ?? [];
  if (effects.length >= 64) throw new Error("O encontro já tem 64 efeitos de objeto sustentados.");
  const nextEffects = addSustainedObjectEffect(effects, effect);
  const registered = applySessionEvent(session, createInanimateObjectParticipantRegistration(id, {
    material, baseToughness: INANIMATE_OBJECT_MATERIAL_TOUGHNESS[material], thicknessRankAdjustment: 0,
  })).state;
  const next: EncounterState = {
    ...encounter,
    sustainedObjectEffects: nextEffects,
    participants: { ...encounter.participants, [id]: {
      id, kind: "object", label: label.trim(), initiative: 0,
      objectMassRank: effect.volumeRank, position: { x: position.x, y: position.y },
    } },
  };
  if (!canSustainObjectEffect(next, registered, effect))
    throw new Error("A fonte de Criar não pode sustentar este objeto.");
  return { encounter: next, session: registered };
}

export function reconcileEncounterObjectEffects(
  encounter: EncounterState,
  session: SessionState,
  completedOwnTurn?: { participantId: string; round: number },
): EncounterWithObjectSession {
  if (!encounter.sustainedObjectEffects?.length) return { encounter, session };
  const { active, expired } = reconcileSustainedObjectEffects(encounter.sustainedObjectEffects, {
    round: encounter.round, completedOwnTurn,
    sourceReady: (effect) => canSustainObjectEffect(encounter, session, effect),
  });
  if (!expired.length) return { encounter, session };

  const next: EncounterState = { ...encounter };
  if (active.length) next.sustainedObjectEffects = active;
  else delete next.sustainedObjectEffects;
  const objects = new Set(expired.flatMap((effect) => effect.kind === "created" ? [effect.objectId] : []));
  if (!objects.size) return { encounter: next, session };
  // Only remove ephemeral tokens. Transform must never delete the original, or a malformed
  // receipt remove an unrelated character or permanent participant.
  const removable = new Set([...objects].filter((id) =>
    id.startsWith("created-object:") && !encounter.initiativeOrder.includes(id) &&
    !Object.hasOwn(encounter.actionsByParticipant, id) &&
    (encounter.participants[id] === undefined || encounter.participants[id].kind === "object") &&
    (session.participants[id] === undefined || session.participants[id].kind === "object")));
  if (!removable.size) return { encounter: next, session };
  next.participants = Object.fromEntries(Object.entries(encounter.participants).filter(([id]) => !removable.has(id)));
  if (next.perceptionBlockers) next.perceptionBlockers = next.perceptionBlockers.filter(({ participantId }) => !removable.has(participantId));
  if (next.directAttackVisibility) next.directAttackVisibility = next.directAttackVisibility.filter(({ attackerId, targetId }) =>
    !removable.has(attackerId) && !removable.has(targetId));
  return { encounter: next, session: {
    ...session, participants: Object.fromEntries(Object.entries(session.participants).filter(([id]) => !removable.has(id))),
  } };
}
