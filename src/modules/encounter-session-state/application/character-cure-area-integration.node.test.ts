import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  new URL("./execute-character-cure-area.ts", import.meta.url),
  "utf8",
);

describe("character Cure Area integration", () => {
  it("requires an explicit character-backed Area bridge over the canonical operation", () => {
    expect(source).toContain("executeCharacterCureArea");
    expect(source).toContain('mode: "area"');
    expect(source).toContain("executePowerCureArea");
    expect(source).toContain("getTreatmentModifiers");
  });
});
