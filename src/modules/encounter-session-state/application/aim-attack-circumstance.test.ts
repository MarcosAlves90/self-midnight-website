import { describe, expect, it } from "vitest";

import { resolveAimAttackCircumstance } from "./aim-attack-circumstance";

describe("Aim attack circumstance", () => {
  const actorPosition = { x: 0, y: 0 };

  it.each([
    ["close", { x: 10, y: 0 }, false, 5],
    ["close", { x: 10, y: 0 }, true, 10],
    ["ranged", { x: 3, y: 4 }, false, 5],
    ["ranged", { x: -5, y: 0 }, true, 10],
    ["ranged", { x: 4, y: 4 }, false, 2],
    ["ranged", { x: 6, y: 0 }, true, 5],
  ] as const)(
    "uses the explicit book bonus for %s at %j (improved=%s)",
    (attackRange, targetPosition, improved, value) => {
      expect(
        resolveAimAttackCircumstance({
          attackRange,
          actorPosition,
          targetPosition,
          improved,
        }),
      ).toEqual({
        label: improved ? "Mira Aprimorada" : "Mirar",
        value,
      });
    },
  );

  it.each(["area", "perception"] as const)(
    "does not boost attacks without an attack roll (%s)",
    (attackRange) => {
      expect(
        resolveAimAttackCircumstance({
          attackRange,
          actorPosition,
          targetPosition: actorPosition,
          improved: true,
        }),
      ).toBeUndefined();
    },
  );

  it("does not guess adjacency for missing or invalid map positions", () => {
    expect(
      resolveAimAttackCircumstance({
        attackRange: "ranged",
        actorPosition,
        targetPosition: { x: Number.NaN, y: 0 },
        improved: true,
      }),
    ).toBeUndefined();
  });
});
