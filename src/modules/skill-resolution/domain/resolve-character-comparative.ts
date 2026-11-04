import {
  resolveComparativeCheck,
  type D20Roller,
} from "../../check-resolution";
import { getWeakenedTraitPoints } from "../../session-state";
import { getCharacterSkillAutomaticFailureDetails } from "./resolve-character-skill";
import type {
  CharacterComparativeSkillAutomaticFailure,
  CharacterComparativeSkillCheckRequest,
  CharacterComparativeSkillCheckOutcome,
  CharacterComparativeSkillCheckResolution,
  CharacterComparativeSkillSideRequest,
} from "./types";

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function getSkillRank(side: CharacterComparativeSkillSideRequest): number {
  const rank =
    (side.skill.value ?? 0) -
    (side.session === undefined
      ? 0
      : getWeakenedTraitPoints(side.session, side.actorId, side.skill.id));

  if (!Number.isInteger(rank) || rank < 0) {
    throw new Error("comparative skill rank must be a non-negative integer");
  }

  return rank;
}

function validateSide(side: CharacterComparativeSkillSideRequest): void {
  if (typeof side !== "object" || side === null) {
    throw new Error("character comparative skill side must be an object");
  }
  assertNonEmpty(
    side.actorId,
    "character comparative skill actor id must not be empty",
  );
  assertNonEmpty(
    side.label,
    "character comparative skill label must not be empty",
  );
  if (typeof side.skill !== "object" || side.skill === null) {
    throw new Error("character comparative skill must be an object");
  }
  assertNonEmpty(
    side.skill.id,
    "character comparative skill id must not be empty",
  );
  getSkillRank(side);
}

function validateRequest(request: CharacterComparativeSkillCheckRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("character comparative skill request must be an object");
  }
  if (
    !Object.prototype.hasOwnProperty.call(request, "first") ||
    !Object.prototype.hasOwnProperty.call(request, "second")
  ) {
    throw new Error(
      "character comparative skill request fields must be own properties",
    );
  }
  validateSide(request.first);
  validateSide(request.second);
}

function getAutomaticFailure(
  side: CharacterComparativeSkillSideRequest,
  sideId: "first" | "second",
): CharacterComparativeSkillAutomaticFailure | undefined {
  const failure = getCharacterSkillAutomaticFailureDetails(
    side.skill,
    side.session,
    side.actorId,
  );

  if (failure === undefined) return undefined;

  return {
    side: sideId,
    actorId: side.actorId,
    skillId: side.skill.id,
    ...failure,
  };
}

export function resolveCharacterComparativeSkillCheck(
  request: CharacterComparativeSkillCheckRequest,
  rollD20?: D20Roller,
): CharacterComparativeSkillCheckResolution {
  validateRequest(request);

  const comparison = resolveComparativeCheck(
    {
      first: {
        label: request.first.label,
        rank: getSkillRank(request.first),
      },
      second: {
        label: request.second.label,
        rank: getSkillRank(request.second),
      },
    },
    rollD20,
  );

  return {
    request,
    first: {
      actorId: request.first.actorId,
      skillId: request.first.skill.id,
      rank: comparison.request.first.rank,
    },
    second: {
      actorId: request.second.actorId,
      skillId: request.second.skill.id,
      rank: comparison.request.second.rank,
    },
    winner: comparison.winner,
    tieBreak: comparison.tieBreak,
  };
}

export function resolveCharacterComparativeSkillCheckOutcome(
  request: CharacterComparativeSkillCheckRequest,
  rollD20?: D20Roller,
): CharacterComparativeSkillCheckOutcome {
  validateRequest(request);

  const failures = [
    getAutomaticFailure(request.first, "first"),
    getAutomaticFailure(request.second, "second"),
  ].filter(
    (failure): failure is CharacterComparativeSkillAutomaticFailure =>
      failure !== undefined,
  );

  if (failures.length > 0) {
    const winner =
      failures.length === 2
        ? "none"
        : failures[0].side === "first"
          ? "second"
          : "first";

    return {
      kind: "automatic-failure",
      request,
      failures,
      winner,
      explanation:
        winner === "none"
          ? "ambos os lados falham automaticamente; não há rank ou tie-break numérico para comparar"
          : `o lado ${winner} vence porque o lado oposto falhou automaticamente`,
    };
  }

  return {
    kind: "resolved",
    result: resolveCharacterComparativeSkillCheck(request, rollD20),
  };
}
