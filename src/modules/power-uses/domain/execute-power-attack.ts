import { assertIndividualOffensiveUseAvailable } from "@/modules/powers/domain/linked-offensive-profile";
import { arePositionsAdjacent } from "@/modules/encounter-state/domain/area-geometry";
import {
  executeAttack,
  type AttackExecutionResult,
} from "../../combat-actions";
import type {
  AttackRequest,
  AttackTarget,
  DefenselessAttackMode,
} from "../../combat-resolution";
import {
  isCheckTrait,
  type CheckTrait,
  type D20Roller,
} from "../../check-resolution";
import {
  validateEncounterActionNature,
  type EncounterActionNature,
  type EncounterActionType,
  type EncounterReactionTrigger,
  type EncounterState,
} from "../../encounter-state";
import {
  countModifierApplications,
  getPowerEffectProfile,
  type Power,
  type PowerEffectProfile,
} from "../../powers";
import type { CheckModifier } from "../../check-resolution";
import {
  assertSessionAttackAllowed,
  collectSessionAttackModifiers,
  type SessionAttackRange,
  type SessionState,
} from "../../session-state";
import { assertPowerReactionTriggerMatches } from "./validate-power-reaction-trigger";
import { assertPowerReactionActionMatches } from "./validate-power-reaction-action";
import type { HomingLockBreakReason } from "./homing-lock";

export type PowerHomingBreakReason = HomingLockBreakReason;

export interface PowerAttackRule {
  effectId: string;
  actionType: EncounterActionType;
  defenselessMode?: DefenselessAttackMode;
  reactionTrigger?: EncounterReactionTrigger;
  reactionTriggerId?: string;
  homingBreakReason?: PowerHomingBreakReason;
}

export interface PowerAttackUseRequest {
  power: Power;
  actorId: string;
  targetId: string;
  rule: PowerAttackRule;
  modifiers: readonly CheckModifier[];
  targetDefense: AttackTarget;
  actionNature?: EncounterActionNature;
  checkTrait?: CheckTrait;
  criticalThreatMinimum?: number;
  attackRollSource?: AttackRequest["attackRollSource"];
}

export interface PowerHomingAttackRequest {
  use: PowerAttackUseRequest;
  attemptsRemaining: number;
  nextTurnKey: string;
}

export interface PowerAttackUseResult {
  request: PowerAttackUseRequest;
  powerId: string;
  effectId: string;
  effect: PowerEffectProfile;
  execution: AttackExecutionResult;
  homing?: PowerHomingAttackRequest;
}

const HOMING_MODIFIER_ID = "teleguiado";

function getSessionAttackRange(
  range: PowerEffectProfile["range"],
): SessionAttackRange {
  if (range === "perto") return "close";
  if (range === "distancia") return "ranged";
  return "other";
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

export function validatePowerAttackUseRequest(
  request: PowerAttackUseRequest,
): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("power attack use request must be an object");
  }
  assertOwnProperties(
    request,
    ["power", "actorId", "targetId", "rule", "modifiers", "targetDefense"],
    "power attack use request fields must be own properties",
  );
  if (
    !Object.prototype.hasOwnProperty.call(request, "actionNature") &&
    "actionNature" in request
  ) {
    throw new Error("power attack use request fields must be own properties");
  }
  if (
    !Object.prototype.hasOwnProperty.call(request, "checkTrait") &&
    "checkTrait" in request
  ) {
    throw new Error("power attack use request fields must be own properties");
  }
  if (request.checkTrait !== undefined && !isCheckTrait(request.checkTrait)) {
    throw new Error("power attack check trait is invalid");
  }
  validateEncounterActionNature(
    request.actionNature,
    "power attack action nature is invalid",
  );
  assertNonEmpty(request.actorId, "power attack actor id must not be empty");
  assertNonEmpty(request.targetId, "power attack target id must not be empty");
  if (typeof request.rule !== "object" || request.rule === null) {
    throw new Error("power attack rule must be an object");
  }
  assertOwnProperties(
    request.rule,
    ["effectId", "actionType"],
    "power attack rule fields must be own properties",
  );
  if (
    !Object.prototype.hasOwnProperty.call(request.rule, "defenselessMode") &&
    "defenselessMode" in request.rule
  ) {
    throw new Error("power attack rule fields must be own properties");
  }
  if (
    !Object.prototype.hasOwnProperty.call(request.rule, "reactionTrigger") &&
    "reactionTrigger" in request.rule
  ) {
    throw new Error("power attack rule fields must be own properties");
  }
  if (
    !Object.prototype.hasOwnProperty.call(request.rule, "reactionTriggerId") &&
    "reactionTriggerId" in request.rule
  ) {
    throw new Error("power attack rule fields must be own properties");
  }
  if (
    !Object.prototype.hasOwnProperty.call(request.rule, "homingBreakReason") &&
    "homingBreakReason" in request.rule
  ) {
    throw new Error("power attack rule fields must be own properties");
  }
  assertNonEmpty(request.rule.effectId, "power effect id must not be empty");
  if (request.rule.reactionTriggerId !== undefined) {
    assertNonEmpty(
      request.rule.reactionTriggerId,
      "power attack reaction trigger id must not be empty",
    );
  }
  if (
    request.rule.defenselessMode !== undefined &&
    request.rule.defenselessMode !== "routine" &&
    request.rule.defenselessMode !== "normal"
  ) {
    throw new Error("power attack defenseless mode is invalid");
  }
  if (
    request.rule.homingBreakReason !== undefined &&
    request.rule.homingBreakReason !== "concealment" &&
    request.rule.homingBreakReason !== "countered" &&
    request.rule.homingBreakReason !== "different-target"
  ) {
    throw new Error("power attack Homing break reason is invalid");
  }
}

