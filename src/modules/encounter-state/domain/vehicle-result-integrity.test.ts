import { describe, expect, it } from "vitest";
import { resolveCheck } from "../../check-resolution";
import { applyEncounterEvent, createEncounterState } from "./encounter-state";
import type { EncounterState } from "./types";

const BASE_REQUEST = {
  kind: "pericia" as const,
  d20: 10,
  modifiers: [],
  target: { label: "CD 10", value: 10, kind: "cd" as const },
};

function createStateWithPursuit(pursuer: unknown, pursued: unknown) {
  const state = createEncounterState("vehicle-result-integrity");
  state.participants = {
    pursuer: { id: "pursuer", label: "Condutor", initiative: 10 },
    pursued: { id: "pursued", label: "Alvo", initiative: 5 },
  };
  state.initiativeOrder = ["pursuer", "pursued"];
  return Object.assign(state, {
    lastVehiclePursuit: {
      pursuerParticipantId: "pursuer",
      pursuedParticipantId: "pursued",
      outcome: "escaped",
      winner: "pursued",
      pursuer,
      pursued,
    },
  }) as unknown as EncounterState;
}

function autoFailure(participantId: string) {
  return {
    participantId,
    participantLabel: participantId,
    vehicleLabel: "Veículo",
    kind: "automatic-failure",
    requiredAbilityId: "dexterity",
    outcome: "failure",
    explanation: "Destreza ausente.",
  };
}

function notRolled(participantId: string) {
  return {
    participantId,
    participantLabel: participantId,
    vehicleLabel: "Veículo",
    kind: "not-rolled",
  };
}

function resolvedSide(participantId: string, d20 = 10) {
  return {
    participantId,
    participantLabel: participantId,
    vehicleLabel: "Veículo",
    d20,
    modifierTotal: 0,
    total: d20,
    modifiers: [],
  };
}

function withInheritedField(
  record: Record<string, unknown>,
  field: string,
): Record<string, unknown> {
  const copy = { ...record };
  const value = copy[field];
  delete copy[field];
  return Object.assign(Object.create({ [field]: value }), copy);
}

function cloneOnNextEncounterTransition(state: EncounterState) {
  return applyEncounterEvent(state, { type: "start-encounter" });
}

function createStateWithManeuverCheck(
  request: unknown,
  canonicalRequest: Parameters<typeof resolveCheck>[0] = BASE_REQUEST,
) {
  const state = createEncounterState("vehicle-result-integrity");
  state.participants = {
    driver: { id: "driver", label: "Condutor", initiative: 10 },
  };
  state.initiativeOrder = ["driver"];
  const canonical = resolveCheck(canonicalRequest);
  return Object.assign(state, {
    lastVehicleManeuver: {
      participantId: "driver",
      maneuverId: "easy-turn",
      mode: "attached",
      from: { x: 0, y: 0 },
      destination: { x: 1, y: 0 },
      moved: true,
      outcome: "success",
      check: { ...canonical, request },
    },
  }) as unknown as EncounterState;
}

