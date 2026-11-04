import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  new URL("./route.ts", import.meta.url),
  "utf8",
);

describe("encounter complication API", () => {
  it("keeps the lasting injury flow administrator-only and trusted", () => {
    expect(source).toContain("assertAdministrator");
    expect(source).toContain("transaction.get(characterReference)");
    expect(source).toContain("getEncounterParticipantUserId");
    expect(source).toContain("getComplicationDefinitions");
    expect(source).toContain("recordEncounterComplication");
    expect(source).toContain("grantEncounterHeroPoint");
    expect(source).toContain("transaction.update(encounterReference");
    expect(source).toContain("duplicate");
  });

  it("does not accept a browser-authored complication definition or reward", () => {
    expect(source).toContain("parseEncounterComplicationInput");
    expect(source).toContain("trustedComplication.name");
    expect(source).toContain("trustedComplication.description");
    expect(source).not.toContain("input.complicationName");
    expect(source).not.toContain("heroPointAwarded: input");
    expect(source).not.toContain("heroPoints: input");
  });
});
