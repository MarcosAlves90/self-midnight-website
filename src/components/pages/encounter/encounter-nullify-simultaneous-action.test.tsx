import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  new URL("./encounter-nullify-simultaneous-action.tsx", import.meta.url),
  "utf8",
);

describe("EncounterNullifySimultaneousAction", () => {
  it("keeps explicit loading, empty, retry and execution states", () => {
    expect(source).toContain("Carregando ações de Nulificar Simultâneo");
    expect(source).toContain(
      "Nenhuma ação de Nulificar Simultâneo compatível",
    );
    expect(source).toContain("Tentar novamente");
    expect(source).toContain("Resolvendo Nulificar Simultâneo…");
  });

  it("selects only repository-provided actor and target identifiers", () => {
    expect(source).toContain("powerId");
    expect(source).toContain("targetId");
    expect(source).toContain("targetEffectIds");
    expect(source).toContain("selectedTargetEffectIds");
    expect(source).toContain('type="checkbox"');
    expect(source).toContain("precise");
    expect(source).toContain("lastSummary.targets");
    expect(source).toContain("target.effects.length");
    expect(source).not.toContain("Math.random");
    expect(source).not.toContain("targetEffectRank + 10");
  });
});
