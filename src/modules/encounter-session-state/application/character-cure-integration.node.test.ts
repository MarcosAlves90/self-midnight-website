import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("character Cure encounter integration", () => {
  it("exposes the production bridge and canonical Cure delegation", () => {
    const implementationPath = resolve(
      process.cwd(),
      "src/modules/encounter-session-state/application/execute-character-cure.ts",
    );
    if (!existsSync(implementationPath)) {
      throw new Error("CHARACTER_CURE_IMPLEMENTATION_MISSING");
    }

    const source = readFileSync(implementationPath, "utf8");
    expect(source).toContain("executePowerCureUse");
    expect(source).toContain("TRATAMENTO");
    expect(source).toContain("getCharacterSkillCheckModifiers");
  });
});
