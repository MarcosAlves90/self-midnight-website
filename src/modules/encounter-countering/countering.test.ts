import { describe, expect, it, vi } from "vitest";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import {
  createAfflictionRecoverySchedule,
  createSecondaryEffectSchedule,
} from "@/modules/power-uses";
import type { Effect, Power } from "@/modules/powers";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import { decideCountering, prepareCountering } from "./countering";
import type { CounteringInput } from "./countering-types";

const conditionId =
  "encounter:arena:version:10:affliction:enemy:friend:degree-1";
const input: CounteringInput = {
  id: "attempt-1",
  counter: { participantId: "hero", powerId: "water", effectId: "dano" },
  source: { participantId: "enemy", powerId: "fire", effectId: "aflicao" },
  subjectId: "friend",
};
function power(
  id: string,
  effectId: string,
  patch: Partial<Effect> = {},
): Power {
  return {
    id,
    name: id,
    rank: 5,
    descriptors: [id],
    modifiers: [],
    effects: [
      {
        id: effectId,
        name: effectId,
        action: "padrao",
        range: "distancia",
        baseCost: 1,
        category: "ataque",
        description: "",
        duration: "instantaneo",
        ...patch,
      },
    ],
  };
}
function fixture() {
  let state = createEncounterState("arena");
  let session = createSessionState();
  for (const [i, id] of ["hero", "enemy", "friend"].entries()) {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: { id, label: id, initiative: 20 - i },
    }).state;
    session = applySessionEvent(session, {
      type: "register-participant",
      participantId: id,
      kind: "character",
    }).state;
  }
  state = applyEncounterEvent(state, { type: "start-encounter" }).state;
  for (const condition of [
    { id: conditionId, source: "power:fire:effect:aflicao" },
    { id: "some-unrelated-condition", source: "another cause" },
  ]) {
    session = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        ...condition,
        participantId: "friend",
        conditionId: "tonto",
        label: "Tonto",
        components: ["condition"],
      },
    }).state;
  }
  const source = power("fire", "aflicao");
  const schedule = createAfflictionRecoverySchedule({
    power: source,
    actorId: "enemy",
    targetId: "friend",
    effectId: "aflicao",
    modifiers: [],
    difficulty: { label: "CD", value: 15, kind: "cd" },
  });
  state = applyEncounterEvent(state, {
    type: "enqueue-affliction-recovery-schedules",
    schedules: [schedule],
  }).state;
  return { state, session, counter: power("water", "dano"), source };
}

describe("ongoing Affliction countering", () => {
  it("spends the normal action, rolls both ranks, and removes only the matched condition", () => {
    const { state, session, counter, source } = fixture();
    const pending = prepareCountering(
      state,
      session,
      input,
      "hero-owner",
      counter,
      source,
    );
    expect(pending.record.status).toBe("pending");
    expect(session.participants.friend.conditions).toHaveLength(2);
    const restored = JSON.parse(
      JSON.stringify(pending.session),
    ) as typeof session;
    const rolls = vi.fn().mockReturnValueOnce(17).mockReturnValueOnce(8);
    const result = decideCountering(
      state,
      restored,
      input.id,
      true,
      { counter, source },
      rolls,
    );
    expect(result.record.result).toMatchObject({
      outcome: "countered",
      firstTotal: 22,
      secondTotal: 13,
    });
    expect(result.state.actionsByParticipant.hero.standard).toBe(0);
    expect(result.state.afflictionRecoverySchedule?.pending).toHaveLength(0);
    expect(
      result.session.participants.friend.conditions.map(({ id }) => id),
    ).toEqual(["some-unrelated-condition"]);
    const replay = decideCountering(
      result.state,
      result.session,
      input.id,
      true,
      null,
      rolls,
    );
    expect(replay.record).toEqual(result.record);
    expect(replay.session).toBe(result.session);
    expect(rolls).toHaveBeenCalledTimes(2);
    expect(
      prepareCountering(result.state, result.session, input, "hero-owner")
        .record,
    ).toEqual(result.record);
  });

  it("retains the condition on failure, consumes the action and cannot retry with the same id", () => {
    const { state, session, counter, source } = fixture();
    const pending = prepareCountering(
      state,
      session,
      input,
      "hero-owner",
      counter,
      source,
    );
    const rolls = vi.fn().mockReturnValueOnce(4).mockReturnValueOnce(19);
    const result = decideCountering(
      state,
      pending.session,
      input.id,
      true,
      { counter, source },
      rolls,
    );
    expect(result.record.result?.outcome).toBe("failed");
    expect(result.session.participants.friend.conditions).toHaveLength(2);
    expect(result.state.actionsByParticipant.hero.standard).toBe(0);
    decideCountering(result.state, result.session, input.id, true, null, rolls);
    expect(rolls).toHaveBeenCalledTimes(2);
    const another = prepareCountering(
      result.state,
      result.session,
      { ...input, id: "new" },
      "hero-owner",
      counter,
      source,
    );
    expect(() =>
      decideCountering(
        result.state,
        another.session,
        "new",
        true,
        { counter, source },
        rolls,
      ),
    ).toThrow();
    expect(rolls).toHaveBeenCalledTimes(2);
  });

  it("rejects incompatible, wrong-source, personal and stale powers without rolling", () => {
    const { state, session, counter, source } = fixture();
    expect(() =>
      prepareCountering(
        state,
        session,
        input,
        "hero-owner",
        power("water", "dano", { action: "reacao" }),
        source,
      ),
    ).toThrow(/Aflição/);
    expect(() =>
      prepareCountering(
        state,
        session,
        input,
        "hero-owner",
        power("water", "dano", { range: "pessoal" }),
        source,
      ),
    ).toThrow(/próprio usuário/);
    expect(() =>
      prepareCountering(
        state,
        session,
        { ...input, source: { ...input.source, participantId: "friend" } },
        "hero-owner",
        counter,
        source,
      ),
    ).toThrow(/Aflição ativa/);
    const pending = prepareCountering(
      state,
      session,
      input,
      "hero-owner",
      counter,
      source,
    );
    const rolls = vi.fn();
    expect(() =>
      decideCountering(
        state,
        pending.session,
        input.id,
        true,
        { counter: { ...counter, rank: 9 }, source },
        rolls,
      ),
    ).toThrow(/mudou/);
    expect(() =>
      decideCountering(
        { ...state, round: state.round + 1 },
        pending.session,
        input.id,
        true,
        { counter, source },
        rolls,
      ),
    ).toThrow(/turno/);
    expect(
      decideCountering(state, pending.session, input.id, false, null, rolls)
        .record.status,
    ).toBe("rejected");
    expect(rolls).not.toHaveBeenCalled();
  });
});

