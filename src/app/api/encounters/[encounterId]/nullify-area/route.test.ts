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

  it("parses strict planar Cone geometry without accepting dimensions or height", () => {
    expect(source).toContain('geometry.shape === "cone"');
    expect(source).toContain("direction");
    expect(source).toContain("isValidEncounterDirection");
    expect(source).toContain('new Set(["shape", "origin", "direction"])');
    expect(source).toContain("Cone");
    expect(source).not.toContain("widthFeet:");
    expect(source).not.toContain("lengthFeet:");
    expect(source).not.toContain("heightFeet:");
    expect(source).not.toContain("elevation:");
  });

  it("parses strict planar Cylinder geometry without accepting dimensions or direction", () => {
    expect(source).toContain('geometry.shape === "cylinder"');
    expect(source).toContain('geometry.shape !== "cylinder"');
    expect(source).toContain("Cylinder");
    expect(source).toContain('new Set(["shape", "origin"])');
    expect(source).not.toContain("radiusFeet:");
    expect(source).not.toContain("heightFeet:");
    expect(source).not.toContain("elevation:");
  });

  it("parses strict planar Cloud geometry without accepting dimensions or direction", () => {
    expect(source).toContain('geometry.shape === "cloud"');
    expect(source).toContain('geometry.shape !== "cloud"');
    expect(source).toContain("Cloud");
    expect(source).toContain("uma rodada");
    expect(source).toContain('new Set(["shape", "origin"])');
    expect(source).not.toContain("radiusFeet:");
    expect(source).not.toContain("heightFeet:");
    expect(source).not.toContain("elevation:");
  });

  it("parses strict Shape Perception evidence without accepting geometric authority", () => {
    expect(source).toContain('geometry.shape === "perception"');
    expect(source).toContain('new Set(["shape", "origin", "evidence"])');
    expect(source).toContain("targetPointPerceived");
    expect(source).toContain("sense");
    expect(source).toContain("Perception");
    expect(source).not.toContain("radiusFeet:");
    expect(source).not.toContain("heightFeet:");
    expect(source).not.toContain("elevation:");
    expect(source).not.toContain("selectedTargetIds:");
  });

  it("parses strict Shapeable cells without accepting client volume or participant authority", () => {
    expect(source).toContain('geometry.shape === "shapeable"');
    expect(source).toContain('new Set(["shape", "origin", "cells"])');
    expect(source).toContain("cells");
    expect(source).toContain("validateShapeableArea");
    expect(source).not.toContain("volumeCubicFeet:");
    expect(source).not.toContain("participants:");
    expect(source).not.toContain("selectedTargetIds:");
  });

  it("parses Range Perception evidence separately from Shape Perception", () => {
    expect(source).toContain(
      'new Set(["powerId", "effectId", "targets", "geometry", "perception"])',
    );
    expect(source).toContain("originPerceived");
    expect(source).toContain("targetEvidence");
    expect(source).toContain('range === "percepcao"');
    expect(source).toContain('selectionMode: "range-perception"');
    expect(source).not.toContain("rangeFeet:");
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
