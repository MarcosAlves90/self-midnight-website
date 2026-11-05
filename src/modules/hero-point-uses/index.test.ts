import { describe, expect, it } from "vitest";

import { executeHeroPointRecovery, executeHeroPointReroll } from ".";
import {
  grantEncounterHeroPoint,
  recordEncounterComplication,
} from "../encounter-session-state/application/record-encounter-complication";
import { resolveCheck } from "../check-resolution";
import type { HeroPointRerollRequest } from ".";
import type { HeroPointRecoveryRequest } from ".";
import {
  applySessionEvent,
  createSessionState,
  type SessionState,
} from "../session-state";

describe("hero-point-uses public barrel", () => {
  it("exports the recovery operation and its contract", () => {
    const session: SessionState = {
      participants: {
        "hero-1": {
          conditions: [
            {
              id: "condition-1",
              participantId: "hero-1",
              conditionId: "tonto",
              label: "Tonto",
              components: ["action"],
            },
          ],
          damage: 0,
          fatigue: 0,
          heroPoints: 1,
          extraEffort: { usedTurnKey: null, pendingFatigue: 0 },
          temporaryModifiers: [],
        },
      },
    };
    const request: HeroPointRecoveryRequest = {
      participantId: "hero-1",
      conditionInstanceId: "condition-1",
    };

    expect(executeHeroPointRecovery(session, request)).toMatchObject({
      mode: "removed",
      session: {
        participants: {
          "hero-1": { conditions: [] },
        },
      },
    });
  });

  it("exports the atomic reroll operation and its contract", () => {
    const session: SessionState = {
      participants: {
        "hero-1": {
          conditions: [],
          damage: 0,
          fatigue: 0,
          heroPoints: 1,
          extraEffort: { usedTurnKey: null, pendingFatigue: 0 },
          temporaryModifiers: [],
        },
      },
    };
    const request: HeroPointRerollRequest = {
      participantId: "hero-1",
      previous: resolveCheck({
        kind: "pericia",
        d20: 4,
        modifiers: [{ label: "Perícia", value: 5 }],
        target: { label: "CD", value: 15, kind: "cd" },
      }),
    };

    expect(executeHeroPointReroll(session, request, () => 18)).toMatchObject({
      rerolledD20: 18,
      reroll: { result: { total: 23 } },
      session: { participants: { "hero-1": { heroPoints: 0 } } },
    });
  });

  it("spends a complication award through the existing reroll balance", () => {
    const registered = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "hero-1",
      kind: "character",
    }).state;
    const recorded = recordEncounterComplication(registered, {
      sceneId: "encounter-1",
      occurrenceId: "occurrence-1",
      participantId: "hero-1",
      complicationId: "complication-1",
      complicationName: "Proteção aos inocentes",
      complicationDescription: "O herói não abandona quem precisa de ajuda.",
      description: "Uma criança ficou presa durante a fuga.",
    });
    const reason = "O GM confirmou o gatilho narrativo.";
    const awarded = grantEncounterHeroPoint(recorded.session, {
      occurrenceId: "occurrence-1",
      participantId: "hero-1",
      reason,
    });
    const spent = executeHeroPointReroll(
      awarded.session,
      {
        participantId: "hero-1",
        previous: resolveCheck({
          kind: "pericia",
          d20: 4,
          modifiers: [{ label: "Perícia", value: 5 }],
          target: { label: "CD", value: 15, kind: "cd" },
        }),
      },
      () => 18,
    );

    expect(awarded.session.participants["hero-1"]?.heroPoints).toBe(2);
    expect(spent.session.participants["hero-1"]?.heroPoints).toBe(1);
    expect(spent.session.complicationOccurrences?.[0]).toMatchObject({
      heroPointAwarded: true,
      heroPointAwardReason: reason,
    });
  });
});
