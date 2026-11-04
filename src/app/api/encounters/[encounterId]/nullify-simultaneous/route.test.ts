import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("./route.ts", import.meta.url), "utf8");

describe("character Simultaneous Nullify route", () => {
  it("keeps authentication, strict identifier parsing and transactional writes", () => {
    expect(source).toContain('request.headers.get("Authorization")');
    expect(source).toContain('header?.startsWith("Bearer ")');
    expect(source).toContain(
      'new Set(["powerId", "effectId", "targetId", "targetEffectIds"])',
    );
    expect(source).toContain("targetEffectIds");
    expect(source).toContain("Array.isArray");
    expect(source).toContain("db.runTransaction");
    expect(source).toContain("transaction.update(encounterReference");
  });

  it("resolves linked sheets before invoking the canonical Simultaneous boundary", () => {
    expect(source).toContain("mapCharacterSnapshot");
    expect(source).toContain("executeCharacterNullifySimultaneous(");
    expect(source).toContain("fixedRoller(checkRolls)");
    expect(source).toContain("participant.characterId");
    expect(source).toContain(
      'message: "Não foi possível executar Nulificar Simultâneo"',
    );
    expect(source).not.toContain("targetEffects:");
    expect(source).not.toContain("attackBonus:");
  });
});
