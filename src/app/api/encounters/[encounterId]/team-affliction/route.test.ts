import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("./route.ts", import.meta.url), "utf8");

describe("Team Attack Affliction route", () => {
  it("keeps authentication, strict payload parsing and transactional writes", () => {
    expect(source).toContain('request.headers.get("Authorization")');
    expect(source).toContain('header?.startsWith("Bearer ")');
    expect(source).toContain('new Set(["targetId", "members"])');
    expect(source).toContain('"participantId"');
    expect(source).toContain('"powerId"');
    expect(source).toContain('"effectId"');
    expect(source).toContain('"role"');
    expect(source).toContain("db.runTransaction");
    expect(source).toContain("transaction.update(encounterReference");
  });

  it("resolves linked sheets before invoking the canonical Team Affliction boundary", () => {
    expect(source).toContain("mapCharacterSnapshot");
    expect(source).toContain("executeCharacterTeamAfflictionAttack(");
    expect(source).toContain("fixedRoller(checkRolls)");
    expect(source).toContain("participant.characterId");
    expect(source).toContain(
      'message: "Não foi possível executar o Team Attack com Aflição"',
    );
  });
});
