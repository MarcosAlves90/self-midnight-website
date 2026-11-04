import type { CheckModifier, D20Roller } from "../../check-resolution";
import {
  executeSavingThrow,
  type SavingThrowExecutionResult,
} from "../../combat-actions";
import type { SavingThrowKind } from "../../combat-resolution";
import type { EncounterEvent, EncounterState } from "../../encounter-state";
import type { Power } from "../../powers";
import {
  applySessionEvent,
  clampSessionWeakenLoss,
  consumeTemporaryModifiersForCheck,
  type SessionEvent,
  type SessionState,
  type WeakenedTrait,
} from "../../session-state";
import {
  assertPowerTargetCanBeUsedOnObject,
  hasPowerModifier,
} from "./power-object-target";
import {
  CONCENTRATION_WEAKEN_MODIFIER_ID,
  getWeakenDifficulty,
  getWeakenEffectiveRank,
  getWeakenedTraitId,
  getWeakenLoss,
  getWeakenResistance,
  WEAKEN_EFFECT_ID,
} from "./weaken-resolution";
import type {
  PowerAttackWithWeakenRequest,
  PowerWeakenResolution,
} from "./execute-power-attack-weaken";

export interface ConcentrationPowerWeakenRequest {
  power: Power;
  actorId: string;
  targetId: string;
  effectId: string;
  traitId: string;
  resistanceModifiers: readonly CheckModifier[];
  targetIsInsubstantial?: boolean;
}

export type ConcentrationPowerWeakenStatus = "ended" | "maintained" | "capped";

export interface ConcentrationPowerWeakenResult {
  request: ConcentrationPowerWeakenRequest;
  resistance: SavingThrowExecutionResult["resolution"];
  weakenedTrait: WeakenedTrait;
  lostPoints: number;
  status: ConcentrationPowerWeakenStatus;
  encounter: EncounterState;
  session: SessionState;
  action: EncounterEvent;
  events: readonly SessionEvent[];
}

export function createConcentrationPowerWeakenRequest(
  request: PowerAttackWithWeakenRequest,
  resolution: Pick<
    PowerWeakenResolution,
    "status" | "lostPoints" | "weakenedTrait"
  >,
): ConcentrationPowerWeakenRequest | undefined {
  if (
    resolution.status !== "weakened" ||
    resolution.lostPoints <= 0 ||
    resolution.weakenedTrait?.concentration !== true
  ) {
    return undefined;
  }

  return {
    power: request.use.power,
    actorId: request.use.actorId,
    targetId: request.use.targetId,
    effectId: request.use.rule.effectId,
    traitId: request.traitId,
    resistanceModifiers: [...request.resistanceModifiers],
    ...(request.targetIsInsubstantial === undefined
      ? {}
      : { targetIsInsubstantial: request.targetIsInsubstantial }),
  };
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

function validateRequest(request: ConcentrationPowerWeakenRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("concentration weaken request must be an object");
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
    "concentration weaken request fields must be own properties",
  );
  assertNonEmpty(
    request.actorId,
    "concentration weaken actor id must not be empty",
  );
  assertNonEmpty(
    request.targetId,
    "concentration weaken target id must not be empty",
  );
  assertNonEmpty(
    request.effectId,
    "concentration weaken effect id must not be empty",
  );
  assertNonEmpty(
    request.traitId,
    "concentration weaken trait id must not be empty",
  );
  if (!Array.isArray(request.resistanceModifiers)) {
    throw new Error("concentration weaken resistance modifiers must be a list");
  }
  if (
    !Object.prototype.hasOwnProperty.call(request, "targetIsInsubstantial") &&
    "targetIsInsubstantial" in request
  ) {
    throw new Error(
      "concentration weaken request fields must be own properties",
    );
  }
  if (
    request.targetIsInsubstantial !== undefined &&
    typeof request.targetIsInsubstantial !== "boolean"
  ) {
    throw new Error("weaken target insubstantial flag must be boolean");
  }
}

