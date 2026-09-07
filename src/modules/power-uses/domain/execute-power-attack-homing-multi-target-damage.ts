import type { D20Roller } from "../../check-resolution";
import type { EncounterState } from "../../encounter-state";
import { countModifierApplications } from "../../powers";
import type { SessionState } from "../../session-state";
import {
  executePowerAttackWithDamageResistance,
  validateDamageEffect,
  validateDamageRank,
  type PowerAttackWithDamageResistanceRequest,
  type PowerAttackWithDamageResistanceResult,
} from "./execute-power-attack-damage-resistance";
import {
  getCurrentTurnKey,
  getNextTurnKey,
  validatePowerAttackUseRequest,
} from "./execute-power-attack";

const HOMING_MODIFIER_ID = "teleguiado";

export interface PowerHomingMultiTargetDamageResistanceUse {
  use: PowerAttackWithDamageResistanceRequest;
}

export interface PowerHomingMultiTargetDamageResistanceRequest {
  uses: readonly PowerHomingMultiTargetDamageResistanceUse[];
  attemptsRemaining: number;
  nextTurnKey: string;
}

export interface PowerHomingMultiTargetDamageResistanceResult {
  target: PowerHomingMultiTargetDamageResistanceUse;
  attack: Omit<PowerAttackWithDamageResistanceResult, "homing">;
  encounter: EncounterState;
  session: SessionState;
  homing?: PowerHomingMultiTargetDamageResistanceRequest;
}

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

function validateQueueEntryShape(
  entry: PowerHomingMultiTargetDamageResistanceUse,
): void {
  if (typeof entry !== "object" || entry === null) {
    throw new Error("homing multi-target damage entry must be an object");
  }
  assertOwnProperties(
    entry,
    ["use"],
    "homing multi-target damage entry fields must be own properties",
  );
  const request = entry.use;
  if (typeof request !== "object" || request === null) {
    throw new Error("homing multi-target damage use must be an object");
  }
  assertOwnProperties(
    request,
    ["use", "resistanceModifiers"],
    "homing multi-target damage use fields must be own properties",
  );
  if (
    !Object.prototype.hasOwnProperty.call(request, "damageRank") &&
    "damageRank" in request
  ) {
    throw new Error(
      "homing multi-target damage use fields must be own properties",
    );
  }
  validatePowerAttackUseRequest(request.use);
  if (request.use.rule.actionType !== "standard") {
    throw new Error(
      "homing multi-target damage use must preserve standard action",
    );
  }
  validateDamageEffect(request.use.power, request.use.rule.effectId);
  if (!Array.isArray(request.resistanceModifiers)) {
    throw new Error(
      "homing multi-target damage resistance modifiers must be a list",
    );
  }
  const damageProfile = validateDamageEffect(
    request.use.power,
    request.use.rule.effectId,
  );
  validateDamageRank(request.damageRank, damageProfile.rank);
}

function cloneUse(
  request: PowerAttackWithDamageResistanceRequest,
): PowerAttackWithDamageResistanceRequest {
  return {
    ...request,
    use: {
      ...request.use,
      rule: { ...request.use.rule },
      modifiers: [...request.use.modifiers],
      targetDefense: { ...request.use.targetDefense },
    },
    resistanceModifiers: [...request.resistanceModifiers],
    ...(request.moribundFortitudeModifiers === undefined
      ? {}
      : {
          moribundFortitudeModifiers: [...request.moribundFortitudeModifiers],
        }),
  };
}

function cloneQueue(
  uses: readonly PowerHomingMultiTargetDamageResistanceUse[],
): PowerHomingMultiTargetDamageResistanceUse[] {
  return uses.map((entry) => ({ use: cloneUse(entry.use) }));
}

