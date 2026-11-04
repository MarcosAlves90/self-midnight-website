import type { D20Roller } from "../../check-resolution";
import type { EncounterState } from "../../encounter-state";
import { countModifierApplications } from "../../powers";
import type { SessionState } from "../../session-state";
import {
  executePowerAttackWithWeaken,
  executePowerAttackWithWeakenOutcome,
  validatePowerAttackWithWeakenRequest,
  type PowerAttackWithWeakenAutomaticFailureResult,
  type PowerAttackWithWeakenOutcomeResult,
  type PowerAttackWithWeakenRequest,
  type PowerAttackWithWeakenResult,
} from "./execute-power-attack-weaken";
import {
  getCurrentTurnKey,
  getNextTurnKey,
  validatePowerAttackUseRequest,
  type PowerAttackUseResult,
} from "./execute-power-attack";
import { validateWeakenedTraitRecoveryPolicyField } from "./weaken-resolution";

const HOMING_MODIFIER_ID = "teleguiado";

export interface PowerHomingMultiTargetWeakenUse {
  use: PowerAttackWithWeakenRequest;
  effectRank: number;
}

export interface PowerHomingMultiTargetWeakenRequest {
  uses: readonly PowerHomingMultiTargetWeakenUse[];
  attemptsRemaining: number;
  nextTurnKey: string;
}

export interface PowerHomingMultiTargetWeakenResult {
  target: PowerHomingMultiTargetWeakenUse;
  attack: PowerAttackWithWeakenResult;
  encounter: EncounterState;
  session: SessionState;
  homing?: PowerHomingMultiTargetWeakenRequest;
}

export interface PowerHomingMultiTargetWeakenAutomaticFailureResult extends Omit<
  PowerAttackWithWeakenAutomaticFailureResult,
  "homing"
> {
  target: PowerHomingMultiTargetWeakenUse;
  homing?: PowerHomingMultiTargetWeakenRequest;
}

export type PowerHomingMultiTargetWeakenOutcomeResult =
  | { kind: "resolved"; use: PowerHomingMultiTargetWeakenResult }
  | PowerHomingMultiTargetWeakenAutomaticFailureResult;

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

function validateQueueEntryShape(entry: PowerHomingMultiTargetWeakenUse): void {
  if (typeof entry !== "object" || entry === null) {
    throw new Error("homing multi-target weaken entry must be an object");
  }
  assertOwnProperties(
    entry,
    ["use", "effectRank"],
    "homing multi-target weaken entry fields must be own properties",
  );
  const request = entry.use;
  if (typeof request !== "object" || request === null) {
    throw new Error("homing multi-target weaken use must be an object");
  }
  assertOwnProperties(
    request,
    ["use", "traitId", "resistanceModifiers"],
    "homing multi-target weaken use fields must be own properties",
  );
  validatePowerAttackUseRequest(request.use);
  if (request.use.rule.actionType !== "standard") {
    throw new Error(
      "homing multi-target weaken use must preserve standard action",
    );
  }
  if (!Number.isInteger(entry.effectRank) || entry.effectRank < 1) {
    throw new Error(
      "homing multi-target weaken effect rank must be a positive integer",
    );
  }
  if (entry.effectRank > request.use.power.rank) {
    throw new Error(
      "homing multi-target weaken effect rank cannot exceed power rank",
    );
  }
  assertNonEmpty(
    request.traitId,
    "homing multi-target weaken trait id must not be empty",
  );
  if (!Array.isArray(request.resistanceModifiers)) {
    throw new Error(
      "homing multi-target weaken resistance modifiers must be a list",
    );
  }
  if (
    !Object.prototype.hasOwnProperty.call(request, "targetIsInsubstantial") &&
    "targetIsInsubstantial" in request
  ) {
    throw new Error(
      "homing multi-target weaken use fields must be own properties",
    );
  }
  if (
    !Object.prototype.hasOwnProperty.call(request, "targetCharacter") &&
    "targetCharacter" in request
  ) {
    throw new Error(
      "homing multi-target weaken use fields must be own properties",
    );
  }
  if (
    request.targetCharacter !== undefined &&
    (typeof request.targetCharacter !== "object" ||
      request.targetCharacter === null)
  ) {
    throw new Error(
      "homing multi-target weaken target character must be an object",
    );
  }
  if (
    request.targetIsInsubstantial !== undefined &&
    typeof request.targetIsInsubstantial !== "boolean"
  ) {
    throw new Error(
      "homing multi-target weaken target insubstantial flag must be boolean",
    );
  }
  validateWeakenedTraitRecoveryPolicyField(request);
}

