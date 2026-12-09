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
  it("keeps member limits independent of the whole-device flaw", () => {
    const removable: ModifierInstance = {
      ...extra("removivel"),
      modifier: { ...extra("removivel").modifier, costPerRank: -1, type: "falha" },
    };
    const base = { ...power("base", 20, [removable]), alternatives: [power("alt", 20)] };
    const review = reviewStaticDamageArray(base);
    expect(review).toMatchObject({ status: "eligible", primaryBudget: 20, constructionCost: 16 });
    expect(selectVerifiedStaticPreview(review, "alt")?.cost).toBe(20);
    expect(reviewStaticDamageArray({ ...base, alternatives: [power("alt", 21)] }).status).toBe("ineligible");
    expect(reviewStaticDamageArray({ ...base, modifiers: [], alternatives: [power("alt", 20, [removable])] }).status).toBe("not-evaluable");
  });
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

describe("expanded verified alternate profiles", () => {
  const ranged = (rank: number): Power => ({
    ...power("ranged", rank), effectOptions: { dano: { range: "distancia" } },
    modifiers: [{
      id: "range", modifierId: "distancia-aumentada", appliesTo: ["dano"], options: { rank },
      modifier: { id: "distancia-aumentada", name: "Distância aumentada", description: "",
        type: "extra", costPerRank: 1 },
    }],
  });
  const withEffect = (id: string, rank: number, options?: Record<string, unknown>): Power => ({
    ...power(id, rank), effects: [EFFECTS.find((entry) => entry.id === id)!],
    ...(options ? { effectOptions: { [id]: options } } : {}),
  });

  it("prices only the range actually paid; admits real Affliction, Weaken, Cure and Ranged Damage shapes", () => {
    const review = reviewStaticDamageArray({ ...power("base", 8), alternatives: [
      ranged(4),
      withEffect("aflicao", 5, { aflicaoResistencia: "vontade", aflicaoGrau1: "tonto" }),
      withEffect("enfraquecer", 7, { enfraquecerAlvo: "agilidade" }),
      withEffect("cura", 4),
    ] });
    expect(review).toMatchObject({ status: "eligible", primaryBudget: 8, constructionCost: 12 });
    expect(selectVerifiedStaticPreview(review, "ranged")).toMatchObject({ cost: 8, resistanceDC: 19, range: "distancia" });
    expect(selectVerifiedStaticPreview(review, "aflicao")).toMatchObject({ cost: 5, resistanceDC: 15, resistance: "Vontade" });
    expect(selectVerifiedStaticPreview(review, "enfraquecer")).toMatchObject({ cost: 7, resistanceDC: 17, resistance: "Fortitude" });
    expect(selectVerifiedStaticPreview(review, "cura")).toMatchObject({ cost: 8, resistanceDC: 10, resistance: "Teste de Cura" });
  });

  it("rejects malformed effect options, unsupported alternate resistance, and higher-cost healing", () => {
    for (const member of [
      withEffect("aflicao", 2, { aflicaoGrau1: "incapacitado" }),
      withEffect("enfraquecer", 2, { enfraquecerAlvo: "destreza", enfraquecerResistencia: "vontade" }),
      withEffect("enfraquecer", 2, { enfraquecerAlvo: "inventado" }),
      withEffect("cura", 2, { ppCost: 1 }),
      withEffect("cura", 2, { reactionTrigger: { kind: "attack", description: "falso" } }),
    ]) {
      expect(reviewStaticDamageArray({ ...power("base", 8), alternatives: [member] }).status).toBe("not-evaluable");
    }
    expect(reviewStaticDamageArray({ ...power("base", 8), alternatives: [withEffect("cura", 5)] }).status).toBe("ineligible");
  });
});


it("does not reject an otherwise verified array solely because a sheet links a specialization", () => {
  const sheet = {
    ...power("principal", 6), effectOptions: { dano: { attackProfileSkillId: "punch" } },
    alternatives: [{ ...power("secondary", 4), effectOptions: { dano: { attackProfileSkillId: null } } }],
  };
  expect(reviewStaticDamageArray(sheet)).toMatchObject({
    status: "eligible", primaryBudget: 6, constructionCost: 7,
  });
});