function validateRequest(
  request: PowerHomingMultiTargetDamageResistanceRequest,
): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("homing multi-target damage request must be an object");
  }
  assertOwnProperties(
    request,
    ["uses", "attemptsRemaining", "nextTurnKey"],
    "homing multi-target damage request fields must be own properties",
  );
  if (!Array.isArray(request.uses) || request.uses.length === 0) {
    throw new Error("homing multi-target damage request requires pending uses");
  }
  if (
    !Number.isInteger(request.attemptsRemaining) ||
    request.attemptsRemaining <= 0
  ) {
    throw new Error(
      "homing multi-target damage attempts remaining must be a positive integer",
    );
  }
  assertNonEmpty(
    request.nextTurnKey,
    "homing multi-target damage next turn key must not be empty",
  );

  const targetIds = new Set<string>();
  const first = request.uses[0];
  for (const entry of request.uses) {
    validateQueueEntryShape(entry);
    if (entry.use.use.actorId !== first.use.use.actorId) {
      throw new Error(
        "homing multi-target damage actor ids must be consistent",
      );
    }
    if (entry.use.use.power.id !== first.use.use.power.id) {
      throw new Error(
        "homing multi-target damage power ids must be consistent",
      );
    }
    if (entry.use.use.rule.effectId !== first.use.use.rule.effectId) {
      throw new Error(
        "homing multi-target damage effect ids must be consistent",
      );
    }
    if (targetIds.has(entry.use.use.targetId)) {
      throw new Error("homing multi-target damage target ids must be unique");
    }
    targetIds.add(entry.use.use.targetId);
  }

  const configuredAttempts = countModifierApplications(
    first.use.use.power.modifiers,
    first.use.use.rule.effectId,
    HOMING_MODIFIER_ID,
  );
  if (configuredAttempts === 0) {
    throw new Error("homing multi-target damage requires teleguiado");
  }
  if (request.attemptsRemaining > configuredAttempts) {
    throw new Error(
      "homing multi-target damage attempts exceed configured applications",
    );
  }
}

export function validatePowerHomingMultiTargetDamageResistanceRequest(
  request: PowerHomingMultiTargetDamageResistanceRequest,
): void {
  validateRequest(request);
}

export function createPowerHomingMultiTargetDamageResistanceRequest(
  encounter: EncounterState,
  uses: readonly PowerHomingMultiTargetDamageResistanceUse[],
  attemptsRemaining: number,
): PowerHomingMultiTargetDamageResistanceRequest | undefined {
  if (!Array.isArray(uses)) {
    throw new Error("homing multi-target damage uses must be a list");
  }
  if (!Number.isInteger(attemptsRemaining) || attemptsRemaining < 0) {
    throw new Error(
      "homing multi-target damage attempts remaining must be a non-negative integer",
    );
  }
  if (uses.length === 0 || attemptsRemaining === 0) return undefined;

  const request: PowerHomingMultiTargetDamageResistanceRequest = {
    uses: cloneQueue(uses),
    attemptsRemaining,
    nextTurnKey: getNextTurnKey(encounter, uses[0].use.use.actorId),
  };
  validateRequest(request);
  return request;
}

export function executeHomingMultiTargetPowerAttackWithDamageResistance(
  encounter: EncounterState,
  session: SessionState,
  request: PowerHomingMultiTargetDamageResistanceRequest,
  targetId: string,
  rollD20?: D20Roller,
  rollMoribundFortitude?: D20Roller,
): PowerHomingMultiTargetDamageResistanceResult {
  validateRequest(request);
  assertNonEmpty(
    targetId,
    "homing multi-target damage target id must not be empty",
  );

  const target = request.uses.find(
    (entry) => entry.use.use.targetId === targetId,
  );
  if (target === undefined) {
    throw new Error("homing multi-target damage target is not pending");
  }
  if (target.use.use.rule.homingBreakReason !== undefined) {
    throw new Error("homing retry lock is no longer valid");
  }
  if (encounter.activeParticipantId !== target.use.use.actorId) {
    throw new Error(
      "homing multi-target damage actor must be the active participant",
    );
  }
  if (request.nextTurnKey !== getCurrentTurnKey(encounter)) {
    throw new Error("homing retry turn key does not match encounter turn");
  }

  const retryRequest: PowerAttackWithDamageResistanceRequest = {
    ...cloneUse(target.use),
    use: {
      ...target.use.use,
      rule: { ...target.use.use.rule, actionType: "free" },
    },
  };
  const result = executePowerAttackWithDamageResistance(
    encounter,
    session,
    retryRequest,
    rollD20,
    rollMoribundFortitude,
  );
  const attemptsRemaining = request.attemptsRemaining - 1;
  const pendingUses =
    result.attack.execution.resolution.outcome === "hit"
      ? request.uses.filter((entry) => entry.use.use.targetId !== targetId)
      : request.uses;
  const homing =
    attemptsRemaining === 0 || pendingUses.length === 0
      ? undefined
      : {
          uses: cloneQueue(pendingUses),
          attemptsRemaining,
          nextTurnKey: getNextTurnKey(result.encounter, target.use.use.actorId),
        };
  const { homing: _ignored, ...attack } = result;

  return {
    target,
    attack,
    encounter: result.encounter,
    session: result.session,
    ...(homing === undefined ? {} : { homing }),
  };
}
