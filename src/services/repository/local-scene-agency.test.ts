// @vitest-environment jsdom
import { protectionAgencyCases, protectionAgencyFixture } from "@/test/fixtures/protection-agency";
import { afterEach, expect, it } from "vitest";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import { getActiveSceneTransformation } from "@/modules/encounter-session-state/application/execute-scene-agency";
import { applySessionEvent } from "@/modules/session-state";
import { LocalEncounterRepository, resetLocalEncounterRepositoryForTests } from "./local-encounter-repo";
import type { EncounterDocument } from "./encounter-repo";

afterEach(() => { localStorage.clear(); resetLocalEncounterRepositoryForTests(); });

it("applies and persists a source-bound appearance in the actual local repository without changing the sheet", async () => {
  const { encounter: state, session: start, actor } = disarmFixture();
  const session = applySessionEvent(start, { type: "apply-condition", condition: {
    id: "change", participantId: "actor", label: "Transformado", conditionId: "transformado", components: ["condition"],
    source: "power:reference", duration: { kind: "rounds", remaining: 1 },
  } }).state;
  const record: EncounterDocument = { id: state.id, title: "Transformado", state, session, status: "active",
    version: 4, adminId: "gm", participantUserIds: ["actor", "holder"], createdAt: new Date(0), updatedAt: new Date(0) };
  const personKey = "midnight-local-characters:actor";
  const sceneKey = "midnight-local-encounters";
  const original = JSON.stringify([actor]);
  localStorage.setItem(personKey, original);
  localStorage.setItem(sceneKey, JSON.stringify([record]));
  const event = { type: "manage-scene-transformation", operation: "show", conditionInstanceId: "change", participantId: "actor",
    expectedVersion: 4, appearance: "Estátua de pedra" } as const;
  await expect(new LocalEncounterRepository("actor", false).applyEvent(record.id, event)).rejects.toThrow(/mestre/);
  await expect(new LocalEncounterRepository("stranger", true).applyEvent(record.id, event)).rejects.toThrow(/mestre/);
  const saved = await new LocalEncounterRepository("gm", true).applyEvent(record.id, event);
  expect(saved.version).toBe(5);
  expect(saved.state.participants).toEqual(record.state.participants);
  expect(localStorage.getItem(personKey)).toBe(original);
  const [reopened] = JSON.parse(localStorage.getItem(sceneKey)!) as EncounterDocument[];
  expect(getActiveSceneTransformation(reopened.state, reopened.session!, "actor")).toMatchObject({
    appearance: event.appearance, conditionInstanceId: "change", refereeId: "gm",
  });
  const clean = applySessionEvent(reopened.session!, { type: "remove-condition", participantId: "actor", conditionInstanceId: "change" }).state;
  expect(getActiveSceneTransformation(reopened.state, clean, "actor")).toBeUndefined();
});

it.each(protectionAgencyCases)("does not persist $operation while $conditionId locally", async ({ conditionId, operation }) => {
  const { document, event } = protectionAgencyFixture(conditionId, operation);
  const sceneKey = "midnight-local-encounters";
  const original = JSON.stringify([document]);
  localStorage.setItem(sceneKey, original);
  const repository = new LocalEncounterRepository("actor", false);
  await expect(repository.applyEvent(document.id, event)).rejects.toThrow(/Ação imposta/);
  await expect(new LocalEncounterRepository("gm", true).applyEvent(document.id, event)).rejects.toThrow(/Ação imposta/);
  expect(localStorage.getItem(sceneKey)).toBe(original);

  resetLocalEncounterRepositoryForTests();
  const session = applySessionEvent(document.session!, {
    type: "remove-condition", participantId: "actor", conditionInstanceId: "imposed",
  }).state;
  localStorage.setItem(sceneKey, JSON.stringify([{ ...document, session }]));
  const saved = await new LocalEncounterRepository("actor", false).applyEvent(document.id, event);
  expect(saved.version).toBe(8);
  const [reopened] = JSON.parse(localStorage.getItem(sceneKey)!) as EncounterDocument[];
  expect(reopened.session!.participants.actor?.protectionReceipts?.commands).toHaveLength(1);
});
