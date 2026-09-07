import { describe, expect, it } from "vitest";

import { getConstructProfileViolations } from "./construct-profile";

describe("construct profile", () => {
  it("accepts both ability absence models from the book", () => {
    expect(
      getConstructProfileViolations(
        {
          kind: "construct",
          absentAbilities: "intellect-presence",
          noStamina: true,
          fortitudeImmunity: true,
        },
        "constructProfile",
      ),
    ).toEqual([]);
    expect(
      getConstructProfileViolations(
        {
          kind: "construct",
          absentAbilities: "strength-agility",
          noStamina: true,
          fortitudeImmunity: true,
        },
        "constructProfile",
      ),
    ).toEqual([]);
  });

  it("rejects an incomplete structural profile", () => {
    const violations = getConstructProfileViolations(
      {
        kind: "construct",
        absentAbilities: "presence-only",
        noStamina: false,
        fortitudeImmunity: false,
      },
      "constructProfile",
    );

    expect(violations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "construct.absent-abilities-invalid",
          path: "constructProfile.absentAbilities",
        }),
        expect.objectContaining({
          code: "construct.no-stamina-required",
          path: "constructProfile.noStamina",
        }),
        expect.objectContaining({
          code: "construct.fortitude-immunity-required",
          path: "constructProfile.fortitudeImmunity",
        }),
      ]),
    );
  });
});
