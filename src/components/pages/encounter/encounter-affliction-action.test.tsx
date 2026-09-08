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
});
