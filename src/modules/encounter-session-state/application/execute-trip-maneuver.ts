import { INITIAL_SKILLS } from "@/lib/character/skills";
import type { CharacterDocument } from "@/lib/types/character";
import { hasPositiveAdvantage } from "@/modules/advantages";
import type { D20Roller } from "@/modules/check-resolution";
import { createCharacterDefenseTarget, resolveAttack } from "@/modules/combat-resolution";
import {
  applyEncounterEvent,
  getEncounterParticipantUserId,
  isLineOfEffectBlocked,
  isValidEncounterPosition,
  type EncounterState,
} from "@/modules/encounter-state";
import { arePositionsAdjacent } from "@/modules/encounter-state/domain/area-geometry";
import { consumeEncounterFeint } from "@/modules/encounter-state/domain/feint-maneuver";
import { allowsEncounterSecondChance } from "@/modules/encounter-state/domain/second-chance-approvals";
import { canLandInTrip } from "@/modules/encounter-state/domain/trip-placement";
import type { EncounterPosition } from "@/modules/encounter-state/domain/types";
import {
  applySessionEvent,
  assertSessionAttackAllowed,
  collectSessionAttackModifiers,
  consumeTemporaryModifiersForCheck,
  getSessionCheckRestriction,
  isProneCondition,
  type SessionState,
} from "@/modules/session-state";
import {
  assertSessionActionAllowed,
} from "@/modules/session-state/domain/session-action-restriction";
import { getCharacterSkillCheckModifiers } from "@/modules/skill-resolution/domain/resolve-character-skill";
import { resolveOpposedCharacterSkillCheckOutcome } from "@/modules/skill-resolution/domain/resolve-opposed-character-skill";
import { resolveMaintainedAimBonus } from "./aim-attack-circumstance";
import { unarmedSkill } from "./execute-unarmed-disarm";
import { withGrabCheckConditions } from "./grab-check-conditions";
import { getEncounterManeuverDefenseFlags } from "./maneuver-defense-flags";

export const TRIP_SKILLS = ["acrobatics", "athletics"] as const;
export type TripSkill = (typeof TRIP_SKILLS)[number];

export interface TripManeuverRequest {
  participantId: string;
  targetId: string;
  landing: EncounterPosition;
  defenderSkill?: TripSkill;
  counterLanding?: EncounterPosition;
}

const skillRules = {
  acrobatics: { id: "ACRO", ability: "AGI" },
  athletics: { id: "ATLETISMO", ability: "FOR" },
} as const;

function skillSide(
  encounter: EncounterState,
  session: SessionState,
  character: CharacterDocument,
  participantId: string,
  choice: TripSkill,
) {
  const rule = skillRules[choice];
  if (!rule) throw new Error("A perícia para Derrubar não é válida.");
  const sheetSkill = character.skills.find(({ id }) => id === rule.id) ??
    INITIAL_SKILLS.find(({ id }) => id === rule.id);
  if (!sheetSkill) throw new Error("A perícia para Derrubar não está disponível.");
  // Trip names both alternatives explicitly, as Escape does. This does not
  // enable a separate trained-only Acrobatics stunt.
  const skill = { ...sheetSkill, onlyTrained: false };
  const checkSession = withGrabCheckConditions(encounter, session, participantId, "pericia");
  const modifiers = getCharacterSkillCheckModifiers({
    skill,
    attributes: character.attributes,
    session: checkSession,
    participantId,
  });
  return {
    side: { actorId: participantId, label: skill.name, skill,
      attributes: character.attributes, session: checkSession },
    rank: modifiers.reduce((sum, row) => sum + row.value, 0),
    canRoll: getSessionCheckRestriction(session, participantId, rule.ability) !== "automatic-failure",
  };
}

