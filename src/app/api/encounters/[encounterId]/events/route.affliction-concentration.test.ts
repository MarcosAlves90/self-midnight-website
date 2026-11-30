import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Power } from "@/modules/powers";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import {
  createPowerConcentrationAffliction,
  getPowerConcentrationAfflictionIdentity,
} from "@/modules/power-uses";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import {
  LocalEncounterRepository,
  resetLocalEncounterRepositoryForTests,
} from "@/services/repository/local-encounter-repo";

const mock = vi.hoisted(() => ({
  doc: {} as Record<string, unknown>,
  roll: vi.fn(() => 20),
  write: vi.fn(),
  archive: vi.fn(),
  readSheet: vi.fn(),
}));
vi.mock("node:crypto", async (original) => ({
  ...(await original<typeof import("node:crypto")>()),
  randomInt: mock.roll,
}));
vi.mock("@/lib/encounter-archive/storage", () => ({
  captureEncounterArchiveOutcome: mock.archive,
}));
function collection(path: string) {
  return {
    doc: (id: string) => ({
      path: `${path}/${id}`,
      collection: (nested: string) => collection(`${path}/${id}/${nested}`),
    }),
  };
}
vi.mock("@/lib/firebaseAdmin", () => ({
  verifyIdToken: async (token: string) => ({
    uid: token,
    admin: token === "gm",
  }),
  getAdminDb: () => ({
    collection,
    runTransaction: (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        get: async (ref: { path: string }) =>
          ref.path === "encounters/encounter"
            ? { id: "encounter", exists: true, data: () => mock.doc }
            : ref.path.startsWith("privateAccountErasureLocks/")
              ? { exists: false, data: () => undefined }
              : mock.readSheet(ref.path),
        update: mock.write,
      }),
  }),
}));

import { POST } from "./route";
import {
  mapStoredEncounter,
  serializeEncounter,
} from "../../encounter-document";

function fixture() {
  let state = createEncounterState("encounter");
  let session = createSessionState();
  for (const [id, userId, initiative] of [
    ["hero", "owner", 20],
    ["target", "other", 10],
  ] as const) {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: {
        id,
        label: id,
        userId,
        initiative,
        characterId: `${id}-sheet`,
      },
    }).state;
    session = applySessionEvent(session, {
      type: "register-participant",
      participantId: id,
      kind: "character",
    }).state;
  }
  state = applyEncounterEvent(state, { type: "start-encounter" }).state;
  const modifierId = "concentracao-aflicao";
  const power: Power = {
    id: "mind",
    name: "Mind field",
    rank: 5,
    descriptors: ["mental"],
    modifiers: [
      {
        id: "con",
        modifierId,
        modifier: {
          id: modifierId,
          name: "Concentration",
          type: "extra",
          costPerRank: 1,
          description: "",
        },
      },
    ],
    effects: [
      {
        id: "aflicao",
        name: "Affliction",
        baseCost: 1,
        description: "",
        category: "ataque",
        action: "padrao",
        range: "distancia",
        duration: "instantaneo",
      },
    ],
    effectOptions: {
      aflicao: {
        aflicaoResistencia: "vontade",
        aflicaoGrau1: "tonto",
        aflicaoGrau2: "atordoado",
        aflicaoGrau3: "incapacitado",
      },
    },
  };
  const token = createPowerConcentrationAffliction(
    state,
    {
      actorId: "hero",
      targetId: "target",
      power,
      effectId: "aflicao",
      effectRank: 5,
      conditionInstanceIdPrefix: "initial",
      resistanceModifiers: [],
    },
    "1:hero",
  );
  state = applyEncounterEvent(state, {
    type: "enqueue-concentration-afflictions",
    concentrations: [token],
  }).state;
  for (let i = 0; i < 2; i++)
    state = applyEncounterEvent(state, { type: "advance-turn" }).state;
  session = applySessionEvent(session, {
    type: "apply-condition",
    condition: {
      id: "initial:degree-1",
      participantId: "target",
      conditionId: "tonto",
      label: "Tonto",
      components: ["condition"],
      source: "power:mind:effect:aflicao",
      stage: 1,
    },
  }).state;
  return {
    document: {
      id: "encounter",
      adminId: "gm",
      title: "Concentration",
      status: "active",
      participantUserIds: ["owner", "other"],
      state,
      session,
      version: 1,
      createdAt: new Date(0).toISOString(),
      updatedAt: new Date(0).toISOString(),
    },
    maintain: {
      type: "manage-affliction-concentration",
      participantId: "hero",
      concentrationId: getPowerConcentrationAfflictionIdentity(token),
      turnKey: "2:hero",
      mode: "maintain",
    } as const,
  };
}

