import {
  applyEncounterEvent,
  TOUCHED_REACTION_TRIGGER_KIND,
  type EncounterEvent,
  type EncounterReactionTrigger,
  type EncounterState,
} from "../../encounter-state";

export interface ContactOccurrenceRequest {
  sourceId: string;
  targetId: string;
  reactionTriggerId: string;
}

export interface ContactOccurrenceResult {
  request: ContactOccurrenceRequest;
  emittedReactionTrigger: EncounterReactionTrigger;
  encounter: EncounterState;
  event: Extract<EncounterEvent, { type: "record-reaction-trigger" }>;
}

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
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

function validateRequest(request: ContactOccurrenceRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("contact occurrence request must be an object");
  }
  assertOwnProperties(
    request,
    ["sourceId", "targetId", "reactionTriggerId"],
    "contact occurrence request fields must be own properties",
  );
  assertNonEmpty(request.sourceId, "contact source id must not be empty");
  assertNonEmpty(request.targetId, "contact target id must not be empty");
  assertNonEmpty(
    request.reactionTriggerId,
    "contact reaction trigger id must not be empty",
  );
}

function assertParticipant(
  encounter: EncounterState,
  participantId: string,
  role: "source" | "target",
): void {
  if (
    !Object.prototype.hasOwnProperty.call(encounter.participants, participantId)
  ) {
    throw new Error(`contact ${role} participant was not found`);
  }
}

export function recordContactOccurrence(
  encounter: EncounterState,
  request: ContactOccurrenceRequest,
): ContactOccurrenceResult {
  validateRequest(request);
  const emittedReactionTrigger: EncounterReactionTrigger = {
    id: request.reactionTriggerId,
    kind: TOUCHED_REACTION_TRIGGER_KIND,
    participantId: request.targetId,
    sourceParticipantId: request.sourceId,
  };

  if (!encounter.started) {
    throw new Error(
      "encounter must be started before recording a reaction trigger",
    );
  }
  assertParticipant(encounter, request.sourceId, "source");
  assertParticipant(encounter, request.targetId, "target");
  const event: Extract<EncounterEvent, { type: "record-reaction-trigger" }> = {
    type: "record-reaction-trigger",
    trigger: emittedReactionTrigger,
  };
  const applied = applyEncounterEvent(encounter, event);

  return {
    request,
    emittedReactionTrigger,
    encounter: applied.state,
    event,
  };
}