function selectSkill(
  encounter: EncounterState,
  session: SessionState,
  sheet: CharacterDocument,
  participantId: string,
  choice?: TripSkill,
) {
  if (choice) return skillSide(encounter, session, sheet, participantId, choice);
  const [acrobatics, athletics] = TRIP_SKILLS.map(
    (skill) => skillSide(encounter, session, sheet, participantId, skill),
  );
  if (acrobatics.canRoll !== athletics.canRoll) return acrobatics.canRoll ? acrobatics : athletics;
  return acrobatics.rank >= athletics.rank ? acrobatics : athletics;
}

function fall(
  encounter: EncounterState,
  session: SessionState,
  participantId: string,
  position: EncounterPosition,
) {
  return {
    encounter: applyEncounterEvent(encounter, {
      type: "set-position",
      participantId,
      position,
    }, session).state,
    session: applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: `trip:${participantId}`,
        participantId,
        conditionId: "prone",
        label: "Caído",
        components: ["hindered"],
        source: "trip-maneuver",
        duration: { kind: "until-recovery" },
      },
    }).state,
  };
}

/** Deluxe Hero's Handbook pp. 137, 248. A GM may record the defender's
 * elected immediate response and landing in the same resolution. */
export function executeTripManeuver(
  encounter: EncounterState,
  session: SessionState,
  request: TripManeuverRequest,
  attackerSheet: CharacterDocument,
  defenderSheet: CharacterDocument,
  rollD20: D20Roller,
  options?: { automaticDefense?: boolean; observeOwnAttackFace?: (face: number) => void },
) {
  const { participantId, targetId, landing, counterLanding, defenderSkill } = request;
  const actor = Object.hasOwn(encounter.participants, participantId) ? encounter.participants[participantId] : undefined;
  const defender = Object.hasOwn(encounter.participants, targetId) ? encounter.participants[targetId] : undefined;
  if (!encounter.started || encounter.activeParticipantId !== participantId ||
    participantId === targetId || !actor || !defender) {
    throw new Error("Derrubar exige o turno do atacante e outro personagem como alvo.");
  }
  for (const [participant, sheet] of [[actor, attackerSheet], [defender, defenderSheet]] as const) {
    if (participant.kind === "object" ||
      getEncounterParticipantUserId(participant) !== sheet.userId ||
      participant.characterId !== sheet.id ||
      session.participants[participant.id]?.kind !== "character" ||
      participant.ridingVehicleParticipantId || participant.vehicleAssetId) {
      throw new Error("Derrubar exige duas fichas vinculadas e fora de veículos.");
    }
  }
  if (
    !isValidEncounterPosition(actor.position) ||
    !isValidEncounterPosition(defender.position) ||
    !arePositionsAdjacent(actor.position, defender.position) ||
    isLineOfEffectBlocked(actor.position, defender.position, encounter.lineOfEffectBlockers)
  ) throw new Error("O alvo de Derrubar precisa estar adjacente e acessível.");
  const isProne = (id: string) =>
    session.participants[id].conditions.some(({ conditionId }) => isProneCondition(conditionId));
  if (isProne(targetId)) throw new Error("O alvo já está Caído.");
  if (actor.powerAttackManeuver) throw new Error("A manobra não pode ser combinada com Ataque Poderoso.");
  assertSessionAttackAllowed(session, participantId, "close", "physical");

  const improved = hasPositiveAdvantage(attackerSheet.advantages, "derrubar_aprimorado");
  if (improved
    ? (defenderSkill === undefined ? !options?.automaticDefense : !TRIP_SKILLS.includes(defenderSkill)) ||
      counterLanding !== undefined
    : defenderSkill !== undefined
  ) {
    throw new Error("Só Derrubar Aprimorado escolhe a perícia do alvo e não admite contra-ataque.");
  }
  if (!canLandInTrip(encounter, actor.position, targetId, defender.position, landing))
    throw new Error("Escolha um espaço adjacente livre e alcançável para a queda.");
  if (counterLanding !== undefined) {
    if (isProne(participantId)) throw new Error("O atacante já está Caído.");
    if (!canLandInTrip(encounter, defender.position, participantId, actor.position, counterLanding))
      throw new Error("Escolha um espaço adjacente livre e alcançável para a reação.");
    assertSessionActionAllowed(session, targetId, "reaction", "physical");
  }
  const first = selectSkill(encounter, session, attackerSheet, participantId);
  const second = selectSkill(encounter, session, defenderSheet, targetId, defenderSkill);
  const fighting = attackerSheet.attributes.find(({ id }) => id === "LUT")?.value;
  if (!Number.isSafeInteger(fighting) || fighting === undefined)
    throw new Error("A ficha precisa de uma graduação válida de Luta.");

  const spent = applyEncounterEvent(consumeEncounterFeint(encounter, participantId, targetId), {
    type: "spend-action", participantId, actionType: "standard", actionNature: "physical",
  }, session).state;
  const aid = consumeTemporaryModifiersForCheck(session, participantId, "ataque", [targetId], "aid");
  const aim = resolveMaintainedAimBonus(encounter, participantId, targetId, "close", attackerSheet.advantages);
  const attack = resolveAttack({
    attackerId: participantId,
    targetId,
    effectId: "trip-maneuver",
    checkTrait: "fighting",
    targetDefense: createCharacterDefenseTarget({
      character: defenderSheet,
      defense: "aparar",
      session,
      participantId: targetId,
      encounterDefending: defender.defending,
      ...getEncounterManeuverDefenseFlags(encounter, participantId, targetId),
    }),
    modifiers: [
      ...(aim ? [aim] : []),
      { label: "Luta", value: fighting },
      { label: "Combate corpo a corpo desarmado", value: unarmedSkill(attackerSheet, session, participantId) },
      ...(improved ? [] : [{ label: "Derrubar", value: -2 }]),
      ...collectSessionAttackModifiers(withGrabCheckConditions(encounter, session, participantId, "ataque", "fighting"), {
        attackerId: participantId,
        targetId,
        range: "close",
        adjacent: true,
        checkTrait: "fighting",
      }),
      ...aid.modifiers,
    ],
  }, rollD20);
  // Defender may consume the first RNG draw. Use the attacker's resolved check, not call order.
  if (!attack.request.attackRollSource && !attack.check.request.rollSource)
    options?.observeOwnAttackFace?.(attack.check.request.d20);
  const baseline = { encounter: spent, session: aid.state };
  const finish = (
    change: typeof baseline,
    outcome: NonNullable<EncounterState["lastTrip"]>["outcome"],
    opposed = false,
  ) => ({
    ...change,
    encounter: {
      ...change.encounter,
      lastTrip: {
        actorId: participantId, targetId, round: encounter.round, outcome, attackTotal: attack.check.total,
        ...(opposed ? { attackerSkill: first.side.skill.id, defenderSkill: second.side.skill.id } : {}),
      },
    },
  });
  if (attack.outcome !== "hit") return finish(baseline, "miss");
  const fact = { kind: "maneuver", maneuver: "trip" } as const;
  const opposed = resolveOpposedCharacterSkillCheckOutcome(
    { first: first.side, second: second.side }, rollD20,
    allowsEncounterSecondChance(encounter, targetId, defenderSheet, fact),
  );
  const winner = opposed.kind === "resolved" ? opposed.result.winner : opposed.winner;
  if (winner === "first") return finish(fall(spent, aid.state, targetId, landing), "tripped", true);
  if (winner === "second" && counterLanding !== undefined) {
    const counter = resolveOpposedCharacterSkillCheckOutcome(
      { first: second.side, second: first.side }, rollD20,
      allowsEncounterSecondChance(encounter, participantId, attackerSheet, fact),
    );
    if ((counter.kind === "resolved" ? counter.result.winner : counter.winner) === "first")
      return finish(fall(spent, aid.state, participantId, counterLanding), "counter-tripped", true);
  }
  return finish(baseline, "resisted", true);
}