function getConfiguredAttempts(
  request: PowerHomingMultiTargetWeakenRequest,
): number {
  const first = request.uses[0];
  if (first === undefined) return 0;
  return countModifierApplications(
    first.use.use.power.modifiers,
    first.use.use.rule.effectId,
    HOMING_MODIFIER_ID,
  );
}

function validateRequest(
  request: PowerHomingMultiTargetWeakenRequest,
  session?: SessionState,
): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("homing multi-target weaken request must be an object");
  }
  assertOwnProperties(
    request,
    ["uses", "attemptsRemaining", "nextTurnKey"],
    "homing multi-target weaken request fields must be own properties",
  );
  if (!Array.isArray(request.uses) || request.uses.length === 0) {
    throw new Error("homing multi-target weaken request requires pending uses");
  }
  if (
    !Number.isInteger(request.attemptsRemaining) ||
    request.attemptsRemaining <= 0
  ) {
    throw new Error(
      "homing multi-target weaken attempts remaining must be a positive integer",
    );
  }
  assertNonEmpty(
    request.nextTurnKey,
    "homing multi-target weaken next turn key must not be empty",
  );

  const targetIds = new Set<string>();
  const first = request.uses[0];
  for (const entry of request.uses) {
    validateQueueEntryShape(entry);
    if (session !== undefined) {
      validatePowerAttackWithWeakenRequest(session, entry.use);
    }
    if (entry.use.use.actorId !== first.use.use.actorId) {
      throw new Error(
        "homing multi-target weaken actor ids must be consistent",
      );
    }
    if (entry.use.use.power.id !== first.use.use.power.id) {
      throw new Error(
        "homing multi-target weaken power ids must be consistent",
      );
    }
    if (entry.use.use.rule.effectId !== first.use.use.rule.effectId) {
      throw new Error(
        "homing multi-target weaken effect ids must be consistent",
      );
    }
    if (targetIds.has(entry.use.use.targetId)) {
      throw new Error("homing multi-target weaken target ids must be unique");
    }
    targetIds.add(entry.use.use.targetId);
  }

  const configuredAttempts = getConfiguredAttempts(request);
  if (configuredAttempts === 0) {
    throw new Error("homing multi-target weaken requires teleguiado");
  }
  if (request.attemptsRemaining > configuredAttempts) {
    throw new Error(
      "homing multi-target weaken attempts exceed configured applications",
    );
  }
}

export function validatePowerHomingMultiTargetWeakenRequest(
  request: PowerHomingMultiTargetWeakenRequest,
): void {
  validateRequest(request);
}

function cloneUse(
  request: PowerAttackWithWeakenRequest,
): PowerAttackWithWeakenRequest {
  return {
    ...request,
    use: {
      ...request.use,
      rule: { ...request.use.rule },
      modifiers: [...request.use.modifiers],
      targetDefense: { ...request.use.targetDefense },
    },
    resistanceModifiers: [...request.resistanceModifiers],
  };
}

function cloneQueue(
  uses: readonly PowerHomingMultiTargetWeakenUse[],
): PowerHomingMultiTargetWeakenUse[] {
  return uses.map((entry) => ({
    use: cloneUse(entry.use),
    effectRank: entry.effectRank,
  }));
}

export function createPowerHomingMultiTargetWeakenRequest(
  encounter: EncounterState,
  uses: readonly PowerHomingMultiTargetWeakenUse[],
  attemptsRemaining: number,
): PowerHomingMultiTargetWeakenRequest | undefined {
  if (!Array.isArray(uses)) {
    throw new Error("homing multi-target weaken uses must be a list");
  }
  if (!Number.isInteger(attemptsRemaining) || attemptsRemaining < 0) {
    throw new Error(
      "homing multi-target weaken attempts remaining must be a non-negative integer",
    );
  }
  if (uses.length === 0 || attemptsRemaining === 0) return undefined;

  const request: PowerHomingMultiTargetWeakenRequest = {
    uses: cloneQueue(uses),
    attemptsRemaining,
    nextTurnKey: getNextTurnKey(encounter, uses[0].use.use.actorId),
  };
  validateRequest(request);
  return request;
}

