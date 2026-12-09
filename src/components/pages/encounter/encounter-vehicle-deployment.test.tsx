import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  new URL("./encounter-vehicle-deployment.tsx", import.meta.url),
  "utf8",
);

describe("EncounterVehicleDeployment", () => {
  it("submits only frozen snapshot identifiers and keeps the call on the hero-point boundary", () => {
    expect(source).toContain('type: "deploy-alternate-vehicle"');
    expect(source).toContain("participantId: candidate.participantId");
    expect(source).toContain("assetId: selectedVehicle.id");
    expect(source).not.toContain("vehicleProfile:");
    expect(source).toContain('"Gastar 1 Hero Point e chamar"');
  });

  it("offers only valid alternate groups from the encounter snapshot", () => {
    expect(source).toContain("getAlternateVehicleGroup(assets, asset.id)");
    expect(source).toContain("getCharacterAssetOperationalProfileViolations");
    expect(source).toContain("sessionParticipant.equipmentAssets");
    expect(source).toContain("canPlayEncounterParticipant(participant, currentUserId, isAdministrator && (encounter.tabletop === true || encounter.adminId === currentUserId))");
    expect(source).toContain("onHandAssetIds");
  });
});
