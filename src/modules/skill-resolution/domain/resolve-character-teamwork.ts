import {
  resolveTeamworkCheck,
  type CheckModifier,
  type D20Roller,
} from "../../check-resolution";
import { TEAMWORK_ADVANTAGE_ID } from "../../advantages";
import {
  getCharacterSkillAutomaticFailureDetails,
  getCharacterSkillCheckModifiers,
} from "./resolve-character-skill";
import type {
  CharacterSkillParticipantRequest,
  CharacterTeamworkAutomaticFailure,
  CharacterTeamworkCheckRequest,
  CharacterTeamworkCheckOutcome,
  CharacterTeamworkCheckResolution,
} from "./types";

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function validateParticipant(
  participant: CharacterSkillParticipantRequest,
): void {
  if (typeof participant !== "object" || participant === null) {
    throw new Error("character teamwork participant must be an object");
  }
  assertNonEmpty(
    participant.actorId,
    "character teamwork actor id must not be empty",
  );
  assertNonEmpty(
    participant.label,
    "character teamwork label must not be empty",
  );
  if (typeof participant.skill !== "object" || participant.skill === null) {
    throw new Error("character teamwork skill must be an object");
  }
  if (!Array.isArray(participant.attributes)) {
    throw new Error("character teamwork attributes must be a list");
  }
  if (
    participant.modifiers !== undefined &&
    !Array.isArray(participant.modifiers)
  ) {
    throw new Error("character teamwork modifiers must be a list");
  }
  if (
    participant.advantages !== undefined &&
    !Array.isArray(participant.advantages)
  ) {
    throw new Error("character teamwork advantages must be a list");
  }
}

function validateRequest(request: CharacterTeamworkCheckRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("character teamwork request must be an object");
  }
  if (
    !Object.prototype.hasOwnProperty.call(request, "leader") ||
    !Object.prototype.hasOwnProperty.call(request, "helpers") ||
    !Object.prototype.hasOwnProperty.call(request, "target")
  ) {
    throw new Error("character teamwork request fields must be own properties");
  }
  validateParticipant(request.leader);
  if (!Array.isArray(request.helpers)) {
    throw new Error("character teamwork helpers must be a list");
  }
  for (const helper of request.helpers) {
    validateParticipant(helper);
  }
}

function getParticipantModifiers(
  participant: CharacterSkillParticipantRequest,
  supportsTeamwork = false,
): readonly CheckModifier[] {
  const teamworkModifier =
    supportsTeamwork &&
    participant.advantages?.some(
      (advantage) =>
        advantage.advantageId === TEAMWORK_ADVANTAGE_ID && advantage.ranks > 0,
    )
      ? [{ label: "Trabalho em equipe", value: 5 }]
      : [];

  return [
    ...getCharacterSkillCheckModifiers({
      skill: participant.skill,
      attributes: participant.attributes,
      ...(participant.session === undefined
        ? {}
        : { session: participant.session, participantId: participant.actorId }),
      checkTrait: participant.checkTrait,
    }),
    ...(participant.modifiers ?? []),
    ...teamworkModifier,
  ];
}

function getAutomaticFailure(
  participant: CharacterSkillParticipantRequest,
  role: "leader" | "helper",
  helperIndex: number | undefined,
): CharacterTeamworkAutomaticFailure | undefined {
  const failure = getCharacterSkillAutomaticFailureDetails(
    participant.skill,
    participant.session,
    participant.actorId,
  );

  if (failure === undefined) return undefined;

  return {
    role,
    helperIndex,
    actorId: participant.actorId,
    skillId: participant.skill.id,
    ...failure,
  };
}

function getAutomaticFailures(
  request: CharacterTeamworkCheckRequest,
): readonly CharacterTeamworkAutomaticFailure[] {
  const leaderFailure = getAutomaticFailure(
    request.leader,
    "leader",
    undefined,
  );
  const helperFailures = request.helpers.flatMap((helper, helperIndex) => {
    const failure = getAutomaticFailure(helper, "helper", helperIndex);
    return failure === undefined ? [] : [failure];
  });

  return leaderFailure === undefined
    ? helperFailures
    : [leaderFailure, ...helperFailures];
}

export function resolveCharacterTeamworkCheck(
  request: CharacterTeamworkCheckRequest,
  rollD20?: D20Roller,
): CharacterTeamworkCheckResolution {
  validateRequest(request);

  const teamwork = resolveTeamworkCheck(
    {
      leader: {
        kind: "pericia",
        ...(request.leader.checkTrait === undefined
          ? {}
          : { checkTrait: request.leader.checkTrait }),
        modifiers: getParticipantModifiers(request.leader),
        target: request.target,
      },
      helpers: request.helpers.map((helper) => ({
        label: helper.label,
        kind: "pericia",
        ...(helper.checkTrait === undefined
          ? {}
          : { checkTrait: helper.checkTrait }),
        modifiers: getParticipantModifiers(helper, true),
      })),
    },
    rollD20,
  );

  return {
    request,
    leader: {
      actorId: request.leader.actorId,
      skillId: request.leader.skill.id,
      check: teamwork.leader,
    },
    effectiveLeader: {
      actorId: request.leader.actorId,
      skillId: request.leader.skill.id,
      check: teamwork.effectiveLeader,
    },
    helpers: teamwork.helpers.map((helper, index) => ({
      actorId: request.helpers[index].actorId,
      skillId: request.helpers[index].skill.id,
      check: helper.check,
      bonus: helper.bonus,
    })),
    totalHelperBonus: teamwork.totalHelperBonus,
  };
}

export function resolveCharacterTeamworkCheckOutcome(
  request: CharacterTeamworkCheckRequest,
  rollD20?: D20Roller,
): CharacterTeamworkCheckOutcome {
  validateRequest(request);

  const failures = getAutomaticFailures(request);
  if (failures.length > 0) {
    return {
      kind: "automatic-failure",
      request,
      failures,
      explanation:
        "um ou mais participantes falham automaticamente; o grau necessário para agregar o teamwork não é definido para uma falha sem resultado numérico",
    };
  }

  return {
    kind: "resolved",
    result: resolveCharacterTeamworkCheck(request, rollD20),
  };
}
