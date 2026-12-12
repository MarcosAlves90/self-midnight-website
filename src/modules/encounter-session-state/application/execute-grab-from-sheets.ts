import { allowsEncounterSecondChance } from "@/modules/encounter-state/domain/second-chance-approvals";
import { canScoreEncounterCritical } from "@/modules/encounter-state/domain/takedown";
import { getEnhancedTraitRank } from "@/modules/power-uses/domain/enhanced-trait-session";
import { getSessionPersonalSizeProjection } from "@/modules/power-uses/domain/personal-size-session";
import { releaseUnlinkedGrabAirRestrictions } from "../domain/grab-suffocation-link";
import { withGrabCheckConditions } from "./grab-check-conditions";
import { getGroundMovementRank } from "./prepare-ground-charge";
import { resolvePowerAttackTarget } from "@/modules/power-uses/domain/resolve-power-attack-target";
import { findEncounterGrabHold } from "@/modules/encounter-state/domain/grab-maneuver";
import { INITIAL_SKILLS } from "@/lib/character/skills";
import type { CharacterDocument } from "@/lib/types/character";
import { hasPositiveAdvantage } from "@/modules/advantages";
import type { D20Roller } from "@/modules/check-resolution";
import { createCharacterDefenseTarget } from "@/modules/combat-resolution";
import { getAppliedWeakenDefenseLoss } from "@/modules/character-defense";
import {
  getEncounterParticipantUserId,
  isLineOfEffectBlocked,
  isValidEncounterPosition,
  type EncounterState,
} from "@/modules/encounter-state";
import { consumeEncounterFeint } from "@/modules/encounter-state/domain/feint-maneuver";
import { resolveMaintainedAimBonus } from "./aim-attack-circumstance";
import { getEncounterManeuverDefenseFlags } from "./maneuver-defense-flags";
import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import {
  collectSessionAttackModifiers,
  getSessionCheckRestriction,
  getWeakenedTraitPoints,
  type SessionState,
} from "@/modules/session-state";
import { getWeakenedAbilityRankLoss } from "@/modules/session-state/domain/weakened-ability-rank-loss";
import { getCharacterSkillCheckModifiers } from "@/modules/skill-resolution";
import { checkDirectDamageRange } from "./check-direct-damage-range";
import {
  applyGrabStrengthDamage,
  executeHeldStrengthDamage,
} from "./execute-held-strength-damage";
import { executeResolvedGrabAction } from "./execute-resolved-grab-action";
import { getGrabCommandTargetId, type GrabInput } from "./parse-grab-input";
import { listExtraLimbsGrabOptions, resolveExtraLimbsGrab } from "./extra-limbs-grab";
import { unarmedSkill } from "./execute-unarmed-disarm";

