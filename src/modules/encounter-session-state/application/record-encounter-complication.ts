import {
  applySessionEvent,
  type ComplicationOccurrence,
  type SessionEvent,
  type SessionState,
} from "@/modules/session-state";

export interface RecordEncounterComplicationRequest {
  sceneId: string;
  occurrenceId: string;
  participantId: string;
  complicationId: string;
  complicationName: string;
  complicationDescription: string;
  description: string;
}

export interface RecordEncounterComplicationResult {
  session: SessionState;
  event: Extract<SessionEvent, { type: "record-complication" }>;
  occurrence: ComplicationOccurrence;
  changed: boolean;
  duplicate: boolean;
}

export function recordEncounterComplication(
  session: SessionState,
  request: RecordEncounterComplicationRequest,
): RecordEncounterComplicationResult {
  const event: Extract<SessionEvent, { type: "record-complication" }> = {
    type: "record-complication",
    occurrenceId: request.occurrenceId,
    sceneId: request.sceneId,
    participantId: request.participantId,
    complicationId: request.complicationId,
    complicationName: request.complicationName,
    complicationDescription: request.complicationDescription,
    description: request.description,
    source: "gm-complication",
  };
  const applied = applySessionEvent(session, event);
  const occurrence = applied.state.complicationOccurrences?.find(
    (candidate) => candidate.id === event.occurrenceId,
  );
  if (occurrence === undefined) {
    throw new Error("complication occurrence was not persisted");
  }

  return {
    session: applied.state,
    event,
    occurrence,
    changed: applied.changed,
    duplicate: !applied.changed,
  };
}

export interface GrantEncounterHeroPointRequest {
  occurrenceId: string;
  participantId: string;
  reason: string;
}

export interface GrantEncounterHeroPointResult {
  session: SessionState;
  event: Extract<SessionEvent, { type: "grant-hero-point" }>;
  occurrence: ComplicationOccurrence;
  changed: boolean;
  duplicate: boolean;
}

export function grantEncounterHeroPoint(
  session: SessionState,
  request: GrantEncounterHeroPointRequest,
): GrantEncounterHeroPointResult {
  const event: Extract<SessionEvent, { type: "grant-hero-point" }> = {
    type: "grant-hero-point",
    occurrenceId: request.occurrenceId,
    participantId: request.participantId,
    reason: request.reason,
    source: "complication",
  };
  const applied = applySessionEvent(session, event);
  const occurrence = applied.state.complicationOccurrences?.find(
    (candidate) => candidate.id === event.occurrenceId,
  );
  if (occurrence === undefined) {
    throw new Error("hero point award occurrence was not persisted");
  }

  return {
    session: applied.state,
    event,
    occurrence,
    changed: applied.changed,
    duplicate: !applied.changed,
  };
}
