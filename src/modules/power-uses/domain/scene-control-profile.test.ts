import { expect, it } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import type { EffectOptions, Power } from "../../powers/domain/types";
import { readSceneControlProfile } from "./scene-control-profile";

const paid = (effect: string, rank: number, options: EffectOptions = {}): Power => ({
  id: effect, name: effect, rank, descriptors: [], modifiers: [],
  effects: EFFECTS.filter(({ id }) => id === effect), effectOptions: { [effect]: options },
});

it("requires Environment's exact purchased intensity and rejects an ambiguous catalog choice", () => {
  expect(readSceneControlProfile(paid("ambiente", 4, { sceneEnvironmentMode: "light", ppCost: 2 })))
    .toEqual({ powerId: "ambiente", rank: 4, kind: "environment", mode: "light", tier: 2 });
  expect(readSceneControlProfile(paid("ambiente", 4, { selections: { "calor-frio": 4 } }))).toBeUndefined();
  expect(readSceneControlProfile(paid("ambiente", 4, { sceneEnvironmentMode: "heat", ppCost: 0 }))).toBeUndefined();
  expect(readSceneControlProfile(paid("ambiente", 21, { sceneEnvironmentMode: "heat" }))).toBeUndefined();
});

it("requires Summon to name a roster template; no default minion or modified duration", () => {
  expect(readSceneControlProfile(paid("invocar", 3, { summonTemplateId: "clockwork" })))
    .toEqual({ powerId: "invocar", rank: 3, kind: "summon", templateId: "clockwork" });
  expect(readSceneControlProfile(paid("invocar", 3))).toBeUndefined();
  expect(readSceneControlProfile(paid("invocar", 3, { summonTemplateId: "clockwork", duration: "continuo" }))).toBeUndefined();
});

it("requires an authored Variable scope and full purchase, never using an array as a Variable source", () => {
  const variable = paid("variavel", 2, { variableScope: "adaptação" });
  expect(readSceneControlProfile(variable)).toEqual({ powerId: "variavel", rank: 2, kind: "variable", scope: "adaptação" });
  expect(readSceneControlProfile({ ...variable, alternatives: [variable] })).toBeUndefined();
  expect(readSceneControlProfile(paid("variavel", 2, { variableScope: "adaptação", ppCost: 5 }))).toBeUndefined();
});
