import type { D20Roller } from "../../check-resolution";
import {
  applyEncounterEvent,
  assertReactionDispatchExecutionAuthorized,
  type EncounterReactionDispatch,
  type EncounterState,
  type ReactionDispatchExecutionAuthorization,
} from "../../encounter-state";
import type { SessionState } from "../../session-state";
import {
  executePowerUse,
  type PowerUseRequest,
  type PowerUseResult,
} from "./execute-power-use";

export interface ReactionDispatchExecutionRequest {
  dispatchId: string;
  actorId: string;
  claimId: string;
  authorization: ReactionDispatchExecutionAuthorization;
  use: PowerUseRequest;
}

export interface ReactionDispatchExecutionSuccess {
  status: "completed";
  dispatch: EncounterReactionDispatch;
  result: PowerUseResult;
  state: EncounterState;
}

export interface ReactionDispatchExecutionFailure {
  status: "failed";
  dispatch: EncounterReactionDispatch;
  error: { message: string };
  state: EncounterState;
}

export type ReactionDispatchExecutionOutcome =
  | ReactionDispatchExecutionSuccess
  | ReactionDispatchExecutionFailure;

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function validateExecutionRequest(
  request: ReactionDispatchExecutionRequest,
): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("reaction dispatch execution request must be an object");
  }
  for (const field of ["dispatchId", "actorId", "claimId", "use"] as const) {
    if (!Object.prototype.hasOwnProperty.call(request, field)) {
      throw new Error(
        "reaction dispatch execution request fields must be own properties",
      );
    }
  }
  assertNonEmpty(
    request.dispatchId,
    "reaction dispatch id must be a non-empty string",
  );
  assertNonEmpty(
    request.actorId,
    "reaction dispatch actor id must be a non-empty string",
  );
  assertNonEmpty(
    request.claimId,
    "reaction dispatch claim id must be a non-empty string",
  );
}

function getClaimedDispatch(
  encounter: EncounterState,
  request: ReactionDispatchExecutionRequest,
): EncounterReactionDispatch {
  const dispatch = encounter.reactionDispatchesById?.[request.dispatchId];
  if (dispatch === undefined) {
    throw new Error("reaction dispatch was not found");
  }
  if (dispatch.status === "completed") {
    throw new Error("reaction dispatch is already completed");
  }
  if (dispatch.status !== "claimed") {
    throw new Error("reaction dispatch must be claimed before executing");
  }
  if (dispatch.claimId !== request.claimId) {
    throw new Error("reaction dispatch claim does not match active claim");
  }
  if (dispatch.actorId !== request.actorId) {
    throw new Error("reaction dispatch actor does not match execution actor");
  }
  assertReactionDispatchExecutionAuthorized(dispatch, request.authorization);
  return dispatch;
}

function validateUseMatchesDispatch(
  encounter: EncounterState,
  dispatch: EncounterReactionDispatch,
  use: PowerUseRequest,
): void {
  if (use.actorId !== dispatch.actorId) {
    throw new Error("reaction dispatch actor does not match power use");
  }
  if (use.power.id !== dispatch.powerId) {
    throw new Error("reaction dispatch power does not match power use");
  }
  if (use.rule.effectId !== dispatch.effectId) {
    throw new Error("reaction dispatch effect does not match power use");
  }
  if (use.rule.actionType !== "reaction") {
    throw new Error("reaction dispatch power use must be a reaction");
  }

  const reactionTrigger = use.rule.reactionTrigger;
  if (
    reactionTrigger === undefined ||
    reactionTrigger.id !== dispatch.triggerId
  ) {
    throw new Error("reaction dispatch trigger does not match power use");
  }
  const recordedTrigger = encounter.reactionTriggersById?.[dispatch.triggerId];
  if (
    recordedTrigger === undefined ||
    recordedTrigger.kind !== reactionTrigger.kind
  ) {
    throw new Error("reaction dispatch trigger does not match encounter");
  }
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error && error.message.trim() !== ""
    ? error.message
    : "reaction dispatch execution failed";
}

export function executeReactionDispatch(
  encounter: EncounterState,
  request: ReactionDispatchExecutionRequest,
  rollD20?: D20Roller,
  session?: SessionState,
): ReactionDispatchExecutionOutcome {
  validateExecutionRequest(request);
  const dispatch = getClaimedDispatch(encounter, request);
  validateUseMatchesDispatch(encounter, dispatch, request.use);

  let result: PowerUseResult;
  try {
    result = executePowerUse(encounter, request.use, rollD20, session);
  } catch (error) {
    const released = applyEncounterEvent(encounter, {
      type: "release-reaction-dispatches",
      releases: [{ dispatchId: request.dispatchId, claimId: request.claimId }],
    });
    return {
      status: "failed",
      dispatch,
      error: { message: getErrorMessage(error) },
      state: released.state,
    };
  }

  const completed = applyEncounterEvent(result.execution.encounter, {
    type: "complete-reaction-dispatches",
    dispatchIds: [request.dispatchId],
  });
  const completedDispatch =
    completed.state.reactionDispatchesById?.[request.dispatchId];
  if (completedDispatch === undefined) {
    throw new Error("reaction dispatch was not found after completion");
  }
  return {
    status: "completed",
    dispatch: completedDispatch,
    result,
    state: completed.state,
  };
}
