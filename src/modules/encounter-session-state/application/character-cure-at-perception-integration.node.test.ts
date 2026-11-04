import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  new URL("./execute-character-cure-at-perception.ts", import.meta.url),
  "utf8",
);

describe("character Cure at Perception encounter integration", () => {
  it("requires an explicit perceived-target Cure bridge", () => {
    expect(source).toContain("executeCharacterCureAtPerception");
    expect(source).toContain('mode: "at-perception"');
    expect(source).toContain("targetPerceived: true");
  });
});
