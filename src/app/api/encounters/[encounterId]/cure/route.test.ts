import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { createCureTransactionRolls } from "./cure-transaction-rolls";

const source = readFileSync(new URL("./route.ts", import.meta.url), "utf8");

describe("Cure dice across transaction attempts", () => {
  it("leaves rejected requests undrawn and reuses the exact dice on retry", () => {
    const draw = vi.fn().mockReturnValueOnce(7).mockReturnValueOnce(16);
    const startAttempt = createCureTransactionRolls("at-distance", draw);
    startAttempt();
    expect(draw).not.toHaveBeenCalled();
    const first = startAttempt();
    expect([first(), first()]).toEqual([7, 16]);
    const retry = startAttempt();
    expect([retry(), retry()]).toEqual([7, 16]);
    expect(() => retry()).toThrow(/mais rolagens/);
    expect(draw).toHaveBeenCalledTimes(2);
  });

  it.each([undefined, "area", "empathetic", "energizing", "at-perception", "affliction-recovery", "resurrection"])(
    "allows a single roll for %s", (mode) => {
      const draw = vi.fn(() => 11);
      const attempt = createCureTransactionRolls(mode, draw)();
      expect(attempt()).toBe(11);
      expect(() => attempt()).toThrow(/mais rolagens/);
      expect(draw).toHaveBeenCalledTimes(1);
    },
  );

  it.each(["stabilize", "stabilize-area", "disease-poison", "disease-poison-area", "restorative", "restorative-persistent"])(
    "does not draw dice for %s", (mode) => {
      const draw = vi.fn(() => 11);
      expect(createCureTransactionRolls(mode, draw)()).toThrow(/mais rolagens/);
      expect(draw).not.toHaveBeenCalled();
    },
  );
});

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
    expect(source).toContain("checkRolls()");
    expect(source).toContain("actor.characterId");
    expect(source).toContain('message: "Não foi possível executar Cura"');
  });

  it("keeps distance Cure explicit and server-derived", () => {
    expect(source).toContain("executeCharacterCureAtDistance");
    expect(source).toContain('input.mode === "at-distance"');
    expect(source).toContain("listCharacterCureAtDistanceOptions");
    expect(source).toContain("targetCharacter");
  });

  it("keeps Perception Cure explicit, character-backed and single-roll", () => {
    expect(source).toContain("executeCharacterCureAtPerception");
    expect(source).toContain('input.mode === "at-perception"');
    expect(source).toContain("listCharacterCureAtPerceptionOptions");
    expect(source).toContain("perceptionCures");
    expect(source).toContain("perceptionTargets");
    expect(source).toContain("targetCharacter");
  });

  it("keeps Empathic Cure explicit, character-backed and single-roll", () => {
    expect(source).toContain("executeCharacterCureEmpathetic");
    expect(source).toContain('input.mode === "empathetic"');
    expect(source).toContain("listCharacterCureEmpatheticOptions");
    expect(source).toContain("empatheticCures");
    expect(source).toContain("empatheticTargets");
    expect(source).toContain("targetCharacter");
  });

  it("keeps Energizing Cure explicit, character-backed and single-roll", () => {
    expect(source).toContain("executeCharacterCureEnergizing");
    expect(source).toContain('input.mode === "energizing"');
    expect(source).toContain("listCharacterCureEnergizingOptions");
    expect(source).toContain("energizingCures");
    expect(source).toContain("energizingTargets");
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
  });

  it("keeps Resurrection explicit, time-bound and single-roll", () => {
    expect(source).toContain("executeCharacterCureResurrection");
    expect(source).toContain('input.mode === "resurrection"');
    expect(source).toContain("listCharacterCureResurrectionOptions");
    expect(source).toContain("resurrections");
    expect(source).toContain("minutesSinceDeath");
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
