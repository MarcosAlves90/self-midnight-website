import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  new URL("./execute-character-cure-energizing.ts", import.meta.url),
  "utf8",
);

describe("character Energizing Cure encounter integration", () => {
  it("requires an explicit energizing Cure bridge", () => {
    expect(source).toContain("executeCharacterCureEnergizing");
    expect(source).toContain('mode: "energizing"');
  });
});
