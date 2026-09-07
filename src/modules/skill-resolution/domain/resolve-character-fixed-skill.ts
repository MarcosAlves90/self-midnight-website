import {
  resolveChooseOneSkillCheck,
  resolveChooseTwentySkillCheck,
  resolveRoutineSkillCheck,
} from "./resolve-skill";
import {
  buildCharacterSkillCheckRequest,
  getCharacterSkillCheckAutomaticFailureDetails,
} from "./resolve-character-skill";
import type {
  CharacterChooseOneSkillCheckResolution,
  CharacterChooseTwentySkillCheckResolution,
  CharacterFixedSkillCheckMode,
  CharacterFixedSkillCheckOutcome,
  CharacterFixedSkillCheckResolution,
  CharacterRoutineSkillCheckResolution,
  CharacterSkillCheckRequest,
  SkillCheckRequest,
} from "./types";

export function resolveCharacterRoutineSkillCheck(
  request: CharacterSkillCheckRequest,
): CharacterRoutineSkillCheckResolution {
  return {
    request,
    skill: resolveRoutineSkillCheck(buildCharacterSkillCheckRequest(request)),
  };
}

export function resolveCharacterChooseOneSkillCheck(
  request: CharacterSkillCheckRequest,
): CharacterChooseOneSkillCheckResolution {
  return {
    request,
    skill: resolveChooseOneSkillCheck(buildCharacterSkillCheckRequest(request)),
  };
}

export function resolveCharacterChooseTwentySkillCheck(
  request: CharacterSkillCheckRequest,
): CharacterChooseTwentySkillCheckResolution {
  return {
    request,
    skill: resolveChooseTwentySkillCheck(
      buildCharacterSkillCheckRequest(request),
    ),
  };
}

type CharacterFixedSkillResolver = (
  request: SkillCheckRequest,
) => CharacterFixedSkillCheckResolution["skill"];

function resolveCharacterFixedSkillCheckOutcome(
  request: CharacterSkillCheckRequest,
  mode: CharacterFixedSkillCheckMode,
  resolveFixedSkillCheck: CharacterFixedSkillResolver,
): CharacterFixedSkillCheckOutcome {
  const skillRequest = buildCharacterSkillCheckRequest(request);
  const automaticFailure = getCharacterSkillCheckAutomaticFailureDetails(
    request,
  );

  if (automaticFailure !== undefined) {
    return {
      kind: "automatic-failure",
      request,
      skill: skillRequest,
      mode,
      ...automaticFailure,
    };
  }

  return {
    kind: "resolved",
    result: {
      request,
      skill: resolveFixedSkillCheck(skillRequest),
    },
  };
}

export function resolveCharacterRoutineSkillCheckOutcome(
  request: CharacterSkillCheckRequest,
): CharacterFixedSkillCheckOutcome {
  return resolveCharacterFixedSkillCheckOutcome(
    request,
    "routine",
    resolveRoutineSkillCheck,
  );
}

export function resolveCharacterChooseOneSkillCheckOutcome(
  request: CharacterSkillCheckRequest,
): CharacterFixedSkillCheckOutcome {
  return resolveCharacterFixedSkillCheckOutcome(
    request,
    "choose-one",
    resolveChooseOneSkillCheck,
  );
}

export function resolveCharacterChooseTwentySkillCheckOutcome(
  request: CharacterSkillCheckRequest,
): CharacterFixedSkillCheckOutcome {
  return resolveCharacterFixedSkillCheckOutcome(
    request,
    "choose-twenty",
    resolveChooseTwentySkillCheck,
  );
}
