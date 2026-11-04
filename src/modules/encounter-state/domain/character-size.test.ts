import { describe, expect, it } from "vitest";

import {
  DEFAULT_CHARACTER_SIZE_RANK,
  MAX_SUPPORTED_CHARACTER_SIZE_RANK,
  MIN_SUPPORTED_CHARACTER_SIZE_RANK,
  getEffectiveCharacterSizeRank,
  getTokenFootprint,
  isCharacterSizeRank,
} from "./character-size";
import { applyEncounterEvent, createEncounterState } from "./encounter-state";

describe("encounter character size", () => {
  it("uses the ordinary human rank as the standard one-cell projection", () => {
    expect(getEffectiveCharacterSizeRank()).toBe(DEFAULT_CHARACTER_SIZE_RANK);
    expect(getTokenFootprint()).toEqual({
      sizeRank: DEFAULT_CHARACTER_SIZE_RANK,
      cellsPerSide: 1,
      scale: 1,
    });
  });

  it("derives larger and smaller square token footprints from the rank", () => {
    expect(getTokenFootprint(-1)).toMatchObject({
      sizeRank: -1,
      cellsPerSide: 2,
      scale: 2,
    });
    expect(getTokenFootprint(0)).toMatchObject({
      sizeRank: 0,
      cellsPerSide: 4,
      scale: 4,
    });
    expect(getTokenFootprint(-3)).toMatchObject({
      sizeRank: -3,
      cellsPerSide: 1,
      scale: 0.5,
    });
  });

  it("accepts only integer ranks inside the supported size table", () => {
    expect(isCharacterSizeRank(MIN_SUPPORTED_CHARACTER_SIZE_RANK)).toBe(true);
    expect(isCharacterSizeRank(MAX_SUPPORTED_CHARACTER_SIZE_RANK)).toBe(true);
    expect(isCharacterSizeRank(-2.5)).toBe(false);
    expect(isCharacterSizeRank(Number.NaN)).toBe(false);
    expect(isCharacterSizeRank(MIN_SUPPORTED_CHARACTER_SIZE_RANK - 1)).toBe(
      false,
    );
    expect(isCharacterSizeRank(MAX_SUPPORTED_CHARACTER_SIZE_RANK + 1)).toBe(
      false,
    );
    expect(() => getEffectiveCharacterSizeRank(-8)).toThrow(/rank/);
  });

  it("keeps size changes in the participant domain state", () => {
    let state = createEncounterState("scene-1");
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: { id: "hero", label: "Hero", initiative: 10 },
    }).state;

    const changed = applyEncounterEvent(state, {
      type: "set-size-rank",
      participantId: "hero",
      sizeRank: 0,
    });
    expect(changed.state.participants.hero.sizeRank).toBe(0);
    expect(changed.state.actionsByParticipant).toEqual(
      state.actionsByParticipant,
    );

    const beforeInvalid = structuredClone(changed.state);
    expect(() =>
      applyEncounterEvent(changed.state, {
        type: "set-size-rank",
        participantId: "hero",
        sizeRank: 4,
      }),
    ).toThrow(/size rank/);
    expect(changed.state).toEqual(beforeInvalid);
  });
});
