import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  new URL("./execute-character-cure-disease-poison.ts", import.meta.url),
  "utf8",
);

describe("character Cure disease-and-poison encounter integration", () => {
  it("requires an explicit disease-poison bridge over the canonical operation", () => {
    expect(source).toContain("executeCharacterCureDiseasePoison");
    expect(source).toContain('mode: "disease-poison"');
    expect(source).toContain("executePowerCureDiseasePoison");
  });
});