export function executeGrabFromSheets(
  encounter: EncounterState,
  session: SessionState,
  command: GrabInput,
  actorSheet: CharacterDocument,
  targetSheet: CharacterDocument | undefined,
  roll: D20Roller,
  observeOwnFace?: (face: number) => void,
) {
  assertEncounterMutationAllowed(encounter);
  const { actorId, kind } = command;
  function assertSheet(id: string, sheet: CharacterDocument | undefined) {
    const participant = Object.hasOwn(encounter.participants, id)
      ? encounter.participants[id]
      : undefined;
    if (
      !participant ||
      !sheet ||
      participant.kind === "object" ||
      participant.characterId !== sheet.id ||
      getEncounterParticipantUserId(participant) !== sheet.userId ||
      session.participants[id]?.kind !== "character" ||
      participant.ridingVehicleParticipantId !== undefined ||
      participant.vehicleAssetId !== undefined
    )
      throw new Error("A ação exige uma ficha vinculada, fora de veículos.");
    return participant;
  }

  const actor = assertSheet(actorId, actorSheet);
  if (kind === "maintain" || kind === "release")
    return executeResolvedGrabAction(
      encounter,
      session,
      { kind, actorId },
      roll,
    );

  if (kind === "drag" || kind === "damage") {
    const targetId = getGrabCommandTargetId(encounter, command);
    if (!targetId || !targetSheet)
      throw new Error("O alvo do agarrão não está disponível.");
    assertSheet(targetId, targetSheet);
    if (kind === "damage") {
      if (
        getSessionCheckRestriction(session, actorId, "FOR") ===
        "automatic-failure"
      )
        throw new Error("O personagem não tem Força utilizável.");
      return executeHeldStrengthDamage(
        encounter,
        session,
        {
          actorId,
          targetCharacter: targetSheet,
          strength: rank(actorSheet, actorId, "FOR"),
        },
        roll,
      );
    }
    return executeResolvedGrabAction(
      encounter,
      session,
      {
        kind,
        actorId,
        destination: command.destination,
        holderStrength: rank(actorSheet, actorId, "FOR"),
        targetStrength: rank(targetSheet, targetId, "FOR"),
        groundMovementRank: getGroundMovementRank(actorSheet, { session, participantId: actorId, suppressions: encounter.nullifySuppressions }),
      },
      roll,
    );
  }

  if (kind === "escape") {
    const id = command.skill === "athletics" ? "ATLETISMO" : "ACRO";
    const skill =
      actorSheet.skills.find((row) => row.id === id) ??
      INITIAL_SKILLS.find((row) => row.id === id);
    if (!skill) throw new Error("Perícia de Escapar indisponível.");
    if (
      getSessionCheckRestriction(
        session,
        actorId,
        command.skill === "athletics" ? "FOR" : "AGI",
      ) === "automatic-failure"
    )
      throw new Error("O personagem não pode testar essa perícia.");
    // The Escape maneuver explicitly offers both skills. Its choice need not
    // be treated as an attempt to perform a separate trained Acrobatics stunt.
    const modifiers = getCharacterSkillCheckModifiers({
      attributes: actorSheet.attributes,
      participantId: actorId,
      session: withGrabCheckConditions(encounter, session, actorId, "pericia"),
      skill,
    });
    return executeResolvedGrabAction(
      encounter,
      session,
      {
        kind,
        actorId,
        holderId: command.holderId,
        skill: command.skill,
        groundMovementRank: getGroundMovementRank(actorSheet, { session, participantId: actorId, suppressions: encounter.nullifySuppressions }),
        ...(command.destination === undefined
          ? {}
          : { destination: command.destination }),
        skillBonus: modifiers.reduce(
          (sum, modifier) => sum + modifier.value,
          0,
        ),
      },
      () => {
        const face = roll();
        observeOwnFace?.(face);
        return face;
      },
    );
  }

  if ((kind !== "grab" && kind !== "fast-grab") || !targetSheet)
    throw new Error("Selecione um alvo válido.");
  const fast = kind === "fast-grab";
  if (
    fast &&
    (!hasPositiveAdvantage(actorSheet.advantages, "agarrar_rapido") ||
      findEncounterGrabHold(encounter, actorId))
  )
    throw new Error(
      "Agarrar Rápido exige a vantagem e mãos livres para o ataque.",
    );
  const target = assertSheet(command.targetId, targetSheet);
  if (fast && command.extraLimbs?.allocation === "all")
    throw new Error("Use Agarrar para aplicar todos os membros à tentativa.");
  const extra = command.extraLimbs
    ? resolveExtraLimbsGrab(command.extraLimbs, listExtraLimbsGrabOptions(encounter, session, actorId, actorSheet))
    : undefined;
  const range = checkDirectDamageRange(actor.position, target.position, {
    range: "close",
    rank: 0,
  });
  if (!range.eligible) throw new Error(range.message);
  if (
    !isValidEncounterPosition(actor.position) ||
    !isValidEncounterPosition(target.position) ||
    isLineOfEffectBlocked(
      actor.position,
      target.position,
      encounter.lineOfEffectBlockers,
    )
  )
    throw new Error("A linha de efeito está bloqueada.");

  function rank(
    sheet: CharacterDocument,
    participantId: string,
    trait: "FOR" | "LUT" | "AGI" | "DES",
    includesTemporarySize = true,
  ) {
    const value = sheet.attributes.find((entry) => entry.id === trait)?.value;
    if (value === undefined || !Number.isSafeInteger(value))
      throw new Error("A ficha não tem a habilidade necessária.");
    return (
      value + (trait === "FOR" && includesTemporarySize ? (getSessionPersonalSizeProjection(session, participantId)?.strength ?? 0) + getEnhancedTraitRank(session, participantId, "ability", "FOR") : 0) -
      getWeakenedAbilityRankLoss(
        getWeakenedTraitPoints(session, participantId, trait),
      )
    );
  }

  // Deluxe p. 136 (Grabbing Finesse): the optional Dexterity rank governs
  // the hold, never the Fighting attack check or the unarmed Strength damage.
  const finesse = hasPositiveAdvantage(
    actorSheet.advantages,
    "finesse_de_agarrar",
  );
  if (command.useDexterity && !finesse)
    throw new Error(
      "Agarrar com Destreza exige a vantagem Finesse de Agarrar.",
    );
  const basis = command.useDexterity ? "DES" : "FOR";
  if (
    getSessionCheckRestriction(session, actorId, basis) ===
      "automatic-failure" ||
    (fast &&
      getSessionCheckRestriction(session, actorId, "FOR") ===
        "automatic-failure") ||
    getSessionCheckRestriction(session, actorId, "LUT") === "automatic-failure"
  )
    throw new Error("O atacante não pode realizar Agarrar desarmado.");

  const aim = resolveMaintainedAimBonus(
    encounter,
    actorId,
    target.id,
    "close",
    actorSheet.advantages,
  );
  const unmodifiedFighting = actorSheet.attributes.find(
    ({ id }) => id === "LUT",
  )?.value;
  if (
    unmodifiedFighting === undefined ||
    !Number.isSafeInteger(unmodifiedFighting)
  )
    throw new Error("A ficha não possui Luta válida.");
  // The hold stores a rank beyond this turn. Do not freeze a temporary
  // size bonus in that receipt until grabs can recheck its live source.
  const grabRank = rank(actorSheet, actorId, basis, false);
  const purchasedDodge = targetSheet.defenses?.esquiva ?? 0;
  let damage: ReturnType<typeof applyGrabStrengthDamage> | undefined;
  const result = executeResolvedGrabAction(
    consumeEncounterFeint(encounter, actorId, target.id),
    session,
    {
      kind: "grab",
      actorId,
      targetId: target.id,
      allowSecondChance: allowsEncounterSecondChance(encounter, target.id, targetSheet, {
        kind: "maneuver", maneuver: "grab",
      }),
      rank: grabRank,
      ...(extra?.grabCircumstanceBonus ? { grabCircumstanceBonus: extra.grabCircumstanceBonus } : {}),
      ...(finesse ? { grabbingFinesse: true } : {}),
      strength: rank(targetSheet, target.id, "FOR"),
      // Choosing Dodge as a resistance uses its rank, not the active defense
      // after circumstances such as Vulnerable or Defenseless are applied.
      dodge:
        rank(targetSheet, target.id, "AGI") +
        purchasedDodge -
        getAppliedWeakenDefenseLoss(
          purchasedDodge,
          getWeakenedTraitPoints(session, target.id, "esquiva"),
        ),
      improvedGrab: extra?.improvedGrab === true || hasPositiveAdvantage(actorSheet.advantages, "agarrar_aprimorado"),
      ...(extra?.distracting ? { extraLimbsDistracting: true as const } : {}),
      improvedHold: hasPositiveAdvantage(
        actorSheet.advantages,
        "imobilizacao_aprimorada",
      ),
      attackHit: () => {
        const attack = resolvePowerAttackTarget(
          {
            attackerId: actorId,
            targetId: target.id,
            effectId: fast ? "fast-grab-unarmed" : "grab-unarmed",
            checkTrait: "fighting",
            criticalAllowed: canScoreEncounterCritical(encounter, actorId, target.id),
            targetDefense: createCharacterDefenseTarget({
              character: targetSheet,
              defense: "aparar",
              session,
              participantId: target.id,
              ...getEncounterManeuverDefenseFlags(
                encounter,
                actorId,
                target.id,
              ),
            }),
            modifiers: [
              ...(aim ? [aim] : []),
              { label: "Luta", value: unmodifiedFighting },
              // Handbook p. 117: this specialization applies to an actual
              // unarmed strike (Fast Grab), not the ordinary Grab maneuver.
              ...(fast
                ? [
                    {
                      label: "Combate corpo a corpo desarmado",
                      value: unarmedSkill(actorSheet, session, actorId),
                    },
                  ]
                : []),
              ...collectSessionAttackModifiers(
                withGrabCheckConditions(
                  encounter,
                  session,
                  actorId,
                  "ataque",
                  "fighting",
                ),
                {
                  attackerId: actorId,
                  targetId: target.id,
                  range: "close",
                  adjacent: true,
                  checkTrait: "fighting",
                },
              ),
            ],
          },
          roll,
        );
        const resolution = attack.resolution;
        if (!resolution.request.attackRollSource && !resolution.check.request.rollSource)
          observeOwnFace?.(resolution.check.request.d20);
        const hit = resolution.outcome === "hit";
        if (hit && fast)
          damage = applyGrabStrengthDamage(
            encounter,
            session,
            {
              actorId,
              targetId: target.id,
              targetCharacter: targetSheet,
              strength: rank(actorSheet, actorId, "FOR"),
              criticalHit: attack.criticalHit,
            },
            roll,
          );
        return hit;
      },
    },
    roll,
  );
  const strengthDamage = damage as
    | ReturnType<typeof applyGrabStrengthDamage>
    | undefined;
  return {
    ...result,
    ...(strengthDamage === undefined
      ? {}
      : {
          session: strengthDamage.session,
          fastDamage: strengthDamage.outcome,
        }),
  };
}

export function resolveGrabCommandState(
  ...args: Parameters<typeof executeGrabFromSheets>
): { state: EncounterState; session: SessionState } {
  const resolved = executeGrabFromSheets(...args);
  const [encounter, session, command] = args;
  const fastDamage = "fastDamage" in resolved ? resolved.fastDamage : undefined;
  const participantId =
    command.kind === "grab" ||
    command.kind === "fast-grab" ||
    command.kind === "drag" ||
    command.kind === "damage"
      ? getGrabCommandTargetId(encounter, command)
      : command.kind === "escape"
        ? command.holderId
        : undefined;
  return {
    state: {
      ...resolved.encounter,
      lastGrab: {
        actorId: command.actorId,
        ...(participantId === undefined ? {} : { participantId }),
        round: encounter.round,
        outcome: resolved.outcome,
        ...(fastDamage === "grab-damage-immune" ||
        fastDamage === "grab-damage-resisted" ||
        fastDamage === "grab-damage-applied"
          ? { fastDamage }
          : {}),
      },
    },
    session: releaseUnlinkedGrabAirRestrictions(
      resolved.encounter,
      "session" in resolved ? (resolved.session ?? session) : session,
    ),
  };
}