function getHomingApplications(request: PowerAttackUseRequest): number {
  return countModifierApplications(
    request.power.modifiers,
    request.rule.effectId,
    HOMING_MODIFIER_ID,
  );
}

function validateHomingRange(
  request: PowerAttackUseRequest,
  effect: PowerEffectProfile,
): number {
  const applications = getHomingApplications(request);
  if (applications > 0 && effect.range !== "distancia") {
    throw new Error("homing requires distance range");
  }
  return applications;
}

export function getCurrentTurnKey(encounter: EncounterState): string {
  if (encounter.activeParticipantId === null) {
    throw new Error("homing requires an active encounter turn");
  }
  return `${encounter.round}:${encounter.activeParticipantId}`;
}

export function getNextTurnKey(
  encounter: EncounterState,
  participantId: string,
): string {
  const activeParticipantId = encounter.activeParticipantId;
  if (activeParticipantId === null) {
    throw new Error("homing requires an active encounter turn");
  }
  const participantIndex = encounter.initiativeOrder.indexOf(participantId);
  const activeIndex = encounter.initiativeOrder.indexOf(activeParticipantId);
  if (participantIndex < 0 || activeIndex < 0) {
    throw new Error("homing participant must be in encounter initiative");
  }
  const round =
    participantIndex > activeIndex ? encounter.round : encounter.round + 1;
  return `${round}:${participantId}`;
}

function createHomingRetry(
  request: PowerAttackUseRequest,
  execution: AttackExecutionResult,
  attemptsRemaining: number,
): PowerHomingAttackRequest | undefined {
  if (
    attemptsRemaining === 0 ||
    execution.resolution.outcome !== "miss" ||
    request.rule.homingBreakReason !== undefined
  ) {
    return undefined;
  }
  const { attackRollSource: _oneCheckOnly, ...retry } = request;
  return {
    use: retry,
    attemptsRemaining,
    nextTurnKey: getNextTurnKey(execution.encounter, request.actorId),
  };
}

function validateHomingRequest(request: PowerHomingAttackRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("homing attack request must be an object");
  }
  assertOwnProperties(
    request,
    ["use", "attemptsRemaining", "nextTurnKey"],
    "homing attack request fields must be own properties",
  );
  if (typeof request.use !== "object" || request.use === null) {
    throw new Error("homing attack use must be an object");
  }
  if (
    !Number.isInteger(request.attemptsRemaining) ||
    request.attemptsRemaining <= 0
  ) {
    throw new Error("homing attempts remaining must be a positive integer");
  }
  assertNonEmpty(request.nextTurnKey, "homing next turn key must not be empty");
}

