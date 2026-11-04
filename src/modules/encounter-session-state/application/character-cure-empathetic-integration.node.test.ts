import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  new URL("./execute-character-cure-empathetic.ts", import.meta.url),
  "utf8",
);

describe("character Empathic Cure encounter integration", () => {
  it("requires an explicit empathic Cure bridge", () => {
    expect(source).toContain("executeCharacterCureEmpathetic");
    expect(source).toContain('mode: "empathetic"');
  });
});
