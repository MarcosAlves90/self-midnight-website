import {
  applySessionEvent,
  hasSessionAbsentAbility,
  type SessionEvent,
  type SessionState,
} from "../../session-state";
import type { ExtraEffortBonusRequest, ExtraEffortBonusResult } from "./types";

const CHECK_KINDS = ["pericia", "ataque", "salvamento", "defesa"] as const;

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function validateRequest(request: ExtraEffortBonusRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("extra-effort bonus request must be an object");
  }
  for (const field of [
    "participantId",
    "turnKey",
    "checkKind",
    "mode",
  ] as const) {
    if (!Object.prototype.hasOwnProperty.call(request, field)) {
      throw new Error(
        "extra-effort bonus request fields must be own properties",
      );
    }
  }
  assertNonEmpty(
    request.participantId,
    "extra-effort bonus participant id must not be empty",
  );
  assertNonEmpty(
    request.turnKey,
    "extra-effort bonus turn key must not be empty",
  );
  if (!CHECK_KINDS.includes(request.checkKind)) {
    throw new Error("extra-effort bonus check kind is invalid");
  }
  if (
    request.mode !== "circumstance" &&
    request.mode !== "increase-bonus" &&
    request.mode !== "reduce-penalty"
  ) {
    throw new Error("extra-effort bonus mode is invalid");
  }

  if (request.mode === "circumstance") {
    if (Object.prototype.hasOwnProperty.call(request, "currentValue")) {
      throw new Error(
        "extra-effort bonus current value is not used for circumstance",
      );
    }
    return;
  }

  if (!Object.prototype.hasOwnProperty.call(request, "currentValue")) {
    throw new Error(
      "extra-effort bonus current value must be provided for this mode",
    );
  }
  if (request.mode === "increase-bonus" && request.currentValue !== 2) {
    throw new Error("extra effort bonus current value is incompatible");
  }
  if (
    request.mode === "reduce-penalty" &&
    request.currentValue !== -2 &&
    request.currentValue !== -5
  ) {
    throw new Error("extra effort bonus current value is incompatible");
  }
}

function modifierValue(request: ExtraEffortBonusRequest): number {
  if (request.mode === "circumstance") return 2;
  if (request.mode === "increase-bonus") return 3;
  return request.currentValue === -2 ? 2 : 3;
}

export function executeExtraEffortBonus(
  session: SessionState,
  request: ExtraEffortBonusRequest,
): ExtraEffortBonusResult {
  validateRequest(request);

  if (hasSessionAbsentAbility(session, request.participantId, "VIG")) {
    throw new Error("absent Stamina cannot use extra effort");
  }

  const event: Extract<SessionEvent, { type: "use-extra-effort" }> = {
    type: "use-extra-effort",
    participantId: request.participantId,
    turnKey: request.turnKey,
    benefit: "bonus",
  };
  const used = applySessionEvent(session, event);

  return {
    request,
    checkKind: request.checkKind,
    modifier: {
      label: "Esforço extra",
      value: modifierValue(request),
    },
    session: used.state,
    event,
  };
}
