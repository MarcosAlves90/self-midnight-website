import { expect, it } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import type { Power } from "../../powers";
import { hasActivePersonalSizeSource, readBasicPersonalSizeSource } from "./maintained-personal-size";

const power: Power = {
  id: "form", name: "Tamanho", rank: 8, effects: [EFFECTS.find(({ id }) => id === "crescimento")!],
  descriptors: [], modifiers: [],
};

it("reads only a supported personal sustained effect from its actual sheet", () => {
  expect(readBasicPersonalSizeSource(power)).toEqual({ powerId: "form", effect: "crescimento", rank: 8 });
  expect(readBasicPersonalSizeSource({ ...power, effectOptions: { crescimento: { rank: 4 } } })).toMatchObject({ rank: 4 });
  expect(readBasicPersonalSizeSource({ ...power, effectOptions: { crescimento: { duration: "permanente" } } })).toBeUndefined();
  expect(readBasicPersonalSizeSource({ ...power, alternatives: [power] })).toBeUndefined();
  expect(readBasicPersonalSizeSource({ ...power, rank: 0 })).toBeUndefined();
});

it("expires when availability or the exact own-turn maintenance window is lost", () => {
  const source = { ...readBasicPersonalSizeSource(power)!, maintainedRound: 3 };
  expect(hasActivePersonalSizeSource(source, { currentRound: 3, sourceReady: true })).toBe(true);
  expect(hasActivePersonalSizeSource(source, { currentRound: 4, sourceReady: true })).toBe(true);
  expect(hasActivePersonalSizeSource(source, { currentRound: 4, sourceReady: true, completedOwnRound: 4 })).toBe(false);
  expect(hasActivePersonalSizeSource(source, { currentRound: 3, sourceReady: false })).toBe(false);
  expect(hasActivePersonalSizeSource(source, { currentRound: 2, sourceReady: true })).toBe(false);
  expect(hasActivePersonalSizeSource(source, { currentRound: 5, sourceReady: true })).toBe(false);
});
