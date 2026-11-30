import { describe, expect, it } from "vitest";
import { changeEncounterGrabHold } from "@/modules/encounter-state/domain/grab-maneuver";
import { applySessionEvent } from "@/modules/session-state";
import { disarmFixture } from "../application/unarmed-disarm.test-fixture";
import {
  bindGrabSuffocation,
  grabSuffocationSource,
  isGrabSuffocationLinked,
  releaseUnlinkedGrabAirRestrictions,
} from "./grab-suffocation-link";

describe("grapple-scoped suffocation exposure for the game's Chokehold advantage", () => {
  it.each([1, 2] as const)("accepts degree %i, releases only its ongoing air condition, and prevents stale reuse", (degree) => {
    const { encounter, session: initial } = disarmFixture();
    const hold = {
      targetId: "holder", rank: 4, degree, startedRound: 1, maintainedRound: 1,
      improvedGrab: false, improvedHold: false,
    };
    const holding = changeEncounterGrabHold(encounter, "actor", hold);
    const linked = bindGrabSuffocation(holding, "actor", "holder", "hold-exposure");
    expect(isGrabSuffocationLinked(linked, "actor", "holder", "hold-exposure")).toBe(true);
    expect(() => bindGrabSuffocation(linked, "actor", "holder", "second")).toThrow(/vinculada/);
    let session = initial;
    for (const [id, effectSource, conditionId] of [
      ["affected", grabSuffocationSource("hold-exposure"), "sem-ar"],
      ["ambient", "hazard:room", "sem-ar"],
      ["previous-effect", grabSuffocationSource("hold-exposure"), "incapacitado"],
    ] as const) {
      session = applySessionEvent(session, {
        type: "apply-condition",
        condition: { id, participantId: "holder", conditionId, label: id, components: ["condition"],
          source: "environmental-hazard", effectSource },
      }).state;
    }
    expect(releaseUnlinkedGrabAirRestrictions(linked, session)).toBe(session);
    const released = changeEncounterGrabHold(linked, "actor", null);
    const later = changeEncounterGrabHold(released, "actor", hold);
    expect(isGrabSuffocationLinked(later, "actor", "holder", "hold-exposure")).toBe(false);
    expect(releaseUnlinkedGrabAirRestrictions(later, session).participants.holder.conditions.map(({ id }) => id))
      .toEqual(["ambient", "previous-effect"]);
    expect(session.participants.holder.conditions).toHaveLength(3);
  });

  it("requires the exact currently restrained target, not an unbound or arbitrary participant", () => {
    const { encounter } = disarmFixture();
    expect(() => bindGrabSuffocation(encounter, "actor", "holder", "exposure")).toThrow(/agarrão/);
    const holding = changeEncounterGrabHold(encounter, "actor", {
      targetId: "holder", rank: 4, degree: 1, startedRound: 1, maintainedRound: 1,
      improvedGrab: false, improvedHold: false,
    });
    expect(() => bindGrabSuffocation(holding, "actor", "object", "exposure")).toThrow(/agarrão/);
  });
});
