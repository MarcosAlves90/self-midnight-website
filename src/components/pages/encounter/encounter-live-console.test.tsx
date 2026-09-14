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

  it("keeps the map primary and mounts action surfaces on demand", () => {
    expect(source).toContain('data-encounter-canvas="true"');
    expect(source).toContain("h-[calc(100svh-4rem)]");
    expect(source).toContain("EncounterSpatialPosition");
    expect(source).toContain("Mapas e sessão");
    expect(source).toContain("Turno de");
    expect(source).toContain("pointer-events-none");
    expect(source).toContain("<details");
    expect(source).toContain("key={encounter.id}");
    expect(source).not.toContain("Ações contextuais");
    expect(source).not.toContain("xl:grid-cols");
    expect(source).toContain("Sheet");
    expect(source).toContain("renderActionPanel");
    expect(source).toContain("EncounterDamageAction");
    expect(source).toContain("EncounterTeamWeakenAction");
  });
});
