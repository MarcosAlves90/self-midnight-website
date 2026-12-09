import { describe, expect, it } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
  type EncounterState,
} from "@/modules/encounter-state";
import {
  applySessionEvent,
  createSessionState,
  type SessionState,
} from "@/modules/session-state";
import {
  createConstructParticipantRegistrationEvent,
  type CharacterConstructProfile,
} from "@/modules/constructs";
import {
  issueConstructOrder,
  registerConstructControl,
  type ConstructControl,
} from "./construct-command";

const automaton: CharacterConstructProfile = {
  kind: "construct",
  absentAbilities: "intellect-presence",
  noStamina: true,
  fortitudeImmunity: true,
};

const immobileIntellect: CharacterConstructProfile = {
  kind: "construct",
  absentAbilities: "strength-agility",
  noStamina: true,
  fortitudeImmunity: true,
};

function addParticipant(
  state: EncounterState,
  id: string,
  initiative: number,
): EncounterState {
  return applyEncounterEvent(state, {
    type: "add-participant",
    participant: { id, label: id, initiative },
  }).state;
}

function startedEncounter(): EncounterState {
  let state = createEncounterState("scene-1");
  state = addParticipant(state, "owner-1", 20);
  state = addParticipant(state, "construct-1", 10);
  return applyEncounterEvent(state, { type: "start-encounter" }).state;
}

function registeredSession(profile: CharacterConstructProfile): SessionState {
  const event = createConstructParticipantRegistrationEvent({
    participantId: "construct-1",
    profile,
  });
  return applySessionEvent(createSessionState(), event).state;
}

describe("construct command in an encounter", () => {
  it("consumes the owner's move action and preserves a literal automaton order", () => {
    const control = registerConstructControl({
      constructId: "construct-1",
      ownerId: "owner-1",
      profile: automaton,
    });

    const result = issueConstructOrder(
      startedEncounter(),
      registeredSession(automaton),
      control,
      { actorId: "owner-1", text: "Ataque o alvo" },
    );

    expect(result.order).toEqual({
      issuedBy: "owner-1",
      text: "Ataque o alvo",
      actionCost: "move",
      interpretation: "literal",
    });
    expect(result.encounter.actionsByParticipant["owner-1"]).toEqual({
      standard: 1,
      move: 0,
      free: 1,
    });
    expect(result.control.lastOrder).toEqual(result.order);
    expect(result.event).toEqual({
      type: "spend-action",
      participantId: "owner-1",
      actionType: "move",
      actionNature: "mental",
    });
  });

  it("marks an intelligent construct order as interpretive and replaces the last order", () => {
    const first = issueConstructOrder(
      startedEncounter(),
      registeredSession(immobileIntellect),
      registerConstructControl({
        constructId: "construct-1",
        ownerId: "owner-1",
        profile: immobileIntellect,
      }),
      { actorId: "owner-1", text: "Proteja a sala" },
    );

    const nextOwnerTurn = applyEncounterEvent(
      applyEncounterEvent(first.encounter, { type: "advance-turn" }).state,
      { type: "advance-turn" },
    ).state;
    const second = issueConstructOrder(
      nextOwnerTurn,
      registeredSession(immobileIntellect),
      first.control,
      { actorId: "owner-1", text: "Avise quando alguém entrar" },
    );

    expect(first.order.interpretation).toBe("interpretive");
    expect(second.control.lastOrder?.text).toBe("Avise quando alguém entrar");
    expect(second.encounter.actionsByParticipant["owner-1"]).toEqual({
      standard: 1,
      move: 0,
      free: 1,
    });
  });

  it("rejects a non-owner without mutating the previous order or encounter", () => {
    const control: ConstructControl = {
      ...registerConstructControl({
        constructId: "construct-1",
        ownerId: "owner-1",
        profile: automaton,
      }),
      lastOrder: {
        issuedBy: "owner-1",
        text: "Siga o dono",
        actionCost: "move",
        interpretation: "literal",
      },
    };
    const encounter = startedEncounter();

    expect(() =>
      issueConstructOrder(encounter, registeredSession(automaton), control, {
        actorId: "other-1",
        text: "Ignore o dono",
      }),
    ).toThrow("only the construct owner can issue an order");
    expect(control.lastOrder?.text).toBe("Siga o dono");
    expect(encounter.actionsByParticipant["owner-1"]).toEqual({
      standard: 1,
      move: 1,
      free: 1,
    });
  });

  it("rejects an unregistered or incompatible construct before spending a move action", () => {
    const encounter = startedEncounter();
    const control = registerConstructControl({
      constructId: "construct-1",
      ownerId: "owner-1",
      profile: automaton,
    });

    expect(() =>
      issueConstructOrder(encounter, createSessionState(), control, {
        actorId: "owner-1",
        text: "Ordem válida",
      }),
    ).toThrow("construct is not registered in session");
    expect(encounter.actionsByParticipant["owner-1"]?.move).toBe(1);

    expect(() =>
      issueConstructOrder(
        encounter,
        registeredSession(immobileIntellect),
        control,
        {
          actorId: "owner-1",
          text: "Ordem incompatível",
        },
      ),
    ).toThrow("construct registration does not match control");
    expect(encounter.actionsByParticipant["owner-1"]?.move).toBe(1);
  });

  it("rejects an empty order and an owner without a move action", () => {
    const control = registerConstructControl({
      constructId: "construct-1",
      ownerId: "owner-1",
      profile: automaton,
    });
    const session = registeredSession(automaton);
    const encounter = startedEncounter();

    expect(() =>
      issueConstructOrder(encounter, session, control, {
        actorId: "owner-1",
        text: "   ",
      }),
    ).toThrow("construct order must not be empty");

    const spent = applyEncounterEvent(encounter, {
      type: "spend-action",
      participantId: "owner-1",
      actionType: "move",
    }).state;
    expect(() =>
      issueConstructOrder(spent, session, control, {
        actorId: "owner-1",
        text: "Sem ação disponível",
      }),
    ).toThrow("move action has no remaining balance");
  });
});
