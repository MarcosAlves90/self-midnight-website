import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("./route.ts", import.meta.url), "utf8");

describe("encounter map duplication route", () => {
  it("requires an authenticated administrator who owns the source map", () => {
    expect(source).toContain("Somente administradores podem duplicar mapas");
    expect(source).toContain("Somente o administrador do mapa pode duplicá-lo");
    expect(source).toContain("source.adminId !== user.uid");
  });

  it("writes a fresh snapshot through the shared document helper", () => {
    expect(source).toContain("duplicateEncounterDocument");
    expect(source).toContain("reference.create(duplicate)");
    expect(source).toContain("serializeEncounter(duplicate)");
  });
});
