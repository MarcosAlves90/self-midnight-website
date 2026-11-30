import { protectionAgencyCases, protectionAgencyFixture } from "@/test/fixtures/protection-agency";
import { adjudicateDeviceLifecycle } from "@/modules/asset-uses/domain/device-lifecycle";
import { describe, expect, it } from "vitest";
import { parseEncounterEvent } from "@/app/api/encounters/encounter-api";
import { projectCharacterToughness } from "@/modules/character-defense";
import {
  applyEncounterEvent,
  createEncounterState,
  assertEncounterEventAuthorized,
} from "@/modules/encounter-state";
import {
  createCharacterEncounterSessionRegistration,
  createEncounterSession,
} from "@/modules/encounter-session-state";
import { advanceEncounterTurn } from "@/modules/encounter-session-state/domain/advance-encounter-turn";
import type { Effect, Power } from "@/modules/powers";
import { applySessionEvent, type SessionState } from "@/modules/session-state";
import {
  executeProtectionCommand,
  getActiveMaintainedProtectionRanks,
  interruptUnavailableProtection,
  type ManageProtectionCommand,
} from "./maintained-protection";

const effect: Effect = {
  id: "protecao",
  name: "Proteção",
  description: "Teste",
  baseCost: 1,
  category: "defesa",
  action: "nenhuma",
  range: "pessoal",
  duration: "permanente",
};
const permanent: Power = {
  id: "permanent",
  name: "Pele",
  effects: [effect],
  rank: 2,
  descriptors: [],
  modifiers: [],
};
const sustained: Power = {
  ...permanent,
  id: "sustained",
  name: "Campo",
  effectOptions: { protecao: { duration: "sustentado", rank: 3 } },
};
const continuous: Power = {
  ...permanent,
  id: "continuous",
  name: "Escudo",
  effectOptions: { protecao: { duration: "continuo", rank: 4 } },
};

function fixture() {
  let state = createEncounterState("duration-1");
  state = applyEncounterEvent(state, {
    type: "add-participant",
    participant: {
      id: "hero",
      userId: "player",
      characterId: "sheet",
      label: "Herói",
      initiative: 20,
    },
  }).state;
  state = applyEncounterEvent(state, {
    type: "add-participant",
    participant: { id: "other", label: "Alvo", initiative: 10 },
  }).state;
  state = applyEncounterEvent(state, { type: "start-encounter" }).state;
  const session = createEncounterSession([
    {
      participantId: "hero",
      registration: createCharacterEncounterSessionRegistration("hero", {
        attributes: [
          "FOR",
          "VIG",
          "AGI",
          "DES",
          "LUT",
          "INT",
          "PRO",
          "PRE",
        ].map((id) => ({
          id,
          name: id,
          abbreviation: id,
          color: "",
          value: 0,
          type: "attribute",
        })),
        powers: [permanent, sustained, continuous],
      }),
    },
    { participantId: "other" },
  ]);
  return { state, session };
}
it("interrupts a lost Device's active Protection; recovery does not automatically reactivate it", () => {
  const { session, state } = fixture();
  const command = {
    type: "manage-protection" as const, participantId: "hero", powerId: continuous.id,
    operation: "activate" as const, round: state.round, requestId: "activate-device",
  };
  const started = executeProtectionCommand(session, state, command);
  const asset = {
    kind: "device" as const, id: "shield-device", name: "Escudo", pointCost: 5, linkedPowerIds: [continuous.id, permanent.id],
  };
  const commandIds = { participantId: "hero", assetId: asset.id };
  const powerIds = new Set([continuous.id, permanent.id]);
  const lost = adjudicateDeviceLifecycle(started, [asset], powerIds, { ...commandIds, operation: "off-action-loss" });
  expect(getActiveMaintainedProtectionRanks(lost, "hero")).toEqual({ rank: 0, impervious: 0 });
  const stopped = interruptUnavailableProtection(lost);
  expect(stopped.participants.hero.protectionEffects?.find((effect) => effect.powerId === continuous.id)?.status).toBe("interrupted");
  expect(() => executeProtectionCommand(stopped, state, { ...command, requestId: "still-lost" })).toThrow(/Device indisponível/);
  const recovered = adjudicateDeviceLifecycle(stopped, [asset], powerIds, { ...commandIds, operation: "recover" });
  expect(getActiveMaintainedProtectionRanks(recovered, "hero").rank).toBe(0);
  expect(getActiveMaintainedProtectionRanks(executeProtectionCommand(recovered, state, { ...command, requestId: "reactivate-device" }), "hero").rank).toBe(4);
});

function command(
  operation: ManageProtectionCommand["operation"],
  powerId: string,
  round: number,
  requestId: string,
): ManageProtectionCommand {
  return {
    type: "manage-protection",
    participantId: "hero",
    operation,
    powerId,
    round,
    requestId,
  };
}

