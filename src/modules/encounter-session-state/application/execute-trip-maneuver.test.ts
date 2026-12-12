import { setEncounterSecondChanceApproval } from "@/modules/encounter-state/domain/second-chance-approvals";
import { describe, expect, it, vi } from "vitest";
import { INITIAL_ATTRIBUTES } from "@/lib/character/attributes";
import type { CharacterDocument } from "@/lib/types/character";
import { applyEncounterEvent, createEncounterState } from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import { executeTripManeuver } from "./execute-trip-maneuver";

const defaultRequest = { participantId: "actor", targetId: "target", landing: { x: 0, y: 5 } };

function sheet(userId: string, improved = false): CharacterDocument {
  const actor = userId === "owner";
  return {
    id: `sheet-${userId}`, userId, createdAt: new Date(0), updatedAt: new Date(0), version: 1,
    identity: { name: userId, heroName: userId } as CharacterDocument["identity"],
    attributes: INITIAL_ATTRIBUTES.map((row) => ({
      ...row,
      value: ({ LUT: actor ? 4 : 0, FOR: actor ? 1 : 8, AGI: actor ? 5 : 0 } as Record<string, number>)[row.id] ?? 0,
    })),
    skills: [], powers: [],
    advantages: improved ? [{ id: "trip", advantageId: "derrubar_aprimorado", ranks: 1 }] : [],
    status: { powerLevel: 10, extraPoints: 0 },
    defenses: { aparar: 0, esquiva: 0, fortitude: 0, resistencia: 0, vontade: 0 },
    customDescriptors: [],
  };
}

function fixture() {
  let scene = createEncounterState("mock-trip");
  let session = createSessionState();
  for (const [id, userId, x, initiative] of [
    ["actor", "owner", 0, 20], ["target", "defender", 5, 10],
  ] as const) {
    scene = applyEncounterEvent(scene, {
      type: "add-participant",
      participant: { id, label: id, userId, characterId: `sheet-${userId}`, position: { x, y: 0 }, initiative },
    }).state;
    session = applySessionEvent(session, { type: "register-participant", participantId: id, kind: "character" }).state;
  }
  const encounter = applyEncounterEvent(scene, { type: "start-encounter" }).state;
  return { encounter, session };
}

function dice(...rolls: number[]) {
  return vi.fn(() => {
    const roll = rolls.shift();
    if (roll === undefined) throw new Error("Unexpected extra roll");
    return roll;
  });
}

