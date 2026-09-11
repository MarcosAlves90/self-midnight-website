import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  new URL("./execute-character-cure-stabilize-area.ts", import.meta.url),
  "utf8",
);

describe("character Cure Stabilize Area integration", () => {
  it("requires an explicit character-backed Area bridge over the canonical operation", () => {
    expect(source).toContain("executeCharacterCureStabilizeArea");
    expect(source).toContain('mode: "stabilize-area"');
    expect(source).toContain("executePowerCureStabilizeArea");
    expect(source).toContain("stabilizedByTarget");
  });
});
