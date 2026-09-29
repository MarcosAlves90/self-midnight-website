import {
  applyEncounterEvent,
  type EncounterEvent,
  type EncounterState,
} from "@/modules/encounter-state";
import {
  applySessionEvent,
  type SessionEvent,
  type SessionState,
} from "@/modules/session-state";

export interface ExecuteSeizeInitiativeRequest {
  participantId: string;
}

export interface ExecuteSeizeInitiativeResult {
  encounter: EncounterState;
  session: SessionState;
  events: readonly [
    Extract<EncounterEvent, { type: "seize-initiative" }>,
    Extract<SessionEvent, { type: "spend-hero-point" }>,
  ];
}

function validateRequest(request: ExecuteSeizeInitiativeRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("Seize Initiative request must be an object");
  }
  if (
    Object.keys(request).length !== 1 ||
    !Object.prototype.hasOwnProperty.call(request, "participantId")
  ) {
    throw new Error("Seize Initiative request fields are invalid");
  }
  if (
    typeof request.participantId !== "string" ||
    request.participantId.trim() === ""
  ) {
    throw new Error("Seize Initiative participant id must not be empty");
  }
}

export function executeSeizeInitiative(
  encounter: EncounterState,
  session: SessionState,
  request: ExecuteSeizeInitiativeRequest,
): ExecuteSeizeInitiativeResult {
  validateRequest(request);
  if (encounter.started) {
    throw new Error("Seize Initiative must be used before combat starts");
  }
  const participantId = request.participantId.trim();
  const participant = encounter.participants[participantId];
  if (
    participant === undefined ||
    participant.kind === "object" ||
    participant.characterId === undefined ||
    participant.canSeizeInitiative !== true
  ) {
    throw new Error("participant does not have Seize Initiative");
  }
  if (participant.seizeInitiativeUsed === true) {
    throw new Error("participant already used Seize Initiative");
  }

  const seizeEvent = {
    type: "seize-initiative",
    participantId,
  } as const;
  const spendEvent = {
    type: "spend-hero-point",
    participantId,
    purpose: "seize-initiative",
  } as const;
  const updatedEncounter = applyEncounterEvent(encounter, seizeEvent);
  const updatedSession = applySessionEvent(session, spendEvent);

  return {
    encounter: updatedEncounter.state,
    session: updatedSession.state,
    events: [seizeEvent, spendEvent],
  };
}
