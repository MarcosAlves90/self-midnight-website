import { describe, expect, it } from "vitest";
import {
  applyEncounterEvent,
  createEncounterState,
  declarePowerAttackManeuver,
} from "./encounter-state";
import type { EncounterEvent } from "./types";
import { applySessionEvent, createSessionState } from "../../session-state";

const vehicleProfile = {
  kind: "vehicle" as const,
  size: "medium" as const,
  strength: 0,
  speed: [{ mode: "ground" as const, effectId: "speed", rank: 5 }],
  defense: 0,
  toughness: 5,
};

const vehicleOperator = {
  skill: {
    id: "VEICULOS",
    name: "Veículos",
    attribute: "DES",
    value: 8,
    others: 2,
    onlyTrained: true,
  },
  attribute: {
    id: "DES",
    name: "Destreza",
    abbreviation: "DES",
    color: "#000",
    value: 4,
    type: "attribute" as const,
  },
};

function startedState(participantIds: readonly string[]) {
  let state = createEncounterState("encounter-vehicle-session-check");
  participantIds.forEach((id, index) => {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: {
        id,
        userId: `user-${id}`,
        characterId: `character-${id}`,
        label: id,
        initiative: 20 - index * 10,
        position: { x: index * 1200, y: 0 },
        vehicleAssetId: `vehicle-${id}`,
        vehicleLabel: `Veículo ${id}`,
        vehicleProfile,
        vehicleOperator,
      },
    }).state;
  });
  return applyEncounterEvent(state, { type: "start-encounter" }).state;
}

function sessionFor(
  participantIds: readonly string[],
  absentDexterity: readonly string[] = [],
  impaired: readonly string[] = [],
) {
  let session = createSessionState();
  for (const participantId of participantIds) {
    session = applySessionEvent(session, {
      type: "register-participant",
      participantId,
      kind: "character",
      ...(absentDexterity.includes(participantId)
        ? { absentAbilities: ["DES"] }
        : {}),
    }).state;
    if (impaired.includes(participantId)) {
      session = applySessionEvent(session, {
        type: "apply-condition",
        condition: {
          id: `impaired-${participantId}`,
          participantId,
          conditionId: "impaired",
          label: "Debilitado",
          components: ["check"],
        },
      }).state;
    }
  }
  return session;
}

function applyWithSession(
  state: ReturnType<typeof startedState>,
  event: EncounterEvent,
  session: ReturnType<typeof createSessionState>,
) {
  return Reflect.apply(applyEncounterEvent, undefined, [
    state,
    event,
    session,
  ]) as ReturnType<typeof applyEncounterEvent>;
}

