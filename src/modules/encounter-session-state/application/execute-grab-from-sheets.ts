import { INITIAL_SKILLS } from "@/lib/character/skills";
import type { CharacterDocument } from "@/lib/types/character";
import { hasPositiveAdvantage } from "@/modules/advantages";
import type { D20Roller } from "@/modules/check-resolution";
import {
  createCharacterDefenseTarget,
  resolveAttack,
} from "@/modules/combat-resolution";
import {
  getEncounterParticipantUserId,
  isLineOfEffectBlocked,
  isValidEncounterPosition,
  type EncounterState,
} from "@/modules/encounter-state";
import { getEncounterGrabDefense } from "@/modules/encounter-state/domain/grab-maneuver";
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
import { executeHeldStrengthDamage } from "./execute-held-strength-damage";
import { executeResolvedGrabAction } from "./execute-resolved-grab-action";
import { getGrabCommandTargetId, type GrabInput } from "./parse-grab-input";
import { unarmedSkill } from "./execute-unarmed-disarm";

export function executeGrabFromSheets(
  encounter: EncounterState,
  session: SessionState,
  command: GrabInput,
  actorSheet: CharacterDocument,
  targetSheet: CharacterDocument | undefined,
  roll: D20Roller,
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
      session,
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
        ...(command.destination === undefined
          ? {}
          : { destination: command.destination }),
        skillBonus: modifiers.reduce(
          (sum, modifier) => sum + modifier.value,
          0,
        ),
      },
      roll,
    );
  }

  if (kind !== "grab" || !targetSheet)
    throw new Error("Selecione um alvo válido.");
  const target = assertSheet(command.targetId, targetSheet);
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
    trait: "FOR" | "LUT" | "AGI",
  ) {
    const value = sheet.attributes.find((entry) => entry.id === trait)?.value;
    if (value === undefined || !Number.isSafeInteger(value))
      throw new Error("A ficha não tem a habilidade necessária.");
    return (
      value -
      getWeakenedAbilityRankLoss(
        getWeakenedTraitPoints(session, participantId, trait),
      )
    );
  }

  if (
    getSessionCheckRestriction(session, actorId, "FOR") ===
      "automatic-failure" ||
    getSessionCheckRestriction(session, actorId, "LUT") === "automatic-failure"
  )
    throw new Error("O atacante não pode realizar Agarrar desarmado.");

  const defense = getEncounterGrabDefense(encounter, target.id);
  return executeResolvedGrabAction(
    encounter,
    session,
    {
      kind,
      actorId,
      targetId: target.id,
      rank: rank(actorSheet, actorId, "FOR"),
      strength: rank(targetSheet, target.id, "FOR"),
      dodge:
        rank(targetSheet, target.id, "AGI") +
        (targetSheet.defenses?.esquiva ?? 0),
      improvedGrab: hasPositiveAdvantage(
        actorSheet.advantages,
        "agarrar_aprimorado",
      ),
      improvedHold: hasPositiveAdvantage(
        actorSheet.advantages,
        "imobilizacao_aprimorada",
      ),
      attackHit: () =>
        resolveAttack(
          {
            attackerId: actorId,
            targetId: target.id,
            effectId: "grab-unarmed",
            checkTrait: "fighting",
            targetDefense: createCharacterDefenseTarget({
              character: targetSheet,
              defense: "aparar",
              session,
              participantId: target.id,
              encounterDefenseless: defense === "defenseless",
              encounterVulnerable:
                defense === "vulnerable" || target.aimManeuver !== undefined,
            }),
            modifiers: [
              { label: "Luta", value: rank(actorSheet, actorId, "LUT") },
              {
                label: "Combate corpo a corpo desarmado",
                value: unarmedSkill(actorSheet, session, actorId),
              },
              ...collectSessionAttackModifiers(session, {
                attackerId: actorId,
                targetId: target.id,
                range: "close",
                checkTrait: "fighting",
              }),
            ],
          },
          roll,
        ).outcome === "hit",
    },
    roll,
  );
}

export function resolveGrabCommandState(
  ...args: Parameters<typeof executeGrabFromSheets>
): { state: EncounterState; session: SessionState } {
  const resolved = executeGrabFromSheets(...args);
  const [encounter, session, command] = args;
  const participantId =
    command.kind === "grab" ||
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
      },
    },
    session: "session" in resolved ? (resolved.session ?? session) : session,
  };
}
