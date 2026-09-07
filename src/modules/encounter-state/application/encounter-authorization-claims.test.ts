import { describe, expect, it } from "vitest";

import {
  ENCOUNTER_ROLES_CLAIM,
  extractEncounterRolesFromClaims,
} from "./encounter-authorization-claims";

describe("encounter authorization claims", () => {
  it("extracts a valid encounter role list without changing it", () => {
    const claims = {
      [ENCOUNTER_ROLES_CLAIM]: [
        "encounter:homing-lock-break-observer",
        "encounter:turn-adjudicator",
      ],
    };

    expect(extractEncounterRolesFromClaims(claims)).toEqual(
      claims[ENCOUNTER_ROLES_CLAIM],
    );
    expect(claims).toEqual({
      [ENCOUNTER_ROLES_CLAIM]: [
        "encounter:homing-lock-break-observer",
        "encounter:turn-adjudicator",
      ],
    });
  });

  it.each([
    undefined,
    null,
    {},
    { admin: true },
    { [ENCOUNTER_ROLES_CLAIM]: "encounter:homing-lock-break-observer" },
    { [ENCOUNTER_ROLES_CLAIM]: ["encounter:valid", " "] },
    { [ENCOUNTER_ROLES_CLAIM]: ["encounter:valid", 42] },
  ])("denies malformed or unrelated claims: %j", (claims) => {
    expect(extractEncounterRolesFromClaims(claims)).toEqual([]);
  });
});
