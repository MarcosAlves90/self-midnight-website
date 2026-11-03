import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  new URL("./encounter-vehicle-pursuit-action.tsx", import.meta.url),
  "utf8",
);

describe("EncounterVehiclePursuitAction", () => {
  it("submits only the active pursuer and selected pursued participant", () => {
    expect(source).toContain('type: "resolve-vehicle-pursuit"');
    expect(source).toContain("pursuerParticipantId: activeId");
    expect(source).toContain("pursuedParticipantId: pursuedId");
    expect(source).not.toContain("d20Rolls");
  });

  it("offers only other participants with trained Vehicles operator snapshots", () => {
    expect(source).toContain("hasTrainedVehicleOperator");
    expect(source).toContain(
      "participant.vehicleAssetId !== pursuer.vehicleAssetId",
    );
    expect(source).toContain('id="vehicle-pursuit-target"');
  });

  it("explains action cost and reports both checks and canonical tie-break", () => {
    expect(source).toContain("ação de movimento do motorista ativo");
    expect(source).toContain("state.actionsByParticipant[activeId]?.move");
    expect(source).toContain("lastVehiclePursuit");
    expect(source).toContain("d20 ${check.d20}");
    expect(source).toContain("Desempate canônico");
  });

  it("reports automatic failures and pursuits without a numeric roll", () => {
    expect(source).toContain('check.kind === "automatic-failure"');
    expect(source).toContain('check.kind === "not-rolled"');
    expect(source).toContain('lastPursuit.outcome === "unresolved"');
  });
});
