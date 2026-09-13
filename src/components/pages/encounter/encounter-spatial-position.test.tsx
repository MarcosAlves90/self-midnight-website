import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  new URL("./encounter-spatial-position.tsx", import.meta.url),
  "utf8",
);

describe("EncounterSpatialPosition", () => {
  it("exposes readable legacy and coordinate states", () => {
    expect(source).toContain("Coordenadas espaciais");
    expect(source).toContain("coordenadas em pés");
    expect(source).toContain("posição não definida");
    expect(source).toContain("Salvar posição");
    expect(source).toContain("Limpar posição");
  });

  it("sends only administrator set-position events", () => {
    expect(source).toContain('type: "set-position"');
    expect(source).toContain("position: { x, y }");
    expect(source).toContain("position: null");
    expect(source).toContain("isAdministrator");
    expect(source).toContain("disabled={isApplying}");
    expect(source).not.toContain("Math.random");
    expect(source).not.toContain("geometry");
    expect(source).not.toContain("radius");
  });

  it("exposes administrator line-of-effect blocker controls", () => {
    expect(source).toContain("Barreiras de linha de efeito");
    expect(source).toContain('type: "add-line-of-effect-blocker"');
    expect(source).toContain('type: "remove-line-of-effect-blocker"');
    expect(source).toContain("lineOfEffectBlockers");
    expect(source).toContain("Ponto inicial X (pés)");
    expect(source).toContain("Ponto final Y (pés)");
    expect(source).toContain("linha de efeito");
  });

  it("exposes administrator per-sense concealment controls", () => {
    expect(source).toContain("Ocultação por sentido");
    expect(source).toContain("perceptionBlockers");
    expect(source).toContain('type: "add-perception-blocker"');
    expect(source).toContain('type: "remove-perception-blocker"');
    expect(source).toContain("sentido");
    expect(source).toContain("participantId");
  });
});
