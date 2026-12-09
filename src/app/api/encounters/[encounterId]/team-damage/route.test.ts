import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("./route.ts", import.meta.url), "utf8").replace(/\r\n/g, "\n");

describe("Team Attack Damage route", () => {
  it("keeps authentication, strict payload parsing and transactional writes", () => {
    expect(source).toContain('request.headers.get("Authorization")');
    expect(source).toContain('header?.startsWith("Bearer ")');
    expect(source).toContain('new Set(["targetId", "members"])');
    expect(source).toContain(
      'new Set([\n      "participantId",\n      "powerId",\n      "effectId",\n      "role",\n    ])',
    );
    expect(source).toContain("db.runTransaction");
    expect(source).toContain("transaction.update(encounterReference");
  });

  it("resolves selected powers from linked sheets before calling the domain pipeline", () => {
    expect(source).toContain("mapCharacterSnapshot");
    expect(source).toContain("executeCharacterTeamDamageAttack(");
    expect(source).toContain("rollForAttempt()");
    expect(source).toContain("participant.characterId");
    expect(source).toContain(
      'message: "Não foi possível executar o Team Attack com Dano"',
    );
  });
});
