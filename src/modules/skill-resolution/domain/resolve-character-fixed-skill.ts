import {
  resolveChooseOneSkillCheck,
  resolveChooseTwentySkillCheck,
  resolveRoutineSkillCheck,
} from "./resolve-skill";
import { buildCharacterSkillCheckRequest } from "./resolve-character-skill";
import type {
  CharacterChooseOneSkillCheckResolution,
  CharacterChooseTwentySkillCheckResolution,
  CharacterRoutineSkillCheckResolution,
  CharacterSkillCheckRequest,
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
