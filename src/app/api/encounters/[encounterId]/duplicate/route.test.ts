import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("./route.ts", import.meta.url), "utf8");

describe("encounter map duplication route", () => {
  it("uses the shared host policy rather than site admin alone", () => {
    expect(source).toContain("canManageEncounter(source, user.uid, user.isAdministrator)");
    expect(source).toContain("Somente o administrador do mapa pode duplicá-lo");
  });

  it("writes a fresh snapshot through the shared document helper", () => {
    expect(source).toContain("duplicateEncounterDocument");
    expect(source).toContain("reference.create(duplicate)");
    expect(source).toContain("serializeEncounter(duplicate)");
  });
});
