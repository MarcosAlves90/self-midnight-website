import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  new URL("./encounter-affliction-action.tsx", import.meta.url),
  "utf8",
);

describe("EncounterAfflictionAction", () => {
  it("keeps explicit loading, empty, retry and execution states", () => {
    expect(source).toContain("Carregando Aflições");
    expect(source).toContain("Nenhuma Aflição compatível");
    expect(source).toContain("Tentar novamente");
    expect(source).toContain("Resolvendo Aflição…");
    expect(source).toContain("tentam recuperação");
    expect(source).not.toContain("Recuperação no fim do turno");
  });

  it("renders persisted conditions and does not recompute resistance rules in the UI", () => {
    expect(source).toContain("sessionParticipant.conditions");
    expect(source).toContain("lastSummary.appliedStage");
    expect(source).not.toContain("Math.random");
    expect(source).not.toContain("+ 10");
  });

  it("keeps Split target ranks explicit without recomputing combat outcomes", () => {
    expect(source).toContain("options.splits");
    expect(source).toContain('mode: "split"');
    expect(source).toContain("targetRanks");
    expect(source).toContain("Graduações aplicadas");
    expect(source).toContain("Usar Aflição Dividida");
    expect(source).not.toContain("Math.random");
  });

  it("renders Secondary Effect as a server-resolved Affliction mode", () => {
    expect(source).toContain("options.secondaries");
    expect(source).toContain('mode: "secondary"');
    expect(source).toContain("secondaryEffect.dueTurnKey");
    expect(source).toContain("Usar Aflição com Efeito Secundário");
    expect(source).not.toContain("Math.random");
  });

  it("renders Area Perception with explicit origin and server-derived evidence", () => {
    expect(source).toContain("options.areaPerceptions");
    expect(source).toContain('mode: "area-perception"');
    expect(source).toContain("targetEvidence");
    expect(source).toContain("<EncounterAreaOriginBoard");
    expect(source).not.toContain("Origem X");
    expect(source).not.toContain("Origem Y");
    expect(source).toContain("expectedVersion: encounter.version");
    expect(source).toContain("Cobertura total");
    expect(source).toContain("Não há teste de ataque nem de Esquiva");
    expect(source).not.toContain("Math.random");
  });

  it("offers a locked Power Attack control for direct Affliction", () => {
    expect(source).toContain('id="encounter-affliction-power-attack"');
    expect(source).toContain("selectedPowerAttackPenalty");
    expect(source).toContain("activePowerAttackPenalty");
    expect(source).toContain("maxPowerAttackPenalty");
    expect(source).toContain("powerAttackPenalty: selectedPowerAttackPenalty");
    expect(source).toContain("lastSummary.effectiveAfflictionRank");
    expect(source).toContain("lastSummary.powerAttackPenalty");
  });

  it("submits Power Attack for Multiattack/Split and renders zero-N results", () => {
    expect(source).toContain('mode: "multiattack"');
    expect(source).toContain('mode: "split"');
    expect(source).toContain("powerAttackPenalty: selectedPowerAttackPenalty");
    expect(source).toContain("lastSummary.powerAttackPenalty !== undefined");
    expect(source).toContain(
      "lastSummary.effectiveAfflictionRank !== undefined",
    );
    expect(source).toContain(
      "Math.min(split.maxTargets, effectiveAfflictionRank)",
    );
    expect(source).not.toContain("attackModifiers:");
  });
});
