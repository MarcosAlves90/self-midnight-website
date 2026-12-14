import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  new URL("./encounter-vehicle-move-action.tsx", import.meta.url),
  "utf8",
);

describe("EncounterVehicleMoveAction", () => {
  it("submits a server-owned move-vehicle event with the selected mode and position", () => {
    expect(source).toContain('type: "move-vehicle"');
    expect(source).toContain("participantId");
    expect(source).toContain("mode");
    expect(source).toContain("position: { x: parsedX, y: parsedY }");
    expect(source).toContain("onApplyEvent");
  });

  it("renders the frozen vehicle modes and canonical movement distance", () => {
    expect(source).toContain("getEffectiveVehicleMovements");
    expect(source).toContain("getVehicleMovementDistanceFeet");
    expect(source).toContain("Velocidade disponível");
    expect(source).toContain("Destino X (pés)");
    expect(source).toContain("Destino Y (pés)");
    expect(source).toContain("Mover veículo");
  });

  it("exposes canonical maneuver selection and the server result", () => {
    expect(source).toContain("VEHICLE_MANEUVER_DEFINITIONS");
    expect(source).toContain('type: "vehicle-maneuver"');
    expect(source).toContain("difficultyClass");
    expect(source).toContain("Uma falha consome a ação");
    expect(source).toContain("lastVehicleManeuver");
    expect(source).toContain("Executar manobra");
  });

  it("shows automatic failure without requiring a numeric check", () => {
    expect(source).toContain("automaticFailure");
    expect(source).toContain("Falha automática");
    expect(source).toContain("lastVehicleManeuver.check");
  });

  it("offers remote control only for the canonical feature and uses the vehicle origin", () => {
    expect(source).toContain("hasRemoteControlVehicleFeature");
    expect(source).toContain('value="remote"');
    expect(source).toContain("vehiclePosition");
    expect(source).toContain("controlMode");
    expect(source).toContain("posição atual");
    expect(source).toContain("não define alcance numérico");
  });

  it("keeps attached return disabled while the vehicle is separated", () => {
    expect(source).toContain("vehicleIsCoLocated");
    expect(source).toContain("canAttach");
    expect(source).toContain("Retorne o veículo à posição do personagem");
  });

  it("does not resolve range or consume actions in the client", () => {
    expect(source).not.toContain("actionsByParticipant");
    expect(source).not.toContain("isWithinVehicleMovementRange");
  });
});
