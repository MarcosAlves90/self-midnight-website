import { describe, expect, it } from "vitest";

import { mapFirestoreToCharacter } from "./character-mapper";

describe("mapFirestoreToCharacter assets", () => {
  it("hydrates optional assets without changing legacy documents", () => {
    const legacy = mapFirestoreToCharacter("legacy", { userId: "user-1" });
    expect(legacy).not.toHaveProperty("assets");

    const current = mapFirestoreToCharacter("current", {
      userId: "user-1",
      assets: [
        {
          id: "equipment-1",
          name: "Kit",
          kind: "equipment",
          pointCost: 2,
        },
      ],
    });

    expect(current.assets).toEqual([
      {
        id: "equipment-1",
        name: "Kit",
        kind: "equipment",
        pointCost: 2,
      },
    ]);
  });
});
