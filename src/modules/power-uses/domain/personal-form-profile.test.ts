import { expect, it } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import type { Power } from "../../powers";
import { classifyBasicInsubstantialDamage, readBasicPersonalFormSource } from "./personal-form-profile";

const create = (id: string, rank: number): Power => ({
  id: "form", name: "An unlikely name", rank, effects: [EFFECTS.find((row) => row.id === id)!],
  modifiers: [], descriptors: [],
});

it("accepts only an explicit single Morph appearance, never guessing from name or aliases", () => {
  const morph = create("morfar", 1);
  expect(readBasicPersonalFormSource(morph)).toBeUndefined();
  const valid = { ...morph, effectOptions: { morfar: { alternateAppearance: "  Visitante " } } };
  expect(readBasicPersonalFormSource(valid)).toEqual({ powerId: "form", effectId: "morfar", rank: 1, alternateAppearance: "Visitante" });
  expect(readBasicPersonalFormSource({ ...valid, rank: 2 })).toBeUndefined();
  expect(readBasicPersonalFormSource({ ...morph, effectOptions: { morfar: { alternateAppearance: "Name\u202ebidi" } } })).toBeUndefined();
});

it("does not infer immunity for fluid, Area or unknown damage and honors the purchased counter modifier", () => {
  const gas = readBasicPersonalFormSource(create("intangibilidade", 2));
  const fluid = readBasicPersonalFormSource(create("intangibilidade", 1));
  expect(readBasicPersonalFormSource(create("intangibilidade", 3))).toBeUndefined();
  const base = { nature: "physical", area: false, affectsInsubstantial: 0 } as const;
  expect(classifyBasicInsubstantialDamage(gas, base)).toBe("immune");
  expect(classifyBasicInsubstantialDamage(gas, { ...base, affectsInsubstantial: 1 })).toBe("half");
  expect(classifyBasicInsubstantialDamage(gas, { ...base, affectsInsubstantial: 2 })).toBe("normal");
  expect(classifyBasicInsubstantialDamage(gas, { ...base, area: true })).toBe("normal");
  expect(classifyBasicInsubstantialDamage(gas, { ...base, nature: "energy" })).toBe("normal");
  expect(classifyBasicInsubstantialDamage(gas, { ...base, nature: "unknown" })).toBe("needs-confirmation");
  expect(classifyBasicInsubstantialDamage(fluid, base)).toBe("normal");
});
