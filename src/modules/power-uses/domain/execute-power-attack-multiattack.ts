import { canScoreEncounterCritical } from "../../encounter-state/domain/takedown";
import type { CheckModifier, D20Roller } from "../../check-resolution";
import type { AttackResolution, AttackTarget } from "../../combat-resolution";
import {
  executePowerAttack,
  type PowerAttackUseRequest,
} from "./execute-power-attack";
import { countModifierApplications, type Power } from "../../powers";
import type { EncounterEvent, EncounterState } from "../../encounter-state";
import { resolvePowerAttackTarget } from "./resolve-power-attack-target";
import {
  createPowerHomingMultiTargetAttackRequest,
  type PowerHomingMultiTargetAttackRequest,
  type PowerHomingMultiTargetAttackUse,
} from "./execute-power-attack-homing-multi-target";

export interface PowerMultiattackTarget {
  targetId: string;
  targetDefense: AttackTarget;
  modifiers?: readonly CheckModifier[];
}

export interface PowerMultiattackUseRequest extends Omit<
  PowerAttackUseRequest,
  "targetId" | "targetDefense"
> {
  targets: readonly PowerMultiattackTarget[];
}

export interface PowerMultiattackAttackResult {
  targetId: string;
  resolution: AttackResolution;
  criticalHit: boolean;
}

export interface PowerMultiattackUseResult {
  request: PowerMultiattackUseRequest;
  attacks: readonly PowerMultiattackAttackResult[];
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

function validateTargetModifiers(
  modifiers: readonly CheckModifier[] | undefined,
): void {
  if (modifiers === undefined) return;
  if (!Array.isArray(modifiers)) {
    throw new Error("multiattack target modifiers must be a list");
  }
  for (const modifier of modifiers) {
    if (typeof modifier !== "object" || modifier === null) {
      throw new Error("multiattack target modifier must be an object");
    }
    assertOwnProperties(
      modifier,
      ["label", "value"],
      "multiattack target modifier fields must be own properties",
    );
    assertNonEmpty(
      modifier.label,
      "multiattack target modifier label must not be empty",
    );
    if (!Number.isFinite(modifier.value)) {
      throw new Error("multiattack target modifier value must be finite");
    }
  }
}

function validateTarget(target: PowerMultiattackTarget): void {
  if (typeof target !== "object" || target === null) {
    throw new Error("multiattack target must be an object");
  }
  assertOwnProperties(
    target,
    ["targetId", "targetDefense"],
    "multiattack target fields must be own properties",
  );
  if (
    !Object.prototype.hasOwnProperty.call(target, "modifiers") &&
    "modifiers" in target
  ) {
    throw new Error("multiattack target fields must be own properties");
  }
  assertNonEmpty(target.targetId, "multiattack target id must not be empty");
  validateTargetModifiers(target.modifiers);
  if (
    typeof target.targetDefense !== "object" ||
    target.targetDefense === null
  ) {
    throw new Error("multiattack target defense must be an object");
  }
  assertOwnProperties(
    target.targetDefense,
    ["label", "value", "kind"],
    "target fields must be own properties",
  );
  assertNonEmpty(
    target.targetDefense.label,
    "target label must be a non-empty string",
  );
  if (!Number.isFinite(target.targetDefense.value)) {
    throw new Error("target value must be finite");
  }
  if (target.targetDefense.kind !== "defesa") {
    throw new Error("attack target must be a defense");
  }
  if (
    !Object.prototype.hasOwnProperty.call(
      target.targetDefense,
      "defenseless",
    ) &&
    "defenseless" in target.targetDefense
  ) {
    throw new Error("target fields must be own properties");
  }
  if (
    target.targetDefense.defenseless !== undefined &&
    typeof target.targetDefense.defenseless !== "boolean"
  ) {
    throw new Error("target defenseless flag must be boolean");
  }
}

function validateRequest(request: PowerMultiattackUseRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("multiattack request must be an object");
  }
  assertOwnProperties(
    request,
    ["power", "actorId", "rule", "modifiers", "targets"],
    "multiattack request fields must be own properties",
  );
  assertNonEmpty(request.actorId, "multiattack actor id must not be empty");
  if (typeof request.power !== "object" || request.power === null) {
    throw new Error("multiattack power must be an object");
  }
  if (!Array.isArray(request.power.modifiers)) {
    throw new Error("multiattack power modifiers must be a list");
  }
  if (!Array.isArray(request.modifiers)) {
    throw new Error("multiattack modifiers must be a list");
  }
  if (typeof request.rule !== "object" || request.rule === null) {
    throw new Error("multiattack rule must be an object");
  }
  if (request.rule.actionType !== "standard") {
    throw new Error("multiattack multiple targets requires standard action");
  }
  if (
    request.rule.reactionTrigger !== undefined ||
    request.rule.reactionTriggerId !== undefined
  ) {
    throw new Error("multiattack multiple targets does not support reaction");
  }
  if (
    countModifierApplications(
      request.power.modifiers,
      request.rule.effectId,
      "multiataque",
    ) === 0
  ) {
    throw new Error("multiattack requires multiataque modifier");
  }
  if (!Array.isArray(request.targets) || request.targets.length < 2) {
    throw new Error("multiattack requires at least two targets");
  }
  const targetIds = new Set<string>();
  for (const target of request.targets) {
    validateTarget(target);
    if (targetIds.has(target.targetId)) {
      throw new Error("multiattack target ids must be unique");
    }
    targetIds.add(target.targetId);
  }
}