describe("vehicle checks with encounter session state", () => {
  it("records an automatic failure for a vehicle maneuver when Dexterity is absent", () => {
    const state = startedState(["pilot"]);
    const session = sessionFor(["pilot"], ["pilot"]);
    const position = state.participants.pilot.position;

    const result = applyWithSession(
      state,
      {
        type: "vehicle-maneuver",
        participantId: "pilot",
        mode: "ground",
        maneuverId: "tight-turn",
        position: { x: 1, y: 0 },
        d20: 20,
      },
      session,
    );

    expect(result.state.lastVehicleManeuver).toMatchObject({
      moved: false,
      outcome: "failure",
      automaticFailure: { requiredAbilityId: "DES" },
    });
    expect(result.state.lastVehicleManeuver).not.toHaveProperty("check");
    expect(result.state.participants.pilot.position).toEqual(position);
    expect(result.state.actionsByParticipant.pilot.move).toBe(0);
  });

  it("includes session condition modifiers in maneuver checks", () => {
    const state = startedState(["pilot"]);
    const session = sessionFor(["pilot"], [], ["pilot"]);

    const result = applyWithSession(
      state,
      {
        type: "vehicle-maneuver",
        participantId: "pilot",
        mode: "ground",
        maneuverId: "tight-turn",
        position: { x: 1, y: 0 },
        d20: 10,
      },
      session,
    );

    expect(result.state.lastVehicleManeuver?.check).toMatchObject({
      total: 22,
      request: {
        modifiers: expect.arrayContaining([{ label: "Debilitado", value: -2 }]),
      },
    });
  });

  it("makes the other driver win without rolling when the pursuer lacks Dexterity", () => {
    const state = startedState(["pursuer", "quarry"]);
    const session = sessionFor(["pursuer", "quarry"], ["pursuer"]);

    const result = applyWithSession(
      state,
      {
        type: "resolve-vehicle-pursuit",
        pursuerParticipantId: "pursuer",
        pursuedParticipantId: "quarry",
        d20Rolls: [20, 1, 10],
      },
      session,
    );

    expect(result.state.lastVehiclePursuit).toMatchObject({
      outcome: "escaped",
      winner: "pursued",
      pursuer: { kind: "automatic-failure", requiredAbilityId: "DES" },
      pursued: { kind: "not-rolled" },
    });
    expect(result.state.lastVehiclePursuit?.pursuer).not.toHaveProperty("d20");
    expect(result.state.actionsByParticipant.pursuer.move).toBe(0);
  });

  it("records no winner or numeric rolls when both pursuit checks automatically fail", () => {
    const state = startedState(["pursuer", "quarry"]);
    const session = sessionFor(["pursuer", "quarry"], ["pursuer", "quarry"]);

    const result = applyWithSession(
      state,
      {
        type: "resolve-vehicle-pursuit",
        pursuerParticipantId: "pursuer",
        pursuedParticipantId: "quarry",
        d20Rolls: [20, 1, 10],
      },
      session,
    );

    expect(result.state.lastVehiclePursuit).toMatchObject({
      outcome: "unresolved",
      winner: "none",
      pursuer: { kind: "automatic-failure", requiredAbilityId: "DES" },
      pursued: { kind: "automatic-failure", requiredAbilityId: "DES" },
    });
    expect(result.state.lastVehiclePursuit?.pursuer).not.toHaveProperty("d20");
    expect(result.state.lastVehiclePursuit?.pursued).not.toHaveProperty("d20");
  });

  it("rejects malformed vehicle maneuver resolution variants", () => {
    const state = startedState(["pilot"]);
    const failedState = applyEncounterEvent(state, {
      type: "vehicle-maneuver",
      participantId: "pilot",
      mode: "ground",
      maneuverId: "tight-turn",
      position: { x: 1, y: 0 },
      d20: 1,
    }).state;
    const maneuver = failedState.lastVehicleManeuver;
    if (
      maneuver === undefined ||
      !("check" in maneuver) ||
      maneuver.check === undefined
    ) {
      throw new Error("expected the maneuver to contain a resolved check");
    }
    const { check: maneuverCheck, ...maneuverWithoutCheck } = maneuver;
    const automaticFailure = {
      requiredAbilityId: "DES",
      outcome: "failure",
      explanation: "Dexterity is absent.",
    };
    const malformedStates = [
      {
        ...failedState,
        lastVehicleManeuver: {
          ...maneuver,
          moved: false,
          outcome: "failure",
          automaticFailure,
        },
      },
      {
        ...failedState,
        lastVehicleManeuver: {
          ...maneuverWithoutCheck,
          moved: true,
          outcome: "failure",
          automaticFailure,
        },
      },
      {
        ...failedState,
        lastVehicleManeuver: {
          ...maneuverWithoutCheck,
          moved: false,
          outcome: "success",
          automaticFailure,
        },
      },
      {
        ...failedState,
        lastVehicleManeuver: {
          ...maneuver,
          moved: maneuverCheck.outcome !== "success",
        },
      },
      {
        ...failedState,
        lastVehicleManeuver: {
          ...maneuver,
          check: { ...maneuverCheck, total: maneuverCheck.total + 1 },
        },
      },
    ] as const;

    for (const malformedState of malformedStates) {
      expect(() =>
        declarePowerAttackManeuver(malformedState as typeof state, "pilot", 1),
      ).toThrow(/vehicle maneuver/i);
    }
  });
});
