import {
  createAuthorizedEquipmentLifecycleEventRecord,
  type EquipmentLifecycleAdjudication,
  type EquipmentLifecycleAuthorization,
  type EquipmentLifecycleEventRecord,
  type EquipmentLifecycleEventRecordMetadata,
} from "../../equipment-lifecycle";
import type { EquipmentRepairLifecycleDecision } from "./create-equipment-repair-lifecycle-decision";

export interface CreateAuthorizedEquipmentRepairLifecycleRecordInput {
  decision: EquipmentRepairLifecycleDecision;
  adjudicatorId: string;
  authorization: EquipmentLifecycleAuthorization;
  metadata: EquipmentLifecycleEventRecordMetadata;
}

export type AuthorizedEquipmentRepairLifecycleRecordDecision =
  | { kind: "record"; record: EquipmentLifecycleEventRecord }
  | { kind: "no-record"; reason: "check-failed" | "automatic-failure" };

export function createAuthorizedEquipmentRepairLifecycleRecord({
  decision,
  adjudicatorId,
  authorization,
  metadata,
}: CreateAuthorizedEquipmentRepairLifecycleRecordInput): AuthorizedEquipmentRepairLifecycleRecordDecision {
  if (decision.kind === "no-event") {
    return { kind: "no-record", reason: decision.reason };
  }

  const adjudication: EquipmentLifecycleAdjudication = {
    ...decision.event,
    adjudicatorId,
  };
  return {
    kind: "record",
    record: createAuthorizedEquipmentLifecycleEventRecord(
      adjudication,
      authorization,
      metadata,
    ),
  };
}
