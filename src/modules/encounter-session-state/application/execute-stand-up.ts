import { INITIAL_ATTRIBUTES } from "@/lib/character/attributes";
import { INITIAL_SKILLS } from "@/lib/character/skills";
import {
  applyEncounterEvent,
  type EncounterStandUpMethod,
  type EncounterState,
} from "@/modules/encounter-state";
import {
  resolveCharacterSkillCheckOutcome,
  type CharacterSkillCheckOutcome,
} from "@/modules/skill-resolution";
import {
  applySessionEvent,
  isProneCondition,
  type SessionState,
} from "@/modules/session-state";

export interface ExecuteStandUpRequest {
  participantId: string;
  method: EncounterStandUpMethod;
}

export interface StandUpCheckSummary {
  outcome: "success" | "failure";
  difficultyClass: 20;
  d20?: number;
  modifierTotal?: number;
  total?: number;
  automaticFailure?: true;
  explanation: string;
}

export interface ExecuteStandUpResult {
  encounter: EncounterState;
  session: SessionState;
  check?: StandUpCheckSummary;
}

function summarizeCheck(
  outcome: CharacterSkillCheckOutcome,
): StandUpCheckSummary {
  if (outcome.kind === "automatic-failure") {
    return {
      outcome: "failure",
      difficultyClass: 20,
      automaticFailure: true,
      explanation: outcome.explanation,
    };
  }
  const check = outcome.result.skill.check;
  return {
    outcome: check.outcome,
    difficultyClass: 20,
    d20: check.request.d20,
    modifierTotal: check.modifierTotal,
    total: check.total,
    explanation: check.explanation,
  };
}

function validateRequest(request: ExecuteStandUpRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("stand-up request must be an object");
  }
  if (
    Object.keys(request).length !== 2 ||
    !Object.prototype.hasOwnProperty.call(request, "participantId") ||
    !Object.prototype.hasOwnProperty.call(request, "method")
  ) {
    throw new Error("stand-up request fields are invalid");
  }
  if (
    typeof request.participantId !== "string" ||
    request.participantId.trim() === ""
  ) {
    throw new Error("stand-up participant id must not be empty");
  }
  if (
    request.method !== "move" &&
    request.method !== "acrobatics" &&
    request.method !== "instant-up"
  ) {
    throw new Error("stand-up method is invalid");
  }
}

function getProneConditions(session: SessionState, participantId: string) {
  const participant = session.participants[participantId];
  if (participant === undefined) {
    throw new Error("stand-up participant is not registered in the session");
  }
  return participant.conditions.filter((condition) =>
    isProneCondition(condition.conditionId),
  );
}

function removeProneConditions(
  session: SessionState,
  participantId: string,
  conditionInstanceIds: readonly string[],
): SessionState {
  return conditionInstanceIds.reduce(
    (current, conditionInstanceId) =>
      applySessionEvent(current, {
        type: "remove-condition",
        participantId,
        conditionInstanceId,
      }).state,
    session,
  );
}

export function executeStandUp(
  encounter: EncounterState,
  session: SessionState,
  request: ExecuteStandUpRequest,
  rollD20?: () => number,
): ExecuteStandUpResult {
  validateRequest(request);
  const participantId = request.participantId.trim();
  if (!encounter.started) {
    throw new Error("encounter must be started before standing up");
  }
  if (encounter.activeParticipantId !== participantId) {
    throw new Error("only the active participant can stand up");
  }
  const participant = encounter.participants[participantId];
  if (participant === undefined || participant.kind === "object") {
    throw new Error("only a character participant can stand up");
  }
  const proneConditions = getProneConditions(session, participantId);
  if (proneConditions.length === 0) {
    throw new Error("participant is not prone");
  }

  let check: StandUpCheckSummary | undefined;
  if (request.method === "acrobatics") {
    const profile = participant.standUpProfile;
    if (profile === undefined) {
      throw new Error("participant has no trained Acrobatics stand-up profile");
    }
    const acrobatics = INITIAL_SKILLS.find((skill) => skill.id === "ACRO");
    const agility = INITIAL_ATTRIBUTES.find(
      (attribute) => attribute.id === "AGI",
    );
    if (acrobatics === undefined || agility === undefined) {
      throw new Error("the character catalog must contain ACRO and AGI");
    }
    const checkOutcome = resolveCharacterSkillCheckOutcome(
      {
        skillId: "ACRO",
        skills: [
          {
            ...acrobatics,
            value: profile.acrobatics.ranks,
            ...(profile.acrobatics.otherBonus === undefined
              ? {}
              : { others: profile.acrobatics.otherBonus }),
          },
        ],
        attributes: [{ ...agility, value: profile.agility }],
        target: { label: "CD", value: 20, kind: "cd" },
        session,
        participantId,
      },
      rollD20,
    );
    check = summarizeCheck(checkOutcome);
    if (
      checkOutcome.kind === "automatic-failure" ||
      checkOutcome.result.skill.check.outcome !== "success"
    ) {
      return { encounter, session, check };
    }
  } else if (
    request.method === "instant-up" &&
    participant.canStandUpInstantly !== true
  ) {
    throw new Error("participant does not have Instant Up");
  }

  const nextEncounter =
    request.method === "move"
      ? applyEncounterEvent(encounter, {
          type: "spend-action",
          participantId,
          actionType: "move",
        }).state
      : encounter;
  const nextSession = removeProneConditions(
    session,
    participantId,
    proneConditions.map((condition) => condition.id),
  );

  return {
    encounter: nextEncounter,
    session: nextSession,
    ...(check === undefined ? {} : { check }),
  };
}
