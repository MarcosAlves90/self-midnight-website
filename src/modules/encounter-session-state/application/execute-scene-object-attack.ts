import { getEnhancedTraitRank } from "@/modules/power-uses/domain/enhanced-trait-session";
import { getSessionPersonalSizeProjection } from "@/modules/power-uses/domain/personal-size-session";
import type { CharacterDocument } from "@/lib/types/character";
import type { D20Roller } from "@/modules/check-resolution";
import { getEncounterParticipantUserId, type EncounterState } from "@/modules/encounter-state";
import { closeDefendedWeaponWindow } from "@/modules/encounter-state/domain/defended-weapon-window";
import type { Power } from "@/modules/powers";
import { getSessionCheckRestriction, getWeakenedTraitPoints, type SessionState } from "@/modules/session-state";
import { getWeakenedAbilityRankLoss } from "@/modules/session-state/domain/weakened-ability-rank-loss";
import type { DirectAttackInterposeContext } from "./interpose-damage";
import { executeCharacterDamageAttack } from "./execute-character-damage-attack";
import { unarmedSkill, weaponSpecialization } from "./execute-unarmed-disarm";

export type SceneObjectAttackChoice =
  | { mode: "harmless-thrown" }
  | { mode: "improvised-close"; baseDamageRank: number; strengthBased: boolean }
  | { mode: "thrown-weapon"; baseDamageRank: number; strengthBased: boolean; baseRangeRank: number };

export type SceneObjectAttackRequest = SceneObjectAttackChoice & {
  participantId: string;
  targetId: string;
  objectId: string;
  expectedVersion: number;
};

function advantageRank(character: CharacterDocument, advantageId: string): number {
  return character.advantages.reduce((max, item) =>
    item.advantageId === advantageId && Number.isSafeInteger(item.ranks)
      ? Math.max(max, item.ranks) : max,
  0);
}

function gmRank(rank: number, zeroAllowed: boolean): number {
  if (!Number.isSafeInteger(rank) || rank < (zeroAllowed ? 0 : 1) || rank > 60)
    throw new Error("Informe uma graduação de base válida para o objeto.");
  return rank;
}

/** Deluxe Hero's Handbook: Improvised Weapon p. 137, Throwing Mastery p. 140, and baseline Ranged bands p. 244. The GM
 * supplies properties not measured by the map; the engine adds the advantage. */
