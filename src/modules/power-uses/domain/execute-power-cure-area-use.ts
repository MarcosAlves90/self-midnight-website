import type { D20Roller } from "../../check-resolution";
import type { EncounterState } from "../../encounter-state";
import type { SessionState } from "../../session-state";
import {
  executePowerCureArea,
  type PowerCureAreaUseRequest,
  type PowerCureAreaUseResult,
} from "./execute-power-cure";
import {
  executePowerCureStabilizeArea,
  type PowerCureStabilizeAreaUseRequest,
  type PowerCureStabilizeAreaUseResult,
} from "./execute-power-cure-stabilize-area";
import { hasPowerCureStabilizeExtra } from "./execute-power-cure-stabilize";

export type PowerCureAreaDispatchResult =
  | (PowerCureStabilizeAreaUseResult & {
      kind: "automatic-area-stabilization";
    })
  | (PowerCureAreaUseResult & { kind: "rolled-area" });

function hasMoribundTarget(
  session: SessionState,
  targetIds: readonly string[],
): boolean {
  return targetIds.some(
    (targetId) =>
      session.participants[targetId]?.conditions.some(
        (condition) => condition.conditionId === "moribundo",
      ) ?? false,
  );
}

export function executePowerCureAreaUse(
  encounter: EncounterState,
  session: SessionState,
  request: PowerCureAreaUseRequest,
  rollD20?: D20Roller,
): PowerCureAreaDispatchResult {
  if (
    hasPowerCureStabilizeExtra(request.power, request.rule.effectId) &&
    hasMoribundTarget(session, request.targetIds)
  ) {
    const stabilizeRequest: PowerCureStabilizeAreaUseRequest = {
      power: request.power,
      actorId: request.actorId,
      targetIds: request.targetIds,
      rule: request.rule,
    };
    return {
      kind: "automatic-area-stabilization",
      ...executePowerCureStabilizeArea(encounter, session, stabilizeRequest),
    };
  }

  return {
    kind: "rolled-area",
    ...executePowerCureArea(encounter, session, request, rollD20),
  };
}
