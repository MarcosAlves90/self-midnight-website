import { describe, expect, it } from "vitest";
import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import { createCharacterDefenseTarget } from "../../combat-resolution";
import { applySessionEvent, createSessionState } from "../../session-state";
import {
  storeAttackTradeoffStance,
  getAttackTradeoffStance,
} from "../../session-state/domain/attack-tradeoff-stance";
import {
  advanceEncounterTurn,
  settleExtraEffortAfterDelay,
} from "./advance-encounter-turn";

describe("defensive stance across the encounter turn cycle", () => {
  it.each(["advance-turn", "delay-turn"] as const)(
    "affects an incoming attack then expires through %s",
    (transition) => {
      let encounter = createEncounterState("posture-encounter");
      let session = createSessionState();
      for (const [id, initiative] of [
        ["defender", 20],
        ["attacker", 10],
      ] as const) {
        encounter = applyEncounterEvent(encounter, {
          type: "add-participant",
          participant: { id, label: id, initiative },
        }).state;
        session = applySessionEvent(session, {
          type: "register-participant",
          participantId: id,
          kind: "character",
        }).state;
      }
      encounter = applyEncounterEvent(encounter, {
        type: "start-encounter",
      }).state;
      session = storeAttackTradeoffStance(session, "defender", {
        maneuver: "defensive",
        amount: 2,
      });
      const other = advanceEncounterTurn(encounter, session);
      expect(other.encounter.activeParticipantId).toBe("attacker");
      const persisted: typeof other.session = JSON.parse(
        JSON.stringify(other.session),
      );
      const target = {
        character: {
          attributes: [
            { id: "AGI", value: 4 },
            { id: "LUT", value: 6 },
          ],
        },
        defense: "esquiva" as const,
        participantId: "defender",
      };
      expect(
        createCharacterDefenseTarget({ ...target, session: persisted }).value,
      ).toBe(16);
      const next =
        transition === "advance-turn"
          ? advanceEncounterTurn(other.encounter, persisted)
          : (() => {
              const next = applyEncounterEvent(
                other.encounter,
                { type: "delay-turn", participantId: "attacker" },
                persisted,
              ).state;
              return {
                encounter: next,
                session: settleExtraEffortAfterDelay(next, persisted),
              };
            })();
      expect(next.encounter.activeParticipantId).toBe("defender");
      expect(getAttackTradeoffStance(next.session, "defender")).toBeUndefined();
      expect(
        createCharacterDefenseTarget({ ...target, session: next.session })
          .value,
      ).toBe(14);
    },
  );
});
