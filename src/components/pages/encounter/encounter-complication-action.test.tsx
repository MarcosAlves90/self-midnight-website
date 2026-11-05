import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  new URL("./encounter-complication-action.tsx", import.meta.url),
  "utf8",
);

describe("EncounterComplicationAction", () => {
  it("exposes the GM complication flow and trusted definition snapshot", () => {
    expect(source).toContain("Complicação / lesão duradoura");
    expect(source).toContain("onLoadOptions");
    expect(source).toContain("onExecute");
    expect(source).toContain("selectedComplication.description");
    expect(source).toContain("Registrar complicação e conceder 1 Hero Point");
    expect(source).toContain("lastExecution.occurrence.complicationName");
    expect(source).toContain("duplicate");
  });

  it("submits only ids and narrative text and keeps retry idempotency", () => {
    expect(source).toContain("occurrenceId: pendingOccurrenceId.current");
    expect(source).toContain("participantId: selectedTarget.participantId");
    expect(source).toContain("complicationId: selectedComplication.id");
    expect(source).toContain("description: description.trim()");
    expect(source).not.toContain("heroPoints");
    expect(source).not.toContain("failureDegrees");
    expect(source).not.toContain("resistance");
  });

  it("exposes explicit acts-of-heroism and roleplaying grants with a retry-safe id", () => {
    expect(source).toContain("EncounterHeroPointGrantAction");
    expect(source).toContain("Ato de heroísmo");
    expect(source).toContain("Interpretação");
    expect(source).toContain("Motivo da concessão");
    expect(source).toContain("pendingOccurrenceId.current");
    expect(source).toContain("reason: reason.trim()");
    expect(source).toContain("onExecute({");
    expect(source).toContain("duplicate");
  });

  it("keeps grant confirmation bound to the submitted character and source", () => {
    expect(source).toContain("participantLabel: selectedTarget.label");
    expect(source).toContain("sourceLabel,");
    expect(source).toContain("lastExecution.participantLabel");
    expect(source).toContain("lastExecution.sourceLabel");
    expect(source).toContain("lastExecution.execution.grant.reason");
  });
});
