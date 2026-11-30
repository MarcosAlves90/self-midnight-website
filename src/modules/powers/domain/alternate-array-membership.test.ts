import { describe, expect, it } from "vitest";
import { findAlternateArrayMembership } from "./alternate-array-membership";
import type { Power } from "./types";

const power = (id: string, alternatives?: Power[]): Power => ({
  id, name: id, rank: 1, effects: [], modifiers: [], descriptors: [],
  ...(alternatives ? { alternatives } : {}),
});

describe("alternate array membership", () => {
  it("gives the same group for the primary and any alternate, independent of name", () => {
    const powers = [power("base", [power("alternate"), power("other")]), power("unrelated")];
    const membership = { arrayId: "base", memberIds: ["base", "alternate", "other"] };
    for (const id of membership.memberIds)
      expect(findAlternateArrayMembership(powers, id)).toEqual(membership);
    expect(findAlternateArrayMembership(powers, "unrelated")).toBeUndefined();
    expect(findAlternateArrayMembership(powers, "forged")).toBeUndefined();
  });

  it("rejects an entire ambiguous group even when directly looking up an unambiguous member", () => {
    const powers = [power("base", [power("shared")]), power("another", [power("shared")])];
    for (const id of ["base", "another", "shared"])
      expect(findAlternateArrayMembership(powers, id)).toBeUndefined();
    expect(findAlternateArrayMembership([power("base", [power("inside")]), power("inside")], "base")).toBeUndefined();
  });

  it("rejects nested and blank member identifiers without inventing membership", () => {
    expect(findAlternateArrayMembership([power("base", [power("inside", [power("deeper")])])], "inside")).toBeUndefined();
    expect(findAlternateArrayMembership([power("base", [power(" ")])], "base")).toBeUndefined();
  });
});
