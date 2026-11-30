import type { CharacterDocument } from "@/lib/types/character";
import { requireEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import {
  applyEncounterEvent, getEncounterParticipantUserId, isLineOfEffectBlocked, isValidEncounterPosition,
  type EncounterPosition, type EncounterState,
} from "@/modules/encounter-state";
import { getPowerEffectProfile } from "@/modules/powers";
import { hasSuppressedActivePower } from "@/modules/power-uses/domain/nullify-suppression-ledger";
import { assertBasicTransformCapacity, getCreatedObjectCapacity, type ExactTransformPair } from "@/modules/power-uses/domain/object-effect-capacity";
import { addSustainedObjectEffect, maintainSustainedObjectEffect } from "@/modules/power-uses/domain/sustained-object-effects";
import { getInanimateObjectDamageStatus, INANIMATE_OBJECT_MATERIAL_TOUGHNESS, type InanimateObjectMaterial, type SessionState } from "@/modules/session-state";
import { restoreDamagedObject } from "@/modules/session-state/domain/inanimate-object";
import { checkDirectDamageRange } from "./check-direct-damage-range";
import { placeCreatedObjectToken, reconcileEncounterObjectEffects } from "./created-object-topology";
import { canSustainObjectEffect } from "./project-object-toughness";
import { assessDirectSpatialTarget } from "./spatial-target-eligibility";

type BasicMaterial = Exclude<InanimateObjectMaterial, "super-alloy">;
type Common = { participantId: string; powerId: string; expectedVersion: number };

export type SustainedObjectActionCommand = Common & (
  | { type: "basic-create-object"; label: string; material: BasicMaterial; volumeRank: number; destination: EncounterPosition }
  | { type: "basic-transform-object"; targetId: string; material: BasicMaterial; confirmedPair?: ExactTransformPair }
  | { type: "maintain-object-effect" | "recreate-object"; targetId: string }
);

export function isSustainedObjectAction(event: { type: string }): event is SustainedObjectActionCommand {
  return event.type === "basic-create-object" || event.type === "basic-transform-object" ||
    event.type === "maintain-object-effect" || event.type === "recreate-object";
}

/** Uses the persisted sheet, encounter and session as authority, never cost/rank values from the request. */
export function executeSustainedObjectAction(
  state: EncounterState,
  session: SessionState,
  version: number,
  event: SustainedObjectActionCommand,
  character: CharacterDocument,
): { encounter: EncounterState; session: SessionState } {
  if (version !== event.expectedVersion || !Number.isSafeInteger(version) || version < 1)
    throw new Error("O encontro mudou. Recarregue antes de usar o poder.");
  const before = reconcileEncounterObjectEffects(state, session);
  const encounter = before.encounter;
  const activeSession = before.session;
  const { participantId, powerId } = event;
  const actor = Object.hasOwn(encounter.participants, participantId) ? encounter.participants[participantId] : undefined;
  if (!encounter.started || encounter.activeParticipantId !== participantId ||
      !actor || actor.kind === "object" ||
      actor.characterId !== character.id || getEncounterParticipantUserId(actor) !== character.userId ||
      activeSession.participants[participantId]?.kind !== "character")
    throw new Error("O efeito deve ser usado no próprio turno da ficha vinculada.");
  const actorPosition = actor.position;
  const effects = encounter.sustainedObjectEffects ?? [];
  const match = "targetId" in event ? effects.find(({ objectId }) => objectId === event.targetId) : undefined;
  const effectId = event.type === "basic-transform-object" ||
    (event.type === "maintain-object-effect" && match?.kind === "transformed") ? "transformacao" : "criar";
  const power = character.powers.find(({ id }) => id === powerId);
  const baseRange = effectId === "criar" ? "distancia" : "perto";
  if (!power || power.effects.length !== 1 || power.effects[0].id !== effectId ||
      power.modifiers.length || power.alternatives?.length || power.primaryArrangementName !== undefined ||
      Object.entries(power.effectOptions ?? {}).some(([id, options]) =>
        id !== effectId || Object.keys(options ?? {}).some((key) => key !== "rank" &&
          (key !== "ppCost" || effectId !== "transformacao"))))
    throw new Error("Escolha uma fonte básica e verificável deste efeito de objeto.");
  const profile = getPowerEffectProfile(power, effectId);
  if (profile.action !== "padrao" || profile.range !== baseRange || profile.duration !== "sustentado" ||
      !Number.isSafeInteger(profile.rank) || profile.rank < 1)
    throw new Error("Este perfil precisa de adjudicação fora da automação.");
  requireEncounterDevicePowerAvailable(encounter, activeSession, participantId, powerId);
  if (hasSuppressedActivePower(encounter.nullifySuppressions, participantId, powerId))
    throw new Error("A fonte do poder está suprimida.");

  const spend = (actionType: "standard" | "free") =>
    applyEncounterEvent(encounter, { type: "spend-action", participantId, actionType, actionNature: "physical" }, activeSession).state;
  const range = { range: baseRange === "perto" ? "close" as const : "ranged" as const, rank: profile.rank };
  const assertRangeAndPath = (position: EncounterPosition | undefined) => {
    const result = checkDirectDamageRange(actorPosition, position, range);
    if (!result.eligible) throw new Error(result.message);
    if (!isValidEncounterPosition(actorPosition) || !isValidEncounterPosition(position) ||
        isLineOfEffectBlocked(actorPosition, position, encounter.lineOfEffectBlockers))
      throw new Error("O alvo ou local está atrás de um bloqueio confirmado.");
  };

  if (event.type === "basic-create-object") {
    const capacity = getCreatedObjectCapacity(profile.rank, event.volumeRank);
    assertRangeAndPath(event.destination);
    return placeCreatedObjectToken(spend("standard"), activeSession, {
      kind: "created", actorId: participantId, powerId, objectId: "created-object:" + version,
      maintainedRound: encounter.round, volumeRank: capacity.volumeRank, effectToughness: capacity.toughness,
    }, event.label, event.material, event.destination);
  }

  const { targetId } = event;
  const target = Object.hasOwn(encounter.participants, targetId) ? encounter.participants[targetId] : undefined;
  const targetSession = Object.hasOwn(activeSession.participants, targetId) ? activeSession.participants[targetId] : undefined;
  if (target?.kind !== "object" || targetSession?.kind !== "object")
    throw new Error("Escolha um objeto inanimado deste encontro.");

  if (event.type === "basic-transform-object") {
    if (!targetSession.objectProfile || target.objectMassRank === undefined || target.heldByParticipantId !== undefined ||
        getInanimateObjectDamageStatus(targetSession) === "destroyed")
      throw new Error("Transformação requer um objeto inanimado desassistido, não destruído e com massa confirmada.");
    if (!Object.hasOwn(INANIMATE_OBJECT_MATERIAL_TOUGHNESS, event.material))
      throw new Error("Escolha um material suportado pela tabela.");
    const cost = power.effectOptions?.transformacao?.ppCost ?? power.effects[0].baseCost;
    if (cost !== 2 && cost !== 3 && cost !== 4 && cost !== 5)
      throw new Error("A taxa-base de Transformação precisa ser de 2 a 5 PP por graduação.");
    assertBasicTransformCapacity(profile.rank, cost,
      { massRank: target.objectMassRank, unattended: true, material: targetSession.objectProfile.material },
      event.material, event.confirmedPair);
    const spatial = assessDirectSpatialTarget(encounter, participantId, targetId, range, character.advantages);
    if (spatial.status !== "verified") throw new Error(spatial.message);
    if (effects.length >= 64) throw new Error("O encontro já tem 64 efeitos de objeto sustentados.");
    const established = addSustainedObjectEffect(effects, {
      kind: "transformed", actorId: participantId, powerId, objectId: targetId,
      originalMaterial: targetSession.objectProfile.material, material: event.material, maintainedRound: encounter.round,
    });
    return { encounter: { ...spend("standard"), sustainedObjectEffects: established }, session: activeSession };
  }

  if (!match || match.actorId !== participantId || match.powerId !== powerId ||
      !canSustainObjectEffect(encounter, activeSession, match))
    throw new Error("O autor ou a fonte exata do efeito não está mais disponível.");
  if (match.kind === "created" && match.effectToughness !== profile.rank)
    throw new Error("O perfil de Criar mudou. Confirme um novo uso.");
  if (event.type === "recreate-object") {
    if (match.kind !== "created") throw new Error("Só um objeto do próprio efeito Criar pode ser recriado.");
    assertRangeAndPath(target.position);
    const restored = restoreDamagedObject(activeSession, targetId);
    const updated = maintainSustainedObjectEffect(effects, participantId, targetId, encounter.round, () => true);
    return { encounter: { ...spend("standard"), sustainedObjectEffects: updated }, session: restored.state };
  }

  const updated = maintainSustainedObjectEffect(effects, participantId, targetId, encounter.round, () => true);
  return updated === effects ? before : {
    encounter: { ...spend("free"), sustainedObjectEffects: updated }, session: activeSession,
  };
}