function prepareHomingMultiTargetWeakenRetry(
  encounter: EncounterState,
  session: SessionState,
  request: PowerHomingMultiTargetWeakenRequest,
  targetId: string,
): {
  target: PowerHomingMultiTargetWeakenUse;
  retryRequest: PowerAttackWithWeakenRequest;
} {
  validateRequest(request, session);
  assertNonEmpty(
    targetId,
    "homing multi-target weaken target id must not be empty",
  );

  const target = request.uses.find(
    (entry) => entry.use.use.targetId === targetId,
  );
  if (target === undefined) {
    throw new Error("homing multi-target weaken target is not pending");
  }
  if (target.use.use.rule.homingBreakReason !== undefined) {
    throw new Error("homing retry lock is no longer valid");
  }
  if (encounter.activeParticipantId !== target.use.use.actorId) {
    throw new Error(
      "homing multi-target weaken actor must be the active participant",
    );
  }
  if (request.nextTurnKey !== getCurrentTurnKey(encounter)) {
    throw new Error("homing retry turn key does not match encounter turn");
  }

  return {
    target,
    retryRequest: {
      ...cloneUse(target.use),
      effectRank: target.effectRank,
      use: {
        ...target.use.use,
        rule: { ...target.use.use.rule, actionType: "free" },
      },
    },
  };
}

function createNextHomingMultiTargetWeakenRequest(
  encounter: EncounterState,
  request: PowerHomingMultiTargetWeakenRequest,
  target: PowerHomingMultiTargetWeakenUse,
  attack: PowerAttackUseResult,
): PowerHomingMultiTargetWeakenRequest | undefined {
  const attemptsRemaining = request.attemptsRemaining - 1;
  const pendingUses =
    attack.execution.resolution.outcome === "hit"
      ? request.uses.filter(
          (entry) => entry.use.use.targetId !== target.use.use.targetId,
        )
      : request.uses;

  return createPowerHomingMultiTargetWeakenRequest(
    encounter,
    pendingUses,
    attemptsRemaining,
  );
}

export function executeHomingMultiTargetPowerAttackWithWeaken(
  encounter: EncounterState,
  session: SessionState,
  request: PowerHomingMultiTargetWeakenRequest,
  targetId: string,
  rollD20?: D20Roller,
): PowerHomingMultiTargetWeakenResult {
  const { target, retryRequest } = prepareHomingMultiTargetWeakenRetry(
    encounter,
    session,
    request,
    targetId,
  );
  const result = executePowerAttackWithWeaken(
    encounter,
    session,
    retryRequest,
    rollD20,
  );
  const homing = createNextHomingMultiTargetWeakenRequest(
    result.attack.execution.encounter,
    request,
    target,
    result.attack,
  );
  const { homing: _ignored, ...attack } = result;

  return {
    target,
    attack,
    encounter: result.attack.execution.encounter,
    session: result.session,
    ...(homing === undefined ? {} : { homing }),
  };
}

export function executeHomingMultiTargetPowerAttackWithWeakenOutcome(
  encounter: EncounterState,
  session: SessionState,
  request: PowerHomingMultiTargetWeakenRequest,
  targetId: string,
  rollD20?: D20Roller,
): PowerHomingMultiTargetWeakenOutcomeResult {
  const { target, retryRequest } = prepareHomingMultiTargetWeakenRetry(
    encounter,
    session,
    request,
    targetId,
  );
  const result: PowerAttackWithWeakenOutcomeResult =
    executePowerAttackWithWeakenOutcome(
      encounter,
      session,
      retryRequest,
      rollD20,
    );
  const attack = result.kind === "resolved" ? result.use.attack : result.attack;
  const homing = createNextHomingMultiTargetWeakenRequest(
    attack.execution.encounter,
    request,
    target,
    attack,
  );

  if (result.kind === "automatic-failure") {
    const { homing: _ignored, ...automaticFailure } = result;
    return {
      ...automaticFailure,
      target,
      ...(homing === undefined ? {} : { homing }),
    };
  }

  const { homing: _ignored, ...resolvedAttack } = result.use;
  return {
    kind: "resolved",
    use: {
      target,
      attack: resolvedAttack,
      encounter: resolvedAttack.attack.execution.encounter,
      session: resolvedAttack.session,
      ...(homing === undefined ? {} : { homing }),
    },
  };
}