function send(userId: string, event: unknown) {
  return POST(
    new Request("https://midnight.invalid/api/encounters/encounter/events", {
      method: "POST",
      headers: { Authorization: `Bearer ${userId}` },
      body: JSON.stringify({ event }),
    }),
    { params: Promise.resolve({ encounterId: "encounter" }) },
  );
}

const targetSheet = {
  id: "target-sheet",
  userId: "other",
  attributes: [],
  powers: [{ id: "unrelated-private-power", name: "Private power" }],
  advantages: [{ id: "unrelated-private-advantage" }],
};

beforeEach(() => {
  mock.readSheet.mockReset().mockImplementation((path: string) => {
    if (path !== "users/other/characters/target-sheet") {
      throw new Error("Unexpected character path");
    }
    return { id: targetSheet.id, exists: true, data: () => targetSheet };
  });
  mock.roll.mockClear();
  mock.archive.mockClear();
  mock.write.mockReset().mockImplementation((_ref, patch) => {
    mock.doc = JSON.parse(JSON.stringify({ ...mock.doc, ...patch }));
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Direct Concentration Affliction persistence", () => {
  it("authenticates the caller, spends one standard action with only one new resistance, and never rerolls or writes on replay", async () => {
    const { document, maintain } = fixture();
    mock.doc = document;
    expect((await send("other", maintain)).status).toBe(403);
    mock.doc = {
      ...document,
      state: {
        ...document.state,
        participants: {
          ...document.state.participants,
          hero: { ...document.state.participants.hero, userId: "new-owner" },
        },
      },
    };
    expect((await send("owner", maintain)).status).toBe(403);
    expect(mock.roll).not.toHaveBeenCalled();
    expect(mock.write).not.toHaveBeenCalled();
    expect(mock.readSheet).not.toHaveBeenCalled();
    mock.doc = document;
    expect((await send("owner", { ...maintain, d20: 20 })).status).toBe(400);
    const response = await send("owner", maintain);
    expect(response.status).toBe(200);
    const { encounter } = await response.json();
    expect(encounter.state.actionsByParticipant.hero.standard).toBe(0);
    expect(
      encounter.state.concentrationAfflictions[0].nextMaintenanceTurnKey,
    ).toBe("3:hero");
    expect(encounter.session.participants.target.conditions).toEqual(
      document.session.participants.target.conditions,
    );
    expect(mock.roll).toHaveBeenCalledTimes(1);
    expect(mock.write).toHaveBeenCalledTimes(1);
    expect(mock.archive).toHaveBeenCalledTimes(1);
    expect(mock.readSheet).toHaveBeenCalledTimes(1);
    expect(mock.readSheet).toHaveBeenCalledWith(
      "users/other/characters/target-sheet",
    );
    for (const output of [encounter, mock.doc, mock.archive.mock.calls]) {
      const serialized = JSON.stringify(output);
      expect(serialized).not.toContain("unrelated-private-power");
      expect(serialized).not.toContain("unrelated-private-advantage");
      expect(serialized).not.toContain("targetCharacter");
    }
    expect((await send("owner", maintain)).status).toBe(200);
    expect(mock.roll).toHaveBeenCalledTimes(1);
    expect(mock.write).toHaveBeenCalledTimes(1);
    const end = { ...maintain, mode: "end" };
    expect((await send("owner", end)).status).toBe(200);
    expect((await send("owner", end)).status).toBe(200);
    expect(mock.write).toHaveBeenCalledTimes(2);
    expect(mock.roll).toHaveBeenCalledTimes(1);
  });

  it("limits even legacy tokens to the public encounter fields", () => {
    const { document } = fixture();
    const legacy = {
      ...document,
      state: {
        ...document.state,
        concentrationAfflictions: document.state.concentrationAfflictions?.map(
          (token) => ({ ...token, targetCharacter: targetSheet }),
        ),
      },
    };
    const mapped = mapStoredEncounter(document.id, legacy);
    const response = serializeEncounter(mapped);
    expect(response.state.concentrationAfflictions).toEqual(
      document.state.concentrationAfflictions,
    );
    expect(JSON.stringify(response)).not.toContain("unrelated-private-power");
    expect(JSON.stringify(response)).not.toContain("targetCharacter");
  });

  it("does not roll or mutate if the bound target sheet is unavailable", async () => {
    const { document, maintain } = fixture();
    mock.doc = document;
    mock.readSheet.mockReturnValue({ exists: false });

    expect((await send("owner", maintain)).status).toBe(409);
    expect(mock.roll).not.toHaveBeenCalled();
    expect(mock.write).not.toHaveBeenCalled();
    expect(mock.archive).not.toHaveBeenCalled();
    expect(mock.doc).toBe(document);
  });

  it("expires omitted maintenance, preserving prior conditions, and ends without rolling if the actor cannot act", async () => {
    const { document, maintain } = fixture();
    mock.doc = document;
    const advanced = await send("gm", { type: "advance-turn" });
    expect(advanced.status).toBe(200);
    let reopened = (await advanced.json()).encounter;
    expect(reopened.state.concentrationAfflictions ?? []).toEqual([]);
    expect(reopened.session.participants.target.conditions).toEqual(
      document.session.participants.target.conditions,
    );

    const session = applySessionEvent(document.session, {
      type: "apply-condition",
      condition: {
        id: "no-action",
        participantId: "hero",
        conditionId: "atordoado",
        label: "Atordoado",
        components: ["condition"],
      },
    }).state;
    mock.doc = { ...document, session };
    const interrupted = await send("owner", maintain);
    expect(interrupted.status).toBe(200);
    reopened = (await interrupted.json()).encounter;
    expect(reopened.state.concentrationAfflictions ?? []).toEqual([]);
    expect(reopened.session.participants.target.conditions).toEqual(
      document.session.participants.target.conditions,
    );
    expect(mock.roll).not.toHaveBeenCalled();
  });

  it("releases a concentration when Delay skips its entire due round", async () => {
    const { document } = fixture();
    mock.doc = document;
    const delayed = await send("gm", {
      type: "delay-turn",
      participantId: "hero",
    });
    expect(delayed.status).toBe(200);
    let current = (await delayed.json()).encounter;
    expect(current.state.activeParticipantId).toBe("target");
    expect(current.state.concentrationAfflictions).toHaveLength(1);
    for (let i = 0; i < 3 && current.state.round === 2; i++) {
      const response = await send("gm", { type: "advance-turn" });
      expect(response.status).toBe(200);
      current = (await response.json()).encounter;
    }
    expect(current.state.round).toBeGreaterThan(2);
    expect(current.state.concentrationAfflictions ?? []).toEqual([]);
    expect(current.session.participants.target.conditions).toEqual(
      document.session.participants.target.conditions,
    );
    expect(mock.roll).not.toHaveBeenCalled();
  });

  it("reopens an actual local repository and persists one maintenance and one release", async () => {
    const { document, maintain } = fixture();
    const key = "midnight-local-encounters";
    const storage = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (name: string) => storage.get(name) ?? null,
      setItem: (name: string, value: string) => storage.set(name, value),
      removeItem: (name: string) => storage.delete(name),
    });
    vi.stubGlobal("window", { addEventListener: () => undefined });
    resetLocalEncounterRepositoryForTests();
    storage.set(key, JSON.stringify([document]));
    storage.set(
      "midnight-local-characters:other",
      JSON.stringify([targetSheet]),
    );
    try {
      const rng = vi.spyOn(Math, "random").mockReturnValue(0.95);
      const local = new LocalEncounterRepository("owner", false);
      const first = await local.applyEvent("encounter", maintain);
      expect(first.state.actionsByParticipant.hero.standard).toBe(0);
      const stored = storage.get(key)!;
      expect(stored).not.toContain("unrelated-private-power");
      expect(stored).not.toContain("targetCharacter");
      resetLocalEncounterRepositoryForTests();
      storage.set(key, stored);
      const resumed = new LocalEncounterRepository("owner", false);
      const replay = await resumed.applyEvent("encounter", maintain);
      expect(replay.version).toBe(first.version);
      expect(rng).toHaveBeenCalledTimes(1);
      const end = { ...maintain, mode: "end" } as const;
      const ended = await resumed.applyEvent("encounter", end);
      expect((await resumed.applyEvent("encounter", end)).version).toBe(
        ended.version,
      );
      expect(ended.session?.participants.target.conditions).toEqual(
        document.session.participants.target.conditions,
      );
    } finally {
      resetLocalEncounterRepositoryForTests();
    }
  });
});