function createTargetUse(
  request: PowerMultiattackUseRequest,
  target: PowerMultiattackTarget,
): PowerAttackUseRequest {
  return {
    power: request.power,
    actorId: request.actorId,
    targetId: target.targetId,
    rule: request.rule,
    modifiers: [
      ...request.modifiers,
      ...(target.modifiers ?? []),
      { label: "Multiattack", value: -request.targets.length },
    ],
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

function resolveAdditionalTarget(
  encounter: EncounterState,
  use: PowerAttackUseRequest,
  rollD20: D20Roller | undefined,
): PowerMultiattackAttackResult {
  const resolution = resolvePowerAttackTarget(
    {
      attackerId: use.actorId,
      targetId: use.targetId,
      effectId: use.rule.effectId,
      modifiers: use.modifiers,
      targetDefense: use.targetDefense,
      ...(use.criticalThreatMinimum === undefined ? {} : { criticalThreatMinimum: use.criticalThreatMinimum }),
      criticalAllowed: canScoreEncounterCritical(encounter, use.actorId, use.targetId),
      ...(use.checkTrait === undefined ? {} : { checkTrait: use.checkTrait }),
      defenselessMode:
        use.rule.defenselessMode ??
        (use.targetDefense.defenseless === true ? "normal" : undefined),
    },
    rollD20,
  );
  return {
    targetId: use.targetId,
    ...resolution,
  };
}

export function executePowerMultiattack(
  encounter: EncounterState,
  request: PowerMultiattackUseRequest,
  rollD20?: D20Roller,
): PowerMultiattackUseResult {
  validateRequest(request);
  const [firstTarget, ...additionalTargets] = request.targets;
  const firstUse = createTargetUse(request, firstTarget);
  const first = executePowerAttack(encounter, firstUse, rollD20);
  const homingApplications = countModifierApplications(
    request.power.modifiers,
    request.rule.effectId,
    "teleguiado",
  );
  const homingUses: PowerHomingMultiTargetAttackUse[] = [];
  if (first.homing !== undefined) {
    homingUses.push({ use: first.homing.use, effectRank: first.effect.rank });
  }
  const attacks: PowerMultiattackAttackResult[] = [
    {
      targetId: first.request.targetId,
      resolution: first.execution.resolution,
      criticalHit: first.execution.criticalHit,
    },
  ];
  for (const target of additionalTargets) {
    const targetUse = createTargetUse(request, target);
    const attack = resolveAdditionalTarget(encounter, targetUse, rollD20);
    attacks.push(attack);
    if (
      homingApplications > 0 &&
      request.rule.homingBreakReason === undefined &&
      attack.resolution.outcome === "miss"
    ) {
      homingUses.push({ use: targetUse, effectRank: first.effect.rank });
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
