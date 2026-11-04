import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  new URL("./execute-character-cure-resurrection.ts", import.meta.url),
  "utf8",
);

describe("character Cure Resurrection integration", () => {
  it("requires an explicit Morto bridge over the canonical operation", () => {
    expect(source).toContain("executeCharacterCureResurrection");
    expect(source).toContain('mode: "resurrection"');
    expect(source).toContain("executePowerCure");
    expect(source).toContain("minutesSinceDeath");
    expect(source).toContain('conditionId === "morto"');
  });
});
