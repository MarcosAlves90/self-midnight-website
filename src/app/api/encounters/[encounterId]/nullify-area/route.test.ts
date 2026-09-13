import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("./route.ts", import.meta.url), "utf8");

describe("character Area Nullify route", () => {
  it("keeps authentication, strict identifier parsing and transactional writes", () => {
    expect(source).toContain('request.headers.get("Authorization")');
    expect(source).toContain('header?.startsWith("Bearer ")');
    expect(source).toContain(
      'new Set(["powerId", "effectId", "targets", "geometry"])',
    );
    expect(source).toContain("parseGeometry");
    expect(source).toContain("shape");
    expect(source).toContain("origin");
    expect(source).toContain("targetPowerId");
    expect(source).toContain("targetEffectId");
    expect(source).toContain("Array.isArray");
    expect(source).toContain("db.runTransaction");
    expect(source).toContain("transaction.update(encounterReference");
  });

  it("parses strict Line geometry without accepting client dimensions", () => {
    expect(source).toContain('geometry.shape === "line"');
    expect(source).toContain("direction");
    expect(source).toContain("isValidEncounterDirection");
    expect(source).toContain('new Set(["shape", "origin", "direction"])');
    expect(source).toContain('geometry.shape !== "line"');
    expect(source).toContain("Line");
    expect(source).toContain("executeCharacterNullifyArea(");
    expect(source).not.toContain("lineLengthFeet:");
    expect(source).not.toContain("selectedTargetIds:");
  });

  it("loads every linked sheet before invoking the canonical Area boundary", () => {
    expect(source).toContain("mapFirestoreToCharacter");
    expect(source).toContain("executeCharacterNullifyArea(");
    expect(source).toContain("fixedRoller(checkRolls)");
    expect(source).toContain("participant.characterId");
    expect(source).toContain(
      'message: "Não foi possível executar Nulificar em Área"',
    );
    expect(source).not.toContain("targetRank:");
    expect(source).not.toContain("targetResistance:");
    expect(source).toContain("input.geometry");
    expect(source).toContain("getTargetParticipants(current, user.uid)");
    expect(source).toContain("summary: result.summary");
    expect(source).not.toContain("dodge:");
  });
});
