import {
  applyEquipmentLifecycleEvent,
  type EquipmentLifecycleApplyResult,
  type EquipmentLifecycleState,
} from "../../equipment-lifecycle";
import type { CharacterAsset } from "../../character-assets";
import type { EquipmentRepairLifecycleDecision } from "./create-equipment-repair-lifecycle-decision";

export type EquipmentRepairLifecycleApplication =
  | (EquipmentLifecycleApplyResult & {
      kind: "applied";
      event: Extract<
        Exclude<EquipmentRepairLifecycleDecision, { kind: "no-event" }>,
        { kind: "event" }
      >["event"];
    })
  | {
      kind: "no-event";
      reason: "check-failed" | "automatic-failure";
      state: EquipmentLifecycleState;
      changed: false;
    };

export interface ApplyEquipmentRepairLifecycleDecisionInput {
  state: EquipmentLifecycleState;
  assets: readonly CharacterAsset[];
  decision: EquipmentRepairLifecycleDecision;
}

export function applyEquipmentRepairLifecycleDecision({
  state,
  assets,
  decision,
}: ApplyEquipmentRepairLifecycleDecisionInput): EquipmentRepairLifecycleApplication {
  if (decision.kind === "no-event") {
    return {
      kind: "no-event",
      reason: decision.reason,
      state,
      changed: false,
    };
  }

  return {
    kind: "applied",
    event: decision.event,
    ...applyEquipmentLifecycleEvent(state, assets, decision.event),
  };
}
