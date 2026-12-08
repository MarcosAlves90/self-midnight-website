import {
  rollCheck,
  resolveUltimateEffortCheck,
  type CheckContext,
  isCheckTrait,
  type CheckModifier,
  type CheckTarget,
  type D20Roller,
} from "../../check-resolution";
import { hasPositiveAdvantage, TEAMWORK_ADVANTAGE_ID } from "../../advantages";
import type {
  AidRequest,
  AidResolution,
  AttackRequest,
  AttackResolution,
  SavingThrowKind,
  SavingThrowRequest,
  SavingThrowResolution,
} from "./types";

const SAVING_THROW_KINDS: readonly SavingThrowKind[] = [
  "fortitude",
  "resistencia",
  "vontade",
];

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
}

function validateContext(request: {
  attackerId: string;
  targetId: string;
  effectId: string;
  modifiers: readonly CheckModifier[];
}): void {
  assertOwnProperties(
    request,
    ["attackerId", "targetId", "effectId", "modifiers"],
    "combat request fields must be own properties",
  );
  assertNonEmpty(request.attackerId, "attacker id must not be empty");
  assertNonEmpty(request.targetId, "target id must not be empty");
  assertNonEmpty(request.effectId, "effect id must not be empty");
  validateModifiers(request.modifiers);
}

function validateRoller(rollD20: D20Roller | undefined): void {
  if (rollD20 !== undefined && typeof rollD20 !== "function") {
    throw new Error("roller must be a function");
  }
}

function validateAttackRequest(request: AttackRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("attack request must be an object");
  }
  validateContext(request);
  if (request.checkTrait !== undefined && !isCheckTrait(request.checkTrait)) {
    throw new Error("attack check trait is invalid");
  }
  if (
    ("criticalThreatMinimum" in request &&
      !Object.hasOwn(request, "criticalThreatMinimum")) ||
    (request.criticalThreatMinimum !== undefined &&
      (!Number.isInteger(request.criticalThreatMinimum) ||
        request.criticalThreatMinimum < 16 ||
        request.criticalThreatMinimum > 20))
  ) {
    throw new Error("critical threat range must start between 16 and 20");
  }
  if (request.attackRollSource !== undefined &&
      (!Object.hasOwn(request, "attackRollSource") || (request.attackRollSource !== "ultimate-effort" && request.attackRollSource !== "minion-routine")))
    throw new Error("attack roll source is invalid");
  validateTarget(request.targetDefense);
  const defend = request.targetDefense.defendCheck;
  if (defend !== undefined &&
      (request.targetDefense.defenseless === true ||
        !defend || typeof defend !== "object" ||
        !Number.isFinite(defend.rank) || typeof defend.improved !== "boolean"))
    throw new Error("opposed defense is invalid");
  if (request.targetDefense.kind !== "defesa") {
    throw new Error("attack target must be a defense");
  }
}

function validateSavingThrowRequest(request: SavingThrowRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("saving throw request must be an object");
  }
  validateContext(request);
  validateTarget(request.difficulty);
  if (!SAVING_THROW_KINDS.includes(request.save)) {
    throw new Error("saving throw kind is invalid");
  }
  if (request.difficulty.kind !== "cd") {
    throw new Error("saving throw difficulty must be a cd");
  }
}

export function resolveAttack(
  request: AttackRequest,
  rollD20?: D20Roller,
): AttackResolution {
  validateAttackRequest(request);
  validateRoller(rollD20);

  const defend = request.targetDefense.defendCheck;
  const opposedDefense = defend === undefined ? undefined : (() => {
    const d20 = rollD20?.() ?? Math.floor(Math.random() * 20) + 1;
    if (!Number.isInteger(d20) || d20 < 1 || d20 > 20)
      throw new Error("defend d20 must be an integer from 1 to 20");
    const adjustedD20 = d20 <= 10 ? d20 + 10 : d20;
    return { d20, adjustedD20, total: adjustedD20 + defend.rank + (defend.improved ? 2 : 0) };
  })();
  const context: CheckContext = {
    kind: "ataque",
    ...(request.checkTrait === undefined ? {} : { checkTrait: request.checkTrait }),
    modifiers: request.modifiers,
    target: opposedDefense
      ? { kind: "defesa", label: request.targetDefense.label + " (Defender)", value: opposedDefense.total }
      : request.targetDefense,
  };
  const check = request.attackRollSource === "ultimate-effort"
    ? resolveUltimateEffortCheck(context)
    : request.attackRollSource === "minion-routine"
      ? rollCheck(context, () => 10)
      : rollCheck(context, rollD20);

  return {
    request,
    ...(opposedDefense ? { opposedDefense } : {}),
    check,
    outcome: check.outcome === "success" ? "hit" : "miss",
  };
}

function validateAidRequest(request: AidRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("aid request must be an object");
  }
  assertOwnProperties(
    request,
    ["supporterId", "allyId", "targetId", "modifiers"],
    "aid request fields must be own properties",
  );
  assertNonEmpty(request.supporterId, "aid supporter id must not be empty");
  assertNonEmpty(request.allyId, "aid ally id must not be empty");
  assertNonEmpty(request.targetId, "aid target id must not be empty");
  if (request.checkTrait !== undefined && !isCheckTrait(request.checkTrait)) {
    throw new Error("aid check trait is invalid");
  }
  if (request.advantages !== undefined && !Array.isArray(request.advantages)) {
    throw new Error("aid advantages must be a list");
  }
  validateModifiers(request.modifiers);
}

export function resolveAid(
  request: AidRequest,
  rollD20?: D20Roller,
): AidResolution {
  validateAidRequest(request);
  validateRoller(rollD20);

  const modifiers = [
    ...request.modifiers,
    ...(hasPositiveAdvantage(request.advantages, TEAMWORK_ADVANTAGE_ID)
      ? [{ label: "Trabalho em equipe", value: 5 }]
      : []),
  ];
  const check = rollCheck(
    {
      kind: "ataque",
      ...(request.checkTrait === undefined
        ? {}
        : { checkTrait: request.checkTrait }),
      modifiers,
      target: { label: "CD de auxílio", value: 10, kind: "cd" },
    },
    rollD20,
  );

  return {
    request,
    check,
    outcome: check.outcome === "success" ? "success" : "failure",
    bonus: check.outcome !== "success" ? 0 : check.degree >= 3 ? 5 : 2,
  };
}

export function resolveSavingThrow(
  request: SavingThrowRequest,
  rollD20?: D20Roller,
): SavingThrowResolution {
  validateSavingThrowRequest(request);
  validateRoller(rollD20);

  const check = rollCheck(
    {
      kind: "salvamento",
      modifiers: request.modifiers,
      target: request.difficulty,
    },
    rollD20,
  );

  return {
    request,
    check,
    outcome: check.outcome === "success" ? "resisted" : "failed",
  };
}
