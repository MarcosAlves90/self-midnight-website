/* @vitest-environment jsdom */
import { describe, expect, it, vi, afterEach } from "vitest";
import {
  resistanceCharacter, resistanceFixture,
} from "@/modules/encounter-session-state/application/extra-effort-resistance.fixture";
import { applyEncounterEvent } from "@/modules/encounter-state";
import { applySessionEvent } from "@/modules/session-state";
import { LocalEncounterRepository, resetLocalEncounterRepositoryForTests } from "./local-encounter-repo";

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  resetLocalEncounterRepositoryForTests();
});

describe("local recovery persistence", () => {
  it.each([
    { type: "advance-turn", expectedVersion: 3 },
    { type: "delay-turn", participantId: "caster", expectedVersion: 3 },
  ] as const)("stabilizes Diehard once on %o without returning another condition", async (event) => {
    const source = resistanceFixture(false, false);
    const state = applyEncounterEvent(source.state, { type: "advance-turn" }).state;
    let session = source.session!;
    for (const [id, conditionId, label, origin] of [
      ["dying-at-start", "moribundo", "Moribundo", "damage-resistance"],
      ["independent-fatigue", "incapacitado", "Incapacitado", "extra-effort-fatigue"],
    ]) session = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id, conditionId, label, participantId: "target", components: ["condition"], source: origin,
        ...(id === "dying-at-start" ? { failureDegrees: 2 } : {}),
      },
    }).state;
    const dying = { ...source, state, session };
    const character = resistanceCharacter();
    character.advantages = [{ id: "diehard", advantageId: "duro_de_matar", ranks: 1 }];
    localStorage.setItem("midnight-local-characters:owner-1", JSON.stringify([character]));
    localStorage.setItem("midnight-local-encounters", JSON.stringify([dying]));

    const roll = vi.spyOn(Math, "random").mockReturnValue(0);
    const admin = new LocalEncounterRepository("admin", true);
    const next = await admin.applyEvent(dying.id, event);
    expect(roll).not.toHaveBeenCalled();
    expect(next.state.round).toBe(2);
    expect(next.session?.participants.target.conditions.map(({ id }) => id)).toEqual([
      "affliction-stage", "independent-fatigue",
    ]);
    expect(next.version).toBe(4);
    const stored = localStorage.getItem("midnight-local-encounters")!;
    resetLocalEncounterRepositoryForTests();
    localStorage.setItem("midnight-local-encounters", stored);
    await expect(
      new LocalEncounterRepository("admin", true).applyEvent(dying.id, event),
    ).rejects.toThrow(/encontro mudou/i);
    const persisted = JSON.parse(localStorage.getItem("midnight-local-encounters")!)[0];
    expect(persisted.session).toEqual(next.session);
  });
});
