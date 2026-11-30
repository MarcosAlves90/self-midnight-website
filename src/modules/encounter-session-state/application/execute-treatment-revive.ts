import type { CharacterDocument } from "@/lib/types/character";
import type { D20Roller } from "@/modules/check-resolution";
import {
  applyEncounterEvent,
  getEncounterParticipantUserId,
  isLineOfEffectBlocked,
  isValidEncounterPosition,
  type EncounterState,
} from "@/modules/encounter-state";
import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import {
  applySessionEvent,
  DAMAGE_RESISTANCE_SOURCE,
  type ConditionInstance,
  type SessionState,
} from "@/modules/session-state";
import { assertSessionActionAllowed } from "@/modules/session-state/domain/session-action-restriction";
import { resolveCharacterSkillCheckOutcome } from "@/modules/skill-resolution";
import {
  getToolCircumstanceModifiers,
  type ToolAvailability,
} from "@/modules/skill-resolution/domain/tool-circumstance";
import { checkDirectDamageRange } from "./check-direct-damage-range";

export type TreatmentReviveCommand = {
  type: "treatment-revive";
  participantId: string;
  targetId: string;
  conditionInstanceId: string;
  expectedVersion: number;
} & (
  | { tools: ToolAvailability; withoutSupplies?: never }
  | { withoutSupplies: boolean; tools?: never }
);

const BLOCK_REVIVE = new Set(["moribundo", "dying", "morto", "dead"]);
const EXACT_DAZED_OR_STUNNED = new Set([
  "tonto",
  "dazed",
  "atordoado",
  "stunned",
]);

function incapacitated(condition: ConditionInstance) {
  return (
    condition.conditionId === "incapacitado" ||
    condition.conditionId === "incapacitated"
  );
}

function damageIncapacitated(condition: ConditionInstance) {
  return condition.source === DAMAGE_RESISTANCE_SOURCE && incapacitated(condition);
}

function fatigueIncapacitated(condition: ConditionInstance) {
  return condition.source === "extra-effort" && incapacitated(condition);
}

export function listTreatmentReviveConditions(
  session: SessionState,
  targetId: string,
) {
  const target = Object.hasOwn(session.participants, targetId)
    ? session.participants[targetId]
    : undefined;
  if (
    !target ||
    target.kind !== "character" ||
    target.conditions.some((condition) =>
      BLOCK_REVIVE.has(condition.conditionId),
    )
  )
    return [];
  return target.conditions.filter(
    (condition) =>
      !condition.incurable &&
      (EXACT_DAZED_OR_STUNNED.has(condition.conditionId) ||
        damageIncapacitated(condition) ||
        fatigueIncapacitated(condition)),
  );
}

export function executeTreatmentRevive(
  encounter: EncounterState,
  session: SessionState,
  command: TreatmentReviveCommand,
  sheet: Pick<CharacterDocument, "id" | "userId" | "attributes" | "skills" | "advantages">,
  roll: D20Roller,
): { encounter: EncounterState; session: SessionState } {
  assertEncounterMutationAllowed(encounter);
  const { participantId, targetId, conditionInstanceId } = command;
  const actor = Object.hasOwn(encounter.participants, participantId)
    ? encounter.participants[participantId]
    : undefined;
  const target = Object.hasOwn(encounter.participants, targetId)
    ? encounter.participants[targetId]
    : undefined;
  if (
    !encounter.started ||
    encounter.activeParticipantId !== participantId ||
    !actor?.characterId ||
    actor.kind === "object" ||
    actor.characterId !== sheet.id ||
    getEncounterParticipantUserId(actor) !== sheet.userId ||
    session.participants[participantId]?.kind !== "character" ||
    !target ||
    target.kind === "object" ||
    targetId === participantId
  )
    throw new Error("Reviver exige o personagem ativo e outro participante.");

  const condition = listTreatmentReviveConditions(session, targetId).find(
    ({ id }) => id === conditionInstanceId,
  );
  if (!condition)
    throw new Error(
      "A condição não pode ser removida por Reviver. Estabilize primeiro se o alvo estiver moribundo.",
    );

  const reach = checkDirectDamageRange(actor.position, target.position, {
    range: "close",
    rank: 0,
  });
  if (!reach.eligible) throw new Error(reach.message);
  if (
    !isValidEncounterPosition(actor.position) ||
    !isValidEncounterPosition(target.position) ||
    isLineOfEffectBlocked(
      actor.position,
      target.position,
      encounter.lineOfEffectBlockers,
    )
  )
    throw new Error("Uma barreira impede que o personagem alcance o paciente.");

  const training = sheet.skills.find(({ id }) => id === "TRATAMENTO");
  if (!training || (training.value ?? 0) < 1)
    throw new Error("Reviver exige pelo menos uma graduação em Tratamento.");
  assertSessionActionAllowed(session, participantId, "standard", "physical");
  const spent = applyEncounterEvent(encounter, {
    type: "spend-action",
    participantId,
    actionType: "standard",
    actionNature: "physical",
  }, session).state;

  const resolution = resolveCharacterSkillCheckOutcome(
    {
      skillId: "TRATAMENTO",
      skills: sheet.skills,
      attributes: sheet.attributes,
      session,
      participantId,
      target: { label: "Reviver", kind: "cd", value: 15 },
      modifiers: getToolCircumstanceModifiers(
        command.tools ?? (command.withoutSupplies ? "none" : "adequate"),
        sheet.advantages,
        "Sem suprimentos médicos",
      ),
    },
    roll,
  );
  const check =
    resolution.kind === "resolved" ? resolution.result.skill.check : undefined;
  const success = check?.outcome === "success";
  let next = session;
  if (success) {
    next = applySessionEvent(next, {
      type: "remove-condition",
      participantId: targetId,
      conditionInstanceId: condition.id,
    }).state;
    // Handbook p. 129: damage incapacity becomes Staggered. Keep all
    // unrelated conditions and the original damage/penalty ledger intact.
    if (damageIncapacitated(condition)) {
      next = applySessionEvent(next, {
        type: "apply-condition",
        condition: {
          ...condition,
          conditionId: "abatido",
          label: "Abatido",
          components: ["dazed", "hindered"],
          duration: { kind: "until-recovery" },
        },
      }).state;
    } else if (fatigueIncapacitated(condition)) {
      next = applySessionEvent(next, {
        type: "apply-condition",
        condition: {
          ...condition,
          conditionId: "exausto",
          label: "Exausto",
          components: ["condition"],
        },
      }).state;
    }
  }
  return {
    encounter: {
      ...spent,
      lastTreatmentRevive: {
        actorId: participantId,
        targetId,
        conditionLabel: condition.label,
        round: encounter.round,
        outcome: success ? "revived" : "failed",
        ...(check === undefined ? {} : { total: check.total }),
      },
    },
    session: next,
  };
}
