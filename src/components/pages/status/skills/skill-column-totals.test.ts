import { describe, expect, it } from "vitest";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import { getSkillColumnTotals } from "./skill-column-totals";

describe("skill column totals", () => {
  it("includes concrete rows exactly once, including signed values and missing defaults", () => {
    expect(
      getSkillColumnTotals([
        { value: 4, others: 2 },
        { value: 2, others: -1 },
        { value: 1, others: 3 },
        {},
        { isTemplate: true, value: 99, others: 99 },
      ]),
    ).toEqual({ count: 4, ranks: 7, others: 4, combined: 11 });
    expect(getSkillColumnTotals([])).toEqual({
      count: 0,
      ranks: 0,
      others: 0,
      combined: 0,
    });
  });

  it("uses exact integer sums despite an out-of-range intermediate sum", () => {
    const huge = Number.MAX_SAFE_INTEGER;
    const skills = [
      { value: huge, others: huge },
      { value: huge },
      { value: -huge, others: -huge },
    ];
    const total = { count: 3, ranks: huge, others: 0, combined: huge };
    expect(getSkillColumnTotals(skills)).toEqual(total);
    expect(getSkillColumnTotals([...skills].reverse())).toEqual(total);
    expect(
      getSkillColumnTotals([{ value: huge, others: 1 }]).combined,
    ).toBeNull();
  });

  it("honors fractional skill amounts preserved in a saved import", () => {
    const character = mapFirestoreToCharacter("fractional-fixture", {
      userId: "synthetic-user",
      skills: [{ id: "ATLETISMO", value: 1.5, others: 2 }],
    });
    expect(getSkillColumnTotals(character.skills)).toMatchObject({
      ranks: 1.5,
      others: 2,
      combined: 3.5,
    });
  });

  it("adds signed decimal amounts in canonical decimal space", () => {
    const huge = Number.MAX_SAFE_INTEGER;
    const skills = [
      { value: huge, others: -0.1 },
      { value: 0.1, others: 0.2 },
      { value: 0.2 },
      { value: -huge },
    ];
    const total = { count: 4, ranks: 0.3, others: 0.1, combined: 0.4 };
    expect(getSkillColumnTotals(skills)).toEqual(total);
    expect(getSkillColumnTotals([...skills].reverse())).toEqual(total);
  });

  it("does not round away an unrepresentable decimal, yet sums independent columns exactly", () => {
    const large = Number.MAX_SAFE_INTEGER - 1;
    expect(
      getSkillColumnTotals([{ value: large, others: -large }, { value: 0.5 }]),
    ).toEqual({ count: 2, ranks: null, others: -large, combined: 0.5 });
    expect(
      getSkillColumnTotals([{ value: Number.MAX_SAFE_INTEGER, others: 0.1 }]),
    ).toMatchObject({
      combined: null,
    });
  });

  it("indicates unavailable for unsafe results or inputs without poisoning the other column", () => {
    expect(getSkillColumnTotals([{ value: Number.NaN, others: -2 }])).toEqual({
      count: 1,
      ranks: null,
      others: -2,
      combined: null,
    });
    expect(
      getSkillColumnTotals([{ value: Number.MAX_SAFE_INTEGER }, { value: 1 }]),
    ).toEqual({
      count: 2,
      ranks: null,
      others: 0,
      combined: null,
    });
  });
});
