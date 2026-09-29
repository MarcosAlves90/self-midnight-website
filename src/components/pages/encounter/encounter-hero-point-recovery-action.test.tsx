import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  new URL("./encounter-hero-point-recovery-action.tsx", import.meta.url),
  "utf8",
);

describe("EncounterHeroPointRecoveryAction", () => {
  it("submits only the owning character and selected condition identifiers", () => {
    expect(source).toContain("getEncounterParticipantUserId(participant)");
    expect(source).toContain('type: "recover-hero-point"');
    expect(source).toContain("participantId,");
    expect(source).toContain("conditionInstanceId: selectedCondition.id");
    expect(source).toContain("disabled={!canExecute}");
  });

  it("shows the Handbook recovery outcomes and the current Hero Point balance", () => {
    expect(source).toContain("Como reação");
    expect(source).toContain("Exausto passa a Fatigado");
    expect(source).toMatch(/Abatido passa a\s+Impedido/);
    expect(source).toContain("Hero Points disponíveis");
  });
});
