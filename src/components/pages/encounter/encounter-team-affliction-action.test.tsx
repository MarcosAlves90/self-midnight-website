import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  new URL("./encounter-team-affliction-action.tsx", import.meta.url),
  "utf8",
);

describe("EncounterTeamAfflictionAction", () => {
  it("keeps explicit loading, empty, retry and execution states", () => {
    expect(source).toContain("Team Attack · Aflição");
    expect(source).toContain("Carregando participantes e ataques");
    expect(source).toContain("São necessárias duas fichas");
    expect(source).toContain("Tentar novamente");
    expect(source).toContain("Resolvendo Team Attack…");
  });

  it("renders the persisted shared resistance and Affliction result without resolving rules in the UI", () => {
    expect(source).toContain("lastSummary.resistance.total");
    expect(source).toContain("lastSummary.resistance.difficultyClass");
    expect(source).toContain("lastSummary.appliedStage");
    expect(source).toContain("lastSummary.target.conditions");
    expect(source).not.toContain("Math.random");
    expect(source).not.toContain("getPowerSavingThrowDifficulty");
  });
});
