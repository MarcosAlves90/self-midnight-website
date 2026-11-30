import { expect, it } from "vitest";
import { resolveSlamRanks } from "./slam-ranks";

it("matches the canonical speed-10 Slingshot example and floors the recoil rank", () => {
  expect(resolveSlamRanks({ movementRank: 10, normalDamageRank: 2, movedFullSpeedFirst: true }))
    .toMatchObject({ rank: 11, selfImpactRank: 5, selected: "movement", circumstanceBonus: 1 });
});

it("adds the normal-damage branch's own +1 and the separate full movement bonus", () => {
  expect(resolveSlamRanks({ movementRank: 2, normalDamageRank: 5, movedFullSpeedFirst: false }))
    .toMatchObject({ rank: 6, selfImpactRank: 3, selected: "normal-damage", circumstanceBonus: 1 });
  expect(resolveSlamRanks({ movementRank: 2, normalDamageRank: 5, movedFullSpeedFirst: true }))
    .toMatchObject({ rank: 7, selfImpactRank: 3, selected: "normal-damage", circumstanceBonus: 2 });
});

it("caps the base before adding the bonus and rejects invalid movement provenance", () => {
  expect(resolveSlamRanks({ movementRank: 10, normalDamageRank: 2, movedFullSpeedFirst: true, baseRankLimit: 7 }))
    .toMatchObject({ rank: 8, selfImpactRank: 4, sourceBaseRank: 10, cappedBaseRank: 7 });
  expect(() => resolveSlamRanks({ movementRank: 0.5, normalDamageRank: 2, movedFullSpeedFirst: true })).toThrow();
});
