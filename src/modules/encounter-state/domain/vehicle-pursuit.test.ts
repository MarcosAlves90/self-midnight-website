import { describe, expect, it } from "vitest";
import { applyEncounterEvent, createEncounterState } from "./encounter-state";
import type { EncounterEvent, EncounterState } from "./types";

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

function startedPursuitState(): EncounterState {
  let state = createEncounterState("encounter-vehicle-pursuit");
  state = applyEncounterEvent(state, {
    type: "add-participant",
    participant: {
      id: "pursuer",
      userId: "user-pursuer",
      characterId: "character-pursuer",
      label: "Piloto perseguidor",
      initiative: 20,
      position: { x: 0, y: 0 },
      vehicleAssetId: "vehicle-pursuer",
      vehicleLabel: "Viatura",
      vehicleProfile,
      vehicleOperator,
    },
  }).state;
  state = applyEncounterEvent(state, {
    type: "add-participant",
    participant: {
      id: "quarry",
      userId: "user-quarry",
      characterId: "character-quarry",
      label: "Piloto em fuga",
      initiative: 10,
      position: { x: 1200, y: 0 },
      vehicleAssetId: "vehicle-quarry",
      vehicleLabel: "Carro de fuga",
      vehicleProfile,
      vehicleOperator,
    },
  }).state;
  return applyEncounterEvent(state, { type: "start-encounter" }).state;
}

