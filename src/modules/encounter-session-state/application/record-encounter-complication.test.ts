import { describe, expect, it } from "vitest";
import {
  advanceSessionDurations,
  applySessionEvent,
  createSessionState,
} from "@/modules/session-state";
import { recordEncounterComplication } from "./record-encounter-complication";

function createCharacterSession() {
  return applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId: "hero-1",
    kind: "character",
  }).state;
}

describe("recordEncounterComplication", () => {
  it("records a trusted complication occurrence and awards one Hero Point", () => {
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
      heroPointAwarded: true,
    });
    expect(result.session.participants["hero-1"]?.heroPoints).toBe(2);
    expect(result.session.complicationOccurrences).toHaveLength(1);
    expect(advanceSessionDurations(result.session).complicationOccurrences).toEqual(
      result.session.complicationOccurrences,
    );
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
    expect(second.session.participants["hero-1"]?.heroPoints).toBe(2);
    expect(second.session.complicationOccurrences).toHaveLength(1);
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