function getCurrentTrait(
  session: SessionState,
  targetId: string,
  weakenedTraitId: string,
): WeakenedTrait | undefined {
  return session.participants[targetId]?.weakenedTraits?.find(
    (weakenedTrait) => weakenedTrait.id === weakenedTraitId,
  );
}

function executeMaintenanceSave(
  encounter: EncounterState,
  session: SessionState,
  request: ConcentrationPowerWeakenRequest,
  modifiers: readonly CheckModifier[],
  resistanceSave: SavingThrowKind,
  effectiveRank: number,
  rollD20?: D20Roller,
): SavingThrowExecutionResult {
  return executeSavingThrow(
    encounter,
    {
      savingThrow: {
        attackerId: request.actorId,
        targetId: request.targetId,
        effectId: request.effectId,
        save: resistanceSave,
        modifiers,
        difficulty: getWeakenDifficulty(effectiveRank),
      },
      actionType: "standard",
    },
    rollD20,
    session,
  );
}

export function executeConcentrationPowerWeaken(
  encounter: EncounterState,
  session: SessionState,
  request: ConcentrationPowerWeakenRequest,
  rollD20?: D20Roller,
): ConcentrationPowerWeakenResult {
  validateRequest(request);
  if (request.effectId !== WEAKEN_EFFECT_ID) {
    throw new Error("power effect is not weaken");
  }
  if (
    !hasPowerModifier(
      request.power,
      request.effectId,
      CONCENTRATION_WEAKEN_MODIFIER_ID,
    )
  ) {
    throw new Error("concentration weaken requires concentration modifier");
  }
  if (
    !Object.prototype.hasOwnProperty.call(
      session.participants,
      request.targetId,
    )
  ) {
    throw new Error(
      "concentration weaken target must be a session participant",
    );
  }
  getWeakenEffectiveRank(
    request.power,
    request.effectId,
    request.power.rank,
    request.targetIsInsubstantial,
  );
  const resistanceSave = getWeakenResistance(request.power, request.effectId);
  assertPowerTargetCanBeUsedOnObject(
    session,
    request.power,
    request.effectId,
    request.targetId,
    "power weaken requires afeta-objetos for object target",
    "power weaken affects only objects",
  );

  const weakenedTraitId = getWeakenedTraitId(
    request.power.id,
    request.effectId,
    request.traitId,
  );
  const current = getCurrentTrait(session, request.targetId, weakenedTraitId);
  if (current === undefined || !current.concentration) {
    throw new Error("concentration weaken target has no active effect");
  }

  const temporary = consumeTemporaryModifiersForCheck(
    session,
    request.targetId,
    "salvamento",
    request.power.descriptors,
  );
  const execution = executeMaintenanceSave(
    encounter,
    session,
    request,
    [...request.resistanceModifiers, ...temporary.modifiers],
    resistanceSave,
    current.maximum,
    rollD20,
  );
  const resistance = execution.resolution;

  if (resistance.outcome === "resisted") {
    const { concentration: _concentration, ...stoppedTrait } = current;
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
      encounter: execution.encounter,
      session: applied.state,
      action: execution.action,
      events: [...temporary.events, event],
    };
  }

  const loss = clampSessionWeakenLoss(
    temporary.state,
    request.targetId,
    request.traitId,
    getWeakenLoss(
      resistance.check.request.target.value,
      resistance.check.total,
      current.maximum,
      current.points,
    ),
  );
  if (loss === 0) {
    return {
      request,
      resistance,
      weakenedTrait: current,
      lostPoints: 0,
      status: "capped",
      encounter: execution.encounter,
      session: temporary.state,
      action: execution.action,
      events: temporary.events,
    };
  }

  const weakenedTrait: WeakenedTrait = {
    ...current,
    points: current.points + loss,
    concentration: true,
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
    status: "maintained",
    encounter: execution.encounter,
    session: applied.state,
    action: execution.action,
    events: [...temporary.events, event],
  };
}
