import type { CheckModifier, D20Roller } from "../../check-resolution";
import {
  resolveSavingThrow,
  type SavingThrowResolution,
} from "../../combat-resolution";
import type { EncounterState } from "../../encounter-state";
import type { Power } from "../../powers";
import {
  applySessionEvent,
  consumeTemporaryModifiersForCheck,
  type SessionEvent,
  type SessionState,
  type WeakenedTrait,
} from "../../session-state";
import {
  executePowerAttack,
  type PowerAttackUseRequest,
  type PowerAttackUseResult,
} from "./execute-power-attack";
import {
  assertPowerTargetCanBeUsedOnObject,
  hasPowerModifier,
} from "./power-object-target";
import {
  getWeakenDifficulty,
  getWeakenEffectiveRank,
  getWeakenedTraitId,
  getWeakenLoss,
  getWeakenResistance,
  CONCENTRATION_WEAKEN_MODIFIER_ID,
  INCURABLE_MODIFIER_ID,
  WEAKEN_EFFECT_ID,
} from "./weaken-resolution";

export interface PowerAttackWithWeakenRequest {
  use: PowerAttackUseRequest;
  traitId: string;
  resistanceModifiers: readonly CheckModifier[];
  targetIsInsubstantial?: boolean;
}

export interface ProgressivePowerWeakenRequest {
  power: Power;
  actorId: string;
  targetId: string;
  effectId: string;
  traitId: string;
  resistanceModifiers: readonly CheckModifier[];
  targetIsInsubstantial?: boolean;
}

export type ProgressivePowerWeakenStatus = "ended" | "progressed" | "capped";

export interface ProgressivePowerWeakenResult {
  request: ProgressivePowerWeakenRequest;
  resistance: SavingThrowResolution;
  weakenedTrait: WeakenedTrait;
  lostPoints: number;
  status: ProgressivePowerWeakenStatus;
  session: SessionState;
  events: readonly SessionEvent[];
}

export type PowerAttackWithWeakenStatus =
  | "miss"
  | "resisted"
  | "weakened"
  | "capped";

export interface PowerAttackWithWeakenResult {
  request: PowerAttackWithWeakenRequest;
  attack: PowerAttackUseResult;
  resistance: SavingThrowResolution | null;
  weakenedTrait: WeakenedTrait | null;
  lostPoints: number;
  status: PowerAttackWithWeakenStatus;
  session: SessionState;
  events: readonly SessionEvent[];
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

function validateRequest(request: PowerAttackWithWeakenRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("power attack weaken request must be an object");
  }
  assertOwnProperties(
    request,
    ["use", "traitId", "resistanceModifiers"],
    "power attack weaken request fields must be own properties",
  );
  assertNonEmpty(request.traitId, "weakened trait id must not be empty");
  if (!Array.isArray(request.resistanceModifiers)) {
    throw new Error("weaken resistance modifiers must be a list");
  }
  if (
    !Object.prototype.hasOwnProperty.call(request, "targetIsInsubstantial") &&
    "targetIsInsubstantial" in request
  ) {
    throw new Error(
      "power attack weaken request fields must be own properties",
    );
  }
  if (
    request.targetIsInsubstantial !== undefined &&
    typeof request.targetIsInsubstantial !== "boolean"
  ) {
    throw new Error("weaken target insubstantial flag must be boolean");
  }
}

function validateProgressiveRequest(
  request: ProgressivePowerWeakenRequest,
): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("progressive weaken request must be an object");
  }
  assertOwnProperties(
    request,
    [
      "power",
      "actorId",
      "targetId",
      "effectId",
      "traitId",
      "resistanceModifiers",
    ],
    "progressive weaken request fields must be own properties",
  );
  assertNonEmpty(
    request.actorId,
    "progressive weaken actor id must not be empty",
  );
  assertNonEmpty(
    request.targetId,
    "progressive weaken target id must not be empty",
  );
  assertNonEmpty(
    request.effectId,
    "progressive weaken effect id must not be empty",
  );
  assertNonEmpty(
    request.traitId,
    "progressive weaken trait id must not be empty",
  );
  if (!Array.isArray(request.resistanceModifiers)) {
    throw new Error("progressive weaken resistance modifiers must be a list");
  }
  if (
    !Object.prototype.hasOwnProperty.call(request, "targetIsInsubstantial") &&
    "targetIsInsubstantial" in request
  ) {
    throw new Error("progressive weaken request fields must be own properties");
  }
  if (
    request.targetIsInsubstantial !== undefined &&
    typeof request.targetIsInsubstantial !== "boolean"
  ) {
    throw new Error("weaken target insubstantial flag must be boolean");
  }
}

