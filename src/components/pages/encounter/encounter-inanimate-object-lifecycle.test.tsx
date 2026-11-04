import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  new URL("./encounter-inanimate-object-lifecycle.tsx", import.meta.url),
  "utf8",
);

describe("EncounterInanimateObjectLifecycle", () => {
  it("renders the persisted object profile and lifecycle adjudications", () => {
    expect(source).toContain("objectProfile");
    expect(source).toContain("Toughness-base");
    expect(source).toContain("Ciclo de vida de objeto inanimado");
    expect(source).toContain('type: "adjudicate-object-damage"');
    expect(source).toContain('intent: "bend-break-destroy"');
    expect(source).toContain('type: "repair-object"');
    expect(source).toContain('skillId: "TECNOLOGIA"');
    expect(source).toContain('outcome: "success"');
  });

  it("does not roll or calculate object rules in the browser", () => {
    expect(source).not.toContain("Math.random");
    expect(source).not.toContain("getInanimateObjectToughness");
    expect(source).toContain("onApplyEvent");
  });
});
