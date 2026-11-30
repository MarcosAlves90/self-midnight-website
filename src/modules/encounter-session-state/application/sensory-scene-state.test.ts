import { expect, it } from "vitest";
import { NORMAL_RANGED_SENSES } from "@/modules/encounter-state/domain/sensory-observation";
import { applySessionEvent } from "@/modules/session-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { assessEncounterSensoryPath, reconcilePrivateSensoryEffects, type PrivateSensoryEffect } from "./sensory-scene-state";
import { disarmFixture } from "./unarmed-disarm.test-fixture";

const [vision, hearing] = NORMAL_RANGED_SENSES;
const effects: readonly PrivateSensoryEffect[] = [
  { actorId: "holder", powerId: "invisible", rank: 2, maintainedRound: 1, kind: "concealment",
    concealment: { by: "sense", id: "normal-sight", level: "total" } },
  { actorId: "actor", powerId: "remote", rank: 1, maintainedRound: 1, kind: "remote", type: "visual",
    origin: { x: 58, y: 0 } },
];

function fixture() {
  const { encounter: state, session } = disarmFixture();
  const result: EncounterDocument & { session: typeof session } = {
    state, session, id: state.id, title: "Teste", status: "active", version: 2,
    adminId: "gm", participantUserIds: ["actor", "holder"], createdAt: new Date(0), updatedAt: new Date(0),
  };
  return result;
}

it("applies concealment only to the selected sense and not hearing", () => {
  const encounter = fixture();
  expect(assessEncounterSensoryPath(encounter, effects.slice(0, 1), "actor", "holder", vision, "clear").observation.state)
    .toBe("concealed");
  expect(assessEncounterSensoryPath(encounter, effects.slice(0, 1), "actor", "holder", hearing, "clear").observation.state)
    .toBe("detected");
});

it("uses the separate active remote point and never falls back to ordinary hearing there", () => {
  const encounter = fixture();
  expect(assessEncounterSensoryPath(encounter, effects.slice(1), "actor", "holder", vision, "clear"))
    .toMatchObject({ remote: true, lineOfEffect: true, observation: { state: "pinpointed" } });
  expect(assessEncounterSensoryPath(encounter, effects.slice(1), "actor", "holder", hearing, "clear").observation.state)
    .toBe("unconfirmed");
  expect(assessEncounterSensoryPath(encounter, effects.slice(1), "actor", "missing", vision, "clear").observation.state)
    .toBe("unconfirmed");
});

it("allows maintenance until the next own turn has actually completed", () => {
  const encounter = fixture();
  encounter.state = { ...encounter.state, round: 2 };
  expect(reconcilePrivateSensoryEffects(encounter, effects)).toEqual(effects);
  expect(reconcilePrivateSensoryEffects(encounter, effects, { participantId: "holder", round: 2 })).toEqual([effects[1]]);
  expect(reconcilePrivateSensoryEffects(encounter, effects, { participantId: "holder", round: 1 })).toEqual(effects);
  expect(reconcilePrivateSensoryEffects({ ...encounter, state: { ...encounter.state, round: 3 } }, effects)).toEqual([]);
});

it("does not use a projection from a character who lost the ability to sustain it", () => {
  const encounter = fixture();
  encounter.session = applySessionEvent(encounter.session, { type: "apply-condition",
    condition: { id: "gone", participantId: "holder", label: "Incapacitado",
      conditionId: "incapacitado", components: ["condition"] } }).state;
  expect(reconcilePrivateSensoryEffects(encounter, effects)).toEqual([effects[1]]);
  expect(reconcilePrivateSensoryEffects({ ...encounter, status: "ended" }, effects)).toEqual([]);
});

it("does not let a clear-path attestation override an existing exact blocker; a Perception penalty does not remove hearing", () => {
  const encounter = fixture();
  encounter.state = { ...encounter.state, perceptionBlockers: [{ participantId: "actor", sense: "visual" }] };
  expect(assessEncounterSensoryPath(encounter, [], "actor", "holder", vision, "clear").observation.state).toBe("unconfirmed");
  expect(assessEncounterSensoryPath(encounter, [], "actor", "holder", hearing, "clear").observation.state).toBe("detected");
  encounter.session = applySessionEvent(encounter.session, { type: "apply-condition",
    condition: { id: "perception", participantId: "actor", conditionId: "perception-disabled", label: "Percepção: penalidade de −5",
      components: ["condition"] } }).state;
  expect(assessEncounterSensoryPath(encounter, [], "actor", "holder", hearing, "clear").observation.state).toBe("detected");
});

it("cannot counter Blind using an improved sight; normal hearing remains available", () => {
  const encounter = fixture();
  encounter.session = applySessionEvent(encounter.session, { type: "apply-condition",
    condition: { id: "blind-source", participantId: "actor", conditionId: "blind", label: "Cego",
      components: ["condition"] } }).state;
  const counters = { ...vision, countersConcealment: true };
  expect(assessEncounterSensoryPath(encounter, [], "actor", "holder", counters, "clear").observation.state).toBe("concealed");
  expect(assessEncounterSensoryPath(encounter, [], "actor", "holder", hearing, "clear").observation.state).toBe("detected");
});
