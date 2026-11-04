import { describe, expect, it } from "vitest";
import {
  advanceSessionDurations,
  applySessionEvent,
  createSessionState,
  endSessionScene,
  type ComplicationOccurrence,
  type SessionEvent,
  type SessionState,
} from "@/modules/session-state";
import { recordEncounterComplication } from "./record-encounter-complication";
import * as complicationApplication from "./record-encounter-complication";

type GrantRequest = {
  occurrenceId: string;
  participantId: string;
  reason: string;
};

type GrantResult = {
  session: SessionState;
  event: SessionEvent;
  occurrence: ComplicationOccurrence;
  changed: boolean;
  duplicate: boolean;
};

function grantEncounterHeroPoint() {
  const grant = (
    complicationApplication as unknown as {
      grantEncounterHeroPoint?: (
        session: SessionState,
        request: GrantRequest,
      ) => GrantResult;
    }
  ).grantEncounterHeroPoint;
  expect(grant).toBeTypeOf("function");
  if (grant === undefined) {
    throw new Error("grantEncounterHeroPoint is not implemented");
  }
  return grant;
}

function createCharacterSession() {
  return applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId: "hero-1",
    kind: "character",
  }).state;
}

describe("recordEncounterComplication", () => {
  it("keeps a recorded complication unawarded through scene end", () => {
    const result = recordEncounterComplication(createCharacterSession(), {
      sceneId: "encounter-1",
      occurrenceId: "occurrence-1",
      participantId: "hero-1",
      complicationId: "complication-1",
      complicationName: "Proteção aos inocentes",
      complicationDescription: "O herói não abandona quem precisa de ajuda.",
      description: "Uma criança ficou presa durante a fuga.",
    });

    expect(result.changed).toBe(true);
    expect(result.duplicate).toBe(false);
    expect(result.event).toMatchObject({
      type: "record-complication",
      source: "gm-complication",
      occurrenceId: "occurrence-1",
      sceneId: "encounter-1",
      participantId: "hero-1",
    });
    expect(result.occurrence).toEqual({
      id: "occurrence-1",
      sceneId: "encounter-1",
      participantId: "hero-1",
      complicationId: "complication-1",
      complicationName: "Proteção aos inocentes",
      complicationDescription: "O herói não abandona quem precisa de ajuda.",
      description: "Uma criança ficou presa durante a fuga.",
      heroPointAwarded: false,
    });
    expect(result.session.participants["hero-1"]?.heroPoints).toBe(1);
    expect(result.session.complicationOccurrences).toHaveLength(1);
    const endedScene = endSessionScene(result.session);
    expect(endedScene.participants["hero-1"]?.heroPoints).toBe(1);
    expect(endedScene.complicationOccurrences?.[0]).toMatchObject({
      id: "occurrence-1",
      heroPointAwarded: false,
    });
    expect(
      advanceSessionDurations(result.session).complicationOccurrences,
    ).toEqual(result.session.complicationOccurrences);
  });

  it("does not award a second point when the same occurrence is retried", () => {
    const session = createCharacterSession();
    const request = {
      sceneId: "encounter-1",
      occurrenceId: "occurrence-1",
      participantId: "hero-1",
      complicationId: "complication-1",
      complicationName: "Proteção aos inocentes",
      complicationDescription: "O herói não abandona quem precisa de ajuda.",
      description: "Uma criança ficou presa durante a fuga.",
    };

    const first = recordEncounterComplication(session, request);
    const second = recordEncounterComplication(first.session, request);

    expect(second.changed).toBe(false);
    expect(second.duplicate).toBe(true);
    expect(second.session).toBe(first.session);
    expect(second.session.participants["hero-1"]?.heroPoints).toBe(1);
    expect(second.session.complicationOccurrences).toHaveLength(1);
  });

  it("grants an adjudicated Hero Point once and records its reason", () => {
    const recorded = recordEncounterComplication(createCharacterSession(), {
      sceneId: "encounter-1",
      occurrenceId: "occurrence-award-1",
      participantId: "hero-1",
      complicationId: "complication-1",
      complicationName: "Proteção aos inocentes",
      complicationDescription: "O herói não abandona quem precisa de ajuda.",
      description: "Uma criança ficou presa durante a fuga.",
    });
    const request: GrantRequest = {
      occurrenceId: "occurrence-award-1",
      participantId: "hero-1",
      reason: "O GM confirmou que a complicação satisfez o gatilho.",
    };
    const before = structuredClone(recorded.session);
    const grant = grantEncounterHeroPoint();
    const first = grant(recorded.session, request);
    const retry = grant(first.session, request);

    expect(recorded.session).toEqual(before);
    expect(first).toMatchObject({ changed: true, duplicate: false });
    expect(first.event).toMatchObject({
      type: "grant-hero-point",
      participantId: request.participantId,
      occurrenceId: request.occurrenceId,
      reason: request.reason,
    });
    expect(first.occurrence).toMatchObject({
      id: request.occurrenceId,
      participantId: request.participantId,
      heroPointAwarded: true,
      heroPointAwardReason: request.reason,
    });
    expect(first.session.participants["hero-1"]?.heroPoints).toBe(2);
    expect(retry).toMatchObject({ changed: false, duplicate: true });
    expect(retry.session).toBe(first.session);
    expect(retry.session.participants["hero-1"]?.heroPoints).toBe(2);
  });

  it("rejects blank reasons and conflicting grants without partial changes", () => {
    const recorded = recordEncounterComplication(createCharacterSession(), {
      sceneId: "encounter-1",
      occurrenceId: "occurrence-award-2",
      participantId: "hero-1",
      complicationId: "complication-1",
      complicationName: "Proteção aos inocentes",
      complicationDescription: "O herói não abandona quem precisa de ajuda.",
      description: "Uma criança ficou presa durante a fuga.",
    });
    const request: GrantRequest = {
      occurrenceId: "occurrence-award-2",
      participantId: "hero-1",
      reason: "Adjudicação explícita.",
    };
    const grant = grantEncounterHeroPoint();
    const awarded = grant(recorded.session, request);
    const beforeConflict = structuredClone(awarded.session);

    expect(() => grant(recorded.session, { ...request, reason: " " })).toThrow(
      "hero point award reason must not be empty",
    );
    expect(() =>
      grant(awarded.session, { ...request, reason: "Outra adjudicação." }),
    ).toThrow("hero point award conflicts with an existing adjudication");
    expect(awarded.session).toEqual(beforeConflict);
    expect(awarded.session.participants["hero-1"]?.heroPoints).toBe(2);
  });

  it("rejects conflicting retries and object participants", () => {
    const session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "object-1",
      kind: "object",
      objectProfile: {
        material: "wood",
        baseToughness: 3,
        thicknessRankAdjustment: 0,
      },
    }).state;

    const request = {
      sceneId: "encounter-1",
      occurrenceId: "occurrence-1",
      participantId: "object-1",
      complicationId: "complication-1",
      complicationName: "Objeto quebrado",
      complicationDescription: "A estrutura está comprometida.",
      description: "A porta foi arrancada.",
    };

    expect(() => recordEncounterComplication(session, request)).toThrow(
      "complication participant must be a character",
    );

    const first = recordEncounterComplication(createCharacterSession(), {
      ...request,
      participantId: "hero-1",
    });
    expect(() =>
      recordEncounterComplication(first.session, {
        ...request,
        participantId: "hero-1",
        description: "Outra ocorrência para o mesmo id.",
      }),
    ).toThrow("complication occurrence id conflicts");
  });

  it("rejects empty narrative fields before changing the session", () => {
    expect(() =>
      recordEncounterComplication(createCharacterSession(), {
        sceneId: "encounter-1",
        occurrenceId: "occurrence-1",
        participantId: "hero-1",
        complicationId: "complication-1",
        complicationName: "Proteção aos inocentes",
        complicationDescription: "O herói não abandona quem precisa de ajuda.",
        description: " ",
      }),
    ).toThrow("complication occurrence description must not be empty");
  });
});
