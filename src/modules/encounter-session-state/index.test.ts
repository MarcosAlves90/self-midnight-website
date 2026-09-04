import { describe, expect, it } from "vitest";

import { advanceEncounterTurn, convertEncounterAction } from ".";

describe("encounter-session-state public barrel", () => {
  it("exports the turn transition operation", () => {
    expect(advanceEncounterTurn).toBeTypeOf("function");
  });

  it("exports the contextual action conversion operation", () => {
    expect(convertEncounterAction).toBeTypeOf("function");
  });
});
