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
import type { ExtraEffortPowerRequest, ExtraEffortPowerResult } from "./types";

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

function validateRequest(request: ExtraEffortPowerRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("extra-effort power request must be an object");
  }
  assertOwnProperties(
    request,
    ["participantId", "turnKey", "power", "effectId"],
    "extra-effort power request fields must be own properties",
  );
  assertNonEmpty(
    request.participantId,
    "extra-effort power participant id must not be empty",
  );
  assertNonEmpty(
    request.turnKey,
    "extra-effort power turn key must not be empty",
  );
  assertNonEmpty(
    request.effectId,
    "extra-effort power effect id must not be empty",
  );
}

function enhanceEffect(effect: PowerEffectProfile): PowerEffectProfile {
  if (effect.duration === "permanente") {
    throw new Error("extra effort power cannot enhance permanent effects");
  }
  return {
    ...effect,
    rank: effect.rank + 1,
  };
}

export function executeExtraEffortPower(
  session: SessionState,
  request: ExtraEffortPowerRequest,
): ExtraEffortPowerResult {
  validateRequest(request);
  const effect = getPowerEffectProfile(request.power, request.effectId);
  if (isPermanentMovementPower(request.power, effect.effectId))
    throw new Error("extra effort power cannot enhance permanent effects");
  const enhancedEffect = enhanceEffect(effect);

  const event: Extract<SessionEvent, { type: "use-extra-effort" }> = {
    type: "use-extra-effort",
    participantId: request.participantId,
    turnKey: request.turnKey,
    benefit: "power",
  };
  const used = applySessionEvent(session, event);

  return {
    request,
    powerId: request.power.id,
    effectId: request.effectId,
    effect,
    enhancedEffect,
    expires: "start-of-next-turn",
    session: used.state,
    event,
  };
}