export function executeSceneObjectAttack(
  encounter: EncounterState,
  session: SessionState,
  request: SceneObjectAttackRequest,
  actorSheet: CharacterDocument,
  targetSheet: CharacterDocument,
  rollD20: D20Roller,
  interpose?: DirectAttackInterposeContext,
) {
  const { participantId, objectId, targetId, mode } = request;
  const participant = (id: string) => Object.hasOwn(encounter.participants, id)
    ? encounter.participants[id] : undefined;
  const actor = participant(participantId);
  const target = participant(targetId);
  const object = participant(objectId);
  for (const [row, sheet] of [[actor, actorSheet], [target, targetSheet]] as const) {
    if (!row || row.kind === "object" || row.characterId !== sheet.id ||
      getEncounterParticipantUserId(row) !== sheet.userId ||
      session.participants[row.id]?.kind !== "character" || row.ridingVehicleParticipantId ||
      (row.vehicleAssetId && row.vehicleControlMode !== "remote")) {
      throw new Error("O ataque exige duas fichas vinculadas e fora do veículo.");
    }
  }
  const objectState = session.participants[objectId];
  if (!encounter.started || encounter.activeParticipantId !== participantId || participantId === targetId ||
    object?.kind !== "object" || object.heldByParticipantId !== participantId || object.objectAttachment === "worn" ||
    objectState?.kind !== "object" || ["broken", "destroyed"].includes(objectState.objectDamageState?.structuralState ?? "")) {
    throw new Error("O personagem ativo precisa empunhar um objeto de cena íntegro.");
  }
  if (mode !== "improvised-close" && mode !== "harmless-thrown" && mode !== "thrown-weapon")
    throw new Error("Perfil de objeto não suportado.");
  const mastery = advantageRank(actorSheet, "maestria_em_arremesso");
  const improvised = advantageRank(actorSheet, "arma_improvisada");
  const usesStrength = mode !== "harmless-thrown" && request.strengthBased === true;
  if (mode !== "harmless-thrown" && typeof request.strengthBased !== "boolean")
    throw new Error("Confirme se o Dano usa Força.");
  const originalStrength = actorSheet.attributes.find(({ id }) => id === "FOR")?.value;
  const baseStrength = originalStrength === undefined ? undefined : originalStrength + (getSessionPersonalSizeProjection(session, participantId)?.strength ?? 0) + getEnhancedTraitRank(session, participantId, "ability", "FOR");
  if (baseStrength === undefined || !Number.isSafeInteger(baseStrength))
    throw new Error("A ficha não tem uma graduação válida de Força.");
  const canUseStrength = getSessionCheckRestriction(session, participantId, "FOR") !== "automatic-failure";
  if (usesStrength && !canUseStrength)
    throw new Error("O objeto exige Força disponível.");
  const effectiveStrength = canUseStrength
    ? baseStrength - getWeakenedAbilityRankLoss(getWeakenedTraitPoints(session, participantId, "FOR"))
    : 0;
  if (mode === "harmless-thrown" && mastery < 1)
    throw new Error("O arremesso de um objeto inofensivo exige Maestria em Arremesso.");
  const base = mode === "harmless-thrown" ? 0 : gmRank(request.baseDamageRank, true);
  const bonus = mode === "improvised-close" ? Math.max(0, improvised - 1) : mastery;
  const permanentRank = base + bonus + (usesStrength ? baseStrength : 0);
  const effectiveRank = base + bonus + (usesStrength ? effectiveStrength : 0);
  if (effectiveRank < 1) throw new Error("Este perfil exige pelo menos uma graduação efetiva de Dano.");
  const rangeRank = mode === "harmless-thrown" ? Math.max(mastery, effectiveStrength)
    : mode === "thrown-weapon" ? gmRank(request.baseRangeRank, false)
      : undefined;
  const isClose = mode === "improvised-close";
  const skill = isClose && improvised > 0 ? {
    label: "Combate corpo a corpo desarmado",
    base: unarmedSkill(actorSheet, undefined, participantId),
    effective: unarmedSkill(actorSheet, session, participantId),
  } : mode === "thrown-weapon" ? {
    label: "Especialização da arma arremessada",
    base: weaponSpecialization(actorSheet, undefined, participantId, object.label, "ranged"),
    effective: weaponSpecialization(actorSheet, session, participantId, object.label, "ranged"),
  } : undefined;
  const id = `scene-object:${objectId}:${mode}`;
  const syntheticPower: Power = {
    id, name: object.label, rank: effectiveRank, descriptors: [], modifiers: [],
    effects: [{ id: "dano", name: "Dano", description: "", baseCost: 1,
      category: "ataque", action: "padrao", duration: "instantaneo", range: isClose ? "perto" : "distancia" }],
  };
  const resolved = executeCharacterDamageAttack(encounter, session, {
    actorId: participantId, targetId, powerId: id, effectId: "dano", redirectSourceVersion: request.expectedVersion,
    actorCharacter: { ...actorSheet, powers: [syntheticPower] },
    targetCharacter: targetSheet,
    sceneAttack: {
      permanentDamageRank: permanentRank,
      ...(!isClose ? { projectileId: objectId } : {}),
      ...(skill === undefined ? {} : { skill }),
      ...(rangeRank === undefined ? {} : { rangeRank }),
    },
  }, rollD20, interpose);
  let next = closeDefendedWeaponWindow(resolved.encounter);
  const defenseOptions = [
    ...(advantageRank(targetSheet, "travar_arma") > 0 ? ["bind" as const] : []),
    ...(advantageRank(targetSheet, "quebrar_arma") > 0 && objectState.objectProfile ? ["break" as const] : []),
  ];
  if (isClose && defenseOptions.length > 0 && resolved.summary.outcome === "miss" &&
    resolved.engine.attack.execution.resolution.opposedDefense !== undefined &&
    Number.isSafeInteger(request.expectedVersion) && request.expectedVersion > 0 &&
    request.expectedVersion < Number.MAX_SAFE_INTEGER) {
    next = { ...next, defendedWeaponWindow: {
      attackerId: participantId, defenderId: targetId, objectId,
      round: encounter.round, allowedVersion: request.expectedVersion + 1, options: defenseOptions,
    } };
  }
  if (!isClose) {
    const { heldByParticipantId: _holder, objectAttachment: _attachment, position: _position, ...released } = object;
    const targetPosition = next.participants[targetId]?.position;
    next = { ...next, participants: {
      ...next.participants, [objectId]: {
        ...released,
        ...(resolved.summary.outcome === "hit" && !next.interposeWindow && targetPosition ? { position: targetPosition } : {}),
      },
    } };
  }
  return {
    ...resolved,
    encounter: { ...next, lastSceneObjectAttack: {
      participantId, targetId, objectId, mode, round: next.round,
      outcome: resolved.summary.outcome,
      attackTotal: resolved.summary.attackTotal,
      damageRank: resolved.summary.effectiveDamageRank ?? effectiveRank,
    } },
  };
}
