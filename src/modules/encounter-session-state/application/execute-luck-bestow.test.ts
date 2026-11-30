import { expect, it } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import { executeLuckBestow, type LuckBestowCommand } from "./execute-luck-bestow";
import { disarmFixture } from "./unarmed-disarm.test-fixture";

const power = { id: "luck", name: "Sorte", rank: 1, effects: EFFECTS.filter(({ id }) => id === "controle-sorte"),
  modifiers: [], descriptors: [], effectOptions: { "controle-sorte": { luckControlOption: "bestow" } } };
const command: LuckBestowCommand = {
  type: "bestow-hero-point", participantId: "actor", powerId: "luck", targetId: "holder", expectedVersion: 8, perceptionConfirmed: true,
};

it("conserves hero points outside the donor's turn and allows just one donation per recipient per round", () => {
  const { encounter, session, actor } = disarmFixture();
  const state = { ...encounter, activeParticipantId: "holder" };
  const next = executeLuckBestow(state, session, 8, command, { ...actor, powers: [power] });
  expect(next.encounter).toBe(state);
  expect(next.session.participants.actor.heroPoints).toBe(0);
  expect(next.session.participants.holder.heroPoints).toBe(2);
  expect(next.session.participants.actor.luckBestowReceipt).toEqual({ round: state.round, recipients: ["holder"] });
  expect(() => executeLuckBestow(state, next.session, 8, command, { ...actor, powers: [power] })).toThrow(/já recebeu/);
  expect(() => executeLuckBestow(state, next.session, 9, command, { ...actor, powers: [power] })).toThrow(/mudou/);
  expect(session.participants.actor.heroPoints).toBe(1);
  expect(() => executeLuckBestow(state, session, 8, command, actor)).toThrow(/fonte/);
});

it("requires encounter GM and refuses a fake recipient or a missing perception confirmation", async () => {
  const { encounter, session, actor } = disarmFixture();
  const { parseEncounterEvent } = await import("@/app/api/encounters/encounter-api");
  const { assertEncounterEventAuthorized } = await import("@/modules/encounter-state/application/encounter-event-policy");
  expect(parseEncounterEvent({ event: command })).toEqual(command);
  expect(() => parseEncounterEvent({ event: { ...command, perceptionConfirmed: false } })).toThrow(/percepção/);
  expect(() => assertEncounterEventAuthorized({ event: command, actorId: "actor", isAdministrator: false,
    adminId: "gm", participantUserIds: ["actor", "holder"], state: encounter })).toThrow(/mestre/);
  expect(() => executeLuckBestow(encounter, session, 8, { ...command, targetId: "object" }, { ...actor, powers: [power] })).toThrow(/duas fichas/);
});