export function executePowerAttackWithWeaken(
  encounter: EncounterState,
  session: SessionState,
  request: PowerAttackWithWeakenRequest,
  rollD20?: D20Roller,
): PowerAttackWithWeakenResult {
  validateRequest(request);
  if (request.use.rule.effectId !== WEAKEN_EFFECT_ID) {
    throw new Error("power effect is not weaken");
  }
  const resistanceSave = getWeakenResistance(
    request.use.power,
    request.use.rule.effectId,
  );
  getWeakenEffectiveRank(
    request.use.power,
    WEAKEN_EFFECT_ID,
    request.use.power.rank,
    request.targetIsInsubstantial,
  );
  assertPowerTargetCanBeUsedOnObject(
    session,
    request.use.power,
    request.use.rule.effectId,
    request.use.targetId,
    "power weaken requires afeta-objetos for object target",
    "power weaken affects only objects",
  );
  const attack = executePowerAttack(encounter, request.use, rollD20, session);
  if (attack.effectId !== WEAKEN_EFFECT_ID) {
    throw new Error("power effect is not weaken");
  }

  if (attack.execution.resolution.outcome === "miss") {
    return {
      request,
      attack,
      resistance: null,
      weakenedTrait: null,
      lostPoints: 0,
      status: "miss",
      session,
      events: [],
    };
  }

  const temporary = consumeTemporaryModifiersForCheck(
    session,
    request.use.targetId,
    "salvamento",
    request.use.power.descriptors,
  );
  const effectiveRank = getWeakenEffectiveRank(
    request.use.power,
    WEAKEN_EFFECT_ID,
    attack.effect.rank,
    request.targetIsInsubstantial,
  );
  const resistance = resolveSavingThrow(
    {
      attackerId: request.use.actorId,
      targetId: request.use.targetId,
      effectId: request.use.rule.effectId,
      save: resistanceSave,
      modifiers: [...request.resistanceModifiers, ...temporary.modifiers],
      difficulty: getWeakenDifficulty(effectiveRank),
    },
    rollD20,
  );

  if (resistance.outcome === "resisted") {
    return {
      request,
      attack,
      resistance,
      weakenedTrait: null,
      lostPoints: 0,
      status: "resisted",
      session: temporary.state,
      events: temporary.events,
    };
  }

  const weakenedTraitId = getWeakenedTraitId(
    attack.powerId,
    attack.effectId,
    request.traitId,
  );
  const current = temporary.state.participants[
    request.use.targetId
  ]?.weakenedTraits?.find(
    (weakenedTrait) => weakenedTrait.id === weakenedTraitId,
  );
  const maximum = effectiveRank;
  const alreadyLost = current?.points ?? 0;
  const loss = getWeakenLoss(
    resistance.check.request.target.value,
    resistance.check.total,
    maximum,
    alreadyLost,
  );

  if (loss === 0) {
    return {
      request,
      attack,
      resistance,
      weakenedTrait: current ?? null,
      lostPoints: 0,
      status: "capped",
      session: temporary.state,
      events: temporary.events,
    };
  }

  const weakenedTrait: WeakenedTrait = {
    id: weakenedTraitId,
    participantId: request.use.targetId,
    traitId: request.traitId,
    points: alreadyLost + loss,
    maximum,
    source: `power:${attack.powerId}:effect:${attack.effectId}`,
    descriptors: [...attack.request.power.descriptors],
    ...(hasPowerModifier(
      attack.request.power,
      attack.effectId,
      INCURABLE_MODIFIER_ID,
    )
      ? { incurable: true }
      : {}),
    ...(hasPowerModifier(attack.request.power, attack.effectId, "progressiva")
      ? { progressive: true }
      : {}),
    ...(hasPowerModifier(
      attack.request.power,
      attack.effectId,
      CONCENTRATION_WEAKEN_MODIFIER_ID,
    )
      ? { concentration: true }
      : {}),
  };
  const event: SessionEvent = {
    type: "apply-weakened-trait",
    weakenedTrait,
  };
  const applied = applySessionEvent(temporary.state, event);

  return {
    request,
    attack,
    resistance,
    weakenedTrait,
    lostPoints: loss,
    status: "weakened",
    session: applied.state,
    events: [...temporary.events, event],
  };
}

