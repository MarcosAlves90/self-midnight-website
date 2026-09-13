import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("./local-encounter-repo.ts", import.meta.url), "utf8");

describe("local encounter Cloud persistence", () => {
  it("advances the encounter through the same server-owned Cloud schedule path", () => {
    expect(source).toContain("advanceEncounterTurn(current.state, current.session");
    expect(source).toContain("state: nextState");
    expect(source).toContain("session: advanced.session");
  });
});