describe("Trip in the fictional tabletop encounter", () => {
  it("supports automatic defense for the tabletop owner default even with Improved Trip", () => {
    const { encounter, session } = fixture();
    const roll = dice(20, 20, 1);
    expect(() =>
      executeTripManeuver(encounter, session, defaultRequest, sheet("owner", true), sheet("defender"), roll),
    ).toThrow(/Aprimorado/);
    expect(roll).not.toHaveBeenCalled();
    const result = executeTripManeuver(encounter, session, defaultRequest, sheet("owner", true), sheet("defender"), roll,
      { automaticDefense: true });
    expect(result.encounter.lastTrip?.defenderSkill).toBe("ATLETISMO");
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
  });

  it("spends only the attacker's one standard after a miss, with no opposition or movement", () => {
    const { encounter, session } = fixture();
    const roll = dice(5);
    const result = executeTripManeuver(encounter, session, defaultRequest, sheet("owner"), sheet("defender"), roll);
    expect(result.encounter.lastTrip).toMatchObject({ outcome: "miss", attackTotal: 7 });
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(result.encounter.participants.target.position).toEqual({ x: 5, y: 0 });
    expect(result.session.participants.target.conditions).toEqual([]);
    expect(roll).toHaveBeenCalledTimes(1);
  });

  it("takes the better bonus on both sides and persists prone at the declared valid destination", () => {
    const { encounter, session } = fixture();
    const result = executeTripManeuver(encounter, session, defaultRequest, sheet("owner"), sheet("defender"), dice(12, 16, 2));
    expect(result.encounter.lastTrip).toMatchObject({
      outcome: "tripped", attackTotal: 14, attackerSkill: "ACRO", defenderSkill: "ATLETISMO",
    });
    expect(result.encounter.participants.target.position).toEqual(defaultRequest.landing);
    expect(result.session.participants.target.conditions).toEqual([
      expect.objectContaining({ conditionId: "prone", duration: { kind: "until-recovery" } }),
    ]);
    expect(encounter.participants.target.position).toEqual({ x: 5, y: 0 });
    expect(session.participants.target.conditions).toEqual([]);
  });

  it("uses the Improved Trip attack total and the opponent skill picked before rolling", () => {
    const { encounter, session } = fixture();
    const result = executeTripManeuver(encounter, session, {
      ...defaultRequest, defenderSkill: "acrobatics",
    }, sheet("owner", true), sheet("defender"), dice(6, 9, 12));
    expect(result.encounter.lastTrip).toMatchObject({
      outcome: "tripped", attackTotal: 10, attackerSkill: "ACRO", defenderSkill: "ACRO",
    });
  });

  it("allows exactly one elected response after a failed ordinary opposed check", () => {
    const { encounter, session } = fixture();
    const counterLanding = { x: 5, y: 5 };
    const roll = dice(12, 2, 16, 18, 2);
    const result = executeTripManeuver(encounter, session, { ...defaultRequest, counterLanding },
      sheet("owner"), sheet("defender"), roll);
    expect(result.encounter.lastTrip).toMatchObject({ outcome: "counter-tripped" });
    expect(result.encounter.participants.actor.position).toEqual(counterLanding);
    expect(result.session.participants.actor.conditions[0]).toMatchObject({ conditionId: "prone" });
    expect(result.session.participants.target.conditions).toEqual([]);
    expect(roll).toHaveBeenCalledTimes(5);
  });

  it("rejects an invalid landing and a counter on Improved Trip before dice or state changes", () => {
    const { encounter, session } = fixture();
    const roll = dice();
    expect(() => executeTripManeuver(encounter, session, { ...defaultRequest, landing: { x: 500, y: 3 } },
      sheet("owner"), sheet("defender"), roll)).toThrow(/adjacente/);
    expect(() => executeTripManeuver(encounter, session, { ...defaultRequest, defenderSkill: "athlon" as "athletics" },
      sheet("owner", true), sheet("defender"), roll)).toThrow(/Aprimorado/);
    expect(() => executeTripManeuver(encounter, session, {
      ...defaultRequest, defenderSkill: "acrobatics", counterLanding: { x: 5, y: 5 },
    }, sheet("owner", true), sheet("defender"), roll)).toThrow(/Aprimorado/);
    expect(() => executeTripManeuver(encounter, session, { ...defaultRequest, defenderSkill: "athletics" },
      sheet("owner"), sheet("defender"), roll)).toThrow(/Aprimorado/);
    expect(roll).not.toHaveBeenCalled();
    expect(encounter.actionsByParticipant.actor.standard).toBe(1);
  });
});

it("retries the approved failed Trip defense once before applying movement or conditions", () => {
  const { encounter, session } = fixture();
  const focus = { kind: "maneuver", maneuver: "trip" } as const;
  const target = { ...sheet("defender"), advantages: [{
    id: "focus", advantageId: "segunda_chance", ranks: 1, secondChanceFocuses: [focus],
  }] };
  const approved = setEncounterSecondChanceApproval(encounter, "target", target, focus, true);
  const roll = dice(12, 16, 2, 18);
  const opposed = executeTripManeuver(approved, session, defaultRequest, sheet("owner"), target, roll);
  expect(opposed.encounter.lastTrip?.outcome).toBe("resisted");
  expect(opposed.session.participants.target.conditions).toEqual([]);
  expect(opposed.encounter.participants.target.position).toEqual({ x: 5, y: 0 });
  expect(roll).toHaveBeenCalledTimes(4);
});

it("presents the actor die after Defender consumes an earlier die", () => {
  const { encounter, session } = fixture();
  const defending = { ...encounter, participants: { ...encounter.participants,
    target: { ...encounter.participants.target, defending: true as const } } };
  const observed = vi.fn();
  const roll = dice(2, 20, 16, 2);
  executeTripManeuver(defending, session, defaultRequest, sheet("owner"), sheet("defender"), roll,
    { observeOwnAttackFace: observed });
  expect(roll).toHaveBeenCalledTimes(4);
  expect(observed.mock.calls).toEqual([[20]]);
});