/** Validate the same attack contract before any dice or pre-attack reaction. */
export function assertPowerAttackPreflight(
  request: PowerAttackUseRequest,
  session?: SessionState,
) {
  validatePowerAttackUseRequest(request);
  assertIndividualOffensiveUseAvailable(request.power);
  const effect = getPowerEffectProfile(request.power, request.rule.effectId);
  assertPowerReactionActionMatches(effect, request.rule.actionType);
  const homingApplications = validateHomingRange(request, effect);
  if (request.rule.actionType === "reaction") {
    assertPowerReactionTriggerMatches(effect, request.rule.reactionTrigger);
  }
  if (session !== undefined) {
    assertSessionAttackAllowed(
      session,
      request.actorId,
      getSessionAttackRange(effect.range),
      request.actionNature,
    );
  }

  return { effect, homingApplications };
}

export function executePowerAttack(
  encounter: EncounterState,
  request: PowerAttackUseRequest,
  rollD20?: D20Roller,
  session?: SessionState,
): PowerAttackUseResult {
  const { effect, homingApplications } = assertPowerAttackPreflight(request, session);

  const sessionModifiers =
    session === undefined
      ? []
      : collectSessionAttackModifiers(session, {
          attackerId: request.actorId,
          targetId: request.targetId,
          range: getSessionAttackRange(effect.range),
          adjacent: arePositionsAdjacent(
            encounter.participants[request.actorId]?.position,
            encounter.participants[request.targetId]?.position,
          ),
          ...(request.checkTrait === undefined
            ? {}
            : { checkTrait: request.checkTrait }),
        });

  const attack: AttackRequest = {
    attackerId: request.actorId,
    targetId: request.targetId,
    effectId: request.rule.effectId,
    ...(request.checkTrait === undefined
      ? {}
      : { checkTrait: request.checkTrait }),
    modifiers: [...request.modifiers, ...sessionModifiers],
    ...(request.criticalThreatMinimum === undefined
      ? {}
      : { criticalThreatMinimum: request.criticalThreatMinimum }),
    ...(request.attackRollSource ? { attackRollSource: request.attackRollSource } : {}),
    targetDefense: request.targetDefense,
  };
  const execution = executeAttack(
    encounter,
    {
      attack,
      actionType: request.rule.actionType,
      ...(request.actionNature === undefined
        ? {}
        : { actionNature: request.actionNature }),
      ...(request.rule.defenselessMode === undefined
        ? {}
        : { defenselessMode: request.rule.defenselessMode }),
      ...(request.rule.reactionTrigger === undefined
        ? {}
        : { reactionTrigger: request.rule.reactionTrigger }),
      ...(request.rule.reactionTriggerId === undefined
        ? {}
        : { reactionTriggerId: request.rule.reactionTriggerId }),
    },
    rollD20,
    session,
  );

  const homing = createHomingRetry(request, execution, homingApplications);
  return {
    request,
    powerId: request.power.id,
    effectId: request.rule.effectId,
    effect,
    execution,
    ...(homing === undefined ? {} : { homing }),
  };
}

export function executeHomingPowerAttack(
  encounter: EncounterState,
  request: PowerHomingAttackRequest,
  rollD20?: D20Roller,
  session?: SessionState,
): PowerAttackUseResult {
  validateHomingRequest(request);
  validatePowerAttackUseRequest(request.use);
  if (request.use.rule.homingBreakReason !== undefined) {
    throw new Error("homing retry lock is no longer valid");
  }
  if (encounter.activeParticipantId !== request.use.actorId) {
    throw new Error("homing retry actor must be the active participant");
  }
  if (request.nextTurnKey !== getCurrentTurnKey(encounter)) {
    throw new Error("homing retry turn key does not match encounter turn");
  }

  const configuredAttempts = getHomingApplications(request.use);
  if (configuredAttempts === 0) {
    throw new Error("homing retry requires teleguiado modifier");
  }
  if (request.attemptsRemaining > configuredAttempts) {
    throw new Error("homing attempts remaining exceed configured applications");
  }

  const retryUse: PowerAttackUseRequest = {
    ...request.use,
    rule: { ...request.use.rule, actionType: "free" },
  };
  const result = executePowerAttack(encounter, retryUse, rollD20, session);
  const attemptsRemaining = request.attemptsRemaining - 1;
  if (
    attemptsRemaining === 0 ||
    result.execution.resolution.outcome !== "miss"
  ) {
    const { homing: _ignored, ...withoutHoming } = result;
    return withoutHoming;
  }

  return {
    ...result,
    homing: {
      use: retryUse,
      attemptsRemaining,
      nextTurnKey: getNextTurnKey(result.execution.encounter, retryUse.actorId),
    },
  };
}
