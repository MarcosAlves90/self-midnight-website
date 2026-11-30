import { isPermanentMovementPower } from "@/modules/power-uses/domain/maintained-movement";
import {
  getPowerEffectProfile,
  type Power,
  type PowerEffectProfile,
} from "../../powers";
import {
  applySessionEvent,
  type SessionEvent,
  type SessionState,
} from "../../session-state";
import type {
  ExtraEffortPowerStuntRequest,
  ExtraEffortPowerStuntResult,
} from "./types";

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

function validateRequest(request: ExtraEffortPowerStuntRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("extra-effort power stunt request must be an object");
  }
  assertOwnProperties(
    request,
    [
      "participantId",
      "turnKey",
      "power",
      "alternativePowerId",
      "alternativeEffectId",
    ],
    "extra-effort power stunt request fields must be own properties",
  );
  assertNonEmpty(
    request.participantId,
    "extra-effort power stunt participant id must not be empty",
  );
  assertNonEmpty(
    request.turnKey,
    "extra-effort power stunt turn key must not be empty",
  );
  assertNonEmpty(
    request.alternativePowerId,
    "extra-effort power stunt alternative power id must not be empty",
  );
  assertNonEmpty(
    request.alternativeEffectId,
    "extra-effort power stunt alternative effect id must not be empty",
  );
}

function getAlternativePower(power: Power, alternativePowerId: string): Power {
  if (!Array.isArray(power.alternatives)) {
    throw new Error("power alternative was not found");
  }
  const alternative = power.alternatives.find(
    (candidate) => candidate.id === alternativePowerId,
  );
  if (alternative === undefined) {
    throw new Error("power alternative was not found");
  }
  return alternative;
}

function validateEffect(effect: PowerEffectProfile): void {
  if (effect.duration === "permanente") {
    throw new Error("extra-effort power stunt cannot use permanent effects");
  }
}

export function executeExtraEffortPowerStunt(
  session: SessionState,
  request: ExtraEffortPowerStuntRequest,
): ExtraEffortPowerStuntResult {
  validateRequest(request);
  const alternative = getAlternativePower(
    request.power,
    request.alternativePowerId,
  );
  const effect = getPowerEffectProfile(
    alternative,
    request.alternativeEffectId,
  );
  validateEffect(effect);
  if (isPermanentMovementPower(alternative, effect.effectId))
    throw new Error("extra-effort power stunt cannot use permanent effects");

  const event: Extract<SessionEvent, { type: "use-extra-effort" }> = {
    type: "use-extra-effort",
    participantId: request.participantId,
    turnKey: request.turnKey,
    benefit: "power-stunt",
  };
  const used = applySessionEvent(session, event);

  return {
    request,
    powerId: request.power.id,
    alternativePowerId: alternative.id,
    alternative,
    effectId: request.alternativeEffectId,
    effect,
    expires: "end-of-scene-or-effect-duration",
    session: used.state,
    event,
  };
}
