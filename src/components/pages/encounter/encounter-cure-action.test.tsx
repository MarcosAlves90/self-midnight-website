import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  new URL("./encounter-cure-action.tsx", import.meta.url),
  "utf8",
);

describe("EncounterCureAction", () => {
  it("keeps explicit loading, empty, retry and execution states", () => {
    expect(source).toContain("Carregando ações de Cura");
    expect(source).toContain("Nenhuma ação de Cura compatível");
    expect(source).toContain("Tentar novamente");
    expect(source).toContain("Resolvendo Cura…");
  });

  it("submits repository-provided Cure options and displays the canonical summary", () => {
    expect(source).toContain("selectedCure.powerId");
    expect(source).toContain("selectedTarget.participantId");
    expect(source).toContain("selectedDistanceCure.powerId");
    expect(source).toContain('mode: "at-distance"');
    expect(source).toContain("selectedDistanceTarget.participantId");
    expect(source).toContain("selectedPerceptionCure.powerId");
    expect(source).toContain('mode: "at-perception"');
    expect(source).toContain("selectedPerceptionTarget.participantId");
    expect(source).toContain("Cura por Percepção");
    expect(source).toContain("selectedEmpatheticCure.powerId");
    expect(source).toContain('mode: "empathetic"');
    expect(source).toContain("selectedEmpatheticTarget.participantId");
    expect(source).toContain("selectedEnergizingCure.powerId");
    expect(source).toContain('mode: "energizing"');
    expect(source).toContain("selectedEnergizingTarget.participantId");
    expect(source).toContain("selectedDiseasePoisonCure.powerId");
    expect(source).toContain('mode: "disease-poison"');
    expect(source).toContain("selectedDiseasePoisonTarget.participantId");
    expect(source).toContain("Cura contra doença/veneno");
    expect(source).toContain("selectedDiseasePoisonAreaCure.powerId");
    expect(source).toContain('mode: "disease-poison-area"');
    expect(source).toContain("selectedDiseasePoisonAreaTargetIds");
    expect(source).toContain("Cura em Área contra doença/veneno");
    expect(source).toContain("selectedAreaCure.powerId");
    expect(source).toContain('mode: "area"');
    expect(source).toContain("selectedAreaTargetIds");
    expect(source).toContain("Cura em Área");
    expect(source).toContain("selectedStabilizeAreaCure.powerId");
    expect(source).toContain('mode: "stabilize-area"');
    expect(source).toContain("selectedStabilizeAreaTargetIds");
    expect(source).toContain("Cura em Área para estabilizar");
    expect(source).toContain("selectedAfflictionRecoveryCure");
    expect(source).toContain('mode: "affliction-recovery"');
    expect(source).toContain("afflictionSourceParticipantId");
    expect(source).toContain("Cura para recuperar Aflição");
    expect(source).toContain("selectedResurrectionCure");
    expect(source).toContain('mode: "resurrection"');
    expect(source).toContain("minutesSinceDeath");
    expect(source).toContain("Ressurreição");
    expect(source).toContain("lastSummary.bonus");
    expect(source).toContain("lastSummary.actor.conditions");
    expect(source).toContain("selectedStabilization.powerId");
    expect(source).toContain('mode: "stabilize"');
    expect(source).toContain("selectedRestoration.powerId");
    expect(source).toContain('mode: "restorative"');
    expect(source).toContain("selectedRestorationTrait.traitId");
    expect(source).toContain("selectedPersistentRestoration.powerId");
    expect(source).toContain('mode: "restorative-persistent"');
    expect(source).toContain("selectedPersistentRestorationTrait.traitId");
    expect(source).toContain("lastSummary.checkTotal");
    expect(source).toContain("lastSummary.target.conditions");
    expect(source).toContain("lastSummary.remainingPoints");
    expect(source).toContain("Nenhuma rolagem foi necessária");
    expect(source).not.toContain("Math.random");
    expect(source).not.toContain("difficultyClass =");
  });
});
