import { describe, expect, it } from "vitest";
import { EFFECT_SPECIFIC_EXTRAS } from "@/lib/powers/modifiers";
import { advanceEncounterTurn } from "../domain/advance-encounter-turn";
import { EFFECTS } from "@/lib/powers/effects";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { Power } from "@/modules/powers";
import { executeCharacterTeleport, resolveCharacterTeleport } from "./execute-character-teleport";

const power: Power = {
  id: "natural-teleport",
  name: "Teleporting",
  effects: [EFFECTS.find(({ id }) => id === "teleporte")!],
  descriptors: [],
  modifiers: [],
  rank: 1,
};
const character = { id: "hero-sheet", userId: "owner-1", powers: [power] };
const event = {
  type: "teleport",
  participantId: "hero",
  position: { x: 36, y: 48 },
  expectedVersion: 1,
  gmConfirmedTeleportDestination: true,
} as const;

function fixture() {
  let state = createEncounterState("teleport-test");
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

describe("basic Teleport (Handbook pp. 11, 183)", () => {
  it("moves exactly 60 feet on a diagonal at rank 1 spending only one move action and preserving the original", () => {
    const { state, session } = fixture();
    const moved = executeCharacterTeleport(state, session, event, character);
    expect(moved.participants.hero.position).toEqual(event.position);
    expect(moved.actionsByParticipant.hero).toEqual({
      standard: 1,
      move: 0,
      free: 1,
    });
    expect(state.participants.hero.position).toEqual({ x: 0, y: 0 });
    expect(() =>
      executeCharacterTeleport(
        state,
        session,
        {
          ...event,
          position: { x: 37, y: 48 },
        },
        character,
      ),
    ).toThrow("60");
  });

  it.each([
    [2, 120],
    [5, 900],
    [7, 2640],
    [8, 5280],
    [13, 158400],
    [20, 21120000],
  ])(
    "uses the table, not a geometric approximation, for rank %s (%s feet)",
    (rank, x) => {
      const { state, session } = fixture();
      const sheet = { ...character, powers: [{ ...power, rank }] };
      expect(
        executeCharacterTeleport(
          state,
          session,
          { ...event, position: { x, y: 0 } },
          sheet,
        ).participants.hero.position,
      ).toEqual({ x, y: 0 });
      expect(() =>
        executeCharacterTeleport(
          state,
          session,
          { ...event, position: { x: x + 1, y: 0 } },
          sheet,
        ),
      ).toThrow(String(x));
    },
  );

  it("does not traverse intervening walls, but rejects walls or other markers at the destination", () => {
    const { state, session } = fixture();
    const wall = { id: "wall", start: { x: 15, y: 0 }, end: { x: 15, y: 40 } };
    const crossed = { ...state, lineOfEffectBlockers: [wall] };
    expect(
      executeCharacterTeleport(crossed, session, event, character).participants
        .hero.position,
    ).toEqual(event.position);
    const onWall = { ...event, position: { x: 15, y: 15 } };
    expect(() =>
      executeCharacterTeleport(crossed, session, onWall, character),
    ).toThrow(/barreira/);
    expect(() =>
      executeCharacterTeleport(
        {
          ...state,
          participants: {
            ...state.participants,
            blocker: {
              id: "blocker",
              label: "Obstacle",
              initiative: 0,
              position: event.position,
            },
          },
        },
        session,
        event,
        character,
      ),
    ).toThrow(/ocupado/);
  });

  it("does not consume or create an extra move action", () => {
    const { state, session } = fixture();
    const spent = executeCharacterTeleport(state, session, event, character);
    expect(() =>
      executeCharacterTeleport(
        spent,
        session,
        { ...event, position: { x: 0, y: 0 } },
        character,
      ),
    ).toThrow(/move action/);
  });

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
            effectOptions: { teleporte: { duration: "continuo" as const } },
          },
        ],
      },
    ])
      expect(() =>
        executeCharacterTeleport(state, session, event, sheet),
      ).toThrow();
  });

  it.each(["bound", "prone", "stunned", "dazed", "hindered"])(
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
        executeCharacterTeleport(state, hindered, event, character),
      ).toThrow();
    },
  );

  it("rejects stale actor assumptions (turn, map origin, vehicle, confirmation)", () => {
    const { state, session } = fixture();
    expect(() =>
      executeCharacterTeleport(
        { ...state, activeParticipantId: null },
        session,
        event,
        character,
      ),
    ).toThrow();
    expect(() =>
      executeCharacterTeleport(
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
      executeCharacterTeleport(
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
      executeCharacterTeleport(
        state,
        session,
        {
          ...event,
          gmConfirmedTeleportDestination: false as unknown as true,
        },
        character,
      ),
    ).toThrow();
  });
});

