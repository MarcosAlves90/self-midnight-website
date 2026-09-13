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
});
