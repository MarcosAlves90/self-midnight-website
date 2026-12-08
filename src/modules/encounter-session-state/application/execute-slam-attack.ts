import type { CharacterDocument } from "@/lib/types/character";
import type { D20Roller } from "@/modules/check-resolution";
import { resolveSavingThrow } from "@/modules/combat-resolution";
import { createCharacterSavingThrowModifier } from "@/modules/combat-resolution/domain/create-character-saving-throw-modifier";
import { isEncounterMinion } from "@/modules/encounter-state/domain/takedown";
import { applyDamageResistanceConsequences } from "@/modules/combat-consequences/domain/apply-damage-resistance-consequences";
import { getEncounterParticipantUserId, type EncounterPosition, type EncounterState } from "@/modules/encounter-state";
import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { resolveSlamRanks, type SlamDamageRanks } from "@/modules/encounter-state/domain/slam-ranks";
import { getEnhancedTraitRank } from "@/modules/power-uses/domain/enhanced-trait-session";
import { hasVerifiedImmunity } from "@/modules/power-uses/domain/immunity-profile";
import { getSessionPersonalSizeProjection } from "@/modules/power-uses/domain/personal-size-session";
import type { Power } from "@/modules/powers";
import { consumeTemporaryModifiersForCheck, getSessionCheckRestriction, getWeakenedTraitPoints, type SessionState } from "@/modules/session-state";
import { getWeakenedAbilityRankLoss } from "@/modules/session-state/domain/weakened-ability-rank-loss";
import { executeCharacterDamageAttack } from "./execute-character-damage-attack";
import { listInterposeCandidates } from "./interpose-damage";
import { prepareGroundCharge, type ChargeMovementMode } from "./prepare-ground-charge";
import { unarmedSkill } from "./execute-unarmed-disarm";

export interface SlamAttackCommand {
  type: "slam-attack";
  participantId: string;
  targetId: string;
  expectedVersion: number;
  destination: EncounterPosition;
  movementMode: ChargeMovementMode;
  seriesCap?: number;
}

export interface SlamAttackReceipt extends SlamDamageRanks {
  actorId: string;
  targetId: string;
  round: number;
  outcome: "hit" | "miss";
  attackTotal: number;
  priorFullMove: boolean;
  recoil?: { outcome: "immune" | "resisted" | "failed"; difficulty?: number; total?: number };
}

export function getUnarmedSceneDamageRank(sheet: CharacterDocument, session: SessionState, participantId: string) {
  if (getSessionCheckRestriction(session, participantId, "FOR") === "automatic-failure") return 0;
  const base = sheet.attributes.find(({ id }) => id === "FOR")?.value ?? 0;
  const size = getSessionPersonalSizeProjection(session, participantId)?.strength ?? 0;
  const enhanced = getEnhancedTraitRank(session, participantId, "ability", "FOR");
  const weak = getWeakenedAbilityRankLoss(getWeakenedTraitPoints(session, participantId, "FOR"));
  return base + size + enhanced - weak;
}

/** Core grounded/planar profile, Deluxe pp. 246, 250–251. Always charges
 * through the existing attack engine; rebound is a separate native save. */
