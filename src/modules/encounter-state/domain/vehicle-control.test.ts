import { describe, expect, it } from "vitest";
import type { EncounterParticipant } from "./types";
import {
  resolveVehicleControl,
  withVehicleControlPosition,
} from "./vehicle-control";

const participant = (
  overrides: Partial<EncounterParticipant> = {},
): EncounterParticipant => ({
  id: "pilot",
  userId: "user-1",
  characterId: "character-1",
  label: "Piloto",
  initiative: 10,
  position: { x: 0, y: 0 },
  vehicleAssetId: "vehicle-1",
  vehicleLabel: "Carro",
  vehicleProfile: {
    kind: "vehicle",
    size: "medium",
    strength: 0,
    speed: [{ mode: "ground", effectId: "speed", rank: 5 }],
    defense: 0,
    toughness: 5,
    features: ["Remote Control"],
  },
  ...overrides,
});

describe("encounter vehicle control", () => {
  it("keeps legacy participants attached at their character position", () => {
    expect(resolveVehicleControl(participant())).toEqual({
      mode: "attached",
      origin: { x: 0, y: 0 },
    });
  });

  it("uses the controller position as the first remote origin", () => {
    expect(resolveVehicleControl(participant(), "remote")).toEqual({
      mode: "remote",
      origin: { x: 0, y: 0 },
    });
  });

  it("uses the stored vehicle position for later remote actions", () => {
    const remote = participant({
      vehicleControlMode: "remote",
      vehiclePosition: { x: 30, y: -15 },
      position: { x: 100, y: 100 },
    });
    expect(resolveVehicleControl(remote)).toEqual({
      mode: "remote",
      origin: { x: 30, y: -15 },
    });
  });

  it("requires the exact Remote Control feature for remote mode", () => {
    const noFeature = participant({
      vehicleProfile: {
        ...participant().vehicleProfile!,
        features: ["Remote Controls"],
      },
    });
    expect(() => resolveVehicleControl(noFeature, "remote")).toThrow(
      /Remote Control/i,
    );
  });

  it("rejects attaching while the remote vehicle is separated", () => {
    expect(() =>
      resolveVehicleControl(
        participant({
          vehicleControlMode: "remote",
          vehiclePosition: { x: 30, y: 0 },
        }),
        "attached",
      ),
    ).toThrow(/co-located|posição|posição/i);
  });

  it("allows attaching when the vehicle has returned to the controller", () => {
    expect(
      resolveVehicleControl(
        participant({
          vehicleControlMode: "remote",
          vehiclePosition: { x: 0, y: 0 },
        }),
        "attached",
      ),
    ).toEqual({ mode: "attached", origin: { x: 0, y: 0 } });
  });

  it("moves only the remote vehicle and rejoins character movement when attached", () => {
    const remote = withVehicleControlPosition(
      participant({ position: { x: 100, y: 100 } }),
      "remote",
      { x: 30, y: -15 },
    );
    expect(remote.position).toEqual({ x: 100, y: 100 });
    expect(remote.vehicleControlMode).toBe("remote");
    expect(remote.vehiclePosition).toEqual({ x: 30, y: -15 });

    const attached = withVehicleControlPosition(
      remote,
      "attached",
      { x: 130, y: 85 },
    );
    expect(attached.position).toEqual({ x: 130, y: 85 });
    expect(attached.vehicleControlMode).toBe("attached");
    expect(attached).not.toHaveProperty("vehiclePosition");
  });
});
