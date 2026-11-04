import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  new URL("./encounter-natural-damage-recovery-action.tsx", import.meta.url),
  "utf8",
);

describe("EncounterNaturalDamageRecoveryAction", () => {
  it("uses server-derived character options and sends only an idempotency key", () => {
    expect(source).toContain("onLoadOptions");
    expect(source).toContain("onExecute");
    expect(source).toContain("targetId: selectedTarget.participantId");
    expect(source).toContain("idempotencyKey: createIdempotencyKey()");
    expect(source).not.toContain("conditionId:");
    expect(source).not.toContain("roll:");
  });

  it("communicates the canonical worst-first order and blocks unavailable steps", () => {
    expect(source).toContain("Incapacitado, Abatido, Tonto");
    expect(source).toContain("disabled={!canExecute || isExecuting}");
    expect(source).toContain("objeto: exige reparo");
    expect(source).toContain("Aplicar 1 minuto de descanso");
  });
});
