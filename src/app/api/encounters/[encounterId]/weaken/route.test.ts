import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("./route.ts", import.meta.url), "utf8");

describe("character Multiattack Weaken route", () => {
  it("keeps the direct Power Attack choice optional and derived mechanics server-owned", () => {
    expect(source).toContain('"powerAttackPenalty"');
    expect(source).toContain("Number.isInteger(input.powerAttackPenalty)");
    expect(source).toContain("powerAttackPenalty: input.powerAttackPenalty");
    expect(source).toContain("hasPowerAttackAdvantage(character.advantages)");
    expect(source).toContain(
      "current.state.participants[actorId]?.powerAttackManeuver?.penalty",
    );
    expect(source).toContain("cachedDirectRoller(checkRolls)");
    expect(source).not.toMatch(/effectRank\s*:/);
    expect(source).not.toMatch(/attackBonus\s*:/);
  });
  it("keeps authentication, explicit mode parsing, and transactional writes", () => {
    expect(source).toContain('request.headers.get("Authorization")');
    expect(source).toContain('header?.startsWith("Bearer ")');
    expect(source).toContain(
      'const requiredFields = ["mode", "powerId", "effectId", "targetIds"]',
    );
    expect(source).toContain("requiredFields.some");
    expect(source).toContain("powerAttackPenalty");
    expect(source).toContain('mode: "multiattack"');
    expect(source).toContain("db.runTransaction");
    expect(source).toContain("transaction.update(encounterReference");
  });

  it("resolves every selected target sheet before invoking the character bridge", () => {
    expect(source).toContain("executeCharacterWeakenMultiattack(");
    expect(source).toContain("targetCharacterSnapshots");
    expect(source).toContain("Object.fromEntries(");
    expect(source).toContain(
      "cachedSequenceRoller(checkRolls, targetIds.length * 2)",
    );
    expect(source).toContain("listCharacterWeakenMultiattackOptions");
    expect(source).not.toMatch(/attackBonus\s*:/);
    expect(source).not.toMatch(/lostPoints\s*:/);
  });

  it("keeps Split allocation explicit while deriving combat data server-side", () => {
    expect(source).toContain('input.mode === "split"');
    expect(source).toContain("O Enfraquecer Dividido");
    expect(source).toContain("targetRanks: input.targetRanks");
    expect(source).toContain("executeCharacterWeakenSplit(");
    expect(source).toContain("listCharacterWeakenSplitOptions");
    expect(source).not.toMatch(/attackBonus\s*:/);
    expect(source).not.toMatch(/targetDefense\s*:/);
    expect(source).not.toMatch(/lostPoints\s*:/);
  });
});
