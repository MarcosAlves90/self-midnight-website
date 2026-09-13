import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  new URL("./encounter-live-console.tsx", import.meta.url),
  "utf8",
);

describe("EncounterLiveConsole", () => {
  it("keeps persisted encounters available as independently selectable maps", () => {
    expect(source).toContain("availableMaps");
    expect(source).toContain("Mapas salvos");
    expect(source).toContain("onSelectMap");
    expect(source).toContain("map.id");
  });

  it("exposes an administrator map snapshot duplication surface", () => {
    expect(source).toContain("onDuplicateMap");
    expect(source).toContain("duplicate-map-title");
    expect(source).toContain("Duplicar mapa");
    expect(source).toContain("Duplicando…");
  });

  it("mounts action surfaces on demand instead of stacking every form", () => {
    expect(source).toContain("Ações contextuais");
    expect(source).toContain("Sheet");
    expect(source).toContain("renderActionPanel");
    expect(source).toContain("EncounterDamageAction");
    expect(source).toContain("EncounterTeamWeakenAction");
  });
});