describe("vehicle pursuit", () => {
  it("resolves a canonical opposed Vehicles check and records the caught result", () => {
    const event = {
      type: "resolve-vehicle-pursuit",
      pursuerParticipantId: "pursuer",
      pursuedParticipantId: "quarry",
      d20Rolls: [15, 10, 7],
    } satisfies EncounterEvent;

    const result = applyEncounterEvent(startedPursuitState(), event);

    expect(result.state.lastVehiclePursuit).toMatchObject({
      pursuerParticipantId: "pursuer",
      pursuedParticipantId: "quarry",
      outcome: "caught",
      winner: "pursuer",
      pursuer: { participantLabel: "Piloto perseguidor", d20: 15, total: 29 },
      pursued: { participantLabel: "Piloto em fuga", d20: 10, total: 24 },
    });
    expect(result.state.actionsByParticipant.pursuer.move).toBe(0);
    expect(result.state.actionsByParticipant.quarry.move).toBe(1);
    expect(result.state.participants.pursuer.position).toEqual({ x: 0, y: 0 });
    expect(result.state.participants.quarry.position).toEqual({
      x: 1200,
      y: 0,
    });
  });

  it("records escape when the pursued driver wins and preserves the audit on the next transition", () => {
    const event = {
      type: "resolve-vehicle-pursuit",
      pursuerParticipantId: "pursuer",
      pursuedParticipantId: "quarry",
      d20Rolls: [4, 16, 9],
    } satisfies EncounterEvent;
    const result = applyEncounterEvent(startedPursuitState(), event);
    const next = applyEncounterEvent(result.state, { type: "advance-turn" });

    expect(result.state.lastVehiclePursuit).toMatchObject({
      outcome: "escaped",
      winner: "pursued",
      pursuer: { d20: 4, total: 18 },
      pursued: { d20: 16, total: 30 },
    });
    expect(next.state.lastVehiclePursuit).toEqual(
      result.state.lastVehiclePursuit,
    );
    expect(next.state.lastVehiclePursuit).not.toBe(
      result.state.lastVehiclePursuit,
    );
    expect(next.state.lastVehiclePursuit?.pursuer.modifiers).not.toBe(
      result.state.lastVehiclePursuit?.pursuer.modifiers,
    );
  });

  it("keeps legacy numeric pursuit records without kind readable", () => {
    const result = applyEncounterEvent(startedPursuitState(), {
      type: "resolve-vehicle-pursuit",
      pursuerParticipantId: "pursuer",
      pursuedParticipantId: "quarry",
      d20Rolls: [4, 16, 9],
    });
    const pursuit = result.state.lastVehiclePursuit;
    if (
      pursuit === undefined ||
      pursuit.pursuer.kind !== "resolved" ||
      pursuit.pursued.kind !== "resolved"
    ) {
      throw new Error("expected resolved vehicle pursuit checks");
    }
    const legacyPursuer = { ...pursuit.pursuer };
    const legacyPursued = { ...pursuit.pursued };
    delete legacyPursuer.kind;
    delete legacyPursued.kind;
    const legacyPursuit = {
      ...pursuit,
      pursuer: legacyPursuer,
      pursued: legacyPursued,
    };

    const next = applyEncounterEvent(
      { ...result.state, lastVehiclePursuit: legacyPursuit },
      { type: "advance-turn" },
    );

    expect(next.state.lastVehiclePursuit).toEqual(legacyPursuit);
    expect(next.state.lastVehiclePursuit?.pursuer).not.toHaveProperty("kind");
  });

  it("uses the canonical d20 tie-break when totals and bonuses tie", () => {
    const result = applyEncounterEvent(startedPursuitState(), {
      type: "resolve-vehicle-pursuit",
      pursuerParticipantId: "pursuer",
      pursuedParticipantId: "quarry",
      d20Rolls: [10, 10, 10],
    });

    expect(result.state.lastVehiclePursuit).toMatchObject({
      outcome: "caught",
      winner: "pursuer",
      pursuer: { total: 24 },
      pursued: { total: 24 },
      tieBreak: { d20: 10, winner: "pursuer" },
    });

    const secondSideWins = applyEncounterEvent(startedPursuitState(), {
      type: "resolve-vehicle-pursuit",
      pursuerParticipantId: "pursuer",
      pursuedParticipantId: "quarry",
      d20Rolls: [10, 10, 11],
    });
    expect(secondSideWins.state.lastVehiclePursuit).toMatchObject({
      outcome: "escaped",
      winner: "pursued",
      tieBreak: { d20: 11, winner: "pursued" },
    });
  });

  it("compares bonuses after equal totals and before the random tie-break", () => {
    const state = startedPursuitState();
    const strongerPursued = {
      ...state,
      participants: {
        ...state.participants,
        quarry: {
          ...state.participants.quarry,
          vehicleOperator: {
            ...vehicleOperator,
            skill: { ...vehicleOperator.skill, value: 9 },
          },
        },
      },
    };
    const result = applyEncounterEvent(strongerPursued, {
      type: "resolve-vehicle-pursuit",
      pursuerParticipantId: "pursuer",
      pursuedParticipantId: "quarry",
      d20Rolls: [11, 10, 7],
    });

    expect(result.state.lastVehiclePursuit).toMatchObject({
      outcome: "escaped",
      winner: "pursued",
      pursuer: { total: 25, modifierTotal: 14 },
      pursued: { total: 25, modifierTotal: 15 },
    });
    expect(result.state.lastVehiclePursuit?.tieBreak).toBeUndefined();
  });

  it("rejects an invalid pursuit without consuming the action or mutating the state", () => {
    const state = startedPursuitState();
    const invalid = {
      type: "resolve-vehicle-pursuit",
      pursuerParticipantId: "pursuer",
      pursuedParticipantId: "pursuer",
      d20Rolls: [20, 1, 11],
    } satisfies EncounterEvent;

    expect(() => applyEncounterEvent(state, invalid)).toThrow(
      "two different participants",
    );
    expect(state.actionsByParticipant.pursuer.move).toBe(1);
    expect(state.lastVehiclePursuit).toBeUndefined();
  });

  it("rejects an untrained operator, inactive pursuer, and exhausted move action", () => {
    const started = startedPursuitState();
    const untrained = {
      ...started,
      participants: {
        ...started.participants,
        quarry: {
          ...started.participants.quarry,
          vehicleOperator: {
            ...vehicleOperator,
            skill: { ...vehicleOperator.skill, value: 0 },
          },
        },
      },
    };
    const validEvent = {
      type: "resolve-vehicle-pursuit",
      pursuerParticipantId: "pursuer",
      pursuedParticipantId: "quarry",
      d20Rolls: [15, 10, 7],
    } satisfies EncounterEvent;

    expect(() => applyEncounterEvent(untrained, validEvent)).toThrow(
      "trained Vehicles operator",
    );
    expect(() =>
      applyEncounterEvent(started, {
        type: "resolve-vehicle-pursuit",
        pursuerParticipantId: "quarry",
        pursuedParticipantId: "pursuer",
        d20Rolls: [15, 10, 7],
      }),
    ).toThrow("active participant");

    const exhausted = {
      ...started,
      actionsByParticipant: {
        ...started.actionsByParticipant,
        pursuer: { ...started.actionsByParticipant.pursuer, move: 0 },
      },
    };
    expect(() => applyEncounterEvent(exhausted, validEvent)).toThrow(
      "move action has no remaining balance",
    );
    expect(exhausted.lastVehiclePursuit).toBeUndefined();
  });

  it("rejects an operator whose trained Vehicles rank is missing", () => {
    const started = startedPursuitState();
    const missingRank = {
      ...started,
      participants: {
        ...started.participants,
        quarry: {
          ...started.participants.quarry,
          vehicleOperator: {
            ...vehicleOperator,
            skill: {
              id: "VEICULOS",
              name: "Veículos",
              attribute: "DES",
              others: 2,
              onlyTrained: true,
            },
          },
        },
      },
    };

    expect(() =>
      applyEncounterEvent(missingRank, {
        type: "resolve-vehicle-pursuit",
        pursuerParticipantId: "pursuer",
        pursuedParticipantId: "quarry",
        d20Rolls: [15, 10, 7],
      }),
    ).toThrow("trained Vehicles operator");
    expect(started.actionsByParticipant.pursuer.move).toBe(1);
    expect(started.lastVehiclePursuit).toBeUndefined();
  });

  it("rejects either driver without an attached vehicle or frozen operator", () => {
    const state = startedPursuitState();
    const event = {
      type: "resolve-vehicle-pursuit",
      pursuerParticipantId: "pursuer",
      pursuedParticipantId: "quarry",
      d20Rolls: [15, 10, 7],
    } satisfies EncounterEvent;
    const noVehicle = {
      ...state,
      participants: {
        ...state.participants,
        quarry: {
          ...state.participants.quarry,
          vehicleAssetId: undefined,
          vehicleProfile: undefined,
        },
      },
    };
    const noOperator = {
      ...state,
      participants: {
        ...state.participants,
        quarry: {
          ...state.participants.quarry,
          vehicleOperator: undefined,
        },
      },
    };

    expect(() => applyEncounterEvent(noVehicle, event)).toThrow(
      "attached vehicles",
    );
    expect(() => applyEncounterEvent(noOperator, event)).toThrow(
      "trained Vehicles operator",
    );
    expect(state.actionsByParticipant.pursuer.move).toBe(1);
  });

  it("rejects pursuits before the encounter starts and malformed internal rolls", () => {
    const started = startedPursuitState();
    const unstarted = {
      ...started,
      started: false,
      round: 0,
      activeParticipantId: null,
      actionsByParticipant: {},
    };

    expect(() =>
      applyEncounterEvent(unstarted, {
        type: "resolve-vehicle-pursuit",
        pursuerParticipantId: "pursuer",
        pursuedParticipantId: "quarry",
      }),
    ).toThrow("must be started");
    expect(() =>
      applyEncounterEvent(started, {
        type: "resolve-vehicle-pursuit",
        pursuerParticipantId: "pursuer",
        pursuedParticipantId: "quarry",
        d20Rolls: [20, 0, 10],
      }),
    ).toThrow("three d20 results");
  });
});
