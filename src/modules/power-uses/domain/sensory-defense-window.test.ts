import { expect, it } from "vitest";
import { projectCharacterDefenses } from "@/modules/character-defense";
import { applySessionEvent } from "@/modules/session-state";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import { reconcileSensoryDefenseWindows, setSensoryDefenseWindow } from "./sensory-defense-window";

it("halves actual active defenses and preserves other conditions after expiry", () => {
  const { session, encounter, actor } = disarmFixture();
  actor.defenses = { aparar: 8, esquiva: 0, fortitude: 0, resistencia: 0, vontade: 0 };
  const parry = (value: typeof session) => projectCharacterDefenses({
    attributes: actor.attributes, defenses: actor.defenses, session: value, participantId: "actor",
  }).aparar.total;
  const active = setSensoryDefenseWindow(session, "actor", { powerId: "remote", maintainedRound: 1 });
  expect(parry(active)).toBe(Math.ceil(parry(session) / 2));
  const withOther = applySessionEvent(active, { type: "apply-condition", condition: {
    id: "independent", participantId: "actor", label: "Vulnerável", conditionId: "vulneravel", components: ["condition"],
  } }).state;
  const recovered = reconcileSensoryDefenseWindows({ ...encounter, round: 2,
    completedTurnRoundByParticipant: { actor: 2 } }, withOther);
  expect(recovered.participants.actor.activeSensoryDefense).toBeUndefined();
  expect(recovered.participants.actor.conditions.map((row) => row.id)).toEqual(["independent"]);
  expect(parry(recovered)).toBe(parry(active));
});

it("drops the defensive posture when the caster can no longer sustain it", () => {
  const { session, encounter } = disarmFixture();
  const active = setSensoryDefenseWindow(session, "actor", { powerId: "remote", maintainedRound: 1 });
  const blocked = applySessionEvent(active, { type: "apply-condition", condition: {
    id: "incap", participantId: "actor", label: "Incapacitado", conditionId: "incapacitado", components: ["condition"],
  } }).state;
  expect(reconcileSensoryDefenseWindows(encounter, blocked).participants.actor.conditions.map((c) => c.id))
    .toEqual(["incap"]);
});
