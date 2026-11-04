import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  new URL("./execute-character-cure-disease-poison-area.ts", import.meta.url),
  "utf8",
);

describe("character Cure disease-and-poison Area integration", () => {
  it("requires an explicit area bridge over the canonical operation", () => {
    expect(source).toContain("executeCharacterCureDiseasePoisonArea");
    expect(source).toContain('mode: "disease-poison-area"');
    expect(source).toContain("executePowerCureDiseasePoisonArea");
  });
});
