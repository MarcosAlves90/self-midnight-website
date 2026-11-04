import { projectReactionDispatchAudit } from "./reaction-dispatch-audit";
import type { ReactionDispatchAuditEntry } from "./reaction-dispatch-audit";
import type { EncounterState } from "./types";

export type ReactionDispatchAuditChangeKind = "created" | "updated" | "removed";

export interface ReactionDispatchAuditChange {
  dispatchId: string;
  kind: ReactionDispatchAuditChangeKind;
  previous?: ReactionDispatchAuditEntry;
  current?: ReactionDispatchAuditEntry;
}

const AUDIT_FIELDS: readonly (keyof ReactionDispatchAuditEntry)[] = [
  "dispatchId",
  "triggerId",
  "actorId",
  "powerId",
  "effectId",
  "priority",
  "status",
  "claimId",
  "executionId",
  "outcome",
  "kind",
  "resolutionOutcome",
  "message",
];

function compareIds(left: string, right: string): number {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

function areEqual(
  left: ReactionDispatchAuditEntry,
  right: ReactionDispatchAuditEntry,
): boolean {
  return AUDIT_FIELDS.every((field) => left[field] === right[field]);
}

export function diffReactionDispatchAudit(
  before: EncounterState,
  after: EncounterState,
): ReactionDispatchAuditChange[] {
  const previousById = new Map(
    projectReactionDispatchAudit(before).map((entry) => [
      entry.dispatchId,
      entry,
    ]),
  );
  const currentById = new Map(
    projectReactionDispatchAudit(after).map((entry) => [
      entry.dispatchId,
      entry,
    ]),
  );
  const dispatchIds = new Set([...previousById.keys(), ...currentById.keys()]);
  const changes: ReactionDispatchAuditChange[] = [];

  for (const dispatchId of [...dispatchIds].sort(compareIds)) {
    const previous = previousById.get(dispatchId);
    const current = currentById.get(dispatchId);
    if (previous === undefined && current !== undefined) {
      changes.push({ dispatchId, kind: "created", current });
      continue;
    }
    if (previous !== undefined && current === undefined) {
      changes.push({ dispatchId, kind: "removed", previous });
      continue;
    }
    if (
      previous !== undefined &&
      current !== undefined &&
      !areEqual(previous, current)
    ) {
      changes.push({ dispatchId, kind: "updated", previous, current });
    }
  }

  return changes;
}
