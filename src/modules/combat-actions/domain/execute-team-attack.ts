import { canScoreEncounterCritical } from "../../encounter-state/domain/takedown";
import { isConfirmedCritical } from "./execute-attack";
import type { D20Roller } from "../../check-resolution";
import {
  assertEncounterTeamAttackAllowed,
  validateEncounterActionNature,
  type EncounterActionNature,
  type EncounterEvent,
  type EncounterState,
} from "../../encounter-state";
import {
  resolveTeamAttack,
  validateTeamAttackRequest,
  type TeamAttackRequest,
  type TeamAttackResolution,
} from "../../combat-resolution";
import type { SessionState } from "../../session-state";
import { consumeTeamAttackActions } from "./consume-encounter-action";

export interface TeamAttackExecutionRequest {
  teamAttack: TeamAttackRequest;
  actionType: "standard";
  actionNature?: EncounterActionNature;
}

export interface TeamAttackExecutionResult {
  request: TeamAttackExecutionRequest;
  resolution: TeamAttackResolution;
  encounter: EncounterState;
  action: EncounterEvent;
}

function assertOwnProperties(
  value: object,
  fields: readonly string[],
  message: string,
): void {
  if (
    fields.some((field) => !Object.prototype.hasOwnProperty.call(value, field))
  ) {
    throw new Error(message);
  }
}

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function validateRequest(request: TeamAttackExecutionRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("team attack execution request must be an object");
  }
  assertOwnProperties(
    request,
    ["teamAttack", "actionType"],
    "team attack execution request fields must be own properties",
  );
  if (request.actionType !== "standard") {
    throw new Error("team attack action type must be standard");
  }
  validateEncounterActionNature(
    request.actionNature,
    "team attack action nature is invalid",
  );
  validateTeamAttackRequest(request.teamAttack);
}

function assertEncounterTarget(
  encounter: EncounterState,
  targetId: string,
): void {
  assertNonEmpty(targetId, "team attack target id must not be empty");
  if (!Object.prototype.hasOwnProperty.call(encounter.participants, targetId)) {
    throw new Error("team attack target was not found");
  }
}

/** Only the effective lead's confirmed attack can affect the combined resistance. */
export function isTeamAttackCritical(encounter: EncounterState, resolution: TeamAttackResolution): boolean {
  const lead = resolution.members.find(
    (member) => member.request.attack.attackerId === resolution.mainMemberId,
  );
  return !!lead?.attack &&
    canScoreEncounterCritical(encounter, lead.request.attack.attackerId, resolution.request.targetId) &&
    isConfirmedCritical(lead.attack);
}

export function executeTeamAttack(
  encounter: EncounterState,
  request: TeamAttackExecutionRequest,
  rollD20?: D20Roller,
  session?: SessionState,
): TeamAttackExecutionResult {
  validateRequest(request);
  const participantIds = request.teamAttack.members.map(
    (member) => member.attack.attackerId,
  );
  assertEncounterTarget(encounter, request.teamAttack.targetId);
  assertEncounterTeamAttackAllowed(encounter, participantIds);

  const resolution = resolveTeamAttack(request.teamAttack, rollD20);
  const consumed = consumeTeamAttackActions(
    encounter,
    participantIds,
    session,
    request.actionNature,
  );

  return {
    request,
    resolution,
    encounter: consumed.encounter,
    action: consumed.action,
  };
}
