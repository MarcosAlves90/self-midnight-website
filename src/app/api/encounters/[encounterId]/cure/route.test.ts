import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("./route.ts", import.meta.url), "utf8");

describe("character Cure route", () => {
  it("keeps authentication, strict payload parsing and transactional writes", () => {
    expect(source).toContain('request.headers.get("Authorization")');
    expect(source).toContain('header?.startsWith("Bearer ")');
    expect(source).toContain('"mode"');
    expect(source).toContain("db.runTransaction");
    expect(source).toContain("transaction.update(encounterReference");
  });

  it("resolves linked sheets before invoking the canonical Cure boundary", () => {
    expect(source).toContain("mapCharacterSnapshot");
    expect(source).toContain("executeCharacterCure(");
    expect(source).toContain("fixedRoller(checkRolls)");
    expect(source).toContain("actor.characterId");
    expect(source).toContain('message: "Não foi possível executar Cura"');
  });

  it("keeps distance Cure explicit and server-derived", () => {
    expect(source).toContain("executeCharacterCureAtDistance");
    expect(source).toContain('input.mode === "at-distance"');
    expect(source).toContain("listCharacterCureAtDistanceOptions");
    expect(source).toContain("Array.from({ length: 2 }, randomD20)");
    expect(source).toContain("targetCharacter");
  });

  it("keeps Perception Cure explicit, character-backed and single-roll", () => {
    expect(source).toContain("executeCharacterCureAtPerception");
    expect(source).toContain('input.mode === "at-perception"');
    expect(source).toContain("listCharacterCureAtPerceptionOptions");
    expect(source).toContain("perceptionCures");
    expect(source).toContain("perceptionTargets");
    expect(source).toContain("Array.from({ length: 1 }, randomD20)");
    expect(source).toContain("targetCharacter");
  });

  it("keeps Empathic Cure explicit, character-backed and single-roll", () => {
    expect(source).toContain("executeCharacterCureEmpathetic");
    expect(source).toContain('input.mode === "empathetic"');
    expect(source).toContain("listCharacterCureEmpatheticOptions");
    expect(source).toContain("empatheticCures");
    expect(source).toContain("empatheticTargets");
    expect(source).toContain("Array.from({ length: 1 }, randomD20)");
    expect(source).toContain("targetCharacter");
  });

  it("keeps Energizing Cure explicit, character-backed and single-roll", () => {
    expect(source).toContain("executeCharacterCureEnergizing");
    expect(source).toContain('input.mode === "energizing"');
    expect(source).toContain("listCharacterCureEnergizingOptions");
    expect(source).toContain("energizingCures");
    expect(source).toContain("energizingTargets");
    expect(source).toContain("Array.from({ length: 1 }, randomD20)");
    expect(source).toContain("targetCharacter");
  });

  it("keeps disease-and-poison Cure explicit, character-backed and roll-free", () => {
    expect(source).toContain("executeCharacterCureDiseasePoison");
    expect(source).toContain('input.mode === "disease-poison"');
    expect(source).toContain("listCharacterCureDiseasePoisonOptions");
    expect(source).toContain("diseasePoisonCures");
    expect(source).toContain("diseasePoisonTargets");
    expect(source).toContain("targetCharacter");
  });

  it("keeps Area disease-and-poison Cure explicit, character-backed and roll-free", () => {
    expect(source).toContain("executeCharacterCureDiseasePoisonArea");
    expect(source).toContain('input.mode === "disease-poison-area"');
    expect(source).toContain("listCharacterCureDiseasePoisonAreaOptions");
    expect(source).toContain("diseasePoisonAreaCures");
    expect(source).toContain("targetIds");
    expect(source).toContain("checkRolls");
  });

  it("keeps ordinary Area Cure explicit, character-backed and single-roll", () => {
    expect(source).toContain("executeCharacterCureArea");
    expect(source).toContain('input.mode === "area"');
    expect(source).toContain("listCharacterCureAreaOptions");
    expect(source).toContain("areaCures");
    expect(source).toContain("areaTargets");
    expect(source).toContain("Array.from({ length: 1 }, randomD20)");
    expect(source).toContain("targetCharacters");
  });

  it("keeps Area Stabilize explicit, character-backed and roll-free", () => {
    expect(source).toContain("executeCharacterCureStabilizeArea");
    expect(source).toContain('input.mode === "stabilize-area"');
    expect(source).toContain("listCharacterCureStabilizeAreaOptions");
    expect(source).toContain("stabilizeAreaCures");
    expect(source).toContain("stabilizeAreaTargets");
    expect(source).toContain("targetIds");
    expect(source).toContain("targetCharacters");
  });

  it("keeps Affliction Recovery explicit, source-backed and single-roll", () => {
    expect(source).toContain("executeCharacterCureAfflictionRecovery");
    expect(source).toContain('input.mode === "affliction-recovery"');
    expect(source).toContain("listCharacterCureAfflictionRecoveryOptions");
    expect(source).toContain("afflictionRecoveryCures");
    expect(source).toContain("afflictionSourceParticipantId");
    expect(source).toContain("afflictionPowerId");
    expect(source).toContain("Array.from({ length: 1 }, randomD20)");
  });

  it("keeps Resurrection explicit, time-bound and single-roll", () => {
    expect(source).toContain("executeCharacterCureResurrection");
    expect(source).toContain('input.mode === "resurrection"');
    expect(source).toContain("listCharacterCureResurrectionOptions");
    expect(source).toContain("resurrections");
    expect(source).toContain("minutesSinceDeath");
    expect(source).toContain("Array.from({ length: 1 }, randomD20)");
  });

  it("keeps Stabilize explicit and separate from the rolled Cure path", () => {
    expect(source).toContain("executeCharacterCureStabilize");
    expect(source).toContain('input.mode === "stabilize"');
    expect(source).toContain("getStabilizationTargetParticipants");
    expect(source).toContain("const checkRolls =");
  });

  it("keeps Restorative explicit, trait-bound and roll-free", () => {
    expect(source).toContain("executeCharacterCureRestorative");
    expect(source).toContain('input.mode === "restorative"');
    expect(source).toContain("getRestorativeTargetParticipants");
    expect(source).toContain('"traitId"');
    expect(source).toContain("listCharacterCureRestorativeOptions");
  });

  it("keeps Persistent Restorative explicit and separate from ordinary Restorative", () => {
    expect(source).toContain("executeCharacterCureRestorativePersistent");
    expect(source).toContain('input.mode === "restorative-persistent"');
    expect(source).toContain("listCharacterCureRestorativePersistentOptions");
    expect(source).toContain("persistentRestorations");
  });
});
