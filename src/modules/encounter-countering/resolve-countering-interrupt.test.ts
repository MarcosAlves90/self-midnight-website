import {
  proposeCounteringInterrupt,
  adjudicateCounteringInterrupt,
  applyApprovedCounteringInterrupt,
} from "./countering-interrupt-ledger";
import { expect, it, vi } from "vitest";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { Power, Effect } from "@/modules/powers";
import {
  approveCounteringInterrupt,
  prepareInterruptResources,
  resolveCounteringInterrupt,
  type CounteringInterruptDecision,
  type CounteringInterruptMethod,
} from "./resolve-countering-interrupt";

function setup() {
  let encounter = createEncounterState("arena");
  let session = createSessionState();
  for (const [index, id] of ["counter", "source", "other"].entries()) {
    encounter = applyEncounterEvent(encounter, {
      type: "add-participant",
      participant: { id, label: id, initiative: 12 - index },
    }).state;
    session = applySessionEvent(session, {
      type: "register-participant",
      participantId: id,
      kind: "character",
    }).state;
  }
  encounter = applyEncounterEvent(encounter, { type: "start-encounter" }).state;
  return { encounter, session };
}
function power(id: string, action: Effect["action"] = "padrao"): Power {
  return {
    id,
    name: id,
    rank: 5,
    descriptors: [id],
    modifiers: [],
    effects: [
      {
        id: "dano",
        name: "Dano",
        baseCost: 1,
        description: "",
        category: "ataque",
        action,
        range: "distancia",
        duration: "instantaneo",
      },
    ],
  };
}
const future = {
  occurrenceId: "incoming-7",
  reference: { participantId: "source", powerId: "fogo", effectId: "dano" },
  subjectId: "counter",
  effectiveRank: 7,
  label: "Fogo",
  descriptors: ["fogo"],
};
const next = (encounter: ReturnType<typeof setup>["encounter"]) =>
  applyEncounterEvent(encounter, { type: "advance-turn" }).state;
function proposal(
  method: CounteringInterruptMethod,
): CounteringInterruptDecision {
  return {
    id: "try-1",
    method,
    counter: { participantId: "counter", powerId: "agua", effectId: "dano" },
    incoming: future.reference,
    subjectId: future.subjectId,
    status: "pending",
    counterOwnerId: "owner",
  };
}
function throwsIfRolled() {
  return vi.fn(() => {
    throw new Error("Rolagem inesperada");
  });
}

it("Ready pays a standard action immediately, reacts before the correct source and negates only on success", () => {
  const { encounter, session } = setup();
  const pending = proposal("ready"),
    counterPower = power("agua");
  const prepared = prepareInterruptResources(
    encounter,
    session,
    pending,
    counterPower,
  );
  expect(prepared.actionsByParticipant.counter.standard).toBe(0);
  const active = next(prepared);
  const approved = approveCounteringInterrupt({
    encounter: active,
    session,
    pending,
    counterPower,
    incomingPower: power("fogo"),
    adjudicatorId: "gm",
  });
  const roll = vi.fn().mockReturnValueOnce(20).mockReturnValueOnce(1);
  const result = resolveCounteringInterrupt({
    encounter: active,
    session,
    approved,
    opportunity: future,
    counterPower,
    roll,
  });
  expect(result.cancelIncoming).toBe(true);
  expect(result.encounter.activeParticipantId).toBe("source");
  expect(result.encounter.participants.counter.readiedAction).toBeUndefined();
  expect(result.encounter.initiativeOrder.slice(0, 2)).toEqual([
    "counter",
    "source",
  ]);
  expect(result.receipt).toMatchObject({
    status: "resolved",
    resolvedAt: "incoming-7",
    result: { firstTotal: 25, secondTotal: 8 },
  });
  expect(roll).toHaveBeenCalledTimes(2);
  expect(() =>
    resolveCounteringInterrupt({
      encounter: active,
      session,
      approved: result.receipt,
      opportunity: future,
      counterPower,
      roll,
    }),
  ).toThrow();
  expect(roll).toHaveBeenCalledTimes(2);
});

it("Instant Countering spends only the actual target's hero point, even on a loss", () => {
  const { encounter, session } = setup();
  const active = next(encounter),
    pending = proposal("hero-point"),
    counterPower = power("agua");
  expect(
    prepareInterruptResources(active, session, pending, counterPower),
  ).toBe(active);
  expect(session.participants.counter.heroPoints).toBe(1);
  const approved = approveCounteringInterrupt({
    encounter: active,
    session,
    pending,
    counterPower,
    incomingPower: power("fogo"),
    adjudicatorId: "gm",
  });
  const wrong = throwsIfRolled();
  expect(() =>
    resolveCounteringInterrupt({
      encounter: active,
      session,
      approved,
      opportunity: { ...future, subjectId: "other" },
      counterPower,
      roll: wrong,
    }),
  ).toThrow();
  expect(wrong).not.toHaveBeenCalled();
  const roll = vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(20);
  const result = resolveCounteringInterrupt({
    encounter: active,
    session,
    approved,
    opportunity: future,
    counterPower,
    roll,
  });
  expect(result.cancelIncoming).toBe(false);
  expect(result.session.participants.counter.heroPoints).toBe(0);
  expect(result.session.participants.other.heroPoints).toBe(1);
  expect(result.encounter).toBe(active);
});

