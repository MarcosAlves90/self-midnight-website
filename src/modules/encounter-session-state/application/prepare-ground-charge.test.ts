import { describe, expect, it } from "vitest";
import { applyEncounterEvent } from "@/modules/encounter-state";
import type { Power } from "@/modules/powers";
import { applySessionEvent } from "@/modules/session-state";
import {
  listChargeMovementModes,
  prepareGroundCharge,
} from "./prepare-ground-charge";
import { disarmFixture } from "./unarmed-disarm.test-fixture";

function movement(id: "velocidade" | "voo", rank: number): Power {
  return {
    id: "power-" + id,
    name: id,
    rank,
    descriptors: [],
    modifiers: [],
    effects: [
      {
        id,
        name: id,
        baseCost: 1,
        description: "",
        category: "movimento",
        action: "livre",
        range: "pessoal",
        duration: "sustentado",
      },
    ],
  };
}

describe("charge movement is read from the linked sheet", () => {
  it("applies the printed Speed 13 limit of 30 miles to a charge", () => {
    const f = disarmFixture();
    const encounter = applyEncounterEvent(f.encounter, {
      type: "set-position", participantId: "holder", position: { x: 158402, y: 0 },
    }).state;
    const character = { ...f.actor, powers: [movement("velocidade", 13)] };
    expect(() => prepareGroundCharge(
      encounter, f.session, "actor", "holder", { x: 158401, y: 0 }, character,
    )).toThrow(/158400/);
    expect(prepareGroundCharge(
      encounter, f.session, "actor", "holder", { x: 158400, y: 0 }, character,
    ).to).toEqual({ x: 158400, y: 0 });
  });

  it("uses regular Speed for ground and a separate flight rank, moving on a straight path", () => {
    const f = disarmFixture();
    const encounter = applyEncounterEvent(f.encounter, {
      type: "set-position",
      participantId: "holder",
      position: { x: 60, y: 80 },
    }).state;
    const destination = { x: 57, y: 76 };
    const character = {
      ...f.actor,
      powers: [movement("velocidade", 1), movement("voo", 2)],
    };
    expect(listChargeMovementModes(character)).toEqual([
      { mode: "ground", rank: 1, label: "A pé" },
      { mode: "flight", rank: 2, label: "Voo" },
    ]);
    expect(() =>
      prepareGroundCharge(
        encounter,
        f.session,
        "actor",
        "holder",
        destination,
        character,
      ),
    ).toThrow(/60 pés/);
    const flew = prepareGroundCharge(
      encounter,
      f.session,
      "actor",
      "holder",
      destination,
      character,
      "flight",
    );
    expect(flew).toMatchObject({
      mode: "flight",
      from: { x: 0, y: 0 },
      to: destination,
    });
    expect(flew.encounter.participants.actor.position).toEqual(destination);
  });

  it("does not permit untrained flight or infer a device or limited power", () => {
    const f = disarmFixture();
    expect(() =>
      prepareGroundCharge(
        f.encounter,
        f.session,
        "actor",
        "holder",
        { x: 3, y: 4 },
        f.actor,
        "flight",
      ),
    ).toThrow(/ficha/);
    const flight = movement("voo", 2);
    expect(
      listChargeMovementModes({
        ...f.actor,
        powers: [flight],
        assets: [
          {
            id: "device",
            kind: "device",
            name: "Device",
            pointCost: 3,
            linkedPowerIds: [flight.id],
          },
        ],
      }),
    ).toEqual([{ mode: "ground", rank: 0, label: "A pé" }]);
  });

  it("halves the movement when hindered, and does not ignore map obstruction", () => {
    const f = disarmFixture();
    const encounter = applyEncounterEvent(f.encounter, {
      type: "set-position",
      participantId: "holder",
      position: { x: 78, y: 0 },
    }).state;
    const character = { ...f.actor, powers: [movement("voo", 2)] };
    const session = applySessionEvent(f.session, {
      type: "apply-condition",
      condition: {
        id: "h",
        participantId: "actor",
        conditionId: "hindered",
        label: "Impedido",
        components: ["hindered"],
      },
    }).state;
    expect(() =>
      prepareGroundCharge(
        encounter,
        session,
        "actor",
        "holder",
        { x: 75, y: 0 },
        character,
        "flight",
      ),
    ).toThrow(/60 pés/);
    expect(() =>
      prepareGroundCharge(
        encounter,
        f.session,
        "actor",
        "holder",
        { x: 75, y: 1 },
        character,
        "flight",
      ),
    ).toThrow(/linha reta/);
  });
});

it("allows a tracked ground power only when active, and loses its rank after the missed own turn", async () => {
  const f = disarmFixture();
  const encounter = applyEncounterEvent(f.encounter, {
    type: "set-position", participantId: "holder", position: { x: 45, y: 0 },
  }).state;
  const character = { ...f.actor, powers: [movement("velocidade", 1)] };
  const { createMaintainedMovementOptions } = await import("@/modules/power-uses/domain/maintained-movement");
  const { manageMovementEffect } = await import("./manage-movement-effect");
  const { advanceEncounterTurn } = await import("../domain/advance-encounter-turn");
  const session = { ...f.session, participants: { ...f.session.participants,
    actor: { ...f.session.participants.actor, movementEffects: createMaintainedMovementOptions(character.powers) },
  } };
  const target = { x: 42, y: 0 };
  expect(() => prepareGroundCharge(encounter, session, "actor", "holder", target, character)).toThrow(/30/);
  const activated = manageMovementEffect(encounter, session, 7, {
    type: "manage-movement-effect", participantId: "actor", powerId: "power-velocidade",
    operation: "activate", expectedVersion: 7,
  });
  const charged = prepareGroundCharge(activated.state, activated.session, "actor", "holder", target, character);
  expect(charged.to).toEqual(target);
  expect(activated.state.actionsByParticipant.actor).toEqual(encounter.actionsByParticipant.actor);
  let state = activated.state;
  let stored = activated.session;
  for (let i = 0; i < 5 && stored.participants.actor.movementEffects?.[0].status === "active"; i++) {
    const advanced = advanceEncounterTurn(state, stored);
    state = advanced.encounter;
    stored = advanced.session;
  }
  expect(stored.participants.actor.movementEffects?.[0].status).toBe("lapsed");
  expect(listChargeMovementModes(character, { session: stored, participantId: "actor" })[0].rank).toBe(0);
});
