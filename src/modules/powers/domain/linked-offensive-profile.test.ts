import { describe, expect, it } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import { COMMON_EXTRAS } from "@/lib/powers/modifiers";
import { reviewLinkedOffensivePower } from "./linked-offensive-profile";
import type { Power } from "./types";

const effect = (id: string) => EFFECTS.find((entry) => entry.id === id)!;
const modifier = (id: string, appliesTo?: string[]) => ({
  id, modifierId: id, modifier: COMMON_EXTRAS.find((entry) => entry.id === id)!,
  ...(appliesTo ? { appliesTo } : {}),
});
const power: Power = {
  id: "beam", name: "Pulso", descriptors: ["luz"], rank: 5,
  effects: [effect("dano"), effect("aflicao"), effect("enfraquecer")],
  modifiers: [modifier("ligado")],
  effectOptions: { aflicao: { rank: 4 }, enfraquecer: { rank: 3, enfraquecerAlvo: "VIG" } },
};

describe("Linked offensive purchase profiles", () => {
  it("requires one shared hit and groups equal defenses without losing independent DCs", () => {
    expect(reviewLinkedOffensivePower(power)).toMatchObject({
      status: "verified", range: "perto", action: "padrao",
      components: [
        { effectId: "dano", rank: 5, defense: "resistencia", difficulty: 20 },
        { effectId: "aflicao", rank: 4, defense: "fortitude", difficulty: 14 },
        { effectId: "enfraquecer", rank: 3, defense: "fortitude", difficulty: 13 },
      ],
      resistanceGroups: [
        { defense: "resistencia", effectIds: ["dano"] },
        { defense: "fortitude", effectIds: ["aflicao", "enfraquecer"] },
      ],
    });
    const separate = { ...power, effectOptions: { ...power.effectOptions, aflicao: { aflicaoResistencia: "vontade" } } };
    expect(reviewLinkedOffensivePower(separate)).toMatchObject({ status: "verified", resistanceGroups: [
      { defense: "resistencia" }, { defense: "vontade" }, { defense: "fortitude" },
    ] });
  });

  it("rejects partial scope, duplicated effects, alternates and unsupported modifier composition", () => {
    for (const candidate of [
      { ...power, modifiers: [modifier("ligado", ["dano", "aflicao"])] },
      { ...power, effects: [effect("dano"), effect("dano")] },
      { ...power, alternatives: [{ ...power, id: "alt" }] },
      { ...power, modifiers: [...power.modifiers, modifier("multiataque")] },
    ]) expect(reviewLinkedOffensivePower(candidate).status).toBe("unsupported");
    expect(reviewLinkedOffensivePower({ ...power, modifiers: [] })).toEqual({ status: "ordinary" });
  });

  it("rejects fake range from a stored option and mismatched members", () => {
    expect(reviewLinkedOffensivePower({ ...power, effectOptions: {
      dano: { range: "distancia" }, aflicao: { range: "distancia" },
      enfraquecer: { range: "distancia", enfraquecerAlvo: "VIG" },
    } }).status).toBe("unsupported");
    expect(reviewLinkedOffensivePower({ ...power, effectOptions: {
      ...power.effectOptions, dano: { range: "distancia" },
    }, modifiers: [...power.modifiers, modifier("distancia-aumentada", ["dano"])] }).status).toBe("unsupported");
  });
});
