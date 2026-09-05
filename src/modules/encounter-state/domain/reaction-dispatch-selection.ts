import { getPendingEncounterReactionDispatches } from "./encounter-state";
import type {
  EncounterReactionDispatch,
  EncounterReactionDispatchSelectionWindow,
  EncounterState,
} from "./types";

export interface ReactionDispatchExecutionAuthorization {
  authorizedActorIds: readonly string[];
}

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function validateAuthorization(
  authorization: ReactionDispatchExecutionAuthorization,
): void {
  if (
    typeof authorization !== "object" ||
    authorization === null ||
    !Array.isArray(authorization.authorizedActorIds)
  ) {
    throw new Error("reaction dispatch authorization must list actor ids");
  }
  authorization.authorizedActorIds.forEach((actorId) => {
    assertNonEmpty(
      actorId,
      "authorized reaction actor id must be a non-empty string",
    );
  });
}

export function assertReactionDispatchExecutionAuthorized(
  dispatch: Pick<EncounterReactionDispatch, "actorId">,
  authorization: ReactionDispatchExecutionAuthorization,
): void {
  validateAuthorization(authorization);
  if (!authorization.authorizedActorIds.includes(dispatch.actorId)) {
    throw new Error("reaction dispatch actor is not authorized");
  }
}

export function selectReactionDispatchForExecution(
  state: EncounterState,
  dispatchId: string,
  authorization: ReactionDispatchExecutionAuthorization,
): EncounterReactionDispatch {
  assertNonEmpty(dispatchId, "reaction dispatch id must be a non-empty string");
  validateAuthorization(authorization);

  const recorded = state.reactionDispatchesById?.[dispatchId];
  if (recorded === undefined) {
    throw new Error("reaction dispatch was not found");
  }

  const pending = getPendingEncounterReactionDispatches(state).find(
    (dispatch) => dispatch.id === dispatchId,
  );
  if (pending === undefined) {
    if (recorded.status === "claimed") {
      throw new Error("reaction dispatch is already claimed");
    }
    throw new Error("reaction dispatch is already completed");
  }
  assertReactionDispatchExecutionAuthorized(pending, authorization);

  return { ...pending, status: "pending" };
}

export function selectNextReactionDispatchForExecution(
  state: EncounterState,
  authorization: ReactionDispatchExecutionAuthorization,
  window: EncounterReactionDispatchSelectionWindow,
): EncounterReactionDispatch | undefined {
  if (window === undefined) {
    throw new Error("reaction dispatch selection window is required");
  }
  validateAuthorization(authorization);
  return getPendingEncounterReactionDispatches(state, window).find((dispatch) =>
    authorization.authorizedActorIds.includes(dispatch.actorId),
  );
}
