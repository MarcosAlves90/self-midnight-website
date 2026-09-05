import type { D20Roller } from "../../check-resolution";
import type { EncounterState } from "../../encounter-state";
import type { SessionState } from "../../session-state";
import {
  executePowerAttack,
  type PowerAttackUseRequest,
  type PowerAttackUseResult,
} from "./execute-power-attack";
import {
  executePowerSavingThrow,
  type PowerSavingThrowUseRequest,
  type PowerSavingThrowUseResult,
} from "./execute-power-saving-throw";
import {
  executePowerNullify,
  type PowerNullifyUseRequest,
  type PowerNullifyUseResult,
} from "./execute-power-nullify";

export type PowerUseRequest =
  | (PowerAttackUseRequest & { kind: "attack" })
  | (PowerSavingThrowUseRequest & { kind: "saving-throw" })
  | (PowerNullifyUseRequest & { kind: "nullify" });

export type PowerUseResult =
  | (PowerAttackUseResult & { kind: "attack" })
  | (PowerSavingThrowUseResult & { kind: "saving-throw" })
  | (PowerNullifyUseResult & { kind: "nullify" });

function validateRequest(request: PowerUseRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("power use request must be an object");
  }
  if (
    !Object.prototype.hasOwnProperty.call(request, "kind") ||
    (request.kind !== "attack" &&
      request.kind !== "saving-throw" &&
      request.kind !== "nullify")
  ) {
    throw new Error("power use kind is invalid");
  }
}

export function executePowerUse(
  encounter: EncounterState,
  request: PowerUseRequest,
  rollD20?: D20Roller,
  session?: SessionState,
): PowerUseResult {
  validateRequest(request);

  if (request.kind === "attack") {
    return {
      kind: "attack",
      ...executePowerAttack(encounter, request, rollD20, session),
    };
  }

  if (request.kind === "nullify") {
    return {
      kind: "nullify",
      ...executePowerNullify(encounter, request, rollD20, session),
    };
  }

  return {
    kind: "saving-throw",
    ...executePowerSavingThrow(encounter, request, rollD20, session),
  };
}
