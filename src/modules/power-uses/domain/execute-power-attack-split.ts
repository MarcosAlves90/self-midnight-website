import { canScoreEncounterCritical } from "../../encounter-state/domain/takedown";
import type { CheckModifier, D20Roller } from "../../check-resolution";
import type { EncounterEvent, EncounterState } from "../../encounter-state";
import { countModifierApplications, getPowerEffectProfile } from "../../powers";
import {
  executePowerAttack,
  type PowerAttackUseRequest,
} from "./execute-power-attack";
import { resolvePowerAttackTarget } from "./resolve-power-attack-target";
import type { AttackResolution, AttackTarget } from "../../combat-resolution";
import {
  createPowerHomingMultiTargetAttackRequest,
  type PowerHomingMultiTargetAttackRequest,
  type PowerHomingMultiTargetAttackUse,
} from "./execute-power-attack-homing-multi-target";

export const SPLIT_MODIFIER_ID = "dividido";

const MULTIATTACK_MODIFIER_ID = "multiataque";

export interface PowerSplitTarget {
  targetId: string;
  targetDefense: AttackTarget;
  attackModifiers?: readonly CheckModifier[];
  rank: number;
}

export interface PowerSplitAttackRequest extends Omit<
  PowerAttackUseRequest,
  "targetId" | "targetDefense"
> {
  targets: readonly PowerSplitTarget[];
}

export interface PowerSplitAttackResult {
  targetId: string;
  rank: number;
  resolution: AttackResolution;
  criticalHit: boolean;
}

export interface PowerSplitAttackUseResult {
  request: PowerSplitAttackRequest;
  attacks: readonly PowerSplitAttackResult[];
  encounter: EncounterState;
  action: EncounterEvent;
  homing?: PowerHomingMultiTargetAttackRequest;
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

function validateTarget(target: PowerSplitTarget): void {
  if (typeof target !== "object" || target === null) {
    throw new Error("split target must be an object");
  }
  assertOwnProperties(
    target,
    ["targetId", "targetDefense", "rank"],
    "split target fields must be own properties",
  );
  assertNonEmpty(target.targetId, "split target id must not be empty");
  if (!Number.isInteger(target.rank) || target.rank < 1) {
    throw new Error("split target rank must be a positive integer");
  }
  if (
    typeof target.targetDefense !== "object" ||
    target.targetDefense === null
  ) {
    throw new Error("split target defense must be an object");
  }
  assertOwnProperties(
    target.targetDefense,
    ["label", "value", "kind"],
    "split target defense fields must be own properties",
  );
  assertNonEmpty(
    target.targetDefense.label,
    "split target label must be a non-empty string",
  );
  if (!Number.isFinite(target.targetDefense.value)) {
    throw new Error("split target value must be finite");
  }
  if (target.attackModifiers !== undefined &&
    (!Array.isArray(target.attackModifiers) ||
      target.attackModifiers.some((modifier) => !modifier || typeof modifier.label !== "string" ||
        !modifier.label.trim() || !Number.isFinite(modifier.value))))
    throw new Error("split target attack modifiers are invalid");
  if (target.targetDefense.kind !== "defesa") {
    throw new Error("split target defense must be a defense");
  }
}

function validateRequest(request: PowerSplitAttackRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("split attack request must be an object");
  }
  assertOwnProperties(
    request,
    ["power", "actorId", "rule", "modifiers", "targets"],
    "split attack request fields must be own properties",
  );
  assertNonEmpty(request.actorId, "split attack actor id must not be empty");
  if (typeof request.power !== "object" || request.power === null) {
    throw new Error("split attack power must be an object");
  }
  if (!Array.isArray(request.power.modifiers)) {
    throw new Error("split attack power modifiers must be a list");
  }
  if (!Array.isArray(request.modifiers)) {
    throw new Error("split attack modifiers must be a list");
  }
  if (typeof request.rule !== "object" || request.rule === null) {
    throw new Error("split attack rule must be an object");
  }
  if (request.rule.actionType === "reaction") {
    throw new Error("split reaction is not supported");
  }
  const profile = getPowerEffectProfile(request.power, request.rule.effectId);
  const splitApplications = countModifierApplications(
    request.power.modifiers,
    request.rule.effectId,
    SPLIT_MODIFIER_ID,
  );
  if (splitApplications === 0) {
    throw new Error("split requires divided modifier");
  }
  if (splitApplications > profile.rank) {
    throw new Error("split modifier rank cannot exceed effect rank");
  }
  if (
    countModifierApplications(
      request.power.modifiers,
      request.rule.effectId,
      MULTIATTACK_MODIFIER_ID,
    ) > 0
  ) {
    throw new Error("split attack does not support multiattack");
  }
  if (!Array.isArray(request.targets) || request.targets.length < 2) {
    throw new Error("split attack requires at least two targets");
  }
  if (request.targets.length > splitApplications + 1) {
    throw new Error("split target count exceeds modifier capacity");
  }

