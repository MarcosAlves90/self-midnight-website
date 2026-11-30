import { expect, it } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import type { Power } from "../../powers";
import { equalEnhancedTraitAllocation, readBasicEnhancedTraitSource } from "./enhanced-trait-profile";

const key = "caracteristica-aumentada";
const power: Power = { id: "trait", name: "Traços", rank: 3, effects: [EFFECTS.find(({ id }) => id === key)!],
  modifiers: [], descriptors: [] };
const author = (selections: unknown, ppCost: number) => ({ ...power, effectOptions: { [key]: { selections, ppCost } } });

it("projects only the declared safely purchased traits and derives matching category price", () => {
  const source = readBasicEnhancedTraitSource(author({ FOR: 2, VIG: 1 }, 2))!;
  expect(source).toEqual({ powerId: "trait", kind: "ability", pointsPerRank: 2,
    additions: [{ traitId: "FOR", rank: 2 }, { traitId: "VIG", rank: 1 }] });
  expect(equalEnhancedTraitAllocation(source, readBasicEnhancedTraitSource(author({ VIG: 1, FOR: 2 }, 2))!)).toBe(true);
  expect(equalEnhancedTraitAllocation(source, readBasicEnhancedTraitSource(author({ VIG: 2, FOR: 1 }, 2))!)).toBe(false);
  expect(readBasicEnhancedTraitSource(author({ APARAR: 3 }, 1))?.kind).toBe("defense");
  expect(readBasicEnhancedTraitSource(author({ ATLETISMO: 3 }, 0.5))?.kind).toBe("skill");
  expect(readBasicEnhancedTraitSource({ ...power, effectOptions: { [key]: { sub: "FOR", ppCost: 2 } } })?.additions)
    .toEqual([{ traitId: "FOR", rank: 3 }]);
});

it("rejects arbitrary assumptions about categories, specialty or budgets", () => {
  for (const selections of [{ FOR: 2, APARAR: 1 }, { FOR: 4 }, { FOR: 2 }, { FOR: "3" },
    { INICIATIVA: 3 }, { ESPECIALIDADE: 3 }, { COMBATE_DISTANCIA: 3 }, { sorte: 3 }])
    expect(readBasicEnhancedTraitSource(author(selections, 2))).toBeUndefined();
  expect(readBasicEnhancedTraitSource(author({ FOR: 3 }, 0.5))).toBeUndefined();
});
