import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("./route.ts", import.meta.url), "utf8");

describe("natural damage recovery route", () => {
  it("requires the authenticated administrator who owns the encounter", () => {
    expect(source).toContain("decoded.admin === true");
    expect(source).toContain(
      "Somente administradores podem executar recuperação natural de Dano",
    );
    expect(source).toContain("canManageEncounter(current, user.uid, user.isAdministrator)");
  });

  it("derives the server-side recovery result and persists it transactionally", () => {
    expect(source).toContain("getNaturalDamageRecoveryStep");
    expect(source).toContain("recoverNaturalDamage");
    expect(source).toContain("db.runTransaction");
    expect(source).toContain("transaction.update(reference");
    expect(source).toContain("naturalDamageRecoveryLedger");
    expect(source).toContain("Object.prototype.hasOwnProperty.call");
    expect(source).not.toContain("input.condition");
    expect(source).not.toContain("input.roll");
  });
});
