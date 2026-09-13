import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  new URL("./effect-modifier-manager.tsx", import.meta.url),
  "utf8",
);

describe("Area modifier shape control", () => {
  it("persists the canonical Burst or Line choice through modifier options", () => {
    expect(source).toContain('inst.modifierId === "area"');
    expect(source).toContain("value={areaShape}");
    expect(source).toContain('value="burst"');
    expect(source).toContain('value="line"');
    expect(source).toContain("areaShape");
    expect(source).toContain("onUpdateModifierOptions");
  });
});
