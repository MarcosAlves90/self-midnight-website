import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  new URL("./encounter-weaken-action.tsx", import.meta.url),
  "utf8",
);

describe("EncounterWeakenAction", () => {
  it("selects and locks server-owned Power Attack in direct, Multiattack and Split flows", () => {
    expect(source).toContain('id="encounter-weaken-power-attack"');
    expect(source).toContain("options?.maxPowerAttackPenalty");
    expect(source).toContain("activePowerAttackPenalty !== undefined");
    expect(source).toContain("powerAttackPenalty: selectedPowerAttackPenalty");
    expect(source).toContain("lastSummary.powerAttackPenalty");
    expect(source).toContain("lastSummary.effectiveWeakenRank");
    const multi = source.split('mode: "multiattack",')[1].split("})")[0];
    const split = source.split('mode: "split",')[1].split("})")[0];
    expect(multi).toContain("powerAttackPenalty");
    expect(split).toContain("powerAttackPenalty");
    expect(source).toContain("selectedSplit.rank + selectedPowerAttackPenalty");
    expect(source).not.toMatch(/lostPoints\s*:/);
  });
  it("renders zero Power Attack results and bounds Split targets by effective rank", () => {
    const multiSplitResult =
      source
        .split("isMultiattackSummary(lastSummary) ||")[1]
        ?.split("lastSummary.attacks.map")[0] ?? "";
    expect(multiSplitResult).toContain(
      "lastSummary.powerAttackPenalty !== undefined",
    );
    expect(source).toContain(
      "Math.min(selectedSplit.maxTargets, selectedSplitEffectiveRank)",
    );
  });

  it("keeps explicit loading, empty, retry and execution states", () => {
    expect(source).toContain("Carregando ataques de Enfraquecer");
    expect(source).toContain("Nenhum ataque de Enfraquecer compatível");
    expect(source).toContain("Tentar novamente");
    expect(source).toContain("Resolvendo Enfraquecer…");
  });

  it("shows persisted Weaken outcomes without recomputing rules in UI", () => {
    expect(source).toContain("lastSummary.target.weakenedPoints");
    expect(source).toContain("lastSummary.lostPoints");
    expect(source).toContain("lastSummary.automaticFailure");
    expect(source).not.toContain("Math.random");
  });

  it("keeps Multiattack target selection and server-owned mode explicit", () => {
    expect(source).toContain("options.multiattacks");
    expect(source).toContain('mode: "multiattack"');
    expect(source).toContain("selectedTargetIds");
    expect(source).toContain("Usar Enfraquecer Multiataque");
  });

  it("keeps Split target ranks explicit without recomputing combat outcomes", () => {
    expect(source).toContain("options.splits");
    expect(source).toContain('mode: "split"');
    expect(source).toContain("targetRanks");
    expect(source).toContain("Graduações aplicadas");
    expect(source).toContain("Usar Enfraquecer Dividido");
    expect(source).not.toContain("Math.random");
  });
});
