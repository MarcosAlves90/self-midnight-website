import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  new URL("./encounter-equipment-lifecycle.tsx", import.meta.url),
  "utf8",
);

describe("EncounterEquipmentLifecycle", () => {
  it("renders persisted Equipment state and explicit administrative adjudications", () => {
    expect(source).toContain("equipmentAssets");
    expect(source).toContain("equipmentLifecycle");
    expect(source).toContain("Ciclo de vida de Equipment");
    expect(source).toContain('type: "damage-equipment"');
    expect(source).toContain('type: "repair-equipment"');
    expect(source).toContain('type: "jury-rig-equipment"');
    expect(source).toContain('type: "expire-jury-rigged-equipment"');
    expect(source).toContain('type: "restore-equipment"');
    expect(source).toContain('skillId: "TECNOLOGIA"');
    expect(source).toContain('outcome: "success"');
  });

  it("does not roll or calculate Equipment rules in the browser", () => {
    expect(source).not.toContain("Math.random");
    expect(source).not.toContain("getEquipmentEffective");
    expect(source).toContain("onApplyEvent");
  });
});
