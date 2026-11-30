import { expect, it } from "vitest";
import { applyEncounterEvent } from "@/modules/encounter-state";
import { applySessionEvent, type SessionState } from "@/modules/session-state";
import { executeSceneAgency, getActiveSceneTransformation, reconcileSceneTransformations, type SceneAgencyCommand } from "./execute-scene-agency";
import { disarmFixture } from "./unarmed-disarm.test-fixture";

const action = { type: "confirm-imposed-scene-action", participantId: "actor", conditionInstanceId: "control-1",
  controllerId: "holder", expectedVersion: 4, action: "defend" } as const;
const form = { type: "manage-scene-transformation", participantId: "actor", conditionInstanceId: "change-1",
  expectedVersion: 4, operation: "show", appearance: "Estátua coberta de hera" } as const;
function add(session: SessionState, id: string, conditionId: string, actorId = "actor", origin = "power:first") {
  return applySessionEvent(session, { type: "apply-condition", condition: {
    id, participantId: actorId, conditionId, label: conditionId, source: origin, components: ["condition"],
  } }).state;
}
function remove(session: SessionState, conditionInstanceId: string) {
  return applySessionEvent(session, { type: "remove-condition", participantId: "actor", conditionInstanceId }).state;
}

it("blocks ordinary voluntary actions, but the exact GM-confirmed Compelled move spends only the standard option", () => {
  const { encounter, session } = disarmFixture();
  const affected = add(session, "control-1", "compelled");
  expect(() => applyEncounterEvent(encounter, { type: "begin-defend", participantId: "actor" }, affected)).toThrow(/mestre/);
  const moved = executeSceneAgency(encounter, affected, 4, { ...action, action: "move" }, "gm");
  expect(moved.actionsByParticipant.actor).toMatchObject({ standard: 0, move: 0 });
  expect(moved.participants.actor.position).toEqual(encounter.participants.actor.position);
  expect(moved.lastImposedAction).toMatchObject({ action: "move", round: 1, kind: "compelled", refereeId: "gm",
    participantId: "actor", controllerId: "holder", origin: "power:first", conditionInstanceId: "control-1" });
  expect(() => executeSceneAgency(moved, affected, 4, action, "gm")).toThrow(/única/);
  expect(executeSceneAgency(moved, affected, 4, { ...action, action: "free" }, "gm").actionsByParticipant.actor)
    .toEqual(moved.actionsByParticipant.actor);
  expect(affected.participants.actor.conditions).toHaveLength(1);
});

it("Controlled supersedes Compelled without changing the owner's identity or granting an extra movement action", () => {
  const { encounter, session } = disarmFixture();
  const controlled = add(add(session, "control-1", "compelled"), "control-2", "controlled", "actor", "power:second");
  expect(() => executeSceneAgency(encounter, controlled, 4, action, "gm")).toThrow(/prevalente/);
  const next = executeSceneAgency(encounter, controlled, 4, { ...action, conditionInstanceId: "control-2" }, "gm");
  expect(next.participants.actor).toMatchObject({ userId: "actor", characterId: "char-actor", defending: true });
  expect(next.actionsByParticipant.actor).toMatchObject({ standard: 0, move: 1 });
  expect(next.lastImposedAction).toMatchObject({ origin: "power:second", kind: "controlled" });
  expect(() => executeSceneAgency(next, controlled, 4, action, "gm")).toThrow();
  expect(() => executeSceneAgency(next, controlled, 5, { ...action, conditionInstanceId: "control-2" }, "gm")).toThrow(/versão/);
});

it("respects the typed Affliction controller, turn, and other physical conditions", () => {
  const { encounter, session } = disarmFixture();
  const afflicted = applySessionEvent(session, { type: "apply-condition", condition: {
    id: "control-1", participantId: "actor", conditionId: "controlled", label: "Controlado", source: "power:test",
    components: ["condition"], stage: 3,
    controlAfflictionResistance: { actorId: "holder", groupId: "control-1", difficulty: 14, effectId: "aflicao",
      save: "vontade", descriptors: ["mental"] },
  } }).state;
  expect(() => executeSceneAgency(encounter, afflicted, 4, { ...action, controllerId: "object" }, "gm")).toThrow(/impondo/i);
  const later = applyEncounterEvent(encounter, { type: "advance-turn" }, afflicted).state;
  expect(() => executeSceneAgency(later, afflicted, 4, action, "gm")).toThrow(/turno/);
  const immobile = add(afflicted, "floor", "imovel");
  expect(() => executeSceneAgency(encounter, immobile, 4, { ...action, action: "move" }, "gm")).toThrow(/imóvel/);
  const forbidden = add(afflicted, "stopped-1", "stunned");
  expect(() => executeSceneAgency(encounter, forbidden, 4, action, "gm")).toThrow(/stunned/);
  expect(executeSceneAgency(encounter, afflicted, 4, action, "gm").participants.actor.defending).toBe(true);
});

it("reverts a source-bound appearance without rewriting the sheet, budget, or any unrelated condition", () => {
  const { encounter, session } = disarmFixture();
  let afflicted = add(add(session, "change-1", "transformed"), "change-2", "transformed", "actor", "power:second");
  const changed = executeSceneAgency(encounter, afflicted, 4, form, "gm");
  expect(changed.participants).toEqual(encounter.participants);
  expect(changed.actionsByParticipant).toEqual(encounter.actionsByParticipant);
  const reloaded = JSON.parse(JSON.stringify(changed)) as typeof encounter;
  expect(getActiveSceneTransformation(reloaded, afflicted, "actor")).toMatchObject({ appearance: form.appearance,
    conditionInstanceId: "change-1", refereeId: "gm", origin: "power:first" });
  expect(() => executeSceneAgency(changed, afflicted, 4, { ...form, conditionInstanceId: "change-2" }, "gm")).toThrow(/origem/);
  afflicted = remove(afflicted, "change-1");
  expect(getActiveSceneTransformation(reloaded, afflicted, "actor")).toBeUndefined();
  const settled = reconcileSceneTransformations(reloaded, afflicted);
  expect(settled.sceneTransformations).toBeUndefined();
  expect(getActiveSceneTransformation(settled, add(afflicted, "change-1", "transformed"), "actor")).toBeUndefined();
  expect(afflicted.participants.actor.conditions.map(({ id }) => id)).toEqual(["change-2"]);
  const second = executeSceneAgency(reloaded, afflicted, 4, { ...form, conditionInstanceId: "change-2", appearance: "Outra forma" }, "gm");
  const end: SceneAgencyCommand = { type: "manage-scene-transformation", operation: "end", expectedVersion: 4,
    participantId: "actor", conditionInstanceId: "change-2" };
  const reverted = executeSceneAgency(second, afflicted, 4, end, "gm");
  expect(getActiveSceneTransformation(reverted, afflicted, "actor")).toBeUndefined();
  expect(afflicted.participants.actor.conditions).toHaveLength(1);
});
