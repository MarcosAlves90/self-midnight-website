import { expect, it } from "vitest";
import { assertPersonalDefenseProjectionFitsPowerLevel, resolvePersonalSizeProjection } from "./personal-size-profile";

it("projects canonical Growth, including rounding and the Stamina-less Construct exception", () => {
  expect(resolvePersonalSizeProjection({ effect: "crescimento", rank: 8 })).toEqual({
    sizeRank: 0, strength: 8, stamina: 8, directToughness: 0,
    mass: 8, speed: 1, intimidation: 4, stealth: -8, dodge: -4, parry: -4,
  });
  expect(resolvePersonalSizeProjection({ effect: "crescimento", rank: 3, constructWithoutStamina: true })).toMatchObject({
    sizeRank: -2, strength: 3, stamina: 0, directToughness: 3,
    mass: 3, speed: 0, intimidation: 1, stealth: -3, dodge: -2, parry: -2,
  });
});

it("projects Shrinking by four/eight-rank thresholds without fabricating a mass delta", () => {
  expect(resolvePersonalSizeProjection({ effect: "encolhimento", rank: 9 })).toEqual({
    sizeRank: -4, strength: -2, stamina: 0, directToughness: 0,
    mass: 0, speed: -1, intimidation: -4, stealth: 9, dodge: 4, parry: 4,
  });
  expect(resolvePersonalSizeProjection({ effect: "encolhimento", rank: 3, normalSizeRank: 0 })).toMatchObject({
    sizeRank: 0, strength: 0, speed: 0, intimidation: -1, dodge: 1, parry: 1,
  });
  expect(() => resolvePersonalSizeProjection({ effect: "encolhimento", rank: 4, normalSizeRank: -7 })).toThrow(/mapa/);
  expect(() => resolvePersonalSizeProjection({ effect: "crescimento", rank: 0 })).toThrow(/graduação/);
});

it("checks complete defense pairs at and beyond the power-level cap", () => {
  const legal = { dodge: 7, parry: 8, toughness: 12, fortitude: 11, will: 9 };
  expect(() => assertPersonalDefenseProjectionFitsPowerLevel(10, legal)).not.toThrow();
  for (const overridden of [{ dodge: 9 }, { parry: 9 }, { will: 10 }])
    expect(() => assertPersonalDefenseProjectionFitsPowerLevel(10, { ...legal, ...overridden })).toThrow(/Nível de Poder/);
  expect(() => assertPersonalDefenseProjectionFitsPowerLevel(0, legal)).toThrow(/NP/);
});
