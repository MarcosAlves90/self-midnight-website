import type { D20Roller } from "../../check-resolution";
import type {
  AfflictionStage,
  AfflictionStageResult,
} from "../../combat-consequences";
import type { SavingThrowResolution } from "../../combat-resolution";
import { getPowerEffectProfile, type Power } from "../../powers";
import type { EncounterState } from "../../encounter-state";
import type { SessionEvent, SessionState } from "../../session-state";
import {
  resolvePowerAfflictionAfterHit,
  type PowerAfflictionAttackContext,
  type PowerAttackWithAfflictionRequest,
} from "./execute-power-attack-affliction";
import type { AfflictionResistance } from "./execute-power-saving-affliction";
import { hasPowerModifier } from "./power-object-target";

const SECONDARY_EFFECT_MODIFIER_ID = "efeito-secundario";

export interface SecondaryAfflictionRequest extends Omit<
  PowerAttackWithAfflictionRequest,
  "criticalEffect"
> {
  save: AfflictionResistance;
  stages: readonly AfflictionStage[];
  initialTurnKey: string;
  effectRank?: number;
}

export interface SecondaryPowerAttackWithAfflictionResult {
  request: SecondaryAfflictionRequest;
  resistance: SavingThrowResolution;
  stages: readonly AfflictionStage[];
  application: AfflictionStageResult;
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

function validateRequest(request: SecondaryAfflictionRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("secondary affliction request must be an object");
  }
  assertOwnProperties(
    request,
    [
      "use",
      "resistanceModifiers",
      "conditionInstanceIdPrefix",
      "save",
      "stages",
      "initialTurnKey",
    ],
    "secondary affliction request fields must be own properties",
  );
  if (!Array.isArray(request.resistanceModifiers)) {
    throw new Error("secondary affliction resistance modifiers must be a list");
  }
  if (!Array.isArray(request.stages)) {
    throw new Error("secondary affliction stages must be a list");
  }
  if (request.save !== "fortitude" && request.save !== "vontade") {
    throw new Error("secondary affliction save is invalid");
  }
  assertNonEmpty(
    request.conditionInstanceIdPrefix,
    "secondary affliction condition instance id prefix must not be empty",
  );
  assertNonEmpty(
    request.initialTurnKey,
    "secondary affliction initial turn key must not be empty",
  );
  if (
    !Object.prototype.hasOwnProperty.call(request, "effectRank") &&
    "effectRank" in request
  ) {
    throw new Error(
      "secondary affliction request fields must be own properties",
    );
  }
  if (
    request.effectRank !== undefined &&
    (!Number.isInteger(request.effectRank) || request.effectRank < 0)
  ) {
    throw new Error(
      "secondary affliction effect rank must be a non-negative integer",
    );
  }
  if (typeof request.use !== "object" || request.use === null) {
    throw new Error("secondary affliction use must be an object");
  }
  assertNonEmpty(
    request.use.actorId,
    "secondary affliction actor id must not be empty",
  );
  assertNonEmpty(
    request.use.targetId,
    "secondary affliction target id must not be empty",
  );
  assertNonEmpty(
    request.use.rule.effectId,
    "secondary affliction effect id must not be empty",
  );
  if (typeof request.use.power !== "object" || request.use.power === null) {
    throw new Error("secondary affliction power must be an object");
  }
  if (
    !hasPowerModifier(
      request.use.power as Power,
      request.use.rule.effectId,
      SECONDARY_EFFECT_MODIFIER_ID,
    )
  ) {
    throw new Error("secondary affliction requires efeito-secundario");
  }
}

function toAttackContext(
  request: SecondaryAfflictionRequest,
): PowerAfflictionAttackContext {
  const effect = getPowerEffectProfile(
    request.use.power,
    request.use.rule.effectId,
  );
  return {
    powerId: request.use.power.id,
    effectId: request.use.rule.effectId,
    effect,
    ...(request.effectRank === undefined
      ? {}
      : { effectRank: request.effectRank }),
    request: request.use,
    criticalHit: false,
  };
}

export function executeSecondaryPowerAttackWithAffliction(
  session: SessionState,
  request: SecondaryAfflictionRequest,
  rollD20?: D20Roller,
  encounter?: EncounterState,
): SecondaryPowerAttackWithAfflictionResult {
  validateRequest(request);
  const resolution = resolvePowerAfflictionAfterHit({
    ...(encounter ? { encounter } : {}),
    attack: toAttackContext(request),
    request,
    save: request.save,
    stages: request.stages,
    session,
    rollD20,
  });

  return {
    request,
    resistance: resolution.resistance,
    stages: request.stages,
    application: resolution.application,
    session: resolution.session,
    events: resolution.events,
  };
}