export function executeProgressivePowerWeaken(
  session: SessionState,
  request: ProgressivePowerWeakenRequest,
  rollD20?: D20Roller,
): ProgressivePowerWeakenResult {
  validateProgressiveRequest(request);
  getWeakenEffectiveRank(
    request.power,
    request.effectId,
    request.power.rank,
    request.targetIsInsubstantial,
  );
  const resistanceSave = getWeakenResistance(request.power, request.effectId);
  if (
    !Object.prototype.hasOwnProperty.call(
      session.participants,
      request.targetId,
    )
  ) {
    throw new Error("progressive weaken target must be a session participant");
  }
  if (!hasPowerModifier(request.power, request.effectId, "progressiva")) {
    throw new Error("progressive weaken requires progressiva modifier");
  }
  assertPowerTargetCanBeUsedOnObject(
    session,
    request.power,
    request.effectId,
    request.targetId,
    "progressive weaken requires afeta-objetos for object target",
    "progressive weaken affects only objects",
  );

  const weakenedTraitId = getWeakenedTraitId(
    request.power.id,
    request.effectId,
    request.traitId,
  );
  const current = session.participants[request.targetId].weakenedTraits?.find(
    (weakenedTrait) => weakenedTrait.id === weakenedTraitId,
  );
  if (current === undefined || !current.progressive) {
    throw new Error("progressive weaken target has no active effect");
  }

  const temporary = consumeTemporaryModifiersForCheck(
    session,
    request.targetId,
    "salvamento",
    request.power.descriptors,
  );
  const resistance = resolveSavingThrow(
    {
      attackerId: request.actorId,
      targetId: request.targetId,
      effectId: request.effectId,
      save: resistanceSave,
      modifiers: [...request.resistanceModifiers, ...temporary.modifiers],
      difficulty: getWeakenDifficulty(current.maximum),
    },
    rollD20,
  );

  if (resistance.outcome === "resisted") {
    const { progressive: _progressive, ...stoppedTrait } = current;
    const event: SessionEvent = {
      type: "apply-weakened-trait",
      weakenedTrait: stoppedTrait,
    };
    const applied = applySessionEvent(temporary.state, event);
    return {
      request,
      resistance,
      weakenedTrait: stoppedTrait,
      lostPoints: 0,
      status: "ended",
      session: applied.state,
      events: [...temporary.events, event],
    };
  }

  const loss = getWeakenLoss(
    resistance.check.request.target.value,
    resistance.check.total,
    current.maximum,
    current.points,
  );
  if (loss === 0) {
    return {
      request,
      resistance,
      weakenedTrait: current,
      lostPoints: 0,
      status: "capped",
      session: temporary.state,
      events: temporary.events,
    };
  }

  const weakenedTrait: WeakenedTrait = {
    ...current,
    points: current.points + loss,
    progressive: true,
  };
  const event: SessionEvent = {
    type: "apply-weakened-trait",
    weakenedTrait,
  };
  const applied = applySessionEvent(temporary.state, event);
  return {
    request,
    resistance,
    weakenedTrait,
    lostPoints: loss,
    status: "progressed",
    session: applied.state,
    events: [...temporary.events, event],
  };
}