describe("Extended and Easy Teleport (Deluxe p.183)", () => {
  const extra = (id: string) => ({
    id, modifierId: id, modifier: EFFECT_SPECIFIC_EXTRAS.find((modifier) => modifier.id === id)!,
  });
  const extended = extra("teleporte-estendido");
  const easy = extra("teleporte-facil");
  const command = { ...event, mode: "extended", position: { x: 10560, y: 0 } } as const;
  const sheet = { ...character, powers: [{ ...power, modifiers: [extended] }] };

  it("costs two movements, adds eight ranks and expires its two conditions at the actor’s next turn", () => {
    const { state, session } = fixture();
    const other = { id: "other", label: "Vigia", initiative: 4 };
    const before = { ...state, participants: { ...state.participants, other }, initiativeOrder: ["hero", other.id],
      actionsByParticipant: { ...state.actionsByParticipant, other: { move: 1, free: 1, standard: 1 } } };
    const all = applySessionEvent(session, { type: "register-participant", participantId: other.id, kind: "character" }).state;
    const resolved = resolveCharacterTeleport(before, all, command, sheet);
    expect(resolved.encounter.participants.hero.position).toEqual(command.position);
    expect(resolved.encounter.actionsByParticipant.hero).toEqual({ standard: 0, move: 0, free: 1 });
    expect(resolved.session.participants.hero.conditions.map(({ conditionId }) => conditionId)).toEqual(["dazed", "vulnerable"]);
    const next = advanceEncounterTurn(resolved.encounter, resolved.session);
    expect(next.activeParticipantId).toBe(other.id);
    expect(next.session.participants.hero.conditions).toHaveLength(2);
    const after = advanceEncounterTurn(next.encounter, next.session);
    expect(after.activeParticipantId).toBe("hero");
    expect(after.session.participants.hero.conditions).toEqual([]);
    expect(() => resolveCharacterTeleport(before, all, { ...command, position: { x: 10561, y: 0 } }, sheet)).toThrow(/10560/);
    const spent = applyEncounterEvent(before, { type: "spend-action", participantId: "hero", actionType: "standard" }, all).state;
    expect(() => resolveCharacterTeleport(spent, all, command, sheet)).toThrow(/full action/);
  });

  it("requires the bought variant and lets an applicable Easy source avoid the conditions", () => {
    const { state, session } = fixture();
    expect(() => resolveCharacterTeleport(state, session, command, character)).toThrow(/Estendido/);
    expect(() => resolveCharacterTeleport(state, session, command, { ...character, powers: [{ ...power, modifiers: [easy] }] })).toThrow(/Estendido/);
    const options = { ...character, powers: [
      { ...power, rank: 2, modifiers: [extended] },
      { ...power, id: "easy", modifiers: [extended, easy] },
    ] };
    expect(resolveCharacterTeleport(state, session, command, options).session).toBe(session);
    expect(resolveCharacterTeleport(state, session, { ...command, position: { x: 20_000, y: 0 } }, options)
      .session.participants.hero.conditions).toHaveLength(2);
    expect(executeCharacterTeleport(state, session, event, sheet).actionsByParticipant.hero.standard).toBe(1);
  });
});
