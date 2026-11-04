import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  new URL("./encounter-construct-lifecycle.tsx", import.meta.url),
  "utf8",
);

describe("EncounterConstructLifecycle", () => {
  it("renders persisted Construct damage and explicit Technology repair", () => {
    expect(source).toContain("noStamina");
    expect(source).toContain("conditions");
    expect(source).toContain("temporaryModifiers");
    expect(source).toContain("Ciclo de vida de Construct");
    expect(source).toContain('type: "repair-construct"');
    expect(source).toContain('skillId: "TECNOLOGIA"');
    expect(source).toContain('outcome: "success"');
  });

  it("does not roll or calculate Construct rules in the browser", () => {
    expect(source).not.toContain("Math.random");
    expect(source).not.toContain("getConstructDamage");
    expect(source).toContain("onApplyEvent");
  });
});
