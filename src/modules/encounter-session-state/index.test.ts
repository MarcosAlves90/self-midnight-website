import { describe, expect, it } from "vitest";

import { advanceEncounterTurn } from ".";

describe("encounter-session-state public barrel", () => {
  it("exports the turn transition operation", () => {
    expect(advanceEncounterTurn).toBeTypeOf("function");
  });
});