export function executeSlamAttack(
  state: EncounterState, session: SessionState, version: number, command: SlamAttackCommand,
  actorSheet: CharacterDocument, targetSheet: CharacterDocument, roll: D20Roller,
) {
  assertEncounterMutationAllowed(state);
  const { participantId, targetId, destination, movementMode, seriesCap } = command;
  for (const [id, sheet] of [[participantId, actorSheet], [targetId, targetSheet]] as const) {
    const actor = Object.hasOwn(state.participants, id) ? state.participants[id] : undefined;
    if (!actor || actor.kind === "object" || actor.characterId !== sheet.id ||
        getEncounterParticipantUserId(actor) !== sheet.userId || session.participants[id]?.kind !== "character")
      throw new Error("A colisão exige dois personagens com fichas vinculadas.");
  }
  if (version !== command.expectedVersion || !state.started || participantId === targetId ||
      state.activeParticipantId !== participantId) throw new Error("A colisão exige a versão e o turno atuais.");
  const charge = prepareGroundCharge(state, session, participantId, targetId, destination, actorSheet, movementMode);
  if (listInterposeCandidates(charge.encounter, session, participantId, targetId).length)
    throw new Error("Há Interposição elegível. O mestre deve adjudicar a colisão e o impacto nessa combinação.");
  const normalDamageRank = getUnarmedSceneDamageRank(actorSheet, session, participantId);
  const prior = state.verifiedMovementByParticipant?.[participantId];
  const priorFullMove = prior?.round === state.round && prior.mode === movementMode &&
    prior.fullSpeed && prior.destination?.x === charge.from.x && prior.destination?.y === charge.from.y &&
    state.actionsByParticipant[participantId]?.move === 0;
  const ranks = resolveSlamRanks({
    movementRank: charge.effectiveMovementRank, normalDamageRank, movedFullSpeedFirst: priorFullMove,
    ...(seriesCap === undefined ? {} : { baseRankLimit: seriesCap }),
  });
  if (ranks.rank < 1)
    throw new Error("O perfil de colisão automatizado exige ao menos uma graduação final de Dano.");
  const id = "scene-slam";
  if (actorSheet.powers.some((item) => item.id === id))
    throw new Error("A ficha usa o identificador reservado da colisão.");
  const profile: Power = { id, name: "Investida de colisão", rank: ranks.rank, modifiers: [],
    descriptors: ["impacto", "slam"], effects: [{ id: "dano", name: "Dano", range: "perto", category: "ataque",
      action: "padrao", duration: "instantaneo", baseCost: 1, description: "" }] };
  const hit = executeCharacterDamageAttack(state, session, {
    actorId: participantId, targetId, powerId: id, effectId: "dano", actorCharacter: { ...actorSheet, powers: [...actorSheet.powers, profile] },
    targetCharacter: targetSheet, chargeDestination: destination, chargeMode: movementMode,
    sceneAttack: {
      permanentDamageRank: ranks.cappedBaseRank, skill: { label: "Combate corpo a corpo desarmado",
        base: unarmedSkill(actorSheet, undefined, participantId), effective: unarmedSkill(actorSheet, session, participantId) },
    },
  }, roll);
  const appliedRank = hit.summary.effectiveDamageRank ?? ranks.rank;
  const selfImpactRank = Math.floor(appliedRank / 2);
  let resulting = hit.session;
  let recoil: SlamAttackReceipt["recoil"];
  if (hit.summary.outcome === "hit") {
    if (hasVerifiedImmunity({ encounter: hit.encounter, session: resulting, targetId: participantId,
      targetPowers: actorSheet.powers, cause: "own-slam" })) recoil = { outcome: "immune" };
    else {
      const temporary = consumeTemporaryModifiersForCheck(resulting, participantId, "salvamento", profile.descriptors);
      const resistance = resolveSavingThrow({
        attackerId: participantId, targetId: participantId, effectId: "slam-recoil", save: "resistencia",
        difficulty: { kind: "cd", label: "Resistência ao impacto", value: 15 + selfImpactRank },
        modifiers: [createCharacterSavingThrowModifier({
          character: actorSheet, participantId, session: resulting, save: "resistencia",
        }), ...temporary.modifiers],
      }, roll);
      resulting = applyDamageResistanceConsequences(temporary.state, resistance, participantId,
        { effectSource: "slam-recoil", targetIsMinion: isEncounterMinion(hit.encounter, participantId) }).state;
      recoil = { outcome: resistance.outcome, difficulty: resistance.request.difficulty.value, total: resistance.check.total };
    }
  }
  const receipt: SlamAttackReceipt = { ...ranks, rank: appliedRank, selfImpactRank, actorId: participantId, targetId, round: state.round,
    outcome: hit.summary.outcome, attackTotal: hit.summary.attackTotal, priorFullMove, ...(recoil ? { recoil } : {}) };
  return { encounter: { ...hit.encounter, lastSlam: receipt }, session: resulting, receipt };
}
