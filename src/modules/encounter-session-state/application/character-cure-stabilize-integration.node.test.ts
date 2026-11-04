import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("character Cure Stabilize encounter integration", () => {
  it("requires the production bridge to delegate automatic stabilization", () => {
    const implementationPath = resolve(
      process.cwd(),
      "src/modules/encounter-session-state/application/execute-character-cure-stabilize.ts",
    );
    if (!existsSync(implementationPath)) {
      throw new Error("CHARACTER_CURE_STABILIZE_IMPLEMENTATION_MISSING");
    }

    const source = readFileSync(implementationPath, "utf8");
    expect(source).toContain("executePowerCureStabilize");
  });
});
