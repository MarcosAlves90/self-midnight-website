import { resolveAttack } from "./resolve-combat";
import type { D20Roller } from "../../check-resolution";
import type {
  AttackResolution,
  DefenselessAttackRequest,
  DefenselessAttackResolution,
} from "./types";

function validateRequest(request: DefenselessAttackRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("defenseless attack request must be an object");
  }
  if (
    !Object.prototype.hasOwnProperty.call(request, "attack") ||
    !Object.prototype.hasOwnProperty.call(request, "mode")
  ) {
    throw new Error("defenseless attack request fields must be own properties");
  }
  if (request.mode !== "routine" && request.mode !== "normal") {
    throw new Error("defenseless attack mode is invalid");
  }
  if (typeof request.attack !== "object" || request.attack === null) {
    throw new Error("defenseless target is required");
  }
  const targetDefense = request.attack.targetDefense;
  if (
    typeof targetDefense !== "object" ||
    targetDefense === null ||
    targetDefense.defenseless !== true
  ) {
    throw new Error("defenseless target is required");
  }
}

export function resolveDefenselessAttack(
  request: DefenselessAttackRequest,
  rollD20?: D20Roller,
): DefenselessAttackResolution {
  validateRequest(request);
  const { attackRollSource: _source, ...routineAttack } = request.attack;
  const attack: AttackResolution =
    request.mode === "routine"
      ? resolveAttack(routineAttack, () => 10)
      : resolveAttack(request.attack, rollD20);

  return {
    request,
    attack,
    mode: request.mode,
    criticalHit: request.mode === "normal" && attack.outcome === "hit" && attack.check.request.rollSource !== "ultimate-effort" && request.attack.attackRollSource !== "minion-routine",
  };
}
