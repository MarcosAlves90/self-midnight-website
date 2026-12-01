import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  new URL("./encounter-nullify-area-action.tsx", import.meta.url),
  "utf8",
);

describe("EncounterNullifyAreaAction", () => {
  it("keeps explicit loading, empty, retry and execution states", () => {
    expect(source).toContain("Carregando ações de Nulificar em Área");
    expect(source).toContain("Nenhuma ação de Nulificar em Área compatível");
    expect(source).toContain("Tentar novamente");
    expect(source).toContain("Resolvendo Nulificar em Área…");
  });

  it("selects only repository-provided actor and target identifiers", () => {
    expect(source).toContain("powerId");
    expect(source).toContain("effectId");
    expect(source).toContain("targetId");
    expect(source).toContain("targetPowerId");
    expect(source).toContain("targetEffectId");
    expect(source).toMatch(/<Checkbox\s+[^>]*checked=/s);
    expect(source).toContain("selectedTargets");
    expect(source).toContain("lastSummary.targets");
    expect(source).toContain("Burst");
    expect(source).toContain("origin");
    expect(source).toContain("geometry");
    expect(source).toContain("target.dodge");
    expect(source).toContain("effectiveEffectRank");
    expect(source).toContain("Esquiva");
    expect(source).toContain("areaDistanceRank");
    expect(source).toContain("areaDistanceFeet");
    expect(source).toContain("areaRadiusFeet");
    expect(source).toContain("Line");
    expect(source).toContain("Cone");
    expect(source).toContain("Cylinder");
    expect(source).toContain("Cloud");
    expect(source).toContain("uma rodada");
    expect(source).toContain("Perception");
    expect(source).toContain("perceptionAvailable");
    expect(source).toContain('areaMode === "perception"');
    expect(source).toContain("targetPointPerceived");
    expect(source).toContain("perceptionSense");
    expect(source).toContain("isEncounterPerceptionBlocked");
    expect(source).toContain("Bloqueado pela cena");
    expect(source).toContain("Shapeable");
    expect(source).toContain("shapeableAvailable");
    expect(source).toContain('areaMode === "shapeable"');
    expect(source).toContain("shapeableCells");
    expect(source).toContain("volumeCubicFeet");
    expect(source).toContain("nível zero");
    expect(source).toContain("x,y,z");
    expect(source).toContain('areaMode === "cone"');
    expect(source).toContain("coneAvailable");
    expect(source).toContain('areaMode === "cylinder"');
    expect(source).toContain("cylinderAvailable");
    expect(source).toContain("areaLengthFeet");
    expect(source).toContain("areaRadiusFeet");
    expect(source).toContain("directionX");
    expect(source).toContain("directionY");
    expect(source).not.toContain("Math.random");
    expect(source).not.toContain("targetEffectRank + 10");
  });

  it("keeps Range Perception Burst distinct from Shape Perception", () => {
    expect(source).toContain('selectedAttack.range === "perception"');
    expect(source).toContain("const rangePerception");
    expect(source).toContain("originPerceived");
    expect(source).toContain("targetEvidence");
    expect(source).toContain("sem Dodge");
    expect(source).toContain("qualquer distância");
    expect(source).toContain("perceptionSense");
  });

  it("reports the server-derived Range Perception blocking mode", () => {
    expect(source).toContain("perceptionBlockMode");
    expect(source).toContain("Cobertura total");
    expect(source).toContain("ocultação");
  });
});
