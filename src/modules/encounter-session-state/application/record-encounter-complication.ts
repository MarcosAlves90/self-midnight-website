import {
  applySessionEvent,
  type ComplicationOccurrence,
  type SessionEvent,
  type SessionState,
} from "@/modules/session-state";
import type {
  HeroPointGrantOccurrence,
  HeroPointGrantSource,
} from "@/modules/session-state/domain/types";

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
  source?: HeroPointGrantSource;
}

interface GrantEncounterHeroPointResultBase {
  session: SessionState;
  event: Extract<SessionEvent, { type: "grant-hero-point" }>;
  changed: boolean;
  duplicate: boolean;
}

export type GrantEncounterHeroPointResult =
  | (GrantEncounterHeroPointResultBase & { occurrence: ComplicationOccurrence })
  | (GrantEncounterHeroPointResultBase & {
      occurrence: HeroPointGrantOccurrence;
    });

type ComplicationGrantResult = GrantEncounterHeroPointResultBase & {
  occurrence: ComplicationOccurrence;
};

type NarrativeGrantResult = GrantEncounterHeroPointResultBase & {
  occurrence: HeroPointGrantOccurrence;
};

export function grantEncounterHeroPoint(
  session: SessionState,
  request: GrantEncounterHeroPointRequest & { source?: "complication" },
): ComplicationGrantResult;
export function grantEncounterHeroPoint(
  session: SessionState,
  request: GrantEncounterHeroPointRequest & {
    source: Exclude<HeroPointGrantSource, "complication">;
  },
): NarrativeGrantResult;
export function grantEncounterHeroPoint(
  session: SessionState,
  request: GrantEncounterHeroPointRequest,
): GrantEncounterHeroPointResult {
  const source = request.source ?? "complication";
  const event: Extract<SessionEvent, { type: "grant-hero-point" }> = {
    type: "grant-hero-point",
    occurrenceId: request.occurrenceId,
    participantId: request.participantId,
    reason: request.reason,
    source,
  };
  const applied = applySessionEvent(session, event);
  if (source === "complication") {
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

  const occurrence = applied.state.participants[event.participantId]?.heroPointGrants?.find(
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
