import {
  buildCharacterSkillCheckRequest,
  getCharacterSkillCheckAutomaticFailureDetails,
} from "./resolve-character-skill";
import {
  resolveSkillMasteryCheck,
  validateSkillMasteryRequest,
} from "./resolve-skill";
import type {
  CharacterSkillMasteryCheckRequest,
  CharacterSkillMasteryCheckResolution,
  CharacterSkillMasteryCheckOutcome,
} from "./types";

function validateRequest(request: CharacterSkillMasteryCheckRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("character skill mastery request must be an object");
  }
  if (
    !Object.prototype.hasOwnProperty.call(request, "skill") ||
    !Object.prototype.hasOwnProperty.call(request, "masteredSkillIds")
  ) {
    throw new Error(
      "character skill mastery request fields must be own properties",
    );
  }
  if (typeof request.skill !== "object" || request.skill === null) {
    throw new Error("character skill mastery skill must be an object");
  }
  if (!Array.isArray(request.masteredSkillIds)) {
    throw new Error("character mastered skill ids must be a list");
  }
}

export function resolveCharacterSkillMasteryCheck(
  request: CharacterSkillMasteryCheckRequest,
): CharacterSkillMasteryCheckResolution {
  validateRequest(request);

  return {
    request,
    skill: resolveSkillMasteryCheck({
      skill: buildCharacterSkillCheckRequest(request.skill),
      masteredSkillIds: request.masteredSkillIds,
    }),
  };
}

export function resolveCharacterSkillMasteryCheckOutcome(
  request: CharacterSkillMasteryCheckRequest,
): CharacterSkillMasteryCheckOutcome {
  validateRequest(request);

  const skillRequest = buildCharacterSkillCheckRequest(request.skill);
  const masteryRequest = {
    skill: skillRequest,
    masteredSkillIds: request.masteredSkillIds,
  };

  validateSkillMasteryRequest(masteryRequest);

  const automaticFailure = getCharacterSkillCheckAutomaticFailureDetails(
    request.skill,
  );

  if (automaticFailure !== undefined) {
    return {
      kind: "automatic-failure",
      request,
      skill: skillRequest,
      mode: "skill-mastery",
      ...automaticFailure,
    };
  }

  return {
    kind: "resolved",
    result: {
      request,
      skill: resolveSkillMasteryCheck(masteryRequest),
    },
  };
}
