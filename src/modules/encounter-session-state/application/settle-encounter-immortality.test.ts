import { expect, it, vi } from "vitest";
import { applySessionEvent } from "@/modules/session-state";
import { applyEncounterEvent } from "@/modules/encounter-state";
import { EFFECTS } from "@/lib/powers/effects";
import { disarmFixture } from "./unarmed-disarm.test-fixture";
import { settleEncounterImmortality, settleLocalEncounterImmortality } from "./settle-encounter-immortality";

function setup(rank: number, limited = false) {
  const { encounter, session, holder } = disarmFixture();
  const dead = applySessionEvent(session, {
    type: "apply-condition",
    condition: { id: "death", conditionId: "morto", label: "Morto", participantId: "holder",
      components: ["condition"], source: "damage-resistance" },
  }).state;
  const sheet = { ...holder, powers: [{
    id: "immortal", name: "Immortality", rank, descriptors: [],
    effects: EFFECTS.filter(({ id }) => id === "imortalidade"),
    modifiers: limited ? [{ id: "m", modifierId: "limitado", modifier: {
      id: "limitado", name: "Limited", type: "falha" as const, costPerRank: -1, description: "",
    } }] : [],
  }] };
  const loadSheet = vi.fn(async () => sheet);
  return { encounter, session, dead, loadSheet };
}

it("schedules from a new death and returns rank 20 at the next round, not the next turn", async () => {
  const f = setup(20);
  const state = { ...f.encounter, initiativeOrder: ["holder", "actor", "object"], activeParticipantId: "holder" };
  let current = await settleEncounterImmortality({
    before: state, after: state, previousSession: f.session, session: f.dead, loadSheet: f.loadSheet,
  });
  expect(current.encounter.immortality?.pending[0]).toMatchObject({ deathConditionId: "death", due: { dueRound: 2 } });
  for (const active of ["actor", "object"]) {
    const next = applyEncounterEvent(current.encounter, { type: "advance-turn" }, current.session).state;
    current = await settleEncounterImmortality({
      before: current.encounter, after: next, previousSession: current.session, session: current.session, loadSheet: f.loadSheet,
    });
    expect(current.encounter.activeParticipantId).toBe(active);
    expect(current.encounter.round).toBe(1);
    expect(current.session.participants.holder.heroPoints).toBe(1);
  }
  const snapshot = JSON.parse(JSON.stringify(current.encounter)) as typeof state;
  const roundTwo = await settleEncounterImmortality({
    before: snapshot, after: applyEncounterEvent(snapshot, { type: "advance-turn" }, current.session).state,
    previousSession: current.session, session: current.session, loadSheet: f.loadSheet,
  });
  expect(roundTwo.encounter.round).toBe(2);
  expect(roundTwo.encounter.activeParticipantId).toBe("holder");
  expect(roundTwo.session.participants.holder.heroPoints).toBe(0);
  expect(roundTwo.session.participants.holder.conditions).toEqual([]);
  expect(roundTwo.encounter.immortality?.pending).toEqual([]);
});

it("does not reconstruct old deaths and never returns a limited occurrence before clearance", async () => {
  const f = setup(19, true);
  const old = await settleEncounterImmortality({
    before: f.encounter, after: f.encounter, previousSession: f.dead, session: f.dead, loadSheet: f.loadSheet,
  });
  expect(old.encounter.immortality).toBeUndefined();
  expect(f.loadSheet).not.toHaveBeenCalled();
  const start = await settleEncounterImmortality({
    before: f.encounter, after: f.encounter, previousSession: f.session, session: f.dead, loadSheet: f.loadSheet,
  });
  const input = { before: start.encounter, after: start.encounter,
    previousSession: start.session, session: start.session, loadSheet: f.loadSheet };
  expect((await settleEncounterImmortality({ ...input, change: { sceneElapsed: 6 } })).session).toBe(start.session);
  await expect(settleEncounterImmortality({ ...input, change: {
    limitationClearance: { participantId: "holder", deathConditionId: "other death" },
  } })).rejects.toThrow();
  const approved = await settleEncounterImmortality({ ...input, change: {
    sceneElapsed: 6, limitationClearance: { participantId: "holder", deathConditionId: "death" },
  } });
  expect(approved.encounter.immortality?.pending).toEqual([]);
  expect(approved.session.participants.holder.heroPoints).toBe(0);
});

it.each(["local", "hosted"] as const)("returns a due character at the same clock when the %s sheet becomes available again", async (mode) => {
  const f = setup(19);
  const sheet = await f.loadSheet();
  let available = true;
  const run = (input: Omit<Parameters<typeof settleEncounterImmortality>[0], "loadSheet">) =>
    mode === "local"
      ? settleLocalEncounterImmortality({ ...input, loadSheet: () => available ? sheet : null })
      : settleEncounterImmortality({ ...input, loadSheet: async () => available ? sheet : null });
  const death = await run({ before: f.encounter, after: f.encounter, previousSession: f.session, session: f.dead });
  available = false;
  const due = await run({ before: death.encounter, after: death.encounter, previousSession: death.session,
    session: death.session, change: { sceneElapsed: 6 } });
  expect(due.encounter.immortality?.pending).toHaveLength(1);
  available = true;
  const result = run({ before: due.encounter, after: due.encounter, previousSession: due.session, session: due.session });
  if (mode === "local") expect(result).not.toBeInstanceOf(Promise);
  const returned = await result;
  expect(returned.encounter.immortality?.clock).toEqual(due.encounter.immortality?.clock);
  expect(returned.encounter.immortality?.pending).toEqual([]);
  expect(returned.session.participants.holder.heroPoints).toBe(0);
});
