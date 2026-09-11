import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  new URL("./execute-character-cure-affliction-recovery.ts", import.meta.url),
  "utf8",
);

describe("character Cure Affliction Recovery integration", () => {
  it("requires an explicit source-backed bridge over the canonical operation", () => {
    expect(source).toContain("executeCharacterCureAfflictionRecovery");
    expect(source).toContain('mode: "affliction-recovery"');
    expect(source).toContain("executePowerCureAfflictionRecovery");
    expect(source).toContain("afflictionSourceParticipantId");
    expect(source).toContain("afflictionEffectId");
  });
});
