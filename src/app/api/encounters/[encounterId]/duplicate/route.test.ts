import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("./route.ts", import.meta.url), "utf8");

describe("encounter map duplication route", () => {
  it("uses the shared GM policy", () => {
    expect(source).toContain("canManageEncounter(source, user.uid, user.isAdministrator)");
    expect(source).toContain("Somente o mestre pode clonar a mesa.");
  });

  it("writes a fresh snapshot through the shared document helper", () => {
    expect(source).toContain("duplicateEncounterDocument");
    expect(source).toContain("transaction.create(reference, {");
    expect(source).toContain("verifiedPlayerMemberIds: provenTabletopPlayerIds(sourceSnapshot.data()!)");
    expect(source).toContain("serializeEncounter(duplicate)");
  });
});
