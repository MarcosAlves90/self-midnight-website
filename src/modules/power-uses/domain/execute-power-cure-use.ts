import type { D20Roller } from "../../check-resolution";
import type { EncounterState } from "../../encounter-state";
import type { SessionState } from "../../session-state";
import {
  executePowerCure,
  type PowerCureUseRequest,
  type PowerCureUseResult,
} from "./execute-power-cure";
import {
  executePowerCureStabilize,
  hasPowerCureStabilizeExtra,
  type PowerCureStabilizeUseResult,
} from "./execute-power-cure-stabilize";

export type PowerCureDispatchResult =
  | (PowerCureStabilizeUseResult & { kind: "automatic-stabilization" })
  | (PowerCureUseResult & { kind: "rolled" });

function hasMoribundTarget(
  session: SessionState,
  participantId: string,
): boolean {
  return (
    session.participants[participantId]?.conditions.some(
      (condition) => condition.conditionId === "moribundo",
    ) ?? false
  );
}

export function executePowerCureUse(
  encounter: EncounterState,
  session: SessionState,
  request: PowerCureUseRequest,
  rollD20?: D20Roller,
): PowerCureDispatchResult {
  if (
    hasPowerCureStabilizeExtra(request.power, request.rule.effectId) &&
    hasMoribundTarget(session, request.targetId)
  ) {
    return {
      kind: "automatic-stabilization",
      ...executePowerCureStabilize(encounter, session, {
        power: request.power,
        actorId: request.actorId,
        targetId: request.targetId,
        rule: request.rule,
      }),
    };
  }

  return {
    kind: "rolled",
    ...executePowerCure(encounter, session, request, rollD20),
  };
}
