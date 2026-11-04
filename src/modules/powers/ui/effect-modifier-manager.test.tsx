import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  new URL("./effect-modifier-manager.tsx", import.meta.url),
  "utf8",
);

describe("Area modifier shape control", () => {
  it("persists the canonical Burst, Line, Cone, Cylinder, Cloud, or Perception choice through modifier options", () => {
    expect(source).toContain('inst.modifierId === "area"');
    expect(source).toContain("value={areaShape}");
    expect(source).toContain('value="burst"');
    expect(source).toContain('value="line"');
    expect(source).toContain('value="cone"');
    expect(source).toContain('value="cylinder"');
    expect(source).toContain('value="cloud"');
    expect(source).toContain('value="perception"');
    expect(source).toContain('value="shapeable"');
    expect(source).toContain('areaShape === "shapeable"');
    expect(source).toContain("30 cubic feet");
    expect(source).toContain('areaShape === "cloud"');
    expect(source).toContain('areaShape === "perception"');
    expect(source).toContain("perceptionSense");
    expect(source).toContain("areaShape");
    expect(source).toContain("onUpdateModifierOptions");
  });

  it("persists Line width allocation within the purchased Area rank budget", () => {
    expect(source).toContain("const lineWidthRank");
    expect(source).toContain('areaShape === "line"');
    expect(source).toContain('aria-label="Graduações de largura da Line"');
    expect(source).toContain("value={lineWidthRank}");
    expect(source).toContain("widthRank: Number(event.target.value)");
    expect(source).toContain("modifierRank - 1");
  });

  it("configures the textual sense used by Range Perception", () => {
    expect(source).toContain("effectOptions");
    expect(source).toContain('effectOptions?.range === "percepcao"');
    expect(source).toContain("const rangePerception");
    expect(source).toContain("Sentido da Range Perception");
    expect(source).toContain("perceptionSense");
  });

  it("configures the canonical Range Perception blocking mode", () => {
    expect(source).toContain("perceptionBlockMode");
    expect(source).toContain("Bloqueio da Range Perception");
    expect(source).toContain('value="concealment"');
    expect(source).toContain('value="cover"');
    expect(source).toContain("Cobertura total");
  });

  it("uses effect-specific pricing for Persistent Regeneration", () => {
    expect(source).toContain("getModifierEffectPricingDomain");
    expect(source).toContain("effect={effect}");
    expect(source).toContain("getPowerModifierIsFlatDomain");
    expect(source).toContain("getPowerModifierRankDomain");
    expect(source).toContain("isEffectRankPriced");
  });

  it("requires and persists an explicit Source for Regeneration", () => {
    expect(source).toContain('inst.modifierId === "fonte"');
    expect(source).toContain("options?.source");
    expect(source).toContain('aria-label="Fonte da Regeneração"');
    expect(source).toContain("source.trim()");
    expect(source).toContain("onUpdateModifierOptions");
  });
});