  const targetIds = new Set<string>();
  let allocatedRanks = 0;
  for (const target of request.targets) {
    validateTarget(target);
    if (targetIds.has(target.targetId)) {
      throw new Error("split target ids must be unique");
    }
    targetIds.add(target.targetId);
    allocatedRanks += target.rank;
  }
  if (allocatedRanks !== profile.rank) {
    throw new Error("split target ranks must equal effect rank");
  }
}

function createTargetUse(
  request: PowerSplitAttackRequest,
  target: PowerSplitTarget,
): PowerAttackUseRequest {
  return {
    power: request.power,
    actorId: request.actorId,
    targetId: target.targetId,
    rule: request.rule,
    modifiers: [...request.modifiers, ...(target.attackModifiers ?? [])],
    targetDefense: target.targetDefense,
    ...(request.criticalThreatMinimum === undefined ? {} : { criticalThreatMinimum: request.criticalThreatMinimum }),
    ...(request.actionNature === undefined
      ? {}
      : { actionNature: request.actionNature }),
    ...(request.checkTrait === undefined
      ? {}
      : { checkTrait: request.checkTrait }),
  };
}

export function executePowerSplitAttack(
  encounter: EncounterState,
  request: PowerSplitAttackRequest,
  rollD20?: D20Roller,
): PowerSplitAttackUseResult {
  validateRequest(request);
  const [firstTarget, ...additionalTargets] = request.targets;
  const first = executePowerAttack(
    encounter,
    createTargetUse(request, firstTarget),
    rollD20,
  );
  const sharedAttackD20 = first.execution.resolution.check.request.d20;
  const homingApplications = countModifierApplications(
    request.power.modifiers,
    request.rule.effectId,
    "teleguiado",
  );
  const homingUses: PowerHomingMultiTargetAttackUse[] = [];
  if (first.homing !== undefined) {
    homingUses.push({ use: first.homing.use, effectRank: firstTarget.rank });
  }
  const attacks: PowerSplitAttackResult[] = [
    {
      targetId: firstTarget.targetId,
      rank: firstTarget.rank,
      resolution: first.execution.resolution,
      criticalHit: first.execution.criticalHit,
    },
  ];

  for (const target of additionalTargets) {
    const targetUse = createTargetUse(request, target);
    const resolution = resolvePowerAttackTarget(
      {
        attackerId: request.actorId,
        targetId: target.targetId,
        effectId: first.effectId,
        ...(request.checkTrait === undefined
          ? {}
          : { checkTrait: request.checkTrait }),
        modifiers: targetUse.modifiers,
        targetDefense: target.targetDefense,
        ...(targetUse.criticalThreatMinimum === undefined ? {} : { criticalThreatMinimum: targetUse.criticalThreatMinimum }),
        criticalAllowed: canScoreEncounterCritical(encounter, request.actorId, target.targetId),
        defenselessMode:
          request.rule.defenselessMode ??
          (target.targetDefense.defenseless === true ? "normal" : undefined),
      },
      () => sharedAttackD20,
    );
    attacks.push({
      targetId: target.targetId,
      rank: target.rank,
      ...resolution,
    });
    if (
      homingApplications > 0 &&
      request.rule.homingBreakReason === undefined &&
      resolution.resolution.outcome === "miss"
    ) {
      homingUses.push({ use: targetUse, effectRank: target.rank });
    }
  }

  const homing = createPowerHomingMultiTargetAttackRequest(
    first.execution.encounter,
    homingUses,
    homingApplications,
  );

  return {
    request,
    attacks,
    encounter: first.execution.encounter,
    action: first.execution.action,
    ...(homing === undefined ? {} : { homing }),
  };
}

export { executeHomingMultiTargetPowerAttack } from "./execute-power-attack-homing-multi-target";
export type {
  PowerHomingMultiTargetAttackRequest,
  PowerHomingMultiTargetAttackResult,
  PowerHomingMultiTargetAttackUse,
} from "./execute-power-attack-homing-multi-target";
