import { validateEquipmentLifecycleEvent } from "../domain/equipment-lifecycle";
import {
  createEquipmentLifecycleEventRecord,
  type EquipmentLifecycleEventRecord,
  type EquipmentLifecycleEventRecordMetadata,
} from "../domain/equipment-lifecycle-journal";
import type { EquipmentLifecycleEvent } from "../domain/types";

export interface EquipmentLifecycleAuthorization {
  authorizedAdjudicatorIds: readonly string[];
}

export type EquipmentLifecycleAdjudication = EquipmentLifecycleEvent & {
  adjudicatorId: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function validateAuthorization(
  authorization: unknown,
): asserts authorization is EquipmentLifecycleAuthorization {
  if (!isRecord(authorization)) {
    throw new Error("equipment lifecycle authorization must be an object");
  }
  if (!Array.isArray(authorization.authorizedAdjudicatorIds)) {
    throw new Error(
      "equipment lifecycle authorization must list adjudicator ids",
    );
  }
  for (const adjudicatorId of authorization.authorizedAdjudicatorIds) {
    assertNonEmpty(
      adjudicatorId,
      "equipment lifecycle authorized adjudicator id must not be empty",
    );
  }
}

function validateAdjudication(
  adjudication: unknown,
): asserts adjudication is EquipmentLifecycleAdjudication {
  if (!isRecord(adjudication)) {
    throw new Error("equipment lifecycle adjudication must be an object");
  }
  assertNonEmpty(
    adjudication.adjudicatorId,
    "equipment lifecycle adjudicator id must not be empty",
  );
  validateEquipmentLifecycleEvent(
    adjudication as unknown as EquipmentLifecycleEvent,
  );
}

export function createAuthorizedEquipmentLifecycleEvent(
  adjudication: EquipmentLifecycleAdjudication,
  authorization: EquipmentLifecycleAuthorization,
): EquipmentLifecycleEvent {
  validateAdjudication(adjudication);
  validateAuthorization(authorization);
  if (
    !authorization.authorizedAdjudicatorIds.includes(adjudication.adjudicatorId)
  ) {
    throw new Error("equipment lifecycle adjudicator is not authorized");
  }

  const { adjudicatorId: _adjudicatorId, ...event } = adjudication;
  return structuredClone(event);
}

export function createAuthorizedEquipmentLifecycleEventRecord(
  adjudication: EquipmentLifecycleAdjudication,
  authorization: EquipmentLifecycleAuthorization,
  metadata: EquipmentLifecycleEventRecordMetadata,
): EquipmentLifecycleEventRecord {
  return createEquipmentLifecycleEventRecord(
    createAuthorizedEquipmentLifecycleEvent(adjudication, authorization),
    metadata,
  );
}
