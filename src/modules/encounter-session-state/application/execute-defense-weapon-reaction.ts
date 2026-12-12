import { getProjectedPowerLevelCheckedAttackAdvantage } from "./check-projected-attack-power-level";
import { getEncounterObjectToughness } from "./project-object-toughness";
import { getEnhancedTraitRank } from "@/modules/power-uses/domain/enhanced-trait-session";
import { getSessionPersonalSizeProjection } from "@/modules/power-uses/domain/personal-size-session";
import type { CharacterDocument } from "@/lib/types/character";
import { hasPositiveAdvantage } from "@/modules/advantages";
import type { D20Roller } from "@/modules/check-resolution";
import { createCharacterDefenseTarget, resolveAttack, resolveSavingThrow } from "@/modules/combat-resolution";
import { getEncounterParticipantUserId, type EncounterState } from "@/modules/encounter-state";
import { closeDefendedWeaponWindow, getDefendedWeaponWindow } from "@/modules/encounter-state/domain/defended-weapon-window";
import { arePositionsAdjacent, isLineOfEffectBlocked, isValidEncounterPosition } from "@/modules/encounter-state/domain/area-geometry";
import {
  applySessionEvent, assertSessionAttackAllowed, collectSessionAttackModifiers, consumeTemporaryModifiersForCheck,
  getInanimateObjectDamageStatus, getSessionCheckRestriction, getWeakenedTraitPoints, type SessionState,
} from "@/modules/session-state";
import { assertSessionActionAllowed } from "@/modules/session-state/domain/session-action-restriction";
import { getWeakenedAbilityRankLoss } from "@/modules/session-state/domain/weakened-ability-rank-loss";
import { getObjectDamageFailureDegrees } from "./execute-inanimate-object-damage-attack";
import { getDamageResistancePenalty } from "./execute-character-damage-attack";
import { executeUnarmedDisarm, unarmedSkill } from "./execute-unarmed-disarm";
import { withGrabCheckConditions } from "./grab-check-conditions";
import { getEncounterGrabDefense } from "@/modules/encounter-state/domain/grab-maneuver";

export type DefenseWeaponReactionRequest = {
  defenderId: string;
  expectedVersion: number;
} & (
  | { kind: "break" }
  | { kind: "bind"; weaponAssetId?: string; weaponObjectId?: string }
);

/** Deluxe pp. 141, 247–248. The only source is an actual successful Defend
 * against a close, held scene weapon in the preceding committed version. */