it("native Reaction needs neither Ready nor a Hero Point but cannot replay the same trigger", () => {
  const { encounter, session } = setup(),
    active = next(encounter),
    pending = proposal("reaction");
  const unconfigured = power("agua", "reacao");
  const reaction = (
    kind: string,
    description = "Quando eu for alvo de um ataque",
  ): Power => ({
    ...unconfigured,
    effectOptions: { dano: { reactionTrigger: { kind, description } } },
  });
  const counterPower = reaction("attacked");
  expect(() =>
    prepareInterruptResources(active, session, pending, unconfigured),
  ).toThrow(/not configured/);
  expect(() =>
    prepareInterruptResources(active, session, pending, reaction("damaged")),
  ).toThrow(/does not match/);
  expect(() =>
    prepareInterruptResources(
      active,
      session,
      { ...pending, subjectId: "other" },
      counterPower,
    ),
  ).toThrow(/seja o alvo/);
  expect(
    prepareInterruptResources(active, session, pending, counterPower),
  ).toBe(active);
  const approved = approveCounteringInterrupt({
    encounter: active,
    session,
    pending,
    counterPower,
    incomingPower: power("fogo"),
    adjudicatorId: "gm",
  });
  const rejected = throwsIfRolled();
  expect(() =>
    resolveCounteringInterrupt({
      encounter: active,
      session,
      approved,
      opportunity: future,
      counterPower: { ...counterPower, rank: 6 },
      roll: rejected,
    }),
  ).toThrow(/mudou/);
  expect(rejected).not.toHaveBeenCalled();
  expect(() =>
    resolveCounteringInterrupt({
      encounter: active,
      session,
      approved,
      opportunity: future,
      counterPower: reaction("attacked", "Gatilho modificado na ficha"),
      roll: rejected,
    }),
  ).toThrow(/mudou/);
  expect(() =>
    resolveCounteringInterrupt({
      encounter: active,
      session,
      approved,
      opportunity: future,
      counterPower: reaction("touched"),
      roll: rejected,
    }),
  ).toThrow(/does not match/);
  expect(rejected).not.toHaveBeenCalled();
  const roll = vi.fn().mockReturnValueOnce(20).mockReturnValueOnce(1);
  const result = resolveCounteringInterrupt({
    encounter: active,
    session,
    approved,
    opportunity: future,
    counterPower,
    roll,
  });
  expect(result.cancelIncoming).toBe(true);
  expect(result.session).toBe(session);
  expect(() =>
    resolveCounteringInterrupt({
      encounter: result.encounter,
      session,
      approved,
      opportunity: future,
      counterPower,
      roll,
    }),
  ).toThrow();
  expect(roll).toHaveBeenCalledTimes(2);
});

it("persists one approved reaction and returns the same receipt instead of spending or rolling on repeat", () => {
  const { encounter, session } = setup();
  const active = next(encounter),
    command = proposal("hero-point"),
    counterPower = power("agua");
  const selection = {
    id: command.id,
    method: command.method,
    counter: command.counter,
    incoming: command.incoming,
    subjectId: command.subjectId,
  };
  const selected = proposeCounteringInterrupt(
    active,
    session,
    selection,
    "owner",
    counterPower,
  );
  const duplicate = proposeCounteringInterrupt(
    active,
    selected.session,
    selection,
    "owner",
  );
  expect(duplicate.session).toBe(selected.session);
  const approved = adjudicateCounteringInterrupt({
    encounter: active,
    session: selected.session,
    id: command.id,
    approve: true,
    masterId: "gm",
    powers: { counterPower, incomingPower: power("fogo") },
  });
  const roll = vi.fn().mockReturnValueOnce(20).mockReturnValueOnce(1);
  expect(
    applyApprovedCounteringInterrupt({
      encounter: active,
      session: approved.session,
      opportunity: {
        ...future,
        reference: { ...future.reference, powerId: "other" },
      },
      counterPower,
      roll,
    }),
  ).toBeUndefined();
  expect(roll).not.toHaveBeenCalled();
  const original = applyApprovedCounteringInterrupt({
    encounter: active,
    session: approved.session,
    opportunity: future,
    counterPower,
    roll,
  })!;
  expect(original.cancelIncoming).toBe(true);
  expect(original.encounter.actionsByParticipant.source.standard).toBe(0);
  expect(original.session.participants.counter.heroPoints).toBe(0);
  const replay = applyApprovedCounteringInterrupt({
    encounter: original.encounter,
    session: structuredClone(original.session),
    opportunity: future,
    counterPower,
    roll,
  })!;
  expect(replay.repeated).toBe(true);
  expect(replay.receipt).toEqual(original.receipt);
  expect(roll).toHaveBeenCalledTimes(2);
});
