import { parseEncounterArrayInput } from "./encounter-array-selection";
import { describe, expect, it } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import { EFFECTS } from "@/lib/powers/effects";
import { applyEncounterEvent, createEncounterState } from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { Power } from "@/modules/powers";
import { projectDynamicPowers } from "./dynamic-alternate-effects";
import { listStaticArrayOptions, selectStaticArray, type SelectStaticArrayCommand } from "./static-alternate-effects";

const damage = EFFECTS.find((effect) => effect.id === "dano")!;
const power = (id: string, rank: number): Power => ({
  id, rank, name: id, effects: [damage], descriptors: ["energia"], modifiers: [],
});
const array = { ...power("principal", 6), alternatives: [power("alternativo", 4), power("outro", 3)] };
const character = { id: "ficha", userId: "owner", powers: [array, power("independente", 2)] } as CharacterDocument;
const command: SelectStaticArrayCommand = {
  type: "select-static-array", participantId: "hero", arrayId: array.id, memberId: "alternativo", expectedVersion: 1,
};
function fixture() {
  let state = createEncounterState("scene");
  state = applyEncounterEvent(state, { type: "add-participant", participant: {
    id: "hero", userId: "owner", characterId: "ficha", label: "Herói", initiative: 10,
  } }).state;
  state = applyEncounterEvent(state, { type: "start-encounter" }).state;
  const session = applySessionEvent(createSessionState(), {
    type: "register-participant", participantId: "hero", kind: "character",
  }).state;
  return { state, session };
}

describe("verified static Array choices in a live turn", () => {
  it("accepts a tagged selection without trusting a character, effect profile or rule fields", () => {
    const input = { mode: "static", arrayId: "principal", memberId: "alternativo", encounterVersion: 3 };
    expect(parseEncounterArrayInput(input)).toEqual(input);
    expect(() => parseEncounterArrayInput({ ...input, rank: 10 })).toThrow();
    expect(() => parseEncounterArrayInput({ ...input, encounterVersion: "3" })).toThrow();
    expect(() => parseEncounterArrayInput({ ...input, memberId: "  " })).toThrow();
    expect(() => parseEncounterArrayInput({ ...input, mode: "other" })).toThrow();
    expect(parseEncounterArrayInput({ arrayId: "array", entries: [], encounterVersion: 3 }))
      .toEqual({ arrayId: "array", entries: [], encounterVersion: 3 });
  });

  it("projects only the confirmed member, with its own rank, without changing the sheet", () => {
    const { state, session } = fixture();
    expect(projectDynamicPowers(state, "hero", character).powers.map(({ id }) => id))
      .toEqual(["principal", "independente"]);
    const next = selectStaticArray(state, session, character, command);
    const options = listStaticArrayOptions(next, session, "hero", character);
    expect(options[0]).toMatchObject({ activeMemberId: "alternativo", canSelect: false, review: { constructionCost: 8 } });
    const projected = projectDynamicPowers(next, "hero", character).powers;
    expect(projected.map(({ id, rank }) => [id, rank])).toEqual([["alternativo", 4], ["independente", 2]]);
    expect(projected[0]).not.toHaveProperty("alternatives");
    expect(character.powers[0].alternatives).toHaveLength(2);
    expect(selectStaticArray(next, session, character, command)).toBe(next);
    expect(() => selectStaticArray(next, session, character, { ...command, memberId: "outro" })).toThrow(/já trocou/);
    const following = applyEncounterEvent(next, { type: "advance-turn" }).state;
    expect(selectStaticArray(following, session, character, { ...command, memberId: "outro" })
      .staticArraySelections?.[0]?.memberId).toBe("outro");
  });

  it("does not project an unaudited array or permit an unrelated or overbudget member", () => {
    const { state, session } = fixture();
    const overbudget = { ...character, powers: [{ ...array, alternatives: [power("alternativo", 7)] }, power("independente", 2)] };
    expect(listStaticArrayOptions(state, session, "hero", overbudget)[0]?.review.status).toBe("ineligible");
    expect(projectDynamicPowers(state, "hero", overbudget).powers.map(({ id }) => id)).toEqual(["independente"]);
    expect(() => selectStaticArray(state, session, overbudget, command)).toThrow(/verificável/);
    expect(() => selectStaticArray(state, session, character, { ...command, memberId: "independente" })).toThrow(/verificável/);
  });
});
