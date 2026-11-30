import { EFFECT_SPECIFIC_FLAWS } from "@/lib/powers/modifiers";
import { describe, expect, it } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { Power } from "@/modules/powers";
import { executeCharacterLeap } from "./execute-character-leap";

const power: Power = {
  id: "natural-leap",
  name: "Leaping",
  effects: [EFFECTS.find(({ id }) => id === "salto")!],
  descriptors: [],
  modifiers: [],
  rank: 1,
};
const character = { id: "hero-sheet", userId: "owner-1", powers: [power] };
const event = {
  type: "leap",
  participantId: "hero",
  position: { x: 9, y: 12 },
  expectedVersion: 1,
  gmConfirmedGroundedPath: true,
} as const;

function fixture() {
  let state = createEncounterState("leap-test");
  state = applyEncounterEvent(state, {
    type: "add-participant",
    participant: {
      id: "hero",
      characterId: character.id,
      userId: character.userId,
      label: "Hero",
      initiative: 10,
      position: { x: 0, y: 0 },
    },
  }).state;
  state = applyEncounterEvent(state, { type: "start-encounter" }).state;
  const session = applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId: "hero",
    kind: "character",
  }).state;
  return { state, session };
}

describe("standing, grounded Leaping (Handbook pp. 11, 167)", () => {
  it("moves exactly 15 feet on a diagonal at rank 1 without spending standard/move actions or altering the original", () => {
    const { state, session } = fixture();
    const moved = executeCharacterLeap(state, session, event, character);
    expect(moved.participants.hero.position).toEqual(event.position);
    expect(moved.actionsByParticipant).toEqual(state.actionsByParticipant);
    expect(state.participants.hero.position).toEqual({ x: 0, y: 0 });
    expect(() =>
      executeCharacterLeap(
        state,
        session,
        {
          ...event,
          position: { x: 10, y: 12 },
        },
        character,
      ),
    ).toThrow("15");
  });

  it.each([
    [2, 30],
    [5, 250],
    [7, 900],
    [8, 1800],
    [9, 2640],
    [20, 2640],
  ])(
    "uses the table, not a geometric approximation, for rank %s (%s feet)",
    (rank, x) => {
      const { state, session } = fixture();
      const sheet = { ...character, powers: [{ ...power, rank }] };
      expect(
        executeCharacterLeap(
          state,
          session,
          { ...event, position: { x, y: 0 } },
          sheet,
        ).participants.hero.position,
      ).toEqual({ x, y: 0 });
      expect(() =>
        executeCharacterLeap(
          state,
          session,
          { ...event, position: { x: x + 1, y: 0 } },
          sheet,
        ),
      ).toThrow(String(x));
    },
  );

  it("rejects absent/foreign sheets, asset links, arrays and noncanonical options", () => {
    const { state, session } = fixture();
    for (const sheet of [
      { ...character, userId: "another-owner" },
      { ...character, powers: [] },
      {
        ...character,
        assets: [
          {
            id: "item",
            kind: "device" as const,
            name: "Boots",
            pointCost: 1,
            linkedPowerIds: [power.id],
          },
        ],
      },
      {
        ...character,
        powers: [{ ...power, alternatives: [{ ...power, id: "alternate" }] }],
      },
      {
        ...character,
        powers: [
          {
            ...power,
            effectOptions: { salto: { duration: "continuo" as const } },
          },
        ],
      },
    ])
      expect(() =>
        executeCharacterLeap(state, session, event, sheet),
      ).toThrow();
  });

  it.each(["bound", "prone", "stunned", "hindered"])(
    "rejects unsupported %s movement",
    (conditionId) => {
      const { state, session } = fixture();
      const hindered = applySessionEvent(session, {
        type: "apply-condition",
        condition: {
          id: "condition",
          participantId: "hero",
          conditionId,
          label: conditionId,
          components: [conditionId],
        },
      }).state;
      expect(() =>
        executeCharacterLeap(state, hindered, event, character),
      ).toThrow();
    },
  );

  it("rejects stale actor assumptions (turn, map origin, vehicle, confirmation)", () => {
    const { state, session } = fixture();
    expect(() =>
      executeCharacterLeap(
        { ...state, activeParticipantId: null },
        session,
        event,
        character,
      ),
    ).toThrow();
    expect(() =>
      executeCharacterLeap(
        {
          ...state,
          participants: {
            hero: { ...state.participants.hero, position: undefined },
          },
        },
        session,
        event,
        character,
      ),
    ).toThrow();
    expect(() =>
      executeCharacterLeap(
        {
          ...state,
          participants: {
            hero: {
              ...state.participants.hero,
              ridingVehicleParticipantId: "car",
            },
          },
        },
        session,
        event,
        character,
      ),
    ).toThrow();
    expect(() =>
      executeCharacterLeap(
        state,
        session,
        {
          ...event,
          gmConfirmedGroundedPath: false as unknown as true,
        },
        character,
      ),
    ).toThrow();
  });
});

it("requires exact distance for purchased Full Power and rejects unknown mid-air, blocked, or occupied paths", () => {
  const { state, session } = fixture();
  const modifier = EFFECT_SPECIFIC_FLAWS.find(({ id }) => id === "salto-potencia-total")!;
  const full = { ...power, modifiers: [{ id: "full", modifierId: modifier.id, modifier }] };
  const sheet = { ...character, powers: [full] };
  const landing = { x: 15, y: 0 };
  expect(executeCharacterLeap(state, session, { ...event, position: landing }, sheet).participants.hero.position).toEqual(landing);
  expect(() => executeCharacterLeap(state, session, { ...event, position: { x: 14, y: 0 } }, sheet)).toThrow(/exatamente 15/);
  expect(() => executeCharacterLeap(state, session, { ...event, position: landing }, {
    ...sheet, powers: [{ ...full, rank: 10 }],
  })).toThrow(/compatível/);
  const blocked = applyEncounterEvent(state, { type: "add-line-of-effect-blocker",
    blocker: { id: "wall", start: { x: 4, y: -6 }, end: { x: 4, y: 8 } },
  }).state;
  expect(() => executeCharacterLeap(blocked, session, { ...event, position: landing }, sheet)).toThrow(/obstáculo/);
  expect(() => executeCharacterLeap({ ...state, participants: { ...state.participants,
    blocker: { id: "blocker", label: "Obstáculo", initiative: 0, position: landing },
  } }, session, { ...event, position: landing }, sheet)).toThrow(/ocupado/);
});
