import { resolveOpposedCheck, type D20Roller } from "../../check-resolution";
import { retryOpposedDefense } from "@/modules/advantages/domain/second-chance-opposed";
import {
  getCharacterSkillAutomaticFailureDetails,
  getCharacterSkillCheckModifiers,
} from "./resolve-character-skill";
import type {
  CharacterOpposedSkillAutomaticFailure,
  CharacterOpposedSkillCheckRequest,
  CharacterOpposedSkillCheckOutcome,
  CharacterOpposedSkillCheckResolution,
  CharacterOpposedSkillSideRequest,
} from "./types";

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function validateSide(side: CharacterOpposedSkillSideRequest): void {
  if (typeof side !== "object" || side === null) {
    throw new Error("character opposed skill side must be an object");
  }
  assertNonEmpty(side.actorId, "actor id must not be empty");
  assertNonEmpty(side.label, "opposed skill label must not be empty");
  if (typeof side.skill !== "object" || side.skill === null) {
    throw new Error("opposed skill must be an object");
  }
  if (!Array.isArray(side.attributes)) {
    throw new Error("opposed skill attributes must be a list");
  }
  if (side.modifiers !== undefined && !Array.isArray(side.modifiers)) {
    throw new Error("opposed skill modifiers must be a list");
  }
}

function validateRequest(request: CharacterOpposedSkillCheckRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("character opposed skill check request must be an object");
  }
  validateSide(request.first);
  validateSide(request.second);
}

function toOpposedSide(side: CharacterOpposedSkillSideRequest) {
  return {
    label: side.label,
    kind: "pericia" as const,
    ...(side.checkTrait === undefined ? {} : { checkTrait: side.checkTrait }),
    modifiers: [
      ...getCharacterSkillCheckModifiers({
        skill: side.skill,
        attributes: side.attributes,
        ...(side.session === undefined
          ? {}
          : { session: side.session, participantId: side.actorId }),
        checkTrait: side.checkTrait,
      }),
      ...(side.modifiers ?? []),
    ],
  };
}

export function resolveOpposedCharacterSkillCheck(
  request: CharacterOpposedSkillCheckRequest,
  rollD20: D20Roller = () => Math.floor(Math.random() * 20) + 1,
  retryDefender = false,
): CharacterOpposedSkillCheckResolution {
  validateRequest(request);

  const initial = resolveOpposedCheck(
    {
      first: toOpposedSide(request.first),
      second: toOpposedSide(request.second),
    },
    rollD20,
  );
  const result = retryOpposedDefense(initial, retryDefender, rollD20);

  return {
    request,
    first: {
      actorId: request.first.actorId,
      skillId: request.first.skill.id,
      check: result.first,
    },
    second: {
      actorId: request.second.actorId,
      skillId: request.second.skill.id,
      check: result.second,
    },
    winner: result.winner,
    tieBreak: result.tieBreak,
  };
}

function getOpposedSideAutomaticFailure(
  side: CharacterOpposedSkillSideRequest,
  sideId: CharacterOpposedSkillAutomaticFailure["side"],
): CharacterOpposedSkillAutomaticFailure | undefined {
  const automaticFailure = getCharacterSkillAutomaticFailureDetails(
    side.skill,
    side.session,
    side.actorId,
  );

  if (automaticFailure === undefined) return undefined;

  return {
    side: sideId,
    actorId: side.actorId,
    skillId: side.skill.id,
    ...automaticFailure,
  };
}

export function resolveOpposedCharacterSkillCheckOutcome(
  request: CharacterOpposedSkillCheckRequest,
  rollD20?: D20Roller,
  retryDefender = false,
): CharacterOpposedSkillCheckOutcome {
  validateRequest(request);

  const failures = [
    getOpposedSideAutomaticFailure(request.first, "first"),
    getOpposedSideAutomaticFailure(request.second, "second"),
  ].filter(
    (failure): failure is CharacterOpposedSkillAutomaticFailure =>
      failure !== undefined,
  );

  if (failures.length === 0) {
    return {
      kind: "resolved",
      result: resolveOpposedCharacterSkillCheck(request, rollD20, retryDefender),
    };
  }

  const winner =
    failures.length === 1
      ? failures[0].side === "first"
        ? "second"
        : "first"
      : "none";

  return {
    kind: "automatic-failure",
    request,
    failures,
    winner,
    explanation:
      winner === "none"
        ? "ambos os lados falham automaticamente; não há resultado numérico para comparar"
        : `o lado ${winner} vence porque o lado oposto falhou automaticamente`,
  };
}
