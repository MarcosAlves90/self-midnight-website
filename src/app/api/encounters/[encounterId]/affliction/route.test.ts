import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("./route.ts", import.meta.url), "utf8");

describe("character Multiattack Affliction route", () => {
  it("keeps authentication, explicit mode parsing, and transactional writes", () => {
    expect(source).toContain('request.headers.get("Authorization")');
    expect(source).toContain('header?.startsWith("Bearer ")');
    expect(source).toMatch(
      /new Set\(\[\s*"mode",\s*"powerId",\s*"effectId",\s*"targetIds",\s*"powerAttackPenalty"/,
    );
    expect(source).toContain('mode: "multiattack"');
    expect(source).toContain("db.runTransaction");
    expect(source).toContain("transaction.update(encounterReference");
  });

  it("resolves every selected target sheet before invoking the character bridge", () => {
    expect(source).toContain("executeCharacterAfflictionMultiattack(");
    expect(source).toContain("targetCharacterSnapshots");
    expect(source).toContain("Object.fromEntries(");
    expect(source).toContain("fixedRoller(checkRolls)");
    expect(source).toContain("listCharacterAfflictionMultiattackOptions");
    expect(source).not.toMatch(/attackBonus\s*:/);
    expect(source).not.toMatch(/toughness\s*:/i);
  });

  it("keeps Split allocation explicit while deriving combat data server-side", () => {
    expect(source).toContain('input.mode === "split"');
    expect(source).toContain('"targetRanks"');
    expect(source).toContain("targetRanks: input.targetRanks");
    expect(source).toContain("executeCharacterAfflictionSplit(");
    expect(source).toContain("listCharacterAfflictionSplitOptions");
    expect(source).not.toMatch(/attackBonus\s*:/);
    expect(source).not.toMatch(/difficultyClass\s*:/);
  });

  it("exposes the authenticated Secondary Effect bridge without client mechanics", () => {
    expect(source).toContain(
      'new Set(["mode", "powerId", "effectId", "targetId"])',
    );
    expect(source).toContain('input.mode === "secondary"');
    expect(source).toContain('mode: "secondary"');
    expect(source).toContain("listCharacterAfflictionSecondaryOptions");
    expect(source).toContain("executeCharacterAfflictionSecondary(");
    expect(source).toContain("secondary-affliction");
    expect(source).toContain("fixedRoller(checkRolls)");
    expect(source).not.toMatch(/attackBonus\s*:/);
    expect(source).not.toMatch(/difficultyClass\s*:/);
  });

  it("exposes the bounded Area Perception bridge without client targeting mechanics", () => {
    expect(source).toMatch(
      /new Set\(\[\s*"mode",\s*"powerId",\s*"effectId",\s*"geometry",\s*"perception",\s*"expectedVersion",?\s*\]\)/,
    );
    expect(source).toContain('mode: "area-perception"');
    expect(source).toContain("executeCharacterAfflictionArea(");
    expect(source).toContain("listCharacterAfflictionAreaOptions");
    expect(source).toContain("targetEvidence");
    expect(source).toContain("isValidEncounterPosition");
    expect(source).toContain("stableAreaAfflictionRoller()");
    expect(source).toContain("fixedRoller(checkRolls)");
    expect(source).not.toMatch(/targetIds\s*:\s*input\./);
    expect(source).not.toMatch(/attackBonus\s*:/);
    expect(source).not.toMatch(/difficultyClass\s*:/);
  });

  it("accepts only a bounded Power Attack selection on the direct bridge", () => {
    expect(source).toContain('"powerAttackPenalty"');
    expect(source).toContain("Number.isInteger(input.powerAttackPenalty)");
    expect(source).toContain("powerAttackPenalty: input.powerAttackPenalty");
    expect(source).toContain("activePowerAttackPenalty");
    expect(source).toContain("maxPowerAttackPenalty");
    expect(source).not.toContain("effectiveAfflictionRank: input.");
  });
});
