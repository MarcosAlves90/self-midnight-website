import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  new URL("./encounter-nullify-action.tsx", import.meta.url),
  "utf8",
);

describe("EncounterNullifyAction", () => {
  it("keeps explicit loading, empty, retry and execution states", () => {
    expect(source).toContain("Carregando ações de Nulificar");
    expect(source).toContain("Nenhuma ação de Nulificar compatível");
    expect(source).toContain("Tentar novamente");
    expect(source).toContain("Resolvendo Nulificar…");
  });

  it("selects a target effect from repository options without recomputing Nullify rules", () => {
    expect(source).toContain("targetEffectId");
    expect(source).toContain("compatiblePowerIds");
    expect(source).toContain("broadCompatiblePowerIds");
    expect(source).toContain("requiresBroad");
    expect(source).toContain("Amplo");
    expect(source).toContain("lastSummary.targetEffect");
    expect(source).not.toContain("Math.random");
    expect(source).not.toContain("targetEffectRank + 10");
  });
});
