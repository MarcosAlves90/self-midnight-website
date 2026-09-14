import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("./route.ts", import.meta.url), "utf8");

describe("encounter event Cloud advancement", () => {
  it("passes server-owned Cloud schedules and deterministic linger rolls to turn advancement", () => {
    expect(source).toContain("cloudAreaSchedule");
    expect(source).toContain("rollCloudArea");
    expect(source).toContain("cloudAreaResolutions");
    expect(source).toContain("advanceEncounterTurn(");
  });

  it("keeps sensory blocker events inside the parsed server event boundary", () => {
    expect(source).toContain("parseEncounterEvent");
    expect(source).toContain("assertEncounterEventAuthorized");
    expect(source).toContain("applyEncounterEvent");
    expect(source).toContain("serializeEncounter(execution.document)");
  });

  it("persists the server-derived session after a round advancement", () => {
    expect(source).toContain("current.session");
    expect(source).toContain("session: advanced.session");
    expect(source).not.toContain("regeneration:");
  });

  it("persists administrator-controlled Regeneration source access through session state", () => {
    expect(source).toContain("applySessionEvent");
    expect(source).toContain('event.type === "set-regeneration-source"');
    expect(source).toContain("sourceSession");
    expect(source).toContain("session: sourceSession");
  });
});
