import { describe, expect, it } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import type { EffectOptions, Power } from "../../powers/domain/types";
import { readEncounterSensoryProfile, type SensoryEffectId } from "./encounter-sensory-profile";

function paid(id: SensoryEffectId, rank: number, options: EffectOptions = {}): Power {
  return {
    id: id + "-source", rank, name: id, modifiers: [], descriptors: [],
    effects: EFFECTS.filter((effect) => effect.id === id),
    effectOptions: { [id]: options },
  };
}

describe("purchased sensory sources", () => {
  it("requires a named sense rather than equating radio reception with pinpointing", () => {
    expect(readEncounterSensoryProfile(paid("sentidos", 1, { selections: { radio: 1 } })))
      .toMatchObject({ sense: { type: "radio", acute: true, accurate: false } });
    expect(readEncounterSensoryProfile(paid("sentidos", 1, { selections: { radio: 2 } }))).toBeUndefined();
    expect(readEncounterSensoryProfile(paid("sentidos", 2, { selections: { acurado: 2 } }))).toBeUndefined();
  });
  it("requires the exact purchased visual rank and excludes tactile Concealment", () => {
    expect(readEncounterSensoryProfile(paid("camuflagem", 2, { encounterSensoryScope: "normal-sight" })))
      .toMatchObject({ concealment: { by: "sense", id: "normal-sight", level: "total" } });
    expect(readEncounterSensoryProfile(paid("camuflagem", 4, { encounterSensoryScope: "visual" })))
      .toMatchObject({ concealment: { by: "type", type: "visual", level: "total" } });
    expect(readEncounterSensoryProfile(paid("camuflagem", 2, { encounterSensoryScope: "visual" }))).toBeUndefined();
    expect(readEncounterSensoryProfile(paid("camuflagem", 2, { encounterSensoryScope: "tactile" }))).toBeUndefined();
  });
  it.each(["ilusao", "sentido-remoto"] as const)("charges double for visual %s", (id) => {
    expect(readEncounterSensoryProfile(paid(id, 2, { encounterSensoryScope: "visual" }))).toBeUndefined();
    expect(readEncounterSensoryProfile(paid(id, 2, { encounterSensoryScope: "visual", ppCost: 2 })))
      .toMatchObject({ effect: id, senseType: "visual" });
    expect(readEncounterSensoryProfile(paid(id, 2, { encounterSensoryScope: "auditory" })))
      .toMatchObject({ effect: id, senseType: "auditory" });
  });
  it("requires an explicit direction for previously ambiguous Comprehend records", () => {
    expect(readEncounterSensoryProfile(paid("compreender", 1, { selections: { idiomas: 1 } }))).toBeUndefined();
    expect(readEncounterSensoryProfile(paid("compreender", 1, {
      selections: { idiomas: 1 }, encounterSensoryScope: "speak-language",
    }))).toMatchObject({ language: "speak-language", languageRank: 1 });
    expect(readEncounterSensoryProfile(paid("compreender", 1, {
      selections: { idiomas: 1 }, encounterSensoryScope: "universal-language-speech",
    }))).toBeUndefined();
  });
  it("rejects invalid ranges and does not reinterpret other arrangements", () => {
    expect(readEncounterSensoryProfile(paid("comunicacao", 5, { encounterSensoryScope: "mental" })))
      .toMatchObject({ senseType: "mental", rank: 5 });
    expect(readEncounterSensoryProfile(paid("comunicacao", 6, { encounterSensoryScope: "mental" }))).toBeUndefined();
    const reading = paid("leitura-mental", 8);
    expect(readEncounterSensoryProfile(reading)).toMatchObject({ effect: "leitura-mental", rank: 8 });
    expect(readEncounterSensoryProfile({ ...reading, alternatives: [reading] })).toBeUndefined();
    expect(readEncounterSensoryProfile(paid("leitura-mental", 8, { range: "perto" }))).toBeUndefined();
  });
});

it("binds the paid Accurate upgrade to the same hearing channel, without a free receiver", () => {
  const selected = readEncounterSensoryProfile(paid("sentidos", 2, {
    selections: { acurado: 2 }, encounterSensoryScope: "normal-hearing",
  }));
  expect(selected).toMatchObject({ sense: { id: "normal-hearing", type: "auditory", accurate: true } });
  expect(readEncounterSensoryProfile(paid("sentidos", 2, {
    selections: { acurado: 1, radio: 1 }, encounterSensoryScope: "normal-hearing",
  }))).toBeUndefined();
});
