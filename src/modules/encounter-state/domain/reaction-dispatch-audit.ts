import type {
  EncounterReactionDispatch,
  EncounterReactionDispatchStatus,
  EncounterState,
} from "./types";

export interface ReactionDispatchAuditEntry {
  dispatchId: string;
  triggerId: string;
  actorId: string;
  powerId: string;
  effectId: string;
  priority: number;
  status: EncounterReactionDispatchStatus;
  claimId?: string;
  executionId?: string;
  outcome?: "succeeded" | "failed";
  kind?: "attack" | "saving-throw";
  resolutionOutcome?: string;
  message?: string;
}

function compareDispatchIds(
  left: EncounterReactionDispatch,
  right: EncounterReactionDispatch,
): number {
  if (left.id < right.id) return -1;
  if (left.id > right.id) return 1;
  return 0;
}

function projectDispatch(
  dispatch: EncounterReactionDispatch,
): ReactionDispatchAuditEntry {
  const entry: ReactionDispatchAuditEntry = {
    dispatchId: dispatch.id,
    triggerId: dispatch.triggerId,
    actorId: dispatch.actorId,
    powerId: dispatch.powerId,
    effectId: dispatch.effectId,
    priority: dispatch.priority ?? 0,
    status: dispatch.status ?? "pending",
  };

  if (dispatch.claimId !== undefined) {
    entry.claimId = dispatch.claimId;
  }
  if (dispatch.execution?.outcome === "succeeded") {
    entry.executionId = dispatch.execution.executionId;
    entry.outcome = dispatch.execution.outcome;
    entry.kind = dispatch.execution.kind;
    entry.resolutionOutcome = dispatch.execution.resolutionOutcome;
  } else if (dispatch.execution?.outcome === "failed") {
    entry.executionId = dispatch.execution.executionId;
    entry.outcome = dispatch.execution.outcome;
    entry.message = dispatch.execution.message;
  }

  return entry;
}

export function projectReactionDispatchAudit(
  state: EncounterState,
): ReactionDispatchAuditEntry[] {
  return Object.values(state.reactionDispatchesById ?? {})
    .sort(compareDispatchIds)
    .map(projectDispatch);
}