describe("Protection effect duration (Deluxe Handbook pp. 145, 147, 174)", () => {
  it("projects only permanent or currently maintained Protection and lapses on the owner's unmaintained turn", () => {
    const { state, session } = fixture();
    const powers = [permanent, sustained, continuous];
    const project = (current: SessionState) =>
      projectCharacterToughness({
        attributes: [
          "FOR",
          "VIG",
          "AGI",
          "DES",
          "LUT",
          "INT",
          "PRO",
          "PRE",
        ].map((id) => ({
          id,
          name: id,
          abbreviation: id,
          color: "",
          value: 0,
          type: "attribute",
        })),
        defenses: {
          aparar: 0,
          esquiva: 0,
          fortitude: 0,
          resistencia: 0,
          vontade: 0,
        },
        powers,
        session: current,
        participantId: "hero",
      }).protection;
    expect(project(session)).toBe(2);
    const activated = executeProtectionCommand(
      session,
      state,
      command("activate", "sustained", 1, "on"),
    );
    expect(project(activated)).toBe(5);
    const otherTurn = advanceEncounterTurn(state, activated);
    const secondRound = advanceEncounterTurn(
      otherTurn.encounter,
      otherTurn.session,
    );
    expect(project(secondRound.session)).toBe(5);
    const maintained = executeProtectionCommand(
      secondRound.session,
      secondRound.encounter,
      command("maintain", "sustained", 2, "keep"),
    );
    const maintainedTurn = advanceEncounterTurn(
      secondRound.encounter,
      maintained,
    );
    expect(project(maintainedTurn.session)).toBe(5);
    const lapse = advanceEncounterTurn(
      secondRound.encounter,
      secondRound.session,
    );
    expect(project(lapse.session)).toBe(2);
    expect(lapse.session.participants.hero.protectionEffects?.[0].status).toBe(
      "lapsed",
    );
  });

  it("interrupts sustained Protection when stunned, but not continuous Protection", () => {
    const { state, session } = fixture();
    let active = executeProtectionCommand(
      session,
      state,
      command("activate", "sustained", 1, "s"),
    );
    active = executeProtectionCommand(
      active,
      state,
      command("activate", "continuous", 1, "c"),
    );
    const stunned = applySessionEvent(active, {
      type: "apply-condition",
      condition: {
        id: "stun",
        participantId: "hero",
        conditionId: "atordoado",
        label: "Atordoado",
        components: ["atordoado"],
      },
    }).state;
    expect(
      stunned.participants.hero.protectionEffects?.map((entry) => entry.status),
    ).toEqual(["interrupted", "active"]);
    expect(getActiveMaintainedProtectionRanks(stunned, "hero").rank).toBe(4);
    expect(() =>
      executeProtectionCommand(
        stunned,
        state,
        command("activate", "sustained", 1, "again"),
      ),
    ).toThrow(/ações livres/);
    const recovered = applySessionEvent(stunned, {
      type: "remove-condition",
      participantId: "hero",
      conditionInstanceId: "stun",
    }).state;
    const ended = executeProtectionCommand(
      recovered,
      state,
      command("end", "continuous", 1, "stop"),
    );
    expect(getActiveMaintainedProtectionRanks(ended, "hero").rank).toBe(0);
    expect(
      ended.participants.hero.protectionEffects?.map((item) =>
        item.history?.map((event) => event.type),
      ),
    ).toEqual([
      ["activated", "interrupted"],
      ["activated", "ended"],
    ]);
  });

  it.each([
    "surpreso",
    "surprised",
    "adormecido",
    "asleep",
    "debilitated-strength",
    "debilitated-agility",
    "paralyzed",
    "morto",
    "inconsciente",
  ])(
    "blocks free Protection actions and reconciles persisted sustained Protection for %s",
    (conditionId) => {
      const { state, session } = fixture();
      const sustainedOn = executeProtectionCommand(
        session,
        state,
        command("activate", "sustained", state.round, "s"),
      );
      const both = executeProtectionCommand(
        sustainedOn,
        state,
        command("activate", "continuous", state.round, "c"),
      );
      const condition = {
        id: "condition-1",
        participantId: "hero",
        conditionId,
        label: conditionId,
        components: ["condition"],
      };
      const applied = applySessionEvent(both, {
        type: "apply-condition",
        condition,
      }).state;
      expect(
        applied.participants.hero.protectionEffects?.map(
          (effect) => effect.status,
        ),
      ).toEqual(["interrupted", "active"]);
      expect(() =>
        executeProtectionCommand(
          applied,
          state,
          command("activate", "sustained", state.round, "on-again"),
        ),
      ).toThrow(/ações livres/);

      // Simulate a document persisted by an older resolver without reconciliation.
      const restored = JSON.parse(
        JSON.stringify({
          ...both,
          participants: {
            ...both.participants,
            hero: { ...both.participants.hero, conditions: [condition] },
          },
        }),
      ) as SessionState;
      expect(() =>
        executeProtectionCommand(
          restored,
          state,
          command("maintain", "sustained", state.round, "keep"),
        ),
      ).toThrow(/ações livres/);
      expect(
        projectCharacterToughness({
          attributes: [],
          defenses: {
            aparar: 0,
            esquiva: 0,
            fortitude: 0,
            resistencia: 0,
            vontade: 0,
          },
          powers: [permanent, sustained, continuous],
          session: restored,
          participantId: "hero",
        }).protection,
      ).toBe(6);
      const advanced = advanceEncounterTurn(state, restored);
      expect(
        advanced.session.participants.hero.protectionEffects?.map(
          (effect) => effect.status,
        ),
      ).toEqual(["interrupted", "active"]);
      expect(
        getActiveMaintainedProtectionRanks(advanced.session, "hero").rank,
      ).toBe(4);
    },
  );

  it.each(["tonto", "debilitated-fighting", "immobile"])(
    "allows a free action under %s without inventing a movement requirement",
    (conditionId) => {
      const { state, session } = fixture();
      const restricted = applySessionEvent(session, {
        type: "apply-condition",
        condition: {
          id: "condition-1",
          participantId: "hero",
          conditionId,
          label: conditionId,
          components: ["condition"],
        },
      }).state;
      const active = executeProtectionCommand(
        restricted,
        state,
        command("activate", "sustained", state.round, "activate"),
      );
      expect(getActiveMaintainedProtectionRanks(active, "hero").rank).toBe(3);
    },
  );

  it("preserves authoritative Construct history across another participant's Protection transition", () => {
    const { state, session } = fixture();
    const registered = applySessionEvent(session, {
      type: "register-participant",
      participantId: "construct",
      kind: "character",
      noStamina: true,
      absentAbilities: ["VIG", "INT", "PRE"],
    }).state;
    const damaged = applySessionEvent(registered, {
      type: "record-damage",
      participantId: "construct",
      amount: 1,
    }).state;
    expect(damaged.constructDamageHistory).toMatchObject([
      { participantId: "construct", kind: "damage", historicalDamage: 1 },
    ]);
    const active = executeProtectionCommand(
      damaged,
      state,
      command("activate", "sustained", state.round, "start"),
    );
    const stunned = applySessionEvent(active, {
      type: "apply-condition",
      condition: {
        id: "surprise",
        participantId: "hero",
        conditionId: "surpreso",
        label: "Surpreso",
        components: ["condition"],
      },
    }).state;
    expect(stunned.participants.hero.protectionEffects?.[0].status).toBe(
      "interrupted",
    );
    expect(stunned.constructDamageHistory).toEqual(
      damaged.constructDamageHistory,
    );
  });

  it("preserves the result on reload and cannot replay an old activation after explicit ending", () => {
    const { state, session } = fixture();
    const start = command("activate", "continuous", 1, "stable");
    const activated = executeProtectionCommand(session, state, start);
    const ended = executeProtectionCommand(
      activated,
      state,
      command("end", "continuous", 1, "end"),
    );
    const reloaded = JSON.parse(JSON.stringify(ended)) as SessionState;
    expect(executeProtectionCommand(reloaded, state, start)).toBe(reloaded);
    expect(() =>
      executeProtectionCommand(reloaded, state, { ...start, operation: "end" }),
    ).toThrow(/já utilizado/);
    expect(() =>
      executeProtectionCommand(reloaded, { ...state, round: 2 }, start),
    ).toThrow(/turno ativo/);
  });

  it("rejects rank injection, foreign actors, and attempts to manage permanent or instant effects", () => {
    const { state, session } = fixture();
    const next = command("activate", "continuous", 1, "remote");
    expect(parseEncounterEvent({ event: next })).toEqual(next);
    expect(() => parseEncounterEvent({ event: { ...next, rank: 88 } })).toThrow(
      /campos inválidos/,
    );
    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "foreign-admin",
        isAdministrator: true,
        adminId: "master",
        participantUserIds: ["player"],
        state,
        event: next,
      }),
    ).toThrow(/titular/);
    expect(() =>
      executeProtectionCommand(session, state, {
        ...next,
        powerId: "permanent",
      }),
    ).toThrow(/não encontrada/);
    expect(() =>
      executeProtectionCommand(session, state, { ...next, powerId: "damage" }),
    ).toThrow(/não encontrada/);
  });
});

it.each(protectionAgencyCases)("blocks voluntary $operation under $conditionId without a transition or receipt", ({ conditionId, operation }) => {
  const { document: { state, session }, event } = protectionAgencyFixture(conditionId, operation);
  const before = structuredClone(session);
  expect(() => executeProtectionCommand(session!, state, event)).toThrow(/Ação imposta/);
  expect(session).toEqual(before);

  // Being physically able to sustain an already active effect is separate.
  expect(getActiveMaintainedProtectionRanks(session, "actor").rank)
    .toBe(operation === "activate" ? 0 : 4);
  const clear = applySessionEvent(session!, {
    type: "remove-condition", participantId: "actor", conditionInstanceId: "imposed",
  }).state;
  const accepted = executeProtectionCommand(clear, state, event);
  expect(accepted.participants.actor?.protectionReceipts?.commands).toEqual([
    { powerId: event.powerId, requestId: event.requestId, operation },
  ]);
  const imposedAgain = { ...accepted, participants: { ...accepted.participants, actor: {
    ...accepted.participants.actor!, conditions: session!.participants.actor!.conditions,
  } } };
  expect(executeProtectionCommand(imposedAgain, state, event)).toBe(imposedAgain);
});
