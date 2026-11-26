import { describe, expect, it } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import type { AdvantageInstance } from "@/modules/advantages";
import {
  changeLinkedCompanion,
  validateLinkedCompanion,
} from "./linked-companion-sheets";

const minion: AdvantageInstance = {
  id: "minion-benefit",
  advantageId: "capanga",
  ranks: 1,
};
const sidekick: AdvantageInstance = {
  id: "sidekick-benefit",
  advantageId: "sidekick",
  ranks: 1,
};

function fixtureSheet(
  id: string,
  spent: number,
  userId = "owner",
): CharacterDocument {
  const date = new Date("2026-11-26T00:00:00Z");
  return {
    id,
    userId,
    createdAt: date,
    updatedAt: date,
    version: 1,
    identity: { heroName: id } as CharacterDocument["identity"],
    status: { powerLevel: 10, extraPoints: 100 },
    awardedPowerPoints: 50,
    attributes: [],
    skills: [],
    powers: [],
    advantages: [],
    customDescriptors: [],
    defenses: {
      aparar: 0,
      esquiva: 0,
      fortitude: 0,
      resistencia: spent,
      vontade: 0,
    },
  };
}
const owner = fixtureSheet("lead", 10);
const validate = (
  target: CharacterDocument | null,
  more: Partial<Parameters<typeof validateLinkedCompanion>[0]> = {},
) =>
  validateLinkedCompanion({
    owner,
    accountUserId: "owner",
    ownerPowerPoints: 150,
    advantages: [minion, sidekick],
    advantageId: minion.id,
    targetId: "partner",
    target,
    ...more,
  });

describe("linked companion sheet budget", () => {
  it("uses actual PP spent and distinct 15x and 5x caps; target allowances don't raise them", () => {
    expect(validate(fixtureSheet("partner", 15))).toMatchObject({
      status: "valid",
      ceiling: 15,
      spent: 15,
      budget: { kind: "minion", pointsPerRank: 15 },
    });
    expect(validate(fixtureSheet("partner", 16))).toMatchObject({
      status: "over-budget",
      ceiling: 15,
      spent: 16,
    });
    expect(
      validate(fixtureSheet("partner", 5), { advantageId: sidekick.id }),
    ).toMatchObject({
      status: "valid",
      ceiling: 5,
      spent: 5,
      budget: { kind: "sidekick", pointsPerRank: 5 },
    });
    expect(
      validate(fixtureSheet("partner", 6), { advantageId: sidekick.id }),
    ).toMatchObject({
      status: "over-budget",
      ceiling: 5,
      spent: 6,
    });
  });

  it("enforces the Sidekick's strictly lower total without altering the published multiplier", () => {
    expect(
      validate(fixtureSheet("partner", 5), {
        advantageId: sidekick.id,
        ownerPowerPoints: 5,
      }),
    ).toMatchObject({
      status: "over-budget",
      ceiling: 4,
      budget: { powerPoints: 5, pointsPerRank: 5 },
    });
    expect(
      validate(fixtureSheet("partner", 4), {
        advantageId: sidekick.id,
        ownerPowerPoints: 5,
      }),
    ).toMatchObject({ status: "valid", ceiling: 4 });
    expect(
      validate(fixtureSheet("partner", 4), {
        advantageId: sidekick.id,
        ownerPowerPoints: undefined,
      }),
    ).toEqual({ status: "unavailable-budget" });
  });

  it("revalidates a saved sheet when the lead advantage rank changes", () => {
    const target = fixtureSheet("partner", 16);
    const linked = { ...minion, ranks: 2, companionCharacterId: target.id };
    expect(validate(target, { advantages: [linked] })).toMatchObject({
      status: "valid",
      ceiling: 30,
    });
    expect(
      validate(target, { advantages: [{ ...linked, ranks: 1 }] }),
    ).toMatchObject({ status: "over-budget", ceiling: 15 });
  });

  it("rejects stale, foreign, mismatched, self, and duplicate references", () => {
    expect(validate(null)).toEqual({ status: "stale-link" });
    expect(validate(fixtureSheet("partner", 1, "other"))).toEqual({
      status: "stale-link",
    });
    expect(validate(fixtureSheet("replacement", 1))).toEqual({
      status: "stale-link",
    });
    expect(validate(owner, { targetId: owner.id })).toEqual({
      status: "self-link",
    });
    expect(
      validate(fixtureSheet("partner", 1), { accountUserId: "other" }),
    ).toEqual({ status: "invalid-owner" });
    expect(
      validate(fixtureSheet("partner", 1), {
        advantages: [minion, { ...sidekick, companionCharacterId: "partner" }],
      }),
    ).toEqual({ status: "duplicate-link" });
    expect(
      validate(fixtureSheet("partner", 1), { advantageId: "removed" }),
    ).toEqual({ status: "invalid-advantage" });
  });

  it("blocks a Minion that buys Minion and unpriced PP traits", () => {
    const partner = fixtureSheet("partner", 1);
    expect(validate({ ...partner, advantages: [minion] })).toEqual({
      status: "minion-has-minion",
    });
    expect(
      validate({
        ...partner,
        advantages: [{ ...minion, advantageId: "unknown" }],
      }),
    ).toEqual({ status: "unavailable-budget" });
  });

  it("links only the lead advantage, revalidates after reload, and removes a stale link", () => {
    const target = fixtureSheet("partner", 11);
    const before = structuredClone(target);
    const linked = changeLinkedCompanion(
      [minion, sidekick],
      minion.id,
      target.id,
    );
    const stored: AdvantageInstance[] = JSON.parse(JSON.stringify(linked));
    expect(stored[0].companionCharacterId).toBe(target.id);
    expect(validate(target, { advantages: stored })).toMatchObject({
      status: "valid",
      spent: 11,
    });
    expect(validate(null, { advantages: stored })).toEqual({
      status: "stale-link",
    });
    expect(
      changeLinkedCompanion(stored, minion.id, null)[0],
    ).not.toHaveProperty("companionCharacterId");
    expect(target).toEqual(before);
    expect(minion).not.toHaveProperty("companionCharacterId");
    expect(linked[1]).toBe(sidekick);
  });
});
