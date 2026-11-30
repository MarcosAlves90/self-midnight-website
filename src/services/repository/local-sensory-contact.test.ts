/* @vitest-environment jsdom */
import { afterEach, expect, it } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import { LocalEncounterRepository, resetLocalEncounterRepositoryForTests } from "./local-encounter-repo";

afterEach(() => {
  localStorage.clear();
  resetLocalEncounterRepositoryForTests();
});

it("keeps contact hidden from other players, not durable in browser-local plaintext", async () => {
  const { encounter: state, session, actor, holder } = disarmFixture();
  actor.powers = [{ id: "mental", name: "Contato", rank: 1, modifiers: [], descriptors: [],
    effects: EFFECTS.filter(({ id }) => id === "comunicacao"),
    effectOptions: { comunicacao: { encounterSensoryScope: "mental" } } },
    { id: "remote", name: "Sentido Remoto", rank: 1, modifiers: [], descriptors: [],
      effects: EFFECTS.filter(({ id }) => id === "sentido-remoto"),
      effectOptions: { "sentido-remoto": { encounterSensoryScope: "visual", ppCost: 2 } } }];
  const base = { id: state.id, adminId: "gm", title: "Teste", participantUserIds: ["actor", "holder", "other"],
    state, session, status: "active", version: 4, createdAt: new Date(0), updatedAt: new Date(0) };
  localStorage.setItem("midnight-local-characters:actor", JSON.stringify([actor]));
  localStorage.setItem("midnight-local-characters:holder", JSON.stringify([holder]));
  localStorage.setItem("midnight-local-encounters", JSON.stringify([base]));
  const gm = new LocalEncounterRepository("gm", true);
  const command = { kind: "communicate", actorId: "actor", targetId: "holder", powerId: "mental",
    expectedVersion: 4, accepts: true, sharedLanguage: true, channel: "clear", message: "Segredo local" } as const;
  await expect(new LocalEncounterRepository("actor", false).executeSensoryAction(state.id, command)).rejects.toThrow(/administrador/);
  expect((await gm.executeSensoryAction(state.id, command)).outcome)
    .toEqual({ kind: "communication", text: "Segredo local" });
  await expect(gm.executeSensoryAction(state.id, command)).rejects.toThrow(/mudou/);
  expect(await new LocalEncounterRepository("other", false).listSensoryReceipts(state.id, [5])).toEqual([]);
  expect(await new LocalEncounterRepository("global-admin", true).listSensoryReceipts(state.id, [5])).toEqual([]);
  for (const party of ["actor", "holder"]) {
    expect(await new LocalEncounterRepository(party, false).listSensoryReceipts(state.id, [4, 5]))
      .toMatchObject([{ encounterVersion: 5, outcome: { text: "Segredo local" } }]);
  }
  expect(localStorage.getItem("midnight-local-encounters")).not.toContain("Segredo local");
  expect(JSON.parse(localStorage.getItem("midnight-local-encounters")!)[0].version).toBe(5);
  await gm.executeSensoryAction(state.id, { kind: "set-remote-origin", actorId: "actor", powerId: "remote",
    expectedVersion: 5, origin: { x: 58, y: 0 } });
  const persisted = JSON.parse(localStorage.getItem("midnight-local-encounters")!)[0];
  expect(persisted.version).toBe(6);
  expect(persisted.session.participants.actor.conditions).toEqual([]);
  expect(persisted.session.participants.actor.activeSensoryDefense).toBeUndefined();
  expect(JSON.stringify(persisted)).not.toContain('"origin"');
});
