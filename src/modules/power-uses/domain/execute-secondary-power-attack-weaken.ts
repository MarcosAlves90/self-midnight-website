import type { EncounterState } from "@/modules/encounter-state";
import type { D20Roller } from "../../check-resolution";
import { getPowerEffectProfile, type Power } from "../../powers";
import type { SessionState } from "../../session-state";
import {
  resolvePowerWeakenAfterHit,
  validatePowerAttackWithWeakenRequest,
  type PowerAttackWithWeakenRequest,
  type PowerWeakenResolution,
  type PowerWeakenAttackContext,
} from "./execute-power-attack-weaken";
import { hasPowerModifier } from "./power-object-target";

const SECONDARY_EFFECT_MODIFIER_ID = "efeito-secundario";

export interface SecondaryWeakenRequest extends PowerAttackWithWeakenRequest {
  initialTurnKey: string;
  effectRank?: number;
}

export interface SecondaryPowerAttackWithWeakenResult extends PowerWeakenResolution {
  request: SecondaryWeakenRequest;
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

function validateRequest(request: SecondaryWeakenRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("secondary weaken request must be an object");
  }
  assertOwnProperties(
    request,
    ["use", "traitId", "resistanceModifiers", "initialTurnKey"],
    "secondary weaken request fields must be own properties",
  );
  assertNonEmpty(
    request.initialTurnKey,
    "secondary weaken initial turn key must not be empty",
  );
  if (
    !Object.prototype.hasOwnProperty.call(request, "effectRank") &&
    "effectRank" in request
  ) {
    throw new Error("secondary weaken request fields must be own properties");
  }
  if (
    request.effectRank !== undefined &&
    (!Number.isInteger(request.effectRank) || request.effectRank < 0)
  ) {
    throw new Error(
      "secondary weaken effect rank must be a non-negative integer",
    );
  }
  if (typeof request.use !== "object" || request.use === null) {
    throw new Error("secondary weaken use must be an object");
  }
  assertNonEmpty(
    request.use.actorId,
    "secondary weaken actor id must not be empty",
  );
  assertNonEmpty(
    request.use.targetId,
    "secondary weaken target id must not be empty",
  );
  if (typeof request.use.power !== "object" || request.use.power === null) {
    throw new Error("secondary weaken power must be an object");
  }
  assertNonEmpty(
    request.use.rule.effectId,
    "secondary weaken effect id must not be empty",
  );
  if (
    !hasPowerModifier(
      request.use.power as Power,
      request.use.rule.effectId,
      SECONDARY_EFFECT_MODIFIER_ID,
    )
  ) {
    throw new Error("secondary weaken requires efeito-secundario");
  }
}

function toAttackContext(
  request: SecondaryWeakenRequest,
): PowerWeakenAttackContext {
  return {
    powerId: request.use.power.id,
    effectId: request.use.rule.effectId,
    effect: getPowerEffectProfile(request.use.power, request.use.rule.effectId),
    ...(request.effectRank === undefined
      ? {}
      : { effectRank: request.effectRank }),
    request: request.use,
  };
}

export function executeSecondaryPowerAttackWithWeaken(
  session: SessionState,
  request: SecondaryWeakenRequest,
  rollD20?: D20Roller,
  encounter?: EncounterState,
): SecondaryPowerAttackWithWeakenResult {
  validateRequest(request);
  validatePowerAttackWithWeakenRequest(session, request);
  return {
    request,
    ...resolvePowerWeakenAfterHit({
      encounter,
      attack: toAttackContext(request),
      request,
      session,
      resistanceDifficultyBonus: 0,
      rollD20,
    }),
  };
}
