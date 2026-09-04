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

export type PowerUseRequest =
  | (PowerAttackUseRequest & { kind: "attack" })
  | (PowerSavingThrowUseRequest & { kind: "saving-throw" });

export type PowerUseResult =
  | (PowerAttackUseResult & { kind: "attack" })
  | (PowerSavingThrowUseResult & { kind: "saving-throw" });

function validateRequest(request: PowerUseRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("power use request must be an object");
  }
  if (
    !Object.prototype.hasOwnProperty.call(request, "kind") ||
    (request.kind !== "attack" && request.kind !== "saving-throw")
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

  return {
    kind: "saving-throw",
    ...executePowerSavingThrow(encounter, request, rollD20, session),
  };
}
