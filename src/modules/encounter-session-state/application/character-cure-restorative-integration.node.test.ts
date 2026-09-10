import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("character Cure Restorative encounter integration", () => {
  it("requires the production bridge to delegate automatic restoration", () => {
    const implementationPath = resolve(
      process.cwd(),
      "src/modules/encounter-session-state/application/execute-character-cure-restorative.ts",
    );
    if (!existsSync(implementationPath)) {
      throw new Error("CHARACTER_CURE_RESTORATIVE_IMPLEMENTATION_MISSING");
    }

    const source = readFileSync(implementationPath, "utf8");
    expect(source).toContain("executePowerCureRestorative");
  });
});