describe("persisted vehicle result integrity", () => {
  it("rejects own undefined roll fields on automatic-failure sides", () => {
    const invalidPursuer = { ...autoFailure("pursuer"), d20: undefined };
    const state = createStateWithPursuit(invalidPursuer, notRolled("pursued"));

    expect(() => cloneOnNextEncounterTransition(state)).toThrow(
      "automatic vehicle pursuit failure cannot include a roll",
    );
  });

  it("rejects metadata from another variant on a not-rolled side", () => {
    const invalidPursued = {
      ...notRolled("pursued"),
      requiredAbilityId: "dexterity",
      outcome: "failure",
      explanation: "Destreza ausente.",
    };
    const state = createStateWithPursuit(
      autoFailure("pursuer"),
      invalidPursued,
    );

    expect(() => cloneOnNextEncounterTransition(state)).toThrow(
      "vehicle pursuit check has unsupported fields",
    );
  });

  it("rejects tie-break data when neither pursuit side rolled", () => {
    const state = createStateWithPursuit(
      autoFailure("pursuer"),
      autoFailure("pursued"),
    );
    const pursuit = (
      state as unknown as {
        lastVehiclePursuit: {
          outcome: string;
          winner: string;
          tieBreak?: unknown;
        };
      }
    ).lastVehiclePursuit;
    pursuit.winner = "none";
    pursuit.outcome = "unresolved";
    pursuit.tieBreak = { d20: 10, winner: "pursuer" };

    expect(() => cloneOnNextEncounterTransition(state)).toThrow(
      "vehicle pursuit has an unexpected tie-break",
    );
  });

  it("rejects unknown properties in a persisted maneuver check request", () => {
    const invalidRequest = { ...BASE_REQUEST, inventedModifier: 5 };
    const state = createStateWithManeuverCheck(invalidRequest);

    expect(() => cloneOnNextEncounterTransition(state)).toThrow(
      "vehicle maneuver check request is invalid",
    );
  });

  it("rejects undefined-valued unknown properties in a maneuver check request", () => {
    const invalidRequest = { ...BASE_REQUEST, inventedModifier: undefined };
    const state = createStateWithManeuverCheck(invalidRequest);

    expect(() => cloneOnNextEncounterTransition(state)).toThrow(
      "vehicle maneuver check request is invalid",
    );
  });

  it("rejects symbol-keyed properties in a maneuver check request", () => {
    const extraField = Symbol("extra");
    const invalidRequest = { ...BASE_REQUEST, [extraField]: undefined };
    const state = createStateWithManeuverCheck(invalidRequest);

    expect(() => cloneOnNextEncounterTransition(state)).toThrow(
      "vehicle maneuver check request is invalid",
    );
  });

  it("rejects required request fields inherited from a prototype", () => {
    const invalidRequest = Object.assign(
      Object.create({
        kind: BASE_REQUEST.kind,
        modifiers: BASE_REQUEST.modifiers,
        target: BASE_REQUEST.target,
      }),
      { d20: BASE_REQUEST.d20 },
    );
    const state = createStateWithManeuverCheck(invalidRequest);

    expect(() => cloneOnNextEncounterTransition(state)).toThrow(
      "vehicle maneuver check request is invalid",
    );
  });

  it("rejects modifier fields inherited from a prototype", () => {
    const canonicalRequest = {
      ...BASE_REQUEST,
      modifiers: [{ label: "Situacional", value: 0 }],
    };
    const invalidRequest = {
      ...canonicalRequest,
      modifiers: [
        Object.assign(Object.create({ label: "Situacional" }), { value: 0 }),
      ],
    };
    const state = createStateWithManeuverCheck(
      invalidRequest,
      canonicalRequest,
    );

    expect(() => cloneOnNextEncounterTransition(state)).toThrow(
      "vehicle maneuver check request is invalid",
    );
  });

  it("rejects an invalid persisted maneuver d20", () => {
    const invalidRequest = { ...BASE_REQUEST, d20: 21 };
    const state = createStateWithManeuverCheck(invalidRequest);

    expect(() => cloneOnNextEncounterTransition(state)).toThrow(
      "vehicle maneuver check request is invalid",
    );
  });

  it("rejects inherited required fields on a persisted pursuit resolution", () => {
    for (const field of [
      "pursuerParticipantId",
      "pursuedParticipantId",
      "outcome",
      "winner",
      "pursuer",
      "pursued",
    ]) {
      const state = createStateWithPursuit(
        resolvedSide("pursuer"),
        resolvedSide("pursued", 11),
      );
      const resolution = (
        state as unknown as { lastVehiclePursuit: Record<string, unknown> }
      ).lastVehiclePursuit;
      Object.assign(state, {
        lastVehiclePursuit: withInheritedField(resolution, field),
      });

      expect(() => cloneOnNextEncounterTransition(state), field).toThrow(
        "vehicle pursuit resolution has unsupported fields",
      );
    }
  });

  it("rejects pursuit sides whose required identity fields are inherited", () => {
    for (const field of ["participantId", "participantLabel", "vehicleLabel"]) {
      const state = createStateWithPursuit(
        withInheritedField(resolvedSide("pursuer"), field),
        resolvedSide("pursued", 11),
      );

      expect(() => cloneOnNextEncounterTransition(state), field).toThrow(
        "vehicle pursuit check has unsupported fields",
      );
    }
  });

  it("rejects inherited modifier label and value fields", () => {
    for (const field of ["label", "value"]) {
      const modifier = withInheritedField({ label: "Bônus", value: 0 }, field);
      const pursuer = { ...resolvedSide("pursuer"), modifiers: [modifier] };
      const state = createStateWithPursuit(
        pursuer,
        resolvedSide("pursued", 11),
      );

      expect(() => cloneOnNextEncounterTransition(state), field).toThrow(
        "vehicle pursuit check has unsupported fields",
      );
    }
  });

  it("rejects array impostors for nested modifiers", () => {
    const modifier = Object.assign([], { label: "Bônus", value: 0 });
    const pursuer = { ...resolvedSide("pursuer"), modifiers: [modifier] };
    const state = createStateWithPursuit(pursuer, resolvedSide("pursued", 11));

    expect(() => cloneOnNextEncounterTransition(state)).toThrow(
      "vehicle pursuit check has unsupported fields",
    );
  });

  it("rejects symbol-keyed unknown fields on pursuit sides", () => {
    const extraField = Symbol("extra");
    const pursuer = { ...resolvedSide("pursuer"), [extraField]: undefined };
    const state = createStateWithPursuit(pursuer, resolvedSide("pursued", 11));

    expect(() => cloneOnNextEncounterTransition(state)).toThrow(
      "vehicle pursuit check has unsupported fields",
    );
  });

  it("rejects symbol-keyed unknown fields on pursuit resolutions", () => {
    const extraField = Symbol("extra");
    const state = createStateWithPursuit(
      resolvedSide("pursuer"),
      resolvedSide("pursued", 11),
    );
    const resolution = (
      state as unknown as { lastVehiclePursuit: Record<string, unknown> }
    ).lastVehiclePursuit;
    Object.assign(state, {
      lastVehiclePursuit: { ...resolution, [extraField]: undefined },
    });

    expect(() => cloneOnNextEncounterTransition(state)).toThrow(
      "vehicle pursuit resolution has unsupported fields",
    );
  });

  it("rejects an array impostor for a pursuit side", () => {
    const state = createStateWithPursuit(
      Object.assign([], resolvedSide("pursuer")),
      resolvedSide("pursued", 11),
    );

    expect(() => cloneOnNextEncounterTransition(state)).toThrow(
      "vehicle pursuit check record is invalid",
    );
  });

  it("rejects an array impostor for a pursuit resolution", () => {
    const state = createStateWithPursuit(
      resolvedSide("pursuer"),
      resolvedSide("pursued", 11),
    );
    const resolution = (
      state as unknown as { lastVehiclePursuit: Record<string, unknown> }
    ).lastVehiclePursuit;
    Object.assign(state, {
      lastVehiclePursuit: Object.assign([], resolution),
    });

    expect(() => cloneOnNextEncounterTransition(state)).toThrow(
      "vehicle pursuit resolution is invalid",
    );
  });

  it("rejects inherited required fields on a tie-break record", () => {
    for (const field of ["d20", "winner"]) {
      const state = createStateWithPursuit(
        resolvedSide("pursuer"),
        resolvedSide("pursued"),
      );
      const resolution = (
        state as unknown as { lastVehiclePursuit: Record<string, unknown> }
      ).lastVehiclePursuit;
      resolution.tieBreak = withInheritedField(
        { d20: 11, winner: "pursued" },
        field,
      );

      expect(() => cloneOnNextEncounterTransition(state), field).toThrow(
        "vehicle pursuit tie-break is invalid",
      );
    }
  });

  it("rejects symbol-keyed unknown fields on a tie-break record", () => {
    const extraField = Symbol("extra");
    const state = createStateWithPursuit(
      resolvedSide("pursuer"),
      resolvedSide("pursued"),
    );
    const resolution = (
      state as unknown as { lastVehiclePursuit: Record<string, unknown> }
    ).lastVehiclePursuit;
    resolution.tieBreak = {
      d20: 11,
      winner: "pursued",
      [extraField]: undefined,
    };

    expect(() => cloneOnNextEncounterTransition(state)).toThrow(
      "vehicle pursuit tie-break is invalid",
    );
  });

  it("rejects array impostors for tie-break records", () => {
    const state = createStateWithPursuit(
      resolvedSide("pursuer"),
      resolvedSide("pursued"),
    );
    const resolution = (
      state as unknown as { lastVehiclePursuit: Record<string, unknown> }
    ).lastVehiclePursuit;
    resolution.tieBreak = Object.assign([], {
      d20: 11,
      winner: "pursued",
    });

    expect(() => cloneOnNextEncounterTransition(state)).toThrow(
      "vehicle pursuit tie-break is invalid",
    );
  });
});