export function executeDefenseWeaponReaction(
  encounter: EncounterState,
  session: SessionState,
  request: DefenseWeaponReactionRequest,
  defenderSheet: CharacterDocument,
  attackerSheet: CharacterDocument,
  roll: D20Roller,
  observeOwnFace?: (face: number) => void,
): { encounter: EncounterState; session: SessionState } {
  const { defenderId, expectedVersion, kind } = request;
  const pending = getDefendedWeaponWindow(encounter, defenderId, expectedVersion);
  if (!pending || !pending.options.includes(kind))
    throw new Error("A reação não corresponde a uma defesa recente contra esta arma.");
  const { attackerId, objectId } = pending;
  const attacker = encounter.participants[attackerId];
  const defender = encounter.participants[defenderId];
  const object = encounter.participants[objectId];
  for (const [row, sheet] of [[attacker, attackerSheet], [defender, defenderSheet]] as const) {
    if (!row || row.kind === "object" || row.characterId !== sheet.id ||
      getEncounterParticipantUserId(row) !== sheet.userId ||
      session.participants[row.id]?.kind !== "character")
      throw new Error("A reação exige as duas fichas vinculadas à defesa.");
  }
  if (!hasPositiveAdvantage(defenderSheet.advantages, kind === "bind" ? "travar_arma" : "quebrar_arma"))
    throw new Error("A ficha defensora não possui esta vantagem.");
  const from = defender.position;
  const to = attacker.position;
  if (object?.objectAttachment === "worn" || !isValidEncounterPosition(from) ||
    !isValidEncounterPosition(to) || !arePositionsAdjacent(from, to) ||
    isLineOfEffectBlocked(from, to, encounter.lineOfEffectBlockers))
    throw new Error("A arma precisa estar ao alcance da reação.");
  assertSessionAttackAllowed(session, defenderId, "close", "physical");
  assertSessionActionAllowed(session, defenderId, "reaction", "physical");

  const finish = (state: EncounterState, nextSession: SessionState, outcome: string) => ({
    encounter: { ...closeDefendedWeaponWindow(state), lastWeaponDefenseReaction: {
      defenderId, objectId, kind, outcome, round: encounter.round,
    } },
    session: nextSession,
  });
  if (kind === "bind") {
    const common = { participantId: defenderId, objectId, heldConfirmed: true as const, expectedVersion };
    const result = executeUnarmedDisarm(
      encounter, session,
      request.weaponAssetId === undefined
        ? { ...common, type: "disarm-unarmed", catchOnSuccess: false }
        : { ...common, type: "disarm-weapon", weaponAssetId: request.weaponAssetId,
          ...(request.weaponObjectId === undefined ? {} : { weaponObjectId: request.weaponObjectId }),
        },
      defenderSheet, attackerSheet, roll, true, observeOwnFace,
    );
    return finish(result.encounter, result.session, result.summary.outcome);
  }

  const state = session.participants[objectId];
  if (state?.kind !== "object" || !state.objectProfile ||
    state.objectDamageState?.structuralState === "destroyed")
    throw new Error("O objeto precisa de um perfil de Resistência, e não pode estar destruído.");
  const baseStrength = defenderSheet.attributes.find(({ id }) => id === "FOR")?.value;
  const strength = baseStrength === undefined ? undefined : baseStrength + (getSessionPersonalSizeProjection(session, defenderId)?.strength ?? 0) + getEnhancedTraitRank(session, defenderId, "ability", "FOR");
  const fighting = defenderSheet.attributes.find(({ id }) => id === "LUT")?.value;
  if (strength === undefined || fighting === undefined || !Number.isSafeInteger(strength) ||
    !Number.isSafeInteger(fighting) || getSessionCheckRestriction(session, defenderId, "FOR") === "automatic-failure")
    throw new Error("Quebrar Arma desarmado exige Força e Luta válidas.");
  const baseSkill = unarmedSkill(defenderSheet, undefined, defenderId);
  const effectiveSkill = unarmedSkill(defenderSheet, session, defenderId);
  const rank = strength - getWeakenedAbilityRankLoss(getWeakenedTraitPoints(session, defenderId, "FOR"));
  const powerLevel = defenderSheet.status.powerLevel;
  if (!Number.isSafeInteger(powerLevel) || powerLevel < 1 || fighting + baseSkill + strength > 2 * powerLevel)
    throw new Error("O ataque e o Dano ultrapassam o Nível de Poder.");
  const general = getProjectedPowerLevelCheckedAttackAdvantage(session, defenderId, { advantages: defenderSheet.advantages,
    range: "close", permanentAttackBonus: fighting + baseSkill, effectRank: strength, powerLevel });
  const aid = consumeTemporaryModifiersForCheck(session, defenderId, "ataque", [objectId], "aid");
  const defense = getEncounterGrabDefense(encounter, attackerId);
  const targetDefense = createCharacterDefenseTarget({ character: attackerSheet, defense: "aparar",
    session, participantId: attackerId,
    encounterDefenseless: defense === "defenseless",
    encounterVulnerable: defense === "vulnerable" || attacker.aimManeuver !== undefined,
  });
  const attack = resolveAttack({
    attackerId: defenderId, targetId: objectId, effectId: "weapon-break", checkTrait: "fighting",
    modifiers: [
      { label: "Luta", value: fighting }, { label: "Desarmado", value: effectiveSkill },
      ...(general ? [general] : []),
      ...(hasPositiveAdvantage(defenderSheet.advantages, "quebrar_aprimorado")
        ? [] : [{ label: "Objeto empunhado", value: -5 }]),
      ...collectSessionAttackModifiers(withGrabCheckConditions(encounter, session, defenderId, "ataque", "fighting"), {
        attackerId: defenderId, targetId: attackerId, range: "close", adjacent: true, checkTrait: "fighting",
      }),
      ...aid.modifiers,
    ], targetDefense,
  }, roll);
  if (!attack.request.attackRollSource && !attack.check.request.rollSource)
    observeOwnFace?.(attack.check.request.d20);
  if (attack.outcome === "miss") return finish(encounter, aid.state, "miss");
  const critical = attack.check.request.d20 === 20;
  const check = resolveSavingThrow({
    attackerId: defenderId, targetId: objectId, effectId: "weapon-break", save: "resistencia",
    modifiers: [
      { label: "Resistência", value: getEncounterObjectToughness(encounter, session, objectId, state.objectProfile) },
      { label: "Dano anterior", value: getDamageResistancePenalty(state) },
    ],
    difficulty: { label: "CD de Resistência", value: 15 + rank + (critical ? 5 : 0), kind: "cd" },
  }, roll);
  if (check.outcome === "resisted") return finish(encounter, aid.state, "resisted");
  const applied = applySessionEvent(aid.state, {
    type: "adjudicate-object-damage", participantId: objectId, intent: "damage",
    failureDegrees: getObjectDamageFailureDegrees(check), source: "toughness-check",
  });
  const status = getInanimateObjectDamageStatus(applied.state.participants[objectId]);
  return finish(encounter, applied.state, status === "intact" ? "damaged" : status);
}