it("adjudicates the exact pending manifestation without touching a prior condition", () => {
  const original = fixture();
  const ember = power("faisca", "dano");
  const pendingPulse = createSecondaryEffectSchedule("damage", {
    use: {
      power: ember,
      actorId: "enemy",
      targetId: "friend",
      rule: { effectId: "dano", actionType: "standard" },
      modifiers: [],
      targetDefense: { label: "Esquiva", value: 10, kind: "defesa" },
    },
    initialTurnKey: "1:enemy",
    damageRank: 7,
    resistanceModifiers: [],
  });
  const state = applyEncounterEvent(original.state, {
    type: "enqueue-secondary-effect-schedules",
    schedules: [pendingPulse],
  }).state;
  const command: CounteringInput = {
    ...input,
    source: { participantId: "enemy", powerId: ember.id, effectId: "dano" },
    manifestation: {
      kind: "secondary",
      occurrenceId: pendingPulse.occurrenceId!,
    },
  };
  const proposal = prepareCountering(
    state,
    original.session,
    command,
    "hero-owner",
    original.counter,
    ember,
  );
  expect(proposal.record.sourceEffect.rank).toBe(7);
  expect(proposal.record.manifestationBinding).toBeDefined();
  expect(proposal.record.conditionIds).toEqual([]);
  const roll = vi.fn().mockReturnValueOnce(20).mockReturnValueOnce(2);
  const result = decideCountering(
    state,
    proposal.session,
    command.id,
    true,
    { counter: original.counter, source: ember },
    roll,
  );
  expect(result.state.secondaryEffectSchedule?.pending).toEqual([]);
  expect(result.session.participants.friend.conditions).toEqual(
    original.session.participants.friend.conditions,
  );
  expect(result.state.actionsByParticipant.hero.standard).toBe(0);
  expect(result.record.result?.outcome).toBe("countered");
  expect(
    decideCountering(result.state, result.session, command.id, true, null, roll)
      .record,
  ).toEqual(result.record);
  expect(roll).toHaveBeenCalledTimes(2);

  const replaced = applyEncounterEvent(state, {
    type: "enqueue-secondary-effect-schedules",
    schedules: [
      createSecondaryEffectSchedule("damage", {
        ...pendingPulse.request,
        initialTurnKey: "2:enemy",
      }),
    ],
  }).state;
  const unused = vi.fn(() => 10);
  expect(() =>
    decideCountering(
      replaced,
      proposal.session,
      command.id,
      true,
      {
        counter: original.counter,
        source: ember,
      },
      unused,
    ),
  ).toThrow(/manifestação/i);
  expect(unused).not.toHaveBeenCalled();
  expect(replaced.actionsByParticipant.hero.standard).toBe(1);
});
