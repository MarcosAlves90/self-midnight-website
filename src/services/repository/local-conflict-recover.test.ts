// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import { applySessionEvent } from "@/modules/session-state";
import type { EncounterDocument } from "./encounter-repo";
import { LocalEncounterRepository, resetLocalEncounterRepositoryForTests } from "./local-encounter-repo";

const storage = "midnight-local-encounters";
afterEach(() => { localStorage.clear(); resetLocalEncounterRepositoryForTests(); });
const load = (): EncounterDocument => (JSON.parse(localStorage.getItem(storage)!) as EncounterDocument[])[0];

it("persists Recover across real local repository reload, removes the defense guard at its next turn, and rejects replay", async () => {
  const { encounter: state, session: initial } = disarmFixture();
  const session = applySessionEvent(initial, { type: "apply-condition", condition: {
    id: "effort", participantId: "actor", conditionId: "fatigado", components: ["condition"], label: "Fatigado",
  } }).state;
  const document: EncounterDocument = { id: state.id, state, session, title: "Conflict",
    status: "active", version: 4, adminId: "gm", participantUserIds: ["actor", "holder"],
    createdAt: new Date(0), updatedAt: new Date(0) };
  localStorage.setItem(storage, JSON.stringify([document]));
  const choice = { type: "recover-in-conflict", participantId: "actor", expectedVersion: 4, choice: "fatigue" } as const;
  const acted = await new LocalEncounterRepository("actor", false).applyEvent(state.id, choice);
  expect(acted.version).toBe(5);
  const raw = localStorage.getItem(storage)!;
  resetLocalEncounterRepositoryForTests();
  localStorage.setItem(storage, raw);
  expect(load().state.recoverUsedByParticipant?.actor?.consequenceId).toBe("effort");
  expect(load().session?.participants.actor.recoverDefenseGuard).toBe(true);
  await expect(new LocalEncounterRepository("actor", false).applyEvent(state.id, choice)).rejects.toThrow(/mudou/);
  expect(localStorage.getItem(storage)).toBe(raw);

  const master = new LocalEncounterRepository("gm", true);
  await master.applyEvent(state.id, { type: "advance-turn" });
  expect(load().session?.participants.actor.recoverDefenseGuard).toBe(true);
  for (let attempts = 0; load().state.activeParticipantId !== "actor" && attempts < 4; attempts++)
    await master.applyEvent(state.id, { type: "advance-turn" });
  const reopened = load();
  expect(reopened.state.activeParticipantId).toBe("actor");
  expect(reopened.session?.participants.actor.recoverDefenseGuard).toBeUndefined();
  expect(reopened.state.recoverUsedByParticipant?.actor?.consequenceId).toBe("effort");
  await expect(new LocalEncounterRepository("actor", false).applyEvent(state.id, {
    ...choice, expectedVersion: reopened.version,
  })).rejects.toThrow(/uso único/);
});
