import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("./route.ts", import.meta.url), "utf8");

describe("character Nullify route", () => {
  it("keeps authentication, strict payload parsing and transactional writes", () => {
    expect(source).toContain('request.headers.get("Authorization")');
    expect(source).toContain('header?.startsWith("Bearer ")');
    expect(source).toContain(
      'new Set(["powerId", "effectId", "targetId", "targetPowerId", "targetEffectId"])',
    );
    expect(source).toContain("db.runTransaction");
    expect(source).toContain("transaction.update(encounterReference");
    expect(source).toContain("createCharacterNullifyBroadAuthorization(");
    expect(source).toContain('allowBroad: current.adminId.trim() !== ""');
    expect(source).not.toContain(
      'new Set(["powerId", "effectId", "targetId", "targetPowerId", "targetEffectId", "broadAuthorization"])',
    );
  });

  it("resolves linked sheets before invoking the canonical Nullify boundary", () => {
    expect(source).toContain("mapCharacterSnapshot");
    expect(source).toContain("executeCharacterNullify(");
    expect(source).toContain("const rollForAttempt = createRetryStableD20();");
    expect(source).toContain("audit.roll(rollForAttempt()),");
    expect(source).toContain("participant.characterId");
    expect(source).toContain('message: "Não foi possível executar Nulificar"');
  });
});
