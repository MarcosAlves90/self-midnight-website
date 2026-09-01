import { describe, expect, it } from "vitest";

import { canReuseSelectedCharacter } from "./character-route";

describe("canReuseSelectedCharacter", () => {
  it("reuses a selected character from the active context without refetching", () => {
    expect(
      canReuseSelectedCharacter(
        "character-1",
        "user-1",
        "character-1",
        "user-1",
      ),
    ).toBe(true);
  });

  it("does not reuse a character from another route or user context", () => {
    expect(
      canReuseSelectedCharacter(
        "character-1",
        "user-1",
        "character-2",
        "user-1",
      ),
    ).toBe(false);
    expect(
      canReuseSelectedCharacter(
        "character-1",
        "user-1",
        "character-1",
        "user-2",
      ),
    ).toBe(false);
  });
});