it("persists a versioned free movement action for the sheet owner, but rejects another participant and replay", async () => {
  const { document } = fixture();
  const effect = { powerId: "flight", effectId: "voo", mode: "flight", label: "Voo",
    duration: "sustentado", rank: 2, status: "inactive" } as const;
  mock.doc = { ...document, session: { ...document.session, participants: {
    ...document.session.participants, hero: { ...document.session.participants.hero, movementEffects: [effect] },
  } } };
  const activate = { type: "manage-movement-effect", participantId: "hero", powerId: "flight",
    operation: "activate", expectedVersion: 1 };
  expect((await send("other", activate)).status).toBe(403);
  expect((await send("owner", { ...activate, rank: 20 })).status).toBe(400);
  expect(mock.write).not.toHaveBeenCalled();
  const result = await send("owner", activate);
  expect(result.status, await result.clone().text()).toBe(200);
  expect((await result.json()).encounter).toMatchObject({
    version: 2,
    session: { participants: { hero: { movementEffects: [{ status: "active", rank: 2, maintainedRound: 2 }] } } },
    state: { actionsByParticipant: { hero: { free: 1, standard: 1, move: 1 } } },
  });
  expect(mapStoredEncounter("encounter", mock.doc).session?.participants.hero.movementEffects?.[0].status).toBe("active");
  expect((await send("owner", activate)).status).toBe(409);
  expect(mock.write).toHaveBeenCalledTimes(1);
  expect(mock.roll).not.toHaveBeenCalled();
});

it("requires adjudication rather than rolling Fortitude after a bound sheet becomes a Construct", async () => {
  const { document, maintain } = fixture();
  const original = document.state.concentrationAfflictions![0];
  const changedSave = { ...original, power: { ...original.power, effectOptions: {
    ...original.power.effectOptions, aflicao: { ...original.power.effectOptions?.aflicao, aflicaoResistencia: "fortitude" },
  } } };
  mock.doc = { ...document, state: { ...document.state, concentrationAfflictions: [changedSave] } };
  mock.readSheet.mockReturnValue({ exists: true, id: targetSheet.id, data: () => ({
    ...targetSheet, constructProfile: { kind: "construct", absentAbilities: "intellect-presence",
      noStamina: true, fortitudeImmunity: true },
  }) });
  const response = await send("owner", maintain);
  expect(response.status, await response.clone().text()).toBe(409);
  expect(await response.text()).toMatch(/adjudicação/);
  expect(mock.roll).not.toHaveBeenCalled();
  expect(mock.write).not.toHaveBeenCalled();
  expect(mock.archive).not.toHaveBeenCalled();
});
