import { describe, expect, it } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import { calculatePowerTotalCostDomain } from "./power-cost";
import {
  reviewDirectDamageMember,
  reviewStaticDamageArray,
  selectVerifiedStaticPreview,
} from "./static-array-readiness";
import type { ModifierInstance, Power } from "./types";

const damage = EFFECTS.find((entry) => entry.id === "dano")!;
const power = (
  id: string,
  rank: number,
  modifiers: ModifierInstance[] = [],
): Power => ({
  id,
  name: id,
  rank,
  effects: [damage],
  descriptors: ["energia"],
  modifiers,
});
const extra = (id: string): ModifierInstance => ({
  id: `instance-${id}`,
  modifierId: id,
  modifier: {
    id,
    name: id,
    description: "",
    type: "extra",
    isFlat: true,
    costPerRank: 1,
  },
});

describe("verified static damage arrays", () => {
  it("prices audited members and static fees without adding the fee to the cap", () => {
    const base = {
      ...power("principal", 6),
      alternatives: [
        power("secondary", 5, [extra("acurado")]),
        power("other", 3),
      ],
    };
    const review = reviewStaticDamageArray(base);
    expect(review).toMatchObject({
      status: "eligible",
      primaryBudget: 6,
      constructionCost: 8,
    });
    expect(calculatePowerTotalCostDomain(base)).toBe(8);
    expect(selectVerifiedStaticPreview(review, "secondary")).toMatchObject({
      rank: 5,
      cost: 6,
      action: "padrao",
      range: "perto",
      duration: "instantaneo",
      target: "um alvo",
      resistance: "Resistência",
      resistanceDC: 20,
    });
    expect(selectVerifiedStaticPreview(review, "other")).toMatchObject({
      rank: 3,
      cost: 3,
      resistanceDC: 18,
    });
    expect(selectVerifiedStaticPreview(review, "invalid")).toBeUndefined();
  });

  it("rejects an overbudget alternative, including its configured extras", () => {
    const base = {
      ...power("base", 6),
      alternatives: [power("alt", 6, [extra("penetrante")])],
    };
    const review = reviewStaticDamageArray(base);
    expect(review.status).toBe("ineligible");
    expect(selectVerifiedStaticPreview(review, "alt")).toBeUndefined();
  });

  it("rejects Permanent effects and duplicate members, including primary", () => {
    const permanent: Power = {
      ...power("alt", 1),
      effects: [{ ...damage, duration: "permanente" }],
    };
    expect(
      reviewStaticDamageArray({
        ...power("base", 4),
        alternatives: [permanent],
      }).status,
    ).toBe("ineligible");
    expect(
      reviewStaticDamageArray({
        ...power("base", 4),
        alternatives: [power("base", 1)],
      }).status,
    ).toBe("ineligible");
  });

  it.each([null, {}, 0])(
    "does not certify malformed alternate children (%j)",
    (children) => {
      const alternate = {
        ...power("alt", 3),
        alternatives: children as unknown as Power[],
      };
      const review = reviewStaticDamageArray({
        ...power("base", 6),
        alternatives: [alternate],
      });

      expect(review.status).toBe("not-evaluable");
      expect(selectVerifiedStaticPreview(review, alternate.id)).toBeUndefined();
    },
  );

  it("accepts an alternate with an explicit empty children list", () => {
    const alternate = { ...power("alt", 3), alternatives: [] };
    const review = reviewStaticDamageArray({
      ...power("base", 6),
      alternatives: [alternate],
    });

    expect(review.status).toBe("eligible");
    expect(selectVerifiedStaticPreview(review, alternate.id)?.cost).toBe(3);
  });

  it("does not infer dynamic, mixed, nested, unknown, or mispriced profiles", () => {
    const alternatives: Power[] = [
      power("dynamic", 4, [extra("efeito-alternativo-dinamico")]),
      { ...power("nested", 4), alternatives: [power("nested-child", 1)] },
      { ...power("pair", 4), effects: [damage, { ...damage, id: "other" }] },
      power("unknown", 4, [extra("imaginary-extra")]),
      { ...power("unpriced", 4), effectOptions: { dano: { ppCost: 0 } } },
      {
        ...power("ranged", 4),
        effectOptions: { dano: { range: "distancia" } },
      },
      power("raw-ranked-flat", 4, [
        { ...extra("acurado"), options: { rank: 3 } },
      ]),
    ];
    for (const alternative of alternatives) {
      const review = reviewStaticDamageArray({
        ...power("base", 6),
        alternatives: [alternative],
      });
      expect(review.status).toBe("not-evaluable");
      expect(
        selectVerifiedStaticPreview(review, alternative.id),
      ).toBeUndefined();
    }
    expect(reviewDirectDamageMember(power("ordinary", 6))).toMatchObject({
      cost: 6,
    });
    expect(reviewStaticDamageArray(power("ordinary", 6))).toEqual({
      status: "not-an-array",
    });
  });
});
