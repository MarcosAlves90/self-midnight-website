import {
  rollCheck,
  type CheckModifier,
  type CheckTarget,
  type D20Roller,
} from "../../check-resolution";
import { isCheckTrait } from "../../check-resolution";
import type {
  ChooseOneSkillCheckResolution,
  ChooseTwentySkillCheckResolution,
  RoutineSkillCheckResolution,
  SkillMasteryCheckRequest,
  SkillMasteryCheckResolution,
  SkillCheckRequest,
  SkillCheckResolution,
} from "./types";

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function assertOwnProperties(
  value: object,
  fields: readonly string[],
  message: string,
): void {
  if (
    fields.some((field) => !Object.prototype.hasOwnProperty.call(value, field))
  ) {
    throw new Error(message);
  }
}

function validateModifiers(modifiers: readonly CheckModifier[]): void {
  if (!Array.isArray(modifiers)) {
    throw new Error("modifiers must be a list");
  }

  for (const modifier of modifiers) {
    if (typeof modifier !== "object" || modifier === null) {
      throw new Error("modifier must be an object");
    }

    assertOwnProperties(
      modifier,
      ["label", "value"],
      "modifier fields must be own properties",
    );
    assertNonEmpty(modifier.label, "modifier label must be a non-empty string");

    if (!Number.isFinite(modifier.value)) {
      throw new Error("modifier value must be finite");
    }
  }
}

function validateTarget(target: CheckTarget): void {
  if (typeof target !== "object" || target === null) {
    throw new Error("target must be an object");
  }

  assertOwnProperties(
    target,
    ["label", "value", "kind"],
    "target fields must be own properties",
  );
  assertNonEmpty(target.label, "target label must be a non-empty string");

  if (!Number.isFinite(target.value)) {
    throw new Error("target value must be finite");
  }

  if (target.kind !== "cd" && target.kind !== "defesa") {
    throw new Error("target kind is invalid");
  }
}

function validateRequest(request: SkillCheckRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("skill check request must be an object");
  }

  assertOwnProperties(
    request,
    ["skillId", "modifiers", "target"],
    "skill check request fields must be own properties",
  );
  assertNonEmpty(request.skillId, "skill id must not be empty");
  validateModifiers(request.modifiers);
  validateTarget(request.target);
  if (request.checkTrait !== undefined && !isCheckTrait(request.checkTrait)) {
    throw new Error("skill check trait is invalid");
  }
}

function validateRoller(rollD20: D20Roller | undefined): void {
  if (rollD20 !== undefined && typeof rollD20 !== "function") {
    throw new Error("roller must be a function");
  }
}

export function resolveSkillCheck(
  request: SkillCheckRequest,
  rollD20?: D20Roller,
): SkillCheckResolution {
  validateRequest(request);
  validateRoller(rollD20);

  const check = rollCheck(
    {
      kind: "pericia",
      ...(request.checkTrait === undefined
        ? {}
        : { checkTrait: request.checkTrait }),
      modifiers: request.modifiers,
      target: request.target,
    },
    rollD20,
  );

  return { request, check };
}

export function resolveRoutineSkillCheck(
  request: SkillCheckRequest,
): RoutineSkillCheckResolution {
  const result = resolveSkillCheck(request, () => 10);

  return { ...result, mode: "routine" };
}

export function resolveChooseOneSkillCheck(
  request: SkillCheckRequest,
): ChooseOneSkillCheckResolution {
  const result = resolveSkillCheck(request, () => 1);

  if (result.check.modifierTotal < result.check.request.target.value - 1) {
    throw new Error(
      "choose one requires total bonus of at least target minus one",
    );
  }

  return { ...result, mode: "choose-one" };
}

export function resolveChooseTwentySkillCheck(
  request: SkillCheckRequest,
): ChooseTwentySkillCheckResolution {
  const result = resolveSkillCheck(request, () => 20);

  return { ...result, mode: "choose-twenty" };
}

export function validateSkillMasteryRequest(
  request: SkillMasteryCheckRequest,
): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("skill mastery request must be an object");
  }
  if (
    !Object.prototype.hasOwnProperty.call(request, "skill") ||
    !Object.prototype.hasOwnProperty.call(request, "masteredSkillIds")
  ) {
    throw new Error("skill mastery request fields must be own properties");
  }
  if (typeof request.skill !== "object" || request.skill === null) {
    throw new Error("skill mastery skill must be an object");
  }
  if (!Array.isArray(request.masteredSkillIds)) {
    throw new Error("mastered skill ids must be a list");
  }
  if (
    request.masteredSkillIds.some(
      (skillId) => typeof skillId !== "string" || skillId.trim() === "",
    )
  ) {
    throw new Error("mastered skill id must be a non-empty string");
  }
  if (!request.masteredSkillIds.includes(request.skill.skillId)) {
    throw new Error(`skill is not mastered: ${request.skill.skillId}`);
  }
}

export function resolveSkillMasteryCheck(
  request: SkillMasteryCheckRequest,
): SkillMasteryCheckResolution {
  validateSkillMasteryRequest(request);
  const routine = resolveRoutineSkillCheck(request.skill);

  return { request, check: routine.check, mode: "skill-mastery" };
}
