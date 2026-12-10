import { sceneAssetWriteFixture, sceneAssetWriteLocks, sceneAssetWrites } from "@/test/fixtures/tabletop-scene-asset-write-locks";
import { LocalEncounterFixtureRepository as LocalEncounterRepository } from "@/test/fixtures/local-encounter-fixture-repository";
import { getDirectAttackVisibilityModifiers } from "@/modules/encounter-session-state/application/direct-attack-visibility";
import { createEntrancedVehicleFixture } from "@/test/fixtures/entranced-encounter";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { INITIAL_ATTRIBUTES } from "@/lib/character/attributes";
import { EFFECTS } from "@/lib/powers/effects";
import { INITIAL_SKILLS } from "@/lib/character/skills";
import type { CharacterAsset } from "@/modules/character-assets";
import type { CharacterData } from "@/lib/types/character";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import { LocalCharacterRepository } from "./local-character-repo";
import {
  resetLocalEncounterRepositoryForTests,
} from "./local-encounter-repo";
import type { EncounterDocument } from "./encounter-repo";

const source = readFileSync(
  new URL("./local-encounter-repo.ts", import.meta.url),
  "utf8",
);

function complicationCharacterData(userId: string): CharacterData {
  return {
    userId,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    version: 1,
    identity: {
      name: "Personagem de teste",
      heroName: "Guardião",
      alternateIdentity: "",
      gender: "",
      age: "",
      height: "",
      weight: "",
      eyes: "",
      hair: "",
      groupAffiliation: "",
      baseOfOperations: "",
      powerOrigin: "",
      motivation: "",
      placeOfBirth: "",
      occupation: "",
      favoriteColor: "#1e3a8a",
      history: "",
      complications: [
        {
          id: "complication-1",
          name: "Proteção aos inocentes",
          description: "O herói não abandona quem precisa de ajuda.",
        },
      ],
    },
    attributes: INITIAL_ATTRIBUTES.map((attribute) => ({
      ...attribute,
      value: 0,
    })),
    skills: [],
    powers: [],
    advantages: [],
    status: { powerLevel: 10, extraPoints: 0 },
    customDescriptors: [],
  };
}

describe("local tabletop scene asset write fence", () => {
  afterEach(() => {
    resetLocalEncounterRepositoryForTests();
    vi.unstubAllGlobals();
  });

  it.each(sceneAssetWriteLocks)("keeps persisted and live state unchanged while $message", async ({ patch, message }) => {
    const storage = new Map<string, string>();
    vi.stubGlobal("window", { addEventListener: () => undefined });
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });
    const player = "local-gm";
    const table = await new LocalEncounterRepository(player, true)
      .createEncounter({ title: "Scene write fence", tabletop: true, participants: [] });
    const storageKey = "midnight-local-encounters";
    const original = JSON.stringify([{ ...table, state: { ...table.state, ...patch, tabletopAssets: sceneAssetWriteFixture } }]);
    storage.set(storageKey, original);
    resetLocalEncounterRepositoryForTests();
    const repo = new LocalEncounterRepository(player, true);
    const observed = vi.fn();
    const unsubscribe = repo.onAvailableEncounters(observed);
    try {
      await Promise.resolve();
      expect(observed).toHaveBeenCalledOnce();
      for (const command of sceneAssetWrites(table.version)) {
        await expect(repo.updateTabletop(table.id, command), command.type).rejects.toThrow(message);
        expect(storage.get(storageKey)).toBe(original);
      }
      expect(observed).toHaveBeenCalledOnce();
    } finally {
      unsubscribe();
    }
  });
});

describe("targeted local Cure concurrency", () => {
  afterEach(() => {
    resetLocalEncounterRepositoryForTests();
    vi.unstubAllGlobals();
  });

  it("rejects an outdated target before rolling if the table changes while sheets load", async () => {
    const uid = "local-cure-owner";
    const storage = new Map<string, string>();
    vi.stubGlobal("window", { addEventListener: () => undefined });
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });
    let repo = new LocalEncounterRepository(uid, true);
    const sheet = complicationCharacterData(uid);
    sheet.powers = [{
      id: "heal", name: "Cure", rank: 12, descriptors: [],
      effects: EFFECTS.filter(({ id }) => id === "cura"),
      modifiers: [],
    }];
    expect(sheet.powers[0].effects).toHaveLength(1);
    const characterId = await new LocalCharacterRepository(uid).saveCharacter(sheet);
    const table = await repo.createEncounter({ title: "Cure race", tabletop: true, participants: [{ userId: uid, characterId }] });
    const targetId = table.state.initiativeOrder[0];
    const started = await repo.applyEvent(table.id, { type: "start-encounter", combatantIds: [targetId] });
    const injured = applySessionEvent(started.session!, { type: "apply-condition", condition: {
      id: "local-cure-injury", participantId: targetId, conditionId: "tonto",
      label: "Tonto", components: ["condition"], source: "damage", failureDegrees: 2,
    } }).state;
    storage.set("midnight-local-encounters", JSON.stringify([{ ...started, session: injured }]));
    resetLocalEncounterRepositoryForTests();
    repo = new LocalEncounterRepository(uid, true);
    const original = LocalCharacterRepository.prototype.getCharacter;
    let acknowledge!: () => void;
    const began = new Promise<void>((resolve) => { acknowledge = resolve; });
    let unblock!: () => void;
    const gate = new Promise<void>((resolve) => { unblock = resolve; });
    const reads = vi.spyOn(LocalCharacterRepository.prototype, "getCharacter").mockImplementation(async function (
      this: LocalCharacterRepository, id: string,
    ) {
      acknowledge();
      await gate;
      return original.call(this, id);
    });
    const rolls = vi.spyOn(Math, "random").mockReturnValue(0.95);
    try {
      const action = { targetId, powerId: "heal", effectId: "cura", expectedVersion: started.version };
      const work = repo.executeCure(table.id, action);
      const rejected = expect(work).rejects.toThrow(/mudou/i);
      await began;
      const changed = await repo.updateTabletop(table.id, { type: "add-object", label: "Crate", material: "wood" });
      expect(changed.state.actionsByParticipant[targetId].standard).toBe(1);
      unblock();
      await rejected;
      expect(rolls).not.toHaveBeenCalled();
      const characterRepo = new LocalCharacterRepository(uid);
      reads.mockImplementation(async function (this: LocalCharacterRepository, id: string) {
        const snapshot = await original.call(this, id);
        await characterRepo.updateCharacter(id, { powers: [] });
        return snapshot;
      });
      await expect(repo.executeCure(table.id, { ...action, expectedVersion: changed.version }))
        .rejects.toThrow("Cure power was not found on the actor sheet");
      expect(rolls).not.toHaveBeenCalled();
      reads.mockRestore();
      await characterRepo.updateCharacter(characterId, { powers: sheet.powers });
      const fresh = await repo.executeCure(table.id, { ...action, expectedVersion: changed.version });
      expect(fresh.encounter.state.actionsByParticipant[targetId].standard).toBe(0);
      expect(rolls).toHaveBeenCalledTimes(1);
    } finally {
      unblock();
      reads.mockRestore();
      rolls.mockRestore();
    }
  });
});

it("uses the current role for local tabletop Complication inboxes and reviews", async () => {
  resetLocalEncounterRepositoryForTests();
  const creator = new LocalEncounterRepository("proposal-table-creator", true);
  const playerId = "proposal-table-player";
  const player = new LocalEncounterRepository(playerId, false);
  const currentAdmin = new LocalEncounterRepository("proposal-table-admin", true);
  const demoted = new LocalEncounterRepository("proposal-table-creator", false);
  const outsider = new LocalEncounterRepository("proposal-table-outsider", false);
  const characterId = await new LocalCharacterRepository(playerId).saveCharacter(complicationCharacterData(playerId));
  const scene = await creator.createEncounter({ title: "Role test", tabletop: true, participants: [{ userId: playerId, characterId }] });
  const participantId = scene.state.initiativeOrder[0];
  await creator.applyEvent(scene.id, { type: "start-encounter", combatantIds: [participantId] });
  await player.applyComplicationProposal(scene.id, {
    action: "propose", id: "proposal-role", participantId, complicationId: "complication-1", context: "Ficou para ajudar.",
  });
  await expect(currentAdmin.listComplicationProposals(scene.id)).resolves.toMatchObject({ canReview: true, proposals: [{ id: "proposal-role" }] });
  await expect(player.listComplicationProposals(scene.id)).resolves.toMatchObject({ canReview: false, proposals: [{ id: "proposal-role" }] });
  await expect(demoted.listComplicationProposals(scene.id)).rejects.toMatchObject({ status: 403 });
  const judgment = { action: "review", id: "proposal-role", decision: "confirmed", reason: "Entrou em jogo." } as const;
  for (const denied of [demoted, outsider, player]) {
    await expect(denied.applyComplicationProposal(scene.id, judgment)).rejects.toMatchObject({ status: 403 });
  }
  await expect(currentAdmin.applyComplicationProposal(scene.id, judgment)).resolves.toMatchObject({ status: "confirmed" });
  resetLocalEncounterRepositoryForTests();
});

describe("local tabletop administration", () => {
  afterEach(resetLocalEncounterRepositoryForTests);
  it("denies creation to players and gives a different administrator the same GM actions", async () => {
    const first = new LocalEncounterRepository("admin-first", true);
    const second = new LocalEncounterRepository("admin-second", true);
    const former = new LocalEncounterRepository("admin-first", false);
    const player = new LocalEncounterRepository("regular-player", false);
    const draft = { title: "Table", participants: [], tabletop: true } as const;
    await expect(player.createEncounter({ ...draft, participants: [] })).rejects.toThrow(/administrador/);
    const table = await first.createEncounter({ ...draft, participants: [] });
    const crate = { type: "add-object", material: "wood", label: "Crate" } as const;
    await expect(former.updateTabletop(table.id, crate)).rejects.toThrow();
    const withCrate = await second.updateTabletop(table.id, crate);
    expect(Object.values(withCrate.state.participants)).toEqual([expect.objectContaining({ label: "Crate" })]);
    const copy = await second.duplicateEncounter(table.id, { title: "Copy" });
    expect(copy.id).not.toBe(table.id);
    expect(copy.adminId).toBe(table.adminId);
    const action = { type: "remove-table", expectedVersion: withCrate.version } as const;
    await expect(former.updateTabletop(table.id, action)).rejects.toThrow();
    await expect(second.updateTabletop(table.id, action)).resolves.toMatchObject({ id: table.id, status: "ended" });
    await expect(second.duplicateEncounter(table.id, { title: "Gone" })).rejects.toThrow();
  });
});

describe("local encounter Cloud persistence", () => {
  afterEach(() => {
    resetLocalEncounterRepositoryForTests();
  });

  it("reopens the same tabletop after ending combat without dropping damage conditions or objects", async () => {
    const storage = new Map<string, string>();
    vi.stubGlobal("window", { addEventListener: () => undefined });
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });
    try {
      const hostId = "end-table-host";
      const host = new LocalEncounterRepository(hostId, true);
      const characterId = await new LocalCharacterRepository(hostId).saveCharacter(complicationCharacterData(hostId));
      const table = await host.createEncounter({ title: "Same scene", tabletop: true, participants: [{ userId: hostId, characterId }] });
      const withObject = await host.updateTabletop(table.id, { type: "add-object", label: "Crate", material: "wood" });
      const actorId = withObject.state.initiativeOrder.find((id) => withObject.state.participants[id].kind !== "object")!;
      const started = await host.applyEvent(table.id, { type: "start-encounter", combatantIds: [actorId] });
      const condition = { id: "persist-damage", participantId: actorId, conditionId: "moribundo",
        label: "Moribundo", source: "damage", components: ["condition"], failureDegrees: 2 };
      const injured = applySessionEvent(started.session!, { type: "apply-condition", condition }).state;
      const teleport = { ...condition, id: "teleport-dazed", conditionId: "dazed", source: "extended-teleport" };
      const withTeleport = applySessionEvent(injured, { type: "apply-condition", condition: teleport }).state;
      const session = { ...withTeleport, fortuneScene: {
        ultimateAim: [{ actorId, round: started.state.round }],
        beginnersLuck: [{ participantId: actorId, skillId: "technology" }],
      } };
      const key = "midnight-local-encounters";
      storage.set(key, JSON.stringify([{ ...started, session }]));
      resetLocalEncounterRepositoryForTests();
      const loadedGm = new LocalEncounterRepository("end-table-other-gm", true);
      const command = { type: "end-combat", expectedVersion: started.version } as const;
      await expect(new LocalEncounterRepository(hostId, false).updateTabletop(table.id, command)).rejects.toThrow();
      await expect(new LocalEncounterRepository("end-table-outsider", false).updateTabletop(table.id, command)).rejects.toThrow();
      const ended = await loadedGm.updateTabletop(table.id, command);
      expect(ended.session?.participants[actorId].conditions).toContainEqual(condition);
      expect(ended.state.started).toBe(false);
      await expect(loadedGm.updateTabletop(table.id, command)).rejects.toThrow(/mudou/);
      storage.set(key, storage.get(key)! + "\n");
      resetLocalEncounterRepositoryForTests();
      const reloaded = new LocalEncounterRepository(hostId, true);
      const reopened = await new Promise<EncounterDocument | undefined>((done) => {
        const unsub = reloaded.onAvailableEncounters((tables) => { done(tables.find(({ id }) => id === table.id)); queueMicrotask(() => unsub()); });
      });
      expect(reopened).toMatchObject({ id: table.id, status: "active", version: ended.version, state: { started: false } });
      expect(reopened?.session?.participants[actorId].conditions).toContainEqual(condition);
      expect(Object.values(reopened?.state.participants ?? {})).toEqual(expect.arrayContaining([
        expect.objectContaining({ kind: "object", label: "Crate" }),
      ]));
      expect(reopened?.session?.participants[actorId].conditions).toContainEqual(teleport);
      const restarted = await reloaded.applyEvent(table.id, { type: "start-encounter", combatantIds: [actorId] });
      expect(restarted.session?.participants[actorId].conditions).toContainEqual(condition);
      expect(restarted.session?.participants[actorId].conditions).not.toContainEqual(teleport);
      expect(restarted.session?.fortuneScene?.ultimateAim).toEqual([]);
      expect(restarted.session?.fortuneScene?.beginnersLuck).toEqual([{ participantId: actorId, skillId: "technology" }]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("persists a limited return through reload and rejects concurrent or unauthorized adjudication", async () => {
    const storage = new Map<string, string>();
    vi.stubGlobal("window", { addEventListener: () => undefined });
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });
    const random = vi.spyOn(Math, "random").mockReturnValue(0.04);
    try {
      const ownerId = "immortality-player";
      let gm = new LocalEncounterRepository("immortality-gm", true);
      const owner = new LocalEncounterRepository(ownerId, false);
      const data = complicationCharacterData(ownerId);
      data.powers = [{
        id: "return", name: "Immortality", rank: 19, descriptors: [],
        effects: EFFECTS.filter(({ id }) => id === "imortalidade"),
        modifiers: [{ id: "limit", modifierId: "limitado", appliesTo: ["imortalidade"],
          modifier: { id: "limitado", name: "Limited", type: "falha", costPerRank: -1, description: "" } }],
      }];
      const characterId = await new LocalCharacterRepository(ownerId).saveCharacter(data);
      const created = await gm.createEncounter({ title: "Immortality", participants: [{ userId: ownerId, characterId }] });
      const participantId = created.state.initiativeOrder[0];
      const started = await gm.applyEvent(created.id, { type: "start-encounter" });
      const storageKey = "midnight-local-encounters";
      const dying = applySessionEvent(started.session!, { type: "apply-condition", condition: {
        id: "local-death", participantId, conditionId: "moribundo", label: "Moribundo",
        source: "damage", components: ["condition"], failureDegrees: 2,
      } }).state;
      storage.set(storageKey, JSON.stringify([{ ...started, session: dying }], null, 2));
      resetLocalEncounterRepositoryForTests();
      gm = new LocalEncounterRepository("immortality-gm", true);
      const dead = await gm.applyEvent(created.id, { type: "advance-turn", expectedVersion: started.version });
      expect(dead.state.immortality?.pending).toMatchObject([{ deathConditionId: "local-death", limitationPending: true }]);
      const command = { type: "advance-immortality-scene-clock", elapsedSeconds: 6, expectedVersion: dead.version } as const;
      await expect(owner.applyEvent(created.id, command)).rejects.toThrow(/mestre/);
      const results = await Promise.allSettled([gm.applyEvent(created.id, command), gm.applyEvent(created.id, command)]);
      expect(results.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
      const advanced = results.find((item) => item.status === "fulfilled")!.value;
      expect(advanced.state.immortality?.pending).toHaveLength(1);
      storage.set(storageKey, storage.get(storageKey)! + "\n");
      resetLocalEncounterRepositoryForTests();
      gm = new LocalEncounterRepository("immortality-gm", true);
      const clear = { type: "clear-immortality-limitation", expectedVersion: advanced.version,
        participantId, deathConditionId: "local-death" } as const;
      await expect(gm.applyEvent(created.id, { ...clear, deathConditionId: "wrong" })).rejects.toThrow();
      const revived = await gm.applyEvent(created.id, clear);
      expect(revived.state.immortality?.pending).toEqual([]);
      expect(revived.session?.participants[participantId].heroPoints).toBe(0);
      await expect(gm.applyEvent(created.id, clear)).rejects.toThrow();
    } finally {
      random.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it("rejects a second canvas reposition based on the same stale board", async () => {
    const userId = "canvas-owner";
    const characterId = await new LocalCharacterRepository(userId).saveCharacter(complicationCharacterData(userId));
    const first = new LocalEncounterRepository("canvas-gm", true);
    const second = new LocalEncounterRepository("canvas-gm", true);
    const initial = await first.createEncounter({ title: "Canvas race", participants: [{ userId, characterId }] });
    const participantId = initial.state.initiativeOrder[0]!;
    const base = { type: "set-position" as const, participantId, expectedVersion: initial.version };
    const outcomes = await Promise.allSettled([
      first.applyEvent(initial.id, { ...base, position: { x: 5, y: 0 } }),
      second.applyEvent(initial.id, { ...base, position: { x: 10, y: 0 } }),
    ]);
    const winner = outcomes.find((result) => result.status === "fulfilled");
    const rejected = outcomes.find((result) => result.status === "rejected");
    expect(winner?.value.version).toBe(initial.version + 1);
    expect(rejected?.reason).toEqual(new Error("A mesa mudou. Selecione a peça novamente."));
  });

  it("serializes competing GM teleports, debiting movement without granting a player control", async () => {
    const userId = "owner-teleporting";
    const characters = new LocalCharacterRepository(userId);
    const data = complicationCharacterData(userId);
    data.powers = [
      {
        id: "teleport",
        name: "Teleporte",
        rank: 1,
        modifiers: [],
        descriptors: [],
        effects: [EFFECTS.find(({ id }) => id === "teleporte")!],
      },
    ];
    const characterId = await characters.saveCharacter(data);
    const gm = new LocalEncounterRepository("gm-teleporting", true);
    const created = await gm.createEncounter({
      title: "Teleport",
      participants: [{ userId, characterId }],
    });
    const participantId = created.state.initiativeOrder[0]!;
    await gm.applyEvent(created.id, {
      type: "set-position",
      participantId,
      position: { x: 0, y: 0 },
    });
    const started = await gm.applyEvent(created.id, {
      type: "start-encounter",
    });
    const event = {
      type: "teleport",
      participantId,
      position: { x: 15, y: 0 },
      expectedVersion: started.version,
      gmConfirmedTeleportDestination: true,
    } as const;
    const owner = new LocalEncounterRepository(userId, false);
    await expect(owner.applyEvent(created.id, event)).rejects.toThrow(/mestre/);
    const [one, two] = await Promise.allSettled([
      gm.applyEvent(created.id, event),
      gm.applyEvent(created.id, { ...event, position: { x: -15, y: 0 } }),
    ]);
    expect([one.status, two.status].sort()).toEqual(["fulfilled", "rejected"]);
    const result =
      one.status === "fulfilled"
        ? one.value
        : two.status === "fulfilled"
          ? two.value
          : undefined;
    expect(result?.version).toBe(started.version + 1);
    expect(result?.state.actionsByParticipant[participantId]).toMatchObject({
      standard: 1,
      move: 0,
    });
    await expect(
      new LocalEncounterRepository("gm-teleporting", true).applyEvent(
        created.id,
        {
          ...event,
          position: { x: 0, y: 0 },
          expectedVersion: result!.version,
        },
      ),
    ).rejects.toThrow(/move action/);
    expect(
      Math.abs(result!.state.participants[participantId].position!.x),
    ).toBe(15);
  });

  it("serializes competing GM leaps, without debiting move/standard or granting a player control", async () => {
    const userId = "owner-leaping";
    const characters = new LocalCharacterRepository(userId);
    const data = complicationCharacterData(userId);
    data.powers = [
      {
        id: "leap",
        name: "Salto",
        rank: 1,
        modifiers: [],
        descriptors: [],
        effects: [EFFECTS.find(({ id }) => id === "salto")!],
      },
    ];
    const characterId = await characters.saveCharacter(data);
    const gm = new LocalEncounterRepository("gm-leaping", true);
    const created = await gm.createEncounter({
      title: "Jump",
      participants: [{ userId, characterId }],
    });
    const participantId = created.state.initiativeOrder[0]!;
    await gm.applyEvent(created.id, {
      type: "set-position",
      participantId,
      position: { x: 0, y: 0 },
    });
    const started = await gm.applyEvent(created.id, {
      type: "start-encounter",
    });
    const event = {
      type: "leap",
      participantId,
      position: { x: 15, y: 0 },
      expectedVersion: started.version,
      gmConfirmedGroundedPath: true,
    } as const;
    const owner = new LocalEncounterRepository(userId, false);
    await expect(owner.applyEvent(created.id, event)).rejects.toThrow(/mestre/);
    const [one, two] = await Promise.allSettled([
      gm.applyEvent(created.id, event),
      gm.applyEvent(created.id, { ...event, position: { x: -15, y: 0 } }),
    ]);
    expect([one.status, two.status].sort()).toEqual(["fulfilled", "rejected"]);
    const result =
      one.status === "fulfilled"
        ? one.value
        : two.status === "fulfilled"
          ? two.value
          : undefined;
    expect(result?.version).toBe(started.version + 1);
    expect(result?.state.actionsByParticipant).toEqual(
      started.state.actionsByParticipant,
    );
    expect(
      Math.abs(result!.state.participants[participantId].position!.x),
    ).toBe(15);
  });

  it("binds elevated Cylinder to the encounter GM and consumes a single version", async () => {
    const gmId = "cylinder-gm",
      targetUser = "cylinder-target";
    const source = complicationCharacterData(gmId);
    source.powers = [
      {
        id: "n",
        name: "N",
        descriptors: ["energia"],
        rank: 5,
        effects: [EFFECTS.find((effect) => effect.id === "nulificar")!],
        modifiers: [
          {
            id: "area",
            modifierId: "area",
            modifier: {
              id: "area",
              name: "Area",
              type: "extra",
              costPerRank: 1,
              description: "",
            },
            options: { rank: 1, areaShape: "cylinder" },
          },
        ],
      },
    ];
    const destination = complicationCharacterData(targetUser);
    destination.powers = [
      {
        id: "p",
        name: "P",
        descriptors: ["energia"],
        rank: 1,
        modifiers: [],
        effects: [EFFECTS.find((effect) => effect.id === "protecao")!],
      },
    ];
    const actorSheet = await new LocalCharacterRepository(gmId).saveCharacter(
      source,
    );
    const targetSheet = await new LocalCharacterRepository(
      targetUser,
    ).saveCharacter(destination);
    const gm = new LocalEncounterRepository(gmId, true);
    const created = await gm.createEncounter({
      title: "Cylinder",
      participants: [
        { userId: gmId, characterId: actorSheet },
        { userId: targetUser, characterId: targetSheet },
      ],
    });
    const actorId = created.state.initiativeOrder.find(
      (id) => created.state.participants[id].characterId === actorSheet,
    )!;
    const targetId = created.state.initiativeOrder.find(
      (id) => created.state.participants[id].characterId === targetSheet,
    )!;
    await gm.applyEvent(created.id, {
      type: "set-position",
      participantId: actorId,
      position: { x: 0, y: 0 },
    });
    await gm.applyEvent(created.id, {
      type: "set-position",
      participantId: targetId,
      position: { x: 30, y: 0 },
    });
    let started = await gm.applyEvent(created.id, { type: "start-encounter" });
    if (started.state.activeParticipantId !== actorId)
      started = await gm.applyEvent(created.id, { type: "advance-turn" });
    const input = {
      powerId: "n",
      effectId: "nulificar",
      targets: [{ targetId, targetPowerId: "p", targetEffectId: "protecao" }],
      geometry: {
        shape: "cylinder" as const,
        origin: { x: 0, y: 0 },
        elevation: {
          mode: "elevated-v1" as const,
          expectedVersion: started.version,
          actorZ: -3,
          originZ: -3,
          targets: [{ participantId: targetId, z: 27, solidBarrier: false }],
        },
      },
    };
    await expect(
      new LocalEncounterRepository(gmId, false).executeNullifyArea(
        created.id,
        input,
      ),
    ).rejects.toThrow(/mestre/);
    await expect(gm.executeNullifyArea(created.id, {
      ...input,
      expectedVersion: started.version - 1,
      geometry: { shape: "cylinder", origin: { x: 0, y: 0 } },
    })).rejects.toThrow(/selecione a origem novamente/);
    const results = await Promise.allSettled([
      gm.executeNullifyArea(created.id, input),
      gm.executeNullifyArea(created.id, input),
    ]);
    expect(
      results.map((result) => result.status).sort(),
      results
        .map((r) => (r.status === "rejected" ? String(r.reason) : ""))
        .join("; "),
    ).toEqual(["fulfilled", "rejected"]);
    const success = results.find((result) => result.status === "fulfilled");
    expect(success?.value.summary.geometry).toMatchObject({
      projection: "elevated-v1",
      heightFeet: 30,
    });
    expect(success?.value.encounter.version).toBe(started.version + 1);
  });

  it("rejects missing, stale, and in-flight Perception confirmations locally without rolling or persisting", async () => {
    const gmId = "perception-gm";
    const targetUser = "perception-target";
    const otherUser = "perception-other";
    const sourceData = complicationCharacterData(gmId);
    sourceData.powers = [{
      id: "n", name: "N", descriptors: ["energia"], rank: 5,
      effects: [EFFECTS.find(({ id }) => id === "nulificar")!],
      modifiers: [{ id: "area", modifierId: "area",
        modifier: { id: "area", name: "Área", type: "extra", costPerRank: 1, description: "" },
        options: { rank: 1, areaShape: "perception", perceptionSense: "visual" },
      }],
    }];
    const target = (owner: string) => {
      const data = complicationCharacterData(owner);
      data.powers = [{ id: "p", name: "P", descriptors: ["energia"], rank: 1,
        modifiers: [], effects: [EFFECTS.find(({ id }) => id === "protecao")!],
      }];
      return data;
    };
    const actorSheet = await new LocalCharacterRepository(gmId).saveCharacter(sourceData);
    const targetSheet = await new LocalCharacterRepository(targetUser).saveCharacter(target(targetUser));
    const otherSheet = await new LocalCharacterRepository(otherUser).saveCharacter(target(otherUser));
    const gm = new LocalEncounterRepository(gmId, true);
    const created = await gm.createEncounter({ title: "Percepção",
      participants: [
        { userId: gmId, characterId: actorSheet },
        { userId: targetUser, characterId: targetSheet },
        { userId: otherUser, characterId: otherSheet },
      ],
    });
    const idFor = (sheet: string) => created.state.initiativeOrder.find(
      (id) => created.state.participants[id].characterId === sheet,
    )!;
    const actorId = idFor(actorSheet), targetId = idFor(targetSheet), otherId = idFor(otherSheet);
    await gm.applyEvent(created.id, { type: "set-position", participantId: actorId, position: { x: 0, y: 0 } });
    let started = await gm.applyEvent(created.id, { type: "start-encounter" });
    for (let i = 0; i < 2 && started.state.activeParticipantId !== actorId; i++)
      started = await gm.applyEvent(created.id, { type: "advance-turn" });
    expect(started.state.activeParticipantId).toBe(actorId);
    const persisted = () => new Promise<EncounterDocument>((resolve) => {
      const unsubscribe = gm.onAvailableEncounters((list) => {
        unsubscribe();
        resolve(list.find(({ id }) => id === created.id)!);
      });
    });
    const input = {
      powerId: "n", effectId: "nulificar",
      targets: [targetId, otherId].map((targetId) => ({ targetId, targetPowerId: "p", targetEffectId: "protecao" })),
      geometry: { shape: "perception" as const, origin: { x: 0, y: 0 }, evidence: [
        { targetId, sense: "visual", targetPointPerceived: true },
        { targetId: otherId, sense: "visual", targetPointPerceived: false },
      ] },
    };
    const call = (expectedVersion: number) => gm.executeNullifyArea(created.id, {
      ...input, geometry: { ...input.geometry, expectedVersion },
    });
    const dice = vi.spyOn(Math, "random").mockReturnValue(0.99);
    const originalGet = LocalCharacterRepository.prototype.getCharacter;
    const loads = vi.spyOn(LocalCharacterRepository.prototype, "getCharacter");
    try {
      await expect(gm.executeNullifyArea(created.id, input)).rejects.toThrow(/versão atual/);
      await expect(call(started.version - 1)).rejects.toThrow(/encontro mudou/);
      expect(loads).not.toHaveBeenCalled();
      expect(dice).not.toHaveBeenCalled();
      expect(await persisted()).toMatchObject({
        version: started.version, state: { actionsByParticipant: { [actorId]: { standard: 1 } } },
      });

      let release!: () => void;
      const gate = new Promise<void>((resolve) => { release = resolve; });
      loads.mockImplementation(async function (this: LocalCharacterRepository, sheetId: string) {
        await gate;
        return originalGet.call(this, sheetId);
      });
      const inFlight = call(started.version);
      expect(loads).toHaveBeenCalled();
      const changed = await gm.applyEvent(created.id, {
        type: "set-position", participantId: targetId, position: { x: 1, y: 0 },
      });
      release();
      await expect(inFlight).rejects.toThrow(/encontro mudou/);
      expect(dice).not.toHaveBeenCalled();
      expect(await persisted()).toMatchObject({
        version: changed.version, state: { actionsByParticipant: { [actorId]: { standard: 1 } } },
      });

      const result = await call(changed.version);
      expect(result.encounter.version).toBe(changed.version + 1);
      expect(result.encounter.state.lastPerceptionArea?.targets).toEqual([
        expect.objectContaining({ targetId, couldPerceive: true, dodge: expect.objectContaining({ outcome: "dodged" }) }),
        { targetId: otherId, couldPerceive: false, outcome: "not-selected" },
      ]);
      expect(dice).toHaveBeenCalledTimes(2);
      expect((await persisted()).state.lastPerceptionArea).toEqual(result.encounter.state.lastPerceptionArea);
    } finally {
      loads.mockRestore();
      dice.mockRestore();
    }
  });

  it("advances the encounter through the same server-owned Cloud schedule path", () => {
    expect(source).toContain(
      "advanceEncounterTurn(current.state, current.session",
    );
    expect(source).toContain("state: nextState");
    expect(source).toContain("advanced?.session ?? delayedSession");
    expect(source).toContain("session: resolvedTurnSession");
  });

  it("spends one Hero Point and persists recovery for an off-turn owner", async () => {
    const storage = new Map<string, string>();
    vi.stubGlobal("window", {
      addEventListener: () => undefined,
    });
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });

    try {
      const admin = new LocalEncounterRepository("admin-1", true);
      const created = await admin.createEncounter({
        title: "Recuperação com Hero Point",
        participants: [{ userId: "user-1", label: "Herói", initiative: 10 }],
      });
      const participantId = created.state.initiativeOrder[0]!;
      const key = "midnight-local-encounters";
      const stored = JSON.parse(
        storage.get(key) ?? "[]",
      ) as EncounterDocument[];
      const storedSession = stored[0]!.session!;
      storedSession.participants[participantId]!.conditions = [
        {
          id: "condition-1",
          participantId,
          conditionId: "tonto",
          label: "Tonto",
          components: ["action"],
        },
      ];
      storage.set(key, JSON.stringify(stored));

      resetLocalEncounterRepositoryForTests();
      storage.set(key, JSON.stringify(stored));
      const participant = new LocalEncounterRepository("user-1", false);
      const recovered = await participant.applyEvent(created.id, {
        type: "recover-hero-point",
        participantId,
        conditionInstanceId: "condition-1",
      });

      expect(recovered.version).toBe(created.version + 1);
      expect(recovered.session?.participants[participantId]).toMatchObject({
        heroPoints: 0,
        conditions: [],
      });
      expect(recovered.state).toEqual(created.state);
    } finally {
      resetLocalEncounterRepositoryForTests();
      vi.unstubAllGlobals();
    }
  });

  it("lets only the owner elect Seize Initiative before rolling and persists its start order", async () => {
    const storage = new Map<string, string>();
    vi.stubGlobal("window", {
      addEventListener: () => undefined,
    });
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });

    try {
      const userId = "seize-owner";
      const characterRepository = new LocalCharacterRepository(userId);
      const data = complicationCharacterData(userId);
      data.advantages = [
        { id: "advantage-seize", advantageId: "tomar_iniciativa", ranks: 1 },
      ];
      const characterId = await characterRepository.saveCharacter(data);
      const admin = new LocalEncounterRepository("admin-1", true);
      const created = await admin.createEncounter({
        title: "Tomar a Iniciativa",
        participants: [{ userId, characterId }],
      });
      const participantId = created.state.initiativeOrder[0]!;

      expect(created.state.started).toBe(false);
      expect(created.state.participants[participantId].canSeizeInitiative).toBe(
        true,
      );
      expect(created.session?.participants[participantId].heroPoints).toBe(1);
      await expect(
        admin.applyEvent(created.id, {
          type: "seize-initiative",
          participantId,
        }),
      ).rejects.toThrow(/participante|própria ficha/i);

      const owner = new LocalEncounterRepository(userId, false);
      const elected = await owner.applyEvent(created.id, {
        type: "seize-initiative",
        participantId,
      });
      expect(
        elected.state.participants[participantId].seizeInitiativeUsed,
      ).toBe(true);
      expect(elected.session?.participants[participantId].heroPoints).toBe(0);

      const started = await admin.applyEvent(created.id, {
        type: "start-encounter",
      });
      expect(started.state.started).toBe(true);
      expect(started.state.activeParticipantId).toBe(participantId);
      expect(
        started.state.participants[participantId].initiativeCheckSkipped,
      ).toBe(true);
      expect(started.session?.participants[participantId].heroPoints).toBe(0);
    } finally {
      resetLocalEncounterRepositoryForTests();
      vi.unstubAllGlobals();
    }
  });

  it("rehydrates a voluntarily prone player's persisted state from local storage", async () => {
    const storage = new Map<string, string>();
    vi.stubGlobal("window", { addEventListener: () => undefined });
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => {
        storage.set(key, value);
      },
      removeItem: (key: string) => {
        storage.delete(key);
      },
    });
    try {
      const userId = "drop-prone-owner";
      const characters = new LocalCharacterRepository(userId);
      const characterId = await characters.saveCharacter(
        complicationCharacterData(userId),
      );
      const administrator = new LocalEncounterRepository(
        "admin-drop-prone",
        true,
      );
      const created = await administrator.createEncounter({
        title: "Postura",
        participants: [{ userId, characterId }],
      });
      const participantId = created.state.initiativeOrder[0]!;
      const started = await administrator.applyEvent(created.id, {
        type: "start-encounter",
      });
      const owner = new LocalEncounterRepository(userId, false);
      const dropped = await owner.applyEvent(created.id, {
        type: "drop-prone",
        participantId,
      });
      expect(dropped.state.actionsByParticipant).toEqual(
        started.state.actionsByParticipant,
      );

      const savedSnapshot = storage.get("midnight-local-encounters");
      if (!savedSnapshot)
        throw new Error("Drop Prone did not persist a snapshot");
      resetLocalEncounterRepositoryForTests();
      // The test reset clears an unchanged storage image; supply the exact bytes
      // a newly opened browser session would receive without the test reset.
      storage.set("midnight-local-encounters", savedSnapshot);
      const reopenedRepository = new LocalEncounterRepository(userId, false);
      const reopened = await new Promise<EncounterDocument | undefined>(
        (resolve) => {
          const unsubscribe = reopenedRepository.onAvailableEncounters(
            (encounters) => {
              unsubscribe();
              resolve(
                encounters.find((encounter) => encounter.id === created.id),
              );
            },
          );
        },
      );
      expect(
        reopened?.session?.participants[participantId]?.conditions,
      ).toMatchObject([
        {
          conditionId: "prone",
          duration: { kind: "until-recovery" },
          source: "drop-prone",
        },
      ]);
      const stood = await reopenedRepository.applyEvent(created.id, {
        type: "stand-up",
        participantId,
        method: "move",
      });
      expect(stood.session?.participants[participantId]?.conditions).toEqual(
        [],
      );
      expect(stood.state.actionsByParticipant[participantId]?.move).toBe(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("resolves trained Acrobatics and Instant Up, persists standing, and returns the roll only transiently", async () => {
    const storage = new Map<string, string>();
    vi.stubGlobal("window", {
      addEventListener: () => undefined,
    });
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });

    const random = vi.spyOn(Math, "random").mockReturnValue(0.7);
    try {
      const userId = "stand-up-owner";
      const data = complicationCharacterData(userId);
      const acrobatics = INITIAL_SKILLS.find((skill) => skill.id === "ACRO");
      if (!acrobatics) throw new Error("Acrobatics skill template is missing");
      data.attributes = data.attributes.map((attribute) => ({
        ...attribute,
        value: attribute.id === "AGI" ? 2 : 0,
      }));
      data.skills = [{ ...acrobatics, value: 6 }];
      data.advantages = [
        {
          id: "advantage-instant-up",
          advantageId: "levantar_instantaneamente",
          ranks: 1,
        },
      ];

      const characters = new LocalCharacterRepository(userId);
      const characterId = await characters.saveCharacter(data);
      const administrator = new LocalEncounterRepository("admin-1", true);
      const created = await administrator.createEncounter({
        title: "Levantar-se",
        participants: [{ userId, characterId }],
      });
      const participantId = created.state.initiativeOrder[0]!;
      expect(created.state.participants[participantId]).toMatchObject({
        standUpProfile: { agility: 2, acrobatics: { ranks: 6 } },
        canStandUpInstantly: true,
      });

      await administrator.applyEvent(created.id, { type: "start-encounter" });
      const key = "midnight-local-encounters";
      const stored = JSON.parse(
        storage.get(key) ?? "[]",
      ) as EncounterDocument[];
      stored[0]!.session!.participants[participantId]!.conditions = [
        {
          id: "condition-prone",
          participantId,
          conditionId: "caido",
          label: "Caído",
          components: ["condition"],
        },
      ];
      storage.set(key, JSON.stringify(stored));

      resetLocalEncounterRepositoryForTests();
      const owner = new LocalEncounterRepository(userId, false);
      random.mockReturnValueOnce(0);
      const failed = await owner.applyEvent(created.id, {
        type: "stand-up",
        participantId,
        method: "acrobatics",
      });

      expect(failed.standUpCheck).toMatchObject({
        outcome: "failure",
        difficultyClass: 20,
        d20: 1,
        total: 9,
      });
      expect(failed.version).toBe(stored[0]!.version);
      expect(failed.session?.participants[participantId]?.conditions).toEqual([
        expect.objectContaining({ conditionId: "caido" }),
      ]);
      expect(failed.state.actionsByParticipant[participantId]?.move).toBe(1);
      expect(JSON.parse(storage.get(key) ?? "[]")).toEqual(stored);

      const stood = await owner.applyEvent(created.id, {
        type: "stand-up",
        participantId,
        method: "acrobatics",
      });

      expect(stood.standUpCheck).toMatchObject({
        outcome: "success",
        difficultyClass: 20,
        d20: 15,
        total: 23,
      });
      expect(stood.session?.participants[participantId]?.conditions).toEqual(
        [],
      );
      expect(stood.state.actionsByParticipant[participantId]?.move).toBe(1);

      const persisted = JSON.parse(
        storage.get(key) ?? "[]",
      ) as EncounterDocument[];
      expect(
        persisted[0]?.session?.participants[participantId]?.conditions,
      ).toEqual([]);
      expect(persisted[0]).not.toHaveProperty("standUpCheck");
    } finally {
      random.mockRestore();
      resetLocalEncounterRepositoryForTests();
      vi.unstubAllGlobals();
    }
  });

  it("records a trusted complication and grants its explicit Hero Point once", async () => {
    const userId = `complication-user-${Date.now()}`;
    const characterRepository = new LocalCharacterRepository(userId);
    const characterId = await characterRepository.saveCharacter(
      complicationCharacterData(userId),
    );
    const repository = new LocalEncounterRepository("admin-1", true);
    const created = await repository.createEncounter({
      title: "Complicação persistida",
      participants: [{ userId, characterId }],
    });

    const options = await repository.listComplicationOptions(created.id);
    expect(options.targets).toEqual([
      {
        participantId: created.state.initiativeOrder[0],
        label: "Guardião",
        complications: [
          {
            id: "complication-1",
            name: "Proteção aos inocentes",
            description: "O herói não abandona quem precisa de ajuda.",
          },
        ],
      },
    ]);

    const input = {
      occurrenceId: "occurrence-1",
      participantId: created.state.initiativeOrder[0]!,
      complicationId: "complication-1",
      description: "Uma criança ficou presa durante a fuga.",
    };
    const first = await repository.executeComplication(created.id, input);
    const second = await repository.executeComplication(created.id, input);

    expect(first.duplicate).toBe(false);
    expect(second.duplicate).toBe(true);
    expect(first.encounter.version).toBe(created.version + 1);
    expect(second.encounter.version).toBe(first.encounter.version);
    expect(
      first.encounter.session?.participants[input.participantId]?.heroPoints,
    ).toBe(2);
    expect(
      second.encounter.session?.participants[input.participantId]?.heroPoints,
    ).toBe(2);
    expect(first.encounter.session?.complicationOccurrences).toMatchObject([
      {
        id: input.occurrenceId,
        heroPointAwarded: true,
        heroPointAwardReason: input.description,
      },
    ]);
  });

  it.each(["regeneration", "natural recovery"] as const)(
    "persists a confirmed proposal and its single award through %s and a reload",
    async (recovery) => {
      const storage = new Map<string, string>();
      vi.stubGlobal("window", { addEventListener: () => undefined });
      vi.stubGlobal("localStorage", {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => storage.set(key, value),
        removeItem: (key: string) => storage.delete(key),
      });
      const storageKey = "midnight-local-encounters";
      const read = () =>
        (
          JSON.parse(storage.get(storageKey) ?? "[]") as EncounterDocument[]
        )[0]!;
      const reload = () => {
        storage.set(storageKey, (storage.get(storageKey) ?? "[]") + "\n");
        resetLocalEncounterRepositoryForTests();
      };
      try {
        const ownerId = "proposal-player";
        const gmId = "proposal-gm";
        const owner = new LocalEncounterRepository(ownerId, false);
        const gm = new LocalEncounterRepository(gmId, true);
        const character = complicationCharacterData(ownerId);
        character.powers = [
          {
            id: "regen",
            name: "Regeneration",
            rank: 10,
            descriptors: [],
            modifiers: [],
            effects: [
              {
                id: "regeneracao",
                name: "Regeneration",
                baseCost: 1,
                description: "Automatic recovery",
                category: "defesa",
                action: "nenhuma",
                range: "pessoal",
                duration: "permanente",
              },
            ],
          },
        ];
        const characterId = await new LocalCharacterRepository(
          ownerId,
        ).saveCharacter(character);
        const created = await gm.createEncounter({
          title: "Narrative suggestions",
          participants: [
            { userId: ownerId, characterId },
            { userId: "other-player", label: "Other", initiative: 10 },
          ],
        });
        const [{ participantId }] = (
          await owner.listComplicationProposals(created.id)
        ).targets;
        const proposal = {
          action: "propose",
          id: "proposal-storage",
          participantId,
          complicationId: "complication-1",
          context: "O herói ficou para resgatar a criança.",
        } as const;
        await owner.applyComplicationProposal(created.id, proposal);
        expect(
          (
            await new LocalEncounterRepository(
              "other-player",
              false,
            ).listComplicationProposals(created.id)
          ).proposals,
        ).toEqual([]);
        expect(read().session!.participants[participantId].heroPoints).toBe(1);

        reload();
        const reopenedGm = new LocalEncounterRepository(gmId, true);
        expect(
          (await reopenedGm.listComplicationProposals(created.id)).proposals,
        ).toMatchObject([{ id: proposal.id, status: "pending" }]);
        const review = {
          action: "review",
          id: proposal.id,
          decision: "confirmed",
          reason: "A decisão alterou a cena.",
        } as const;
        await reopenedGm.applyComplicationProposal(created.id, review);
        const confirmed = read();
        expect(confirmed.session!.participants[participantId].heroPoints).toBe(
          2,
        );
        const occurrences = confirmed.session!.complicationOccurrences;
        expect(occurrences).toMatchObject([
          { id: proposal.id, heroPointAwarded: true },
        ]);

        // Seed a real damage-resistance penalty so the next round actually heals.
        confirmed.session = applySessionEvent(confirmed.session!, {
          type: "apply-temporary-modifier",
          modifier: {
            id: "prior-damage",
            participantId,
            label: "Damage resistance penalty",
            value: -1,
            appliesTo: ["salvamento"],
            source: "damage-resistance",
          },
        }).state;
        storage.set(storageKey, JSON.stringify([confirmed]));
        reload();
        const resumed = new LocalEncounterRepository(gmId, true);
        let recovered: EncounterDocument;
        if (recovery === "regeneration") {
          await resumed.applyEvent(created.id, { type: "start-encounter" });
          await resumed.applyEvent(created.id, { type: "advance-turn" });
          recovered = await resumed.applyEvent(created.id, {
            type: "advance-turn",
          });
          expect(recovered.state.round).toBe(2);
        } else {
          const action = {
            targetId: participantId,
            idempotencyKey: "natural-recovery-after-complication",
          };
          const result = await resumed.executeNaturalDamageRecovery(
            created.id,
            action,
          );
          recovered = result.encounter;
          expect(result.summary.step).toMatchObject({
            kind: "penalty",
            modifierId: "prior-damage",
          });
          const replay = await resumed.executeNaturalDamageRecovery(
            created.id,
            action,
          );
          expect(replay.encounter.version).toBe(recovered.version);
          expect(replay.summary).toEqual(result.summary);
        }
        expect(
          recovered.session!.participants[participantId].temporaryModifiers,
        ).toHaveLength(0);
        expect(recovered.session!.complicationOccurrences).toEqual(occurrences);

        reload();
        const beforeReplay = storage.get(storageKey);
        const replayGm = new LocalEncounterRepository(gmId, true);
        if (recovery === "natural recovery") {
          const replay = await replayGm.executeNaturalDamageRecovery(created.id, {
            targetId: participantId,
            idempotencyKey: "natural-recovery-after-complication",
          });
          expect(replay.encounter.naturalDamageRecoveryLedger).toEqual(
            recovered.naturalDamageRecoveryLedger,
          );
          expect(replay.encounter.version).toBe(recovered.version);
        }
        await replayGm.applyComplicationProposal(created.id, review);
        expect(storage.get(storageKey)).toBe(beforeReplay);
        expect(read().session!.participants[participantId].heroPoints).toBe(2);
        expect(read().session!.complicationOccurrences).toEqual(occurrences);
        expect(
          (
            await new LocalEncounterRepository(
              ownerId,
              false,
            ).listComplicationProposals(created.id)
          ).proposals,
        ).toMatchObject([{ status: "confirmed", reason: review.reason }]);
      } finally {
        resetLocalEncounterRepositoryForTests();
        vi.unstubAllGlobals();
      }
    },
  );

  it.each(["act-of-heroism", "roleplaying"] as const)(
    "persists an explicit %s Hero Point grant once",
    async (source) => {
      const admin = new LocalEncounterRepository("admin-1", true);
      const created = await admin.createEncounter({
        title: "Concessão narrativa",
        participants: [{ userId: "user-1", label: "Herói", initiative: 10 }],
      });
      const participantId = created.state.initiativeOrder[0]!;
      const input = {
        occurrenceId: `${source}-occurrence-1`,
        participantId,
        source,
        reason: `O GM confirmou ${source}.`,
      };

      const first = await admin.executeHeroPointGrant(created.id, input);
      const second = await admin.executeHeroPointGrant(created.id, input);

      expect(first.duplicate).toBe(false);
      expect(second.duplicate).toBe(true);
      expect(first.encounter.version).toBe(created.version + 1);
      expect(second.encounter.version).toBe(first.encounter.version);
      expect(
        first.encounter.session?.participants[participantId]?.heroPoints,
      ).toBe(2);
      expect(first.grant).toEqual({
        id: input.occurrenceId,
        participantId,
        source,
        reason: input.reason,
      });
      expect(
        first.encounter.session?.participants[participantId]?.heroPointGrants,
      ).toEqual([first.grant]);
    },
  );

  it("rejects non-admin narrative grants without consuming the occurrence", async () => {
    const admin = new LocalEncounterRepository("admin-1", true);
    const created = await admin.createEncounter({
      title: "Concessão protegida",
      participants: [{ userId: "user-1", label: "Herói", initiative: 10 }],
    });
    const participantId = created.state.initiativeOrder[0]!;
    const input = {
      occurrenceId: "roleplaying-occurrence-1",
      participantId,
      source: "roleplaying" as const,
      reason: "O jogador interpretou a motivação do personagem.",
    };
    const participant = new LocalEncounterRepository("user-1", false);

    await expect(
      participant.executeHeroPointGrant(created.id, input),
    ).rejects.toThrow("somente o administrador");

    const awarded = await admin.executeHeroPointGrant(created.id, input);
    expect(awarded.duplicate).toBe(false);
    expect(awarded.encounter.version).toBe(created.version + 1);
    expect(
      awarded.encounter.session?.participants[participantId]?.heroPoints,
    ).toBe(2);
  });

  it("exposes narrative grants through the lazy local repository", async () => {
    vi.doMock("@/lib/runtime-mode", () => ({ isLocalMode: true }));
    try {
      const { LazyEncounterRepository } = await import("./lazy-encounter-repo");
      const repository = new LazyEncounterRepository("admin-1", true);
      const created = await repository.createEncounter({
        title: "Concessão pelo repositório lazy",
        tabletop: true,
        participants: [{ userId: "user-1", label: "Herói", initiative: 10 }],
      });
      const participantId = created.state.initiativeOrder[0]!;
      const result = await repository.executeHeroPointGrant(created.id, {
        occurrenceId: "heroism-occurrence-1",
        participantId,
        source: "act-of-heroism",
        reason: "O herói protegeu os demais.",
      });

      expect(result.grant.source).toBe("act-of-heroism");
      expect(
        result.encounter.session?.participants[participantId]?.heroPoints,
      ).toBe(2);
    } finally {
      vi.doUnmock("@/lib/runtime-mode");
      vi.resetModules();
    }
  });

  it("does not expose or execute the administrator complication surface to participants", async () => {
    const admin = new LocalEncounterRepository("admin-1", true);
    const created = await admin.createEncounter({
      title: "Complicação protegida",
      participants: [{ userId: "user-1", label: "Alvo", initiative: 1 }],
    });
    const repository = new LocalEncounterRepository("user-1", false);
    await expect(
      repository.listComplicationOptions(created.id),
    ).rejects.toThrow("somente o administrador");
  });

  it("persists administrator perception blockers through the local repository", async () => {
    const admin = new LocalEncounterRepository("admin-1", true);
    const participant = new LocalEncounterRepository("user-1", false);
    const created = await admin.createEncounter({
      title: "Cena sensorial",
      participants: [
        { userId: "user-1", label: "Alvo", initiative: 10 },
        { userId: "user-2", label: "Outro", initiative: 5 },
      ],
    });

    const blocked = await admin.applyEvent(created.id, {
      type: "add-perception-blocker",
      participantId: "user-1",
      sense: "visual",
    });

    expect(blocked.state.perceptionBlockers).toEqual([
      { participantId: "user-1", sense: "visual" },
    ]);
    await expect(
      participant.applyEvent(created.id, {
        type: "remove-perception-blocker",
        participantId: "user-1",
        sense: "visual",
      }),
    ).rejects.toThrow("configurar");

    const cleared = await admin.applyEvent(created.id, {
      type: "remove-perception-blocker",
      participantId: "user-1",
      sense: "visual",
    });
    expect(cleared.state.perceptionBlockers).toBeUndefined();
  });

  it("exposes only active maps to match the Firebase subscription", async () => {
    const storage = new Map<string, string>();
    const storageListeners = new Set<(event: { key: string | null }) => void>();
    vi.stubGlobal("window", {
      addEventListener: (
        _eventName: string,
        listener: (event: { key: string | null }) => void,
      ) => storageListeners.add(listener),
    });
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });

    try {
      const now = new Date("2026-09-13T00:00:00.000Z");
      const active = {
        id: "active-map",
        adminId: "admin-1",
        title: "Mapa ativo",
        participantUserIds: ["user-1"],
        state: createEncounterState("active-map"),
        status: "active" as const,
        version: 1,
        createdAt: now,
        updatedAt: now,
      } satisfies EncounterDocument;
      const ended: EncounterDocument = {
        ...active,
        id: "ended-map",
        title: "Mapa encerrado",
        state: { ...active.state, id: "ended-map" },
        status: "ended",
      };
      storage.set("midnight-local-encounters", JSON.stringify([ended, active]));

      const repository = new LocalEncounterRepository("admin-1", true);
      const updates: EncounterDocument[][] = [];
      const stop = repository.onAvailableEncounters((items) =>
        updates.push(items),
      );
      await Promise.resolve();

      expect(updates.at(-1)?.map((item) => item.id)).toEqual(["active-map"]);
      stop();
    } finally {
      resetLocalEncounterRepositoryForTests();
      vi.unstubAllGlobals();
    }
  });

  it("rehydrates persisted maps and propagates updates to subscribers", async () => {
    const storage = new Map<string, string>();
    const storageListeners = new Set<(event: { key: string | null }) => void>();
    vi.stubGlobal("window", {
      addEventListener: (
        _eventName: string,
        listener: (event: { key: string | null }) => void,
      ) => storageListeners.add(listener),
    });
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });

    try {
      const admin = new LocalEncounterRepository("admin-1", true);
      const participant = new LocalEncounterRepository("user-1", false);
      const updates: EncounterDocument[][] = [];
      const stop = participant.onAvailableEncounters((items) =>
        updates.push(items),
      );
      const created = await admin.createEncounter({
        title: "Mapa persistido",
        participants: [
          { userId: "user-1", label: "Alvo", initiative: 10 },
          { userId: "user-2", label: "Outro", initiative: 5 },
        ],
      });

      const positioned = await admin.applyEvent(created.id, {
        type: "set-position",
        participantId: "user-1",
        position: { x: 25, y: -10 },
      });
      const resized = await admin.applyEvent(positioned.id, {
        type: "set-size-rank",
        participantId: "user-1",
        sizeRank: 0,
      });
      expect(storage.has("midnight-local-encounters")).toBe(true);
      expect(updates.at(-1)?.[0].state.participants["user-1"].position).toEqual(
        { x: 25, y: -10 },
      );

      for (const listener of storageListeners) {
        listener({ key: "midnight-local-encounters" });
      }

      const recovered = updates
        .at(-1)
        ?.find((item) => item.id === positioned.id);
      expect(recovered?.state.participants["user-1"].position).toEqual({
        x: 25,
        y: -10,
      });
      expect(recovered?.state.participants["user-1"].sizeRank).toBe(0);
      expect(recovered?.version).toBe(resized.version);
      stop();
    } finally {
      resetLocalEncounterRepositoryForTests();
      vi.unstubAllGlobals();
    }
  });

  it("rehydrates a remotely controlled vehicle position from local storage", async () => {
    const storage = new Map<string, string>();
    const storageListeners = new Set<(event: { key: string | null }) => void>();
    vi.stubGlobal("window", {
      addEventListener: (
        _eventName: string,
        listener: (event: { key: string | null }) => void,
      ) => storageListeners.add(listener),
    });
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });

    try {
      const userId = `remote-vehicle-user-${Date.now()}`;
      const vehicle: CharacterAsset = {
        id: "local-remote-vehicle",
        name: "Carro remoto",
        kind: "equipment",
        pointCost: 10,
        profile: {
          kind: "vehicle",
          size: "medium",
          strength: 0,
          speed: [{ mode: "ground", effectId: "speed", rank: 6 }],
          defense: 0,
          toughness: 5,
          features: ["Remote Control"],
        },
      };
      const characterId = await new LocalCharacterRepository(
        userId,
      ).saveCharacter({
        ...complicationCharacterData(userId),
        assets: [vehicle],
      });
      const admin = new LocalEncounterRepository("admin-1", true);
      const participant = new LocalEncounterRepository(userId, false);
      const updates: EncounterDocument[][] = [];
      const stop = participant.onAvailableEncounters((items) =>
        updates.push(items),
      );
      const created = await admin.createEncounter({
        title: "Veículo remoto persistido",
        participants: [{ userId, characterId, vehicleAssetId: vehicle.id }],
      });

      const positioned = await admin.applyEvent(created.id, {
        type: "set-vehicle-position",
        participantId: created.state.initiativeOrder[0],
        position: { x: 40, y: -15 },
      });
      expect(storage.has("midnight-local-encounters")).toBe(true);

      for (const listener of storageListeners) {
        listener({ key: "midnight-local-encounters" });
      }

      const recovered = updates
        .at(-1)
        ?.find((item) => item.id === positioned.id);
      expect(
        recovered?.state.participants[created.state.initiativeOrder[0]],
      ).toMatchObject({
        vehicleAssetId: vehicle.id,
        vehicleControlMode: "remote",
        vehiclePosition: { x: 40, y: -15 },
      });
      stop();
    } finally {
      resetLocalEncounterRepositoryForTests();
      vi.unstubAllGlobals();
    }
  });

  it("persists and rehydrates the independent passenger relationship", async () => {
    const storage = new Map<string, string>();
    const storageListeners = new Set<(event: { key: string | null }) => void>();
    vi.stubGlobal("window", {
      addEventListener: (
        _eventName: string,
        listener: (event: { key: string | null }) => void,
      ) => storageListeners.add(listener),
    });
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });

    try {
      const driverUserId = `passenger-driver-${Date.now()}`;
      const riderUserId = `passenger-rider-${Date.now()}`;
      const vehicle: CharacterAsset = {
        id: "passenger-vehicle",
        name: "Carro de fuga",
        kind: "equipment",
        pointCost: 10,
        profile: {
          kind: "vehicle",
          size: "medium",
          strength: 0,
          speed: [{ mode: "ground", effectId: "speed", rank: 6 }],
          defense: 0,
          toughness: 5,
          passengerCapacity: 1,
        },
      };
      const driverCharacterId = await new LocalCharacterRepository(
        driverUserId,
      ).saveCharacter({
        ...complicationCharacterData(driverUserId),
        assets: [vehicle],
      });
      const riderCharacterId = await new LocalCharacterRepository(
        riderUserId,
      ).saveCharacter(complicationCharacterData(riderUserId));
      const creator = new LocalEncounterRepository("admin-1", true);
      const created = await creator.createEncounter({
        title: "Passageiro persistido",
        participants: [
          {
            userId: driverUserId,
            characterId: driverCharacterId,
            vehicleAssetId: vehicle.id,
          },
          { userId: riderUserId, characterId: riderCharacterId },
        ],
      });
      const driverId = Object.values(created.state.participants).find(
        (participant) => participant.userId === driverUserId,
      )!.id;
      const riderId = Object.values(created.state.participants).find(
        (participant) => participant.userId === riderUserId,
      )!.id;

      const storedDocuments = JSON.parse(
        storage.get("midnight-local-encounters") ?? "[]",
      ) as EncounterDocument[];
      const preStartDocuments = storedDocuments.map((document) =>
        document.id === created.id
          ? {
              ...document,
              state: {
                ...document.state,
                started: false,
                round: 0,
                activeParticipantId: null,
                actionsByParticipant: {},
              },
            }
          : document,
      );
      resetLocalEncounterRepositoryForTests();
      storage.set(
        "midnight-local-encounters",
        JSON.stringify(preStartDocuments),
      );
      const admin = new LocalEncounterRepository("admin-1", true);

      await admin.applyEvent(created.id, {
        type: "set-position",
        participantId: driverId,
        position: { x: 0, y: 0 },
      });
      await admin.applyEvent(created.id, {
        type: "set-position",
        participantId: riderId,
        position: { x: 0, y: 0 },
      });
      await admin.applyEvent(created.id, {
        type: "set-initiative",
        participantId: riderId,
        initiative: 20,
      });
      await admin.applyEvent(created.id, {
        type: "set-initiative",
        participantId: driverId,
        initiative: 10,
      });
      await admin.applyEvent(created.id, { type: "start-encounter" });
      const boarded = await admin.applyEvent(created.id, {
        type: "board-vehicle",
        passengerId: riderId,
        vehicleParticipantId: driverId,
      });

      const saved = JSON.parse(
        storage.get("midnight-local-encounters") ?? "[]",
      ) as EncounterDocument[];
      expect(
        saved.find((document) => document.id === created.id)?.state
          .participants[riderId]?.ridingVehicleParticipantId,
      ).toBe(driverId);
      expect(
        boarded.state.participants[riderId]?.ridingVehicleParticipantId,
      ).toBe(driverId);

      const storedAfterBoard = storage.get("midnight-local-encounters");
      resetLocalEncounterRepositoryForTests();
      storage.set("midnight-local-encounters", storedAfterBoard ?? "[]");
      const riderRepository = new LocalEncounterRepository(riderUserId, false);
      const recovered = await new Promise<EncounterDocument | undefined>(
        (resolve) => {
          let stop: () => void = () => undefined;
          stop = riderRepository.onAvailableEncounters((items) => {
            const encounter = items.find((item) => item.id === created.id);
            if (!encounter) return;
            stop();
            resolve(encounter);
          });
        },
      );
      expect(
        recovered?.state.participants[riderId]?.ridingVehicleParticipantId,
      ).toBe(driverId);
    } finally {
      resetLocalEncounterRepositoryForTests();
      vi.unstubAllGlobals();
    }
  });

  it("persists and rehydrates an automatic-failure vehicle pursuit", async () => {
    const storage = new Map<string, string>();
    vi.stubGlobal("window", { addEventListener: () => undefined });
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });

    try {
      const vehicleProfile = {
        kind: "vehicle" as const,
        size: "medium" as const,
        strength: 0,
        speed: [{ mode: "ground" as const, effectId: "speed", rank: 5 }],
        defense: 0,
        toughness: 5,
      };
      const vehicleOperator = {
        skill: {
          id: "VEICULOS",
          name: "Veículos",
          attribute: "DES",
          value: 8,
          onlyTrained: true,
        },
        attribute: {
          id: "DES",
          name: "Destreza",
          abbreviation: "DES",
          color: "#000",
          value: 4,
          type: "attribute" as const,
        },
      };
      const encounterId = "local-vehicle-pursuit";
      let state = createEncounterState(encounterId);
      state = applyEncounterEvent(state, {
        type: "add-participant",
        participant: {
          id: "pursuer",
          userId: "user-pursuer",
          characterId: "character-pursuer",
          label: "Piloto perseguidor",
          initiative: 20,
          position: { x: 0, y: 0 },
          vehicleAssetId: "vehicle-pursuer",
          vehicleLabel: "Viatura",
          vehicleProfile,
          vehicleOperator,
        },
      }).state;
      state = applyEncounterEvent(state, {
        type: "add-participant",
        participant: {
          id: "quarry",
          userId: "user-quarry",
          characterId: "character-quarry",
          label: "Piloto em fuga",
          initiative: 10,
          position: { x: 1200, y: 0 },
          vehicleAssetId: "vehicle-quarry",
          vehicleLabel: "Carro de fuga",
          vehicleProfile,
          vehicleOperator,
        },
      }).state;
      state = applyEncounterEvent(state, { type: "start-encounter" }).state;
      let session = applySessionEvent(createSessionState(), {
        type: "register-participant",
        participantId: "pursuer",
        kind: "character",
        absentAbilities: ["DES"],
      }).state;
      session = applySessionEvent(session, {
        type: "register-participant",
        participantId: "quarry",
        kind: "character",
      }).state;
      const now = new Date("2026-09-27T00:00:00.000Z");
      const document: EncounterDocument = {
        id: encounterId,
        adminId: "admin-1",
        title: "Perseguição",
        participantUserIds: ["user-pursuer", "user-quarry"],
        state,
        session,
        status: "active",
        version: 1,
        createdAt: now,
        updatedAt: now,
      };
      storage.set("midnight-local-encounters", JSON.stringify([document]));

      const admin = new LocalEncounterRepository("admin-1", true);
      const updated = await admin.applyEvent(encounterId, {
        type: "resolve-vehicle-pursuit",
        pursuerParticipantId: "pursuer",
        pursuedParticipantId: "quarry",
        d20Rolls: [15, 10, 7],
      });
      const saved = storage.get("midnight-local-encounters") ?? "[]";
      resetLocalEncounterRepositoryForTests();
      storage.set("midnight-local-encounters", saved);

      const reloadedRepository = new LocalEncounterRepository("admin-1", true);
      const reloaded = await new Promise<EncounterDocument | undefined>(
        (resolve) => {
          let stop: () => void = () => undefined;
          stop = reloadedRepository.onAvailableEncounters((items) => {
            const item = items.find(
              (candidate) => candidate.id === encounterId,
            );
            if (!item) return;
            stop();
            resolve(item);
          });
        },
      );

      expect(updated.state.lastVehiclePursuit).toMatchObject({
        outcome: "escaped",
        winner: "pursued",
        pursuer: { kind: "automatic-failure", requiredAbilityId: "DES" },
        pursued: { kind: "not-rolled" },
      });
      expect(updated.state.lastVehiclePursuit?.pursuer).not.toHaveProperty(
        "d20",
      );
      expect(reloaded?.state.lastVehiclePursuit).toEqual(
        updated.state.lastVehiclePursuit,
      );
    } finally {
      resetLocalEncounterRepositoryForTests();
      vi.unstubAllGlobals();
    }
  });

  it.each(["claim", "finish", "lethal-finish"] as const)("persists a Direct Damage Interpose %s locally after rehydrating the held hit", async (mode) => {
    const storage = new Map<string, string>();
    vi.stubGlobal("window", { addEventListener: () => undefined });
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });
    const random = vi.spyOn(Math, "random").mockReturnValue(0.9);
    try {
      const attackerId = "interpose-offense";
      const allyId = "interpose-ally";
      const heroId = "interpose-reaction";
      const attacker = complicationCharacterData(attackerId);
      attacker.attributes = attacker.attributes.map((a) => ({
        ...a,
        value: a.id === "AGI" ? 8 : a.value,
      }));
      attacker.powers = [
        {
          id: "ray",
          name: "Rajada",
          rank: 5,
          descriptors: [],
          modifiers: [],
          effects: [
            {
              id: "dano",
              name: "Dano",
              baseCost: 1,
              description: "",
              category: "ataque",
              range: "distancia",
              action: "padrao",
              duration: "instantaneo",
            },
          ],
        },
      ];
      const hero = complicationCharacterData(heroId);
      hero.attributes = hero.attributes.map((attribute) => ({
        ...attribute,
        value: attribute.id === "AGI" ? 1 : attribute.value,
      }));
      const allySheet = complicationCharacterData(allyId);
      if (mode === "lethal-finish") allySheet.powers = [{
        id: "return", name: "Immortality", rank: 19, descriptors: [], modifiers: [],
        effects: EFFECTS.filter(({ id }) => id === "imortalidade"),
      }];
      allySheet.attributes = allySheet.attributes.map((attribute) => ({
        ...attribute,
        value: attribute.id === "AGI" ? 2 : attribute.value,
      }));
      hero.advantages = [
        { id: "interpose", advantageId: "interpor", ranks: 1 },
      ];
      const roster = [
        [attackerId, attacker],
        [allyId, allySheet],
        [heroId, hero],
      ] as const;
      const participants = await Promise.all(
        roster.map(async ([userId, sheet]) => ({
          userId,
          characterId: await new LocalCharacterRepository(userId).saveCharacter(
            sheet,
          ),
        })),
      );
      const gm = new LocalEncounterRepository("interpose-gm", true);
      const created = await gm.createEncounter({
        title: "Interposição local",
        participants,
      });
      let current = await gm.applyEvent(created.id, {
        type: "start-encounter",
      });
      const find = (userId: string) =>
        current.state.initiativeOrder.find(
          (id) => current.state.participants[id].userId === userId,
        )!;
      const offense = find(attackerId);
      const ally = find(allyId);
      const interposer = find(heroId);
      expect(current.state.activeParticipantId).toBe(offense);
      for (const [participantId, position] of [
        [offense, { x: 0, y: 0 }],
        [ally, { x: 10, y: 0 }],
        [interposer, { x: 5, y: 3 }],
      ] as const) {
        current = await gm.applyEvent(created.id, {
          type: "set-position",
          participantId,
          position,
        });
      }
      const covered = {
        type: "set-direct-attack-visibility", attackerId: offense, targetId: interposer,
        cover: "none", concealment: "unknown-location", expectedVersion: current.version,
      } as const;
      current = await gm.applyEvent(created.id, covered);
      current = await gm.applyEvent(created.id, {
        ...covered, attackerId: ally, targetId: offense, expectedVersion: current.version,
      });
      expect(() => getDirectAttackVisibilityModifiers(current.state, offense, interposer, "ranged", [])).toThrow(/não está disponível/);
      current = await gm.applyInterposeCommand(created.id, {
        command: "configure",
        version: current.version,
        interposerId: interposer,
        allyId: ally,
        movementFeet: 30,
      });
      random.mockClear().mockReturnValueOnce(0.9).mockReturnValueOnce(0.5);
      const player = new LocalEncounterRepository(attackerId, false);
      const attack = await player.executeDamageAttack(created.id, {
        powerId: "ray",
        effectId: "dano",
        targetId: ally,
      });
      const window = attack.encounter.state.interposeWindow!;
      expect(window.hit.targetId).toBe(ally);
      expect(
        attack.encounter.state.actionsByParticipant[offense].standard,
      ).toBe(0);
      expect(random).toHaveBeenCalledTimes(1);
      await expect(
        gm.applyEvent(created.id, { type: "advance-turn" }),
      ).rejects.toThrow(/Interposição pendente/);
      const pendingStorage = storage.get("midnight-local-encounters");
      await expect(
        gm.executeNaturalDamageRecovery(created.id, {
          targetId: ally,
          idempotencyKey: "held-hit",
        }),
      ).rejects.toThrow(/Interposição pendente/);
      await expect(
        player.executeAfflictionAttack(created.id, {
          targetId: ally,
          powerId: "affliction-power",
          effectId: "aflicao",
        }),
      ).rejects.toThrow(/Interposição pendente/);
      await expect(
        player.allocateDynamicArray(created.id, {
          arrayId: "array",
          encounterVersion: attack.encounter.version,
          entries: [{ powerId: "ray", effectId: "dano", rank: 3 }],
        }),
      ).rejects.toThrow(/Interposição pendente/);
      await expect(
        gm.executeDemoralize(created.id, {
          expectedVersion: attack.encounter.version,
          actorId: offense,
          targetId: ally,
          method: "intimidation",
          interaction: "understands",
          leverage: 0,
        }),
      ).rejects.toThrow(/Interposição pendente/);
      await expect(
        gm.applyEvent(created.id, {
          type: "teleport",
          participantId: offense,
          position: { x: 4, y: 4 },
          expectedVersion: attack.encounter.version,
          gmConfirmedTeleportDestination: true,
        }),
      ).rejects.toThrow(/Interposição pendente/);
      await expect(
        player.applyEvent(created.id, {
          type: "manage-affliction-concentration",
          participantId: offense,
          concentrationId: "active-concentration",
          turnKey: String(attack.encounter.state.round) + ":" + offense,
          mode: "maintain",
        }),
      ).rejects.toThrow(/Interposição pendente/);
      await expect(
        player.applyEvent(created.id, {
          type: "extra-effort-affliction-resistance",
          participantId: offense,
          scheduleId: "ordinary-affliction",
          expectedVersion: attack.encounter.version,
        }),
      ).rejects.toThrow(/Interposição pendente/);
      expect(storage.get("midnight-local-encounters")).toBe(pendingStorage);
      expect(random).toHaveBeenCalledTimes(1);
      const persisted = JSON.parse(pendingStorage!) as EncounterDocument[];
      if (mode === "lethal-finish") {
        const snapshot = persisted.find(({ id }) => id === created.id)!;
        snapshot.session = applySessionEvent(snapshot.session!, {
          type: "apply-condition", condition: { id: "near-death", source: "damage-resistance",
            participantId: ally, conditionId: "moribundo", label: "Moribundo", components: ["condition"] },
        }).state;
      }
      if (mode === "finish") {
        const snapshot = persisted.find(({ id }) => id === created.id)!;
        snapshot.session = applySessionEvent(snapshot.session!, {
          type: "apply-condition",
          condition: {
            id: "independent-incapacity", source: "extra-effort-fatigue", participantId: ally,
            conditionId: "incapacitado", label: "Incapacitado", components: ["condition"],
          },
        }).state;
      }
      storage.set("midnight-local-encounters", JSON.stringify(persisted, null, 2));
      resetLocalEncounterRepositoryForTests();
      if (mode === "lethal-finish") {
        random.mockReset().mockReturnValue(0);
        const finish = { command: "finish", version: attack.encounter.version, windowId: window.id } as const;
        const resumedGm = new LocalEncounterRepository("interpose-gm", true);
        const dead = await resumedGm.applyInterposeCommand(created.id, finish);
        expect(dead.state.interposeWindow).toBeUndefined();
        expect(dead.state.immortality?.pending).toMatchObject([{ participantId: ally, powerId: "return" }]);
        expect(dead.session?.participants[ally].conditions.map(({ conditionId }) => conditionId)).toContain("morto");
        await expect(resumedGm.applyInterposeCommand(created.id, finish)).rejects.toThrow();
        const saved = JSON.parse(storage.get("midnight-local-encounters")!);
        storage.set("midnight-local-encounters", JSON.stringify(saved, null, 2));
        resetLocalEncounterRepositoryForTests();
        const revived = await new LocalEncounterRepository("interpose-gm", true).applyEvent(created.id, {
          type: "advance-immortality-scene-clock", elapsedSeconds: 6, expectedVersion: dead.version,
        });
        expect(revived.state.immortality?.pending).toEqual([]);
        expect(revived.session?.participants[ally].heroPoints).toBe(0);
        expect(revived.session?.participants[ally].conditions).toEqual([]);
        return;
      }
      if (mode === "finish") {
        random.mockReset().mockReturnValueOnce(0).mockReturnValueOnce(0.99);
        const finish = { command: "finish", version: attack.encounter.version, windowId: window.id } as const;
        const resumedGm = new LocalEncounterRepository("interpose-gm", true);
        const done = await resumedGm.applyInterposeCommand(created.id, finish);
        expect(random).toHaveBeenCalledTimes(2);
        expect(done.version).toBe(attack.encounter.version + 1);
        expect(done.state.interposeWindow).toBeUndefined();
        expect(done.session?.participants[ally].conditions.map(({ id }) => id)).toEqual(["independent-incapacity"]);
        const after = storage.get("midnight-local-encounters");
        await expect(resumedGm.applyInterposeCommand(created.id, finish)).rejects.toThrow();
        expect(storage.get("midnight-local-encounters")).toBe(after);
        return;
      }
      const claim = {
        command: "claim",
        version: attack.encounter.version,
        windowId: window.id,
        interposerId: interposer,
      } as const;
      const owner = new LocalEncounterRepository(heroId, false);
      const outcomes = await Promise.allSettled([
        owner.applyInterposeCommand(created.id, claim),
        owner.applyInterposeCommand(created.id, claim),
      ]);
      expect(outcomes.map((outcome) => outcome.status).sort()).toEqual([
        "fulfilled",
        "rejected",
      ]);
      const success = outcomes.find(
        (outcome) => outcome.status === "fulfilled",
      )!;
      expect(success.value.state.interposeWindow).toBeUndefined();
      expect(success.value.state.interposeUsedRound?.[interposer]).toBe(
        window.round,
      );
      expect(success.value.state.participants[interposer].position).toEqual({
        x: 5,
        y: 0,
      });
      expect(
        success.value.session?.participants[ally].temporaryModifiers,
      ).toEqual([]);
      expect(success.value.state.directAttackVisibility).toEqual([
        expect.objectContaining({ attackerId: ally, targetId: offense }),
      ]);
      const afterClaim = JSON.parse(storage.get("midnight-local-encounters")!) as EncounterDocument[];
      expect(afterClaim.find(({ id }) => id === created.id)?.state.directAttackVisibility).toEqual([
        expect.objectContaining({ attackerId: ally, targetId: offense }),
      ]);
      storage.set("midnight-local-encounters", JSON.stringify(afterClaim, null, 2));
      resetLocalEncounterRepositoryForTests();
      const returned = await new LocalEncounterRepository("interpose-gm", true).applyEvent(created.id, {
        type: "set-position", participantId: interposer, position: { x: 5, y: 3 },
      });
      expect(returned.state.participants[interposer].position).toEqual({ x: 5, y: 3 });
      expect(getDirectAttackVisibilityModifiers(returned.state, offense, interposer, "ranged", [])).toEqual([]);
      expect(returned.state.directAttackVisibility).toHaveLength(1);
      expect(random).toHaveBeenCalledTimes(2);
    } finally {
      random.mockRestore();
      resetLocalEncounterRepositoryForTests();
      vi.unstubAllGlobals();
    }
  });

  it("switches a verified static array, persists one active member, and executes its rank", async () => {
    const storage = new Map<string, string>();
    vi.stubGlobal("window", { addEventListener: () => undefined });
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });
    const random = vi.spyOn(Math, "random").mockReturnValue(0.85);
    try {
      const ownerId = "static-owner";
      const foeId = "static-foe";
      const actor = complicationCharacterData(ownerId);
      actor.attributes = actor.attributes.map((stat) => ({
        ...stat, value: ["AGI", "LUT"].includes(stat.id) ? 8 : stat.value,
      }));
      const effect = {
        id: "dano", name: "Dano", baseCost: 1, description: "",
        category: "ataque" as const, range: "perto" as const,
        duration: "instantaneo" as const, action: "padrao" as const,
      };
      const power = { id: "base", name: "Pancada", rank: 6, effects: [effect], descriptors: ["energia"], modifiers: [] };
      actor.powers = [{ ...power, alternatives: [{ ...power, id: "alt", name: "Corte", rank: 4 }] }];
      const actorSheet = await new LocalCharacterRepository(ownerId).saveCharacter(actor);
      const foeSheet = await new LocalCharacterRepository(foeId).saveCharacter(complicationCharacterData(foeId));
      const admin = new LocalEncounterRepository("static-admin", true);
      const created = await admin.createEncounter({ title: "Arranjo local", participants: [
        { userId: ownerId, characterId: actorSheet }, { userId: foeId, characterId: foeSheet },
      ] });
      let current = await admin.applyEvent(created.id, { type: "start-encounter" });
      const foe = current.state.initiativeOrder.find((id) => current.state.participants[id]?.userId === foeId)!;
      current = await admin.applyEvent(created.id, { type: "set-position", participantId: current.state.activeParticipantId!, position: { x: 0, y: 0 } });
      current = await admin.applyEvent(created.id, { type: "set-position", participantId: foe, position: { x: 3, y: 4 } });
      const owner = new LocalEncounterRepository(ownerId, false);
      const input = { mode: "static" as const, arrayId: "base", memberId: "alt", encounterVersion: current.version };
      expect((await owner.listDamageAttackOptions(created.id)).attacks.map(({powerId}) => powerId)).toEqual(["scene-ordinary-unarmed", "base"]);
      await expect(new LocalEncounterRepository(foeId, false).allocateDynamicArray(created.id, input)).rejects.toThrow();
      await expect(owner.allocateDynamicArray(created.id, { ...input, encounterVersion: current.version - 1 })).rejects.toThrow(/mudou/);
      const saved = await owner.allocateDynamicArray(created.id, input);
      const same = await owner.allocateDynamicArray(created.id, { ...input, encounterVersion: saved.version });
      expect(same.version).toBe(saved.version);
      const storageKey = "midnight-local-encounters";
      const persisted = JSON.parse(storage.get(storageKey)!);
      storage.set(storageKey, JSON.stringify(persisted, null, 2));
      resetLocalEncounterRepositoryForTests();
      const reopened = new LocalEncounterRepository(ownerId, false);
      expect((await reopened.listDynamicArrayOptions(created.id)).staticArrays[0]).toMatchObject({ activeMemberId: "alt", canSelect: false });
      expect((await reopened.listDamageAttackOptions(created.id)).attacks).toEqual([
        expect.objectContaining({ powerId: "scene-ordinary-unarmed" }),
        expect.objectContaining({ powerId: "alt", rank: 4 }),
      ]);
      await expect(reopened.executeDamageAttack(created.id, { targetId: foe, powerId: "base", effectId: "dano" })).rejects.toThrow();
      const resolved = await reopened.executeDamageAttack(created.id, { targetId: foe, powerId: "alt", effectId: "dano" });
      expect(resolved.summary).toMatchObject({ outcome: "hit", resistance: { difficultyClass: 19 } });
      expect(resolved.encounter.state.staticArraySelections?.[0]?.memberId).toBe("alt");
    } finally {
      random.mockRestore();
      resetLocalEncounterRepositoryForTests();
      vi.unstubAllGlobals();
    }
  });

  it("commits one local Dynamic allocation, preserves it through reload and executes the allocated rank", async () => {
    const storage = new Map<string, string>();
    vi.stubGlobal("window", { addEventListener: () => undefined });
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });
    const random = vi.spyOn(Math, "random").mockReturnValue(0.85);
    try {
      const actorUser = "dynamic-actor";
      const foeUser = "dynamic-foe";
      const actor = complicationCharacterData(actorUser);
      actor.attributes = actor.attributes.map((a) => ({
        ...a,
        value: a.id === "AGI" ? 8 : a.value,
      }));
      const power = {
        id: "dynamic-base",
        name: "Laser",
        rank: 6,
        descriptors: [],
        effects: [
          {
            id: "dano",
            name: "Dano",
            baseCost: 1,
            description: "",
            category: "ataque" as const,
            range: "distancia" as const,
            duration: "instantaneo" as const,
            action: "padrao" as const,
          },
        ],
        modifiers: [
          {
            id: "dynamic",
            modifierId: "efeito-alternativo-dinamico",
            modifier: {
              id: "efeito-alternativo-dinamico",
              name: "Dinâmico",
              isFlat: true,
              costPerRank: 2,
              type: "extra" as const,
              description: "",
            },
          },
        ],
      };
      actor.powers = [
        {
          ...power,
          alternatives: [{ ...power, id: "dynamic-alt", name: "Pulso" }],
        },
      ];
      const actorSheet = await new LocalCharacterRepository(
        actorUser,
      ).saveCharacter(actor);
      const foeSheet = await new LocalCharacterRepository(
        foeUser,
      ).saveCharacter(complicationCharacterData(foeUser));
      const admin = new LocalEncounterRepository("dynamic-admin", true);
      const encounter = await admin.createEncounter({
        title: "Dynamic local",
        participants: [
          { userId: actorUser, characterId: actorSheet },
          { userId: foeUser, characterId: foeSheet },
        ],
      });
      let started = await admin.applyEvent(encounter.id, {
        type: "start-encounter",
      });
      const foe = started.state.initiativeOrder.find(
        (id) => started.state.participants[id]?.userId === foeUser,
      )!;
      started = await admin.applyEvent(encounter.id, {
        type: "set-position",
        participantId: started.state.activeParticipantId!,
        position: { x: 0, y: 0 },
      });
      started = await admin.applyEvent(encounter.id, {
        type: "set-position",
        participantId: foe,
        position: { x: 3, y: 4 },
      });
      const startedSession = started.session!;
      const seedCondition = (conditionId: string) => {
        const session = applySessionEvent(startedSession, {
          type: "apply-condition",
          condition: {
            id: "dynamic-condition",
            participantId: started.state.activeParticipantId!,
            conditionId,
            label: conditionId,
            components: ["action"],
          },
        }).state;
        storage.set(
          "midnight-local-encounters",
          JSON.stringify([{ ...started, session }], null, 2),
        );
        resetLocalEncounterRepositoryForTests();
        return new LocalEncounterRepository(actorUser, false);
      };
      const input = {
        arrayId: "dynamic-base",
        encounterVersion: started.version,
        entries: [{ powerId: "dynamic-alt", effectId: "dano", rank: 3 }],
      };
      random.mockClear();
      for (const conditionId of ["atordoado", "adormecido"]) {
        const restricted = seedCondition(conditionId);
        const saved = storage.get("midnight-local-encounters");
        expect(
          (await restricted.listDynamicArrayOptions(encounter.id)).arrays[0],
        ).toMatchObject({
          canChange: false,
          changeBlockedReason: expect.stringMatching(/ações livres/),
        });
        await expect(
          restricted.allocateDynamicArray(encounter.id, input),
        ).rejects.toThrow(/ações livres/);
        expect(storage.get("midnight-local-encounters")).toBe(saved);
      }
      const owner = seedCondition("tonto");
      expect(
        (await owner.listDynamicArrayOptions(encounter.id)).arrays[0].canChange,
      ).toBe(true);
      const results = await Promise.allSettled([
        owner.allocateDynamicArray(encounter.id, input),
        owner.allocateDynamicArray(encounter.id, input),
      ]);
      expect(results.map(({ status }) => status).sort()).toEqual([
        "fulfilled",
        "rejected",
      ]);
      expect(random).not.toHaveBeenCalled();
      const persisted = JSON.parse(storage.get("midnight-local-encounters")!);
      storage.set(
        "midnight-local-encounters",
        JSON.stringify(persisted, null, 2),
      );
      resetLocalEncounterRepositoryForTests();
      const reloaded = new LocalEncounterRepository(actorUser, false);
      expect(
        (await reloaded.listDynamicArrayOptions(encounter.id)).arrays[0],
      ).toMatchObject({
        entries: input.entries,
        spent: 3,
        canChange: false,
      });
      expect(
        (await reloaded.listDamageAttackOptions(encounter.id)).attacks,
      ).toEqual([
        expect.objectContaining({ powerId: "scene-ordinary-unarmed" }),
        expect.objectContaining({ powerId: "dynamic-alt", rank: 3 }),
      ]);
      const resolved = await reloaded.executeDamageAttack(encounter.id, {
        targetId: foe,
        powerId: "dynamic-alt",
        effectId: "dano",
      });
      expect(resolved.summary).toMatchObject({
        outcome: "hit",
        resistance: { difficultyClass: 18 },
      });
      expect(resolved.encounter.state.dynamicArrayHistory?.[0].entries).toEqual(
        input.entries,
      );
    } finally {
      random.mockRestore();
      resetLocalEncounterRepositoryForTests();
      vi.unstubAllGlobals();
    }
  });

  it("persists the Power Attack tradeoff and Damage consequences locally", async () => {
    const storage = new Map<string, string>();
    vi.stubGlobal("window", { addEventListener: () => undefined });
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });
    const random = vi.spyOn(Math, "random").mockReturnValue(0.7);

    try {
      const actorUserId = "power-attack-owner";
      const targetUserId = "power-attack-target";
      const actorData = complicationCharacterData(actorUserId);
      actorData.attributes = actorData.attributes.map((attribute) => ({
        ...attribute,
        value: attribute.id === "AGI" ? 5 : attribute.id === "DES" ? 6 : 0,
      }));
      actorData.advantages = [
        {
          id: "advantage-power-attack",
          advantageId: "ataque_poderoso",
          ranks: 1,
        },
      ];
      actorData.powers = [
        {
          id: "blast",
          name: "Rajada",
          rank: 5,
          descriptors: [],
          modifiers: [],
          effects: [
            {
              id: "dano",
              name: "Dano",
              baseCost: 1,
              description: "",
              category: "ataque",
              action: "padrao",
              range: "distancia",
              duration: "instantaneo",
            },
          ],
        },
      ];
      const targetData = complicationCharacterData(targetUserId);
      const actorCharacterId = await new LocalCharacterRepository(
        actorUserId,
      ).saveCharacter(actorData);
      const targetCharacterId = await new LocalCharacterRepository(
        targetUserId,
      ).saveCharacter(targetData);

      const admin = new LocalEncounterRepository("power-attack-admin", true);
      const created = await admin.createEncounter({
        title: "Ataque Poderoso local",
        participants: [
          { userId: actorUserId, characterId: actorCharacterId },
          { userId: targetUserId, characterId: targetCharacterId },
        ],
      });
      const actorId = created.state.initiativeOrder.find(
        (participantId) =>
          created.state.participants[participantId]?.userId === actorUserId,
      );
      const targetId = created.state.initiativeOrder.find(
        (participantId) =>
          created.state.participants[participantId]?.userId === targetUserId,
      );
      if (!actorId || !targetId)
        throw new Error("Encounter participants missing");
      const started = await admin.applyEvent(created.id, {
        type: "start-encounter",
      });
      expect(started.state.activeParticipantId).toBe(actorId);

      const owner = new LocalEncounterRepository(actorUserId, false);
      await admin.applyEvent(created.id, {
        type: "set-position",
        participantId: actorId,
        position: { x: 0, y: 0 },
      });
      await admin.applyEvent(created.id, {
        type: "set-position",
        participantId: targetId,
        position: { x: 501, y: 0 },
      });
      const savedBefore = storage.get("midnight-local-encounters");
      const rollsBefore = random.mock.calls.length;
      await expect(
        owner.executeDamageAttack(created.id, {
          powerId: "blast",
          effectId: "dano",
          targetId,
          powerAttackPenalty: 5,
        }),
      ).rejects.toThrow(/fora de alcance/);
      expect(storage.get("midnight-local-encounters")).toBe(savedBefore);
      expect(random.mock.calls.length).toBe(rollsBefore);
      await admin.applyEvent(created.id, {
        type: "set-position",
        participantId: targetId,
        position: { x: 125, y: 0 },
      });
      const result = await owner.executeDamageAttack(created.id, {
        powerId: "blast",
        effectId: "dano",
        targetId,
        powerAttackPenalty: 5,
      });

      expect(result.summary).toMatchObject({
        powerAttackPenalty: 5,
        effectiveDamageRank: 10,
        outcome: "hit",
        resistance: { difficultyClass: 25 },
      });
      const saved = JSON.parse(
        storage.get("midnight-local-encounters") ?? "[]",
      ) as EncounterDocument[];
      const persisted = saved.find((document) => document.id === created.id);
      expect(persisted?.version).toBe(result.encounter.version);
      expect(persisted?.state.participants[actorId]).toMatchObject({
        powerAttackManeuver: { penalty: 5 },
      });
      expect(persisted?.state.actionsByParticipant[actorId]?.standard).toBe(0);
      expect(
        persisted?.session?.participants[targetId]?.conditions.length,
      ).toBeGreaterThan(0);

      resetLocalEncounterRepositoryForTests();
      const reloadedOwner = new LocalEncounterRepository(actorUserId, false);
      await expect(
        reloadedOwner.listDamageAttackOptions(created.id),
      ).resolves.toMatchObject({ activePowerAttackPenalty: 5 });
    } finally {
      random.mockRestore();
      resetLocalEncounterRepositoryForTests();
      vi.unstubAllGlobals();
    }
  });

  it("persists a Multiattack Power Attack posture locally and restores it in Damage options", async () => {
    const storage = new Map<string, string>();
    vi.stubGlobal("window", { addEventListener: () => undefined });
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });
    const random = vi.spyOn(Math, "random").mockReturnValue(0.7);

    try {
      const actorUserId = "multiattack-power-attack-owner";
      const firstTargetUserId = "multiattack-power-attack-target-1";
      const secondTargetUserId = "multiattack-power-attack-target-2";
      const actorData = complicationCharacterData(actorUserId);
      actorData.attributes = actorData.attributes.map((attribute) => ({
        ...attribute,
        value: attribute.id === "AGI" ? 5 : attribute.id === "DES" ? 6 : 0,
      }));
      actorData.powers = [
        {
          id: "multi-blast",
          name: "Rajada múltipla",
          rank: 5,
          descriptors: [],
          modifiers: [
            {
              id: "multiattack-1",
              modifierId: "multiataque",
              modifier: {
                id: "multiataque",
                name: "Multiataque",
                type: "extra",
                costPerRank: 1,
                description: "Atinge múltiplos alvos.",
              },
            },
          ],
          effects: [
            {
              id: "dano",
              name: "Dano",
              baseCost: 1,
              description: "Dano físico",
              category: "ataque",
              action: "padrao",
              range: "distancia",
              duration: "instantaneo",
            },
          ],
        },
      ];
      const actorCharacterId = await new LocalCharacterRepository(
        actorUserId,
      ).saveCharacter(actorData);
      const firstTargetCharacterId = await new LocalCharacterRepository(
        firstTargetUserId,
      ).saveCharacter(complicationCharacterData(firstTargetUserId));
      const secondTargetData = complicationCharacterData(secondTargetUserId);
      secondTargetData.attributes = secondTargetData.attributes.map(
        (attribute) => ({
          ...attribute,
          value: attribute.id === "AGI" ? 1 : 0,
        }),
      );
      const secondTargetCharacterId = await new LocalCharacterRepository(
        secondTargetUserId,
      ).saveCharacter(secondTargetData);

      const admin = new LocalEncounterRepository("multiattack-pa-admin", true);
      const created = await admin.createEncounter({
        title: "Multiattack com Ataque Poderoso",
        participants: [
          { userId: actorUserId, characterId: actorCharacterId },
          { userId: firstTargetUserId, characterId: firstTargetCharacterId },
          { userId: secondTargetUserId, characterId: secondTargetCharacterId },
        ],
      });
      const participantIdFor = (userId: string) =>
        created.state.initiativeOrder.find(
          (participantId) =>
            created.state.participants[participantId]?.userId === userId,
        );
      const actorId = participantIdFor(actorUserId);
      const firstTargetId = participantIdFor(firstTargetUserId);
      const secondTargetId = participantIdFor(secondTargetUserId);
      if (!actorId || !firstTargetId || !secondTargetId) {
        throw new Error("Encounter participants missing");
      }
      const started = await admin.applyEvent(created.id, {
        type: "start-encounter",
      });
      expect(started.state.activeParticipantId).toBe(actorId);

      const owner = new LocalEncounterRepository(actorUserId, false);
      const result = await owner.executeDamageAttack(created.id, {
        powerId: "multi-blast",
        effectId: "dano",
        targetIds: [firstTargetId, secondTargetId],
        mode: "multiattack",
        powerAttackPenalty: 1,
      });

      expect(result.summary).toMatchObject({
        mode: "multiattack",
        powerAttackPenalty: 1,
        effectiveDamageRank: 6,
        targetIds: [firstTargetId, secondTargetId],
      });
      const saved = JSON.parse(
        storage.get("midnight-local-encounters") ?? "[]",
      ) as EncounterDocument[];
      const persisted = saved.find((document) => document.id === created.id);
      expect(persisted?.version).toBe(result.encounter.version);
      expect(persisted?.state.participants[actorId]).toMatchObject({
        powerAttackManeuver: { penalty: 1 },
      });
      expect(persisted?.state.actionsByParticipant[actorId]?.standard).toBe(0);

      resetLocalEncounterRepositoryForTests();
      const reloadedOwner = new LocalEncounterRepository(actorUserId, false);
      await expect(
        reloadedOwner.listDamageAttackOptions(created.id),
      ).resolves.toMatchObject({ activePowerAttackPenalty: 1 });
    } finally {
      random.mockRestore();
      resetLocalEncounterRepositoryForTests();
      vi.unstubAllGlobals();
    }
  });
});

describe("Power Attack Split local persistence", () => {
  it("persists a Split Power Attack budget and reloads its posture without partial invalid writes", async () => {
    const storage = new Map<string, string>();
    vi.stubGlobal("window", { addEventListener: () => undefined });
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });
    const random = vi.spyOn(Math, "random").mockReturnValue(0.7);
    try {
      const actorUserId = "split-pa-owner";
      const targetUserIds = ["split-pa-target-1", "split-pa-target-2"];
      const actorData = complicationCharacterData(actorUserId);
      actorData.attributes = actorData.attributes.map((attribute) => ({
        ...attribute,
        value: ["AGI", "LUT"].includes(attribute.id) ? 5 : attribute.id === "DES" ? 6 : 0,
      }));
      actorData.powers = [
        {
          id: "split-blast",
          name: "Rajada dividida",
          rank: 5,
          descriptors: [],
          modifiers: [
            {
              id: "split-1",
              modifierId: "dividido",
              modifier: {
                id: "dividido",
                name: "Dividido",
                type: "extra",
                costPerRank: 1,
                isFlat: true,
                description: "Divide a graduação entre alvos.",
              },
            },
          ],
          effects: [
            {
              id: "dano",
              name: "Dano",
              baseCost: 1,
              description: "",
              category: "ataque",
              action: "padrao",
              range: "distancia",
              duration: "instantaneo",
            },
          ],
        },
      ];
      actorData.powers.push({ ...actorData.powers[0], id: "direct-blast", modifiers: [] });
      const actorCharacterId = await new LocalCharacterRepository(
        actorUserId,
      ).saveCharacter(actorData);
      const targets = await Promise.all(
        targetUserIds.map(async (userId, index) => {
          const data = complicationCharacterData(userId);
          data.attributes = data.attributes.map((attribute) => ({
            ...attribute,
            value: attribute.id === "AGI" ? index : attribute.value,
          }));
          return {
            userId,
            characterId: await new LocalCharacterRepository(
              userId,
            ).saveCharacter(data),
          };
        }),
      );
      const admin = new LocalEncounterRepository("split-pa-admin", true);
      const created = await admin.createEncounter({
        title: "Split com Ataque Poderoso",
        participants: [
          { userId: actorUserId, characterId: actorCharacterId },
          ...targets,
        ],
      });
      const actorId = created.state.initiativeOrder.find(
        (id) => created.state.participants[id].userId === actorUserId,
      );
      const targetIds = targetUserIds.map((userId) =>
        created.state.initiativeOrder.find(
          (id) => created.state.participants[id].userId === userId,
        ),
      );
      if (!actorId || targetIds.some((id) => !id))
        throw new Error("Encounter participants missing");
      expect(actorId).not.toBe(actorUserId);
      const started = await admin.applyEvent(created.id, {
        type: "start-encounter",
      });
      expect(started.state.activeParticipantId).toBe(actorId);
      const owner = new LocalEncounterRepository(actorUserId, false);
      const input = {
        powerId: "split-blast",
        effectId: "dano",
        mode: "split" as const,
        targetIds: targetIds as string[],
        targetRanks: [3, 4],
        powerAttackPenalty: 2,
      };
      const savedBefore = storage.get("midnight-local-encounters");
      const callsBefore = random.mock.calls.length;
      await expect(
        owner.executeDamageAttack(created.id, {
          ...input,
          powerAttackPenalty: 3,
          targetRanks: [4, 4],
        }),
      ).rejects.toThrow(/Power Attack/);
      expect(storage.get("midnight-local-encounters")).toBe(savedBefore);
      expect(random.mock.calls.length).toBe(callsBefore);
      await admin.applyEvent(created.id, {
        type: "set-position", participantId: actorId, position: { x: 0, y: 0 },
      });
      const positioned = await admin.applyEvent(created.id, {
        type: "set-position", participantId: targetIds[0]!, position: { x: 10, y: 0 },
      });
      const defended = await owner.executeDamageAttack(created.id, {
        powerId: "direct-blast",
        effectId: "dano",
        targetId: targetIds[0]!,
        attackTradeoff: { maneuver: "defensive", amount: 2 },
        attackTradeoffVersion: positioned.version,
      });
      expect(defended.encounter.session?.participants[actorId].attackTradeoffStance).toEqual({
        maneuver: "defensive", amount: 2,
      });
      await owner.applyEvent(created.id, {
        type: "use-extra-effort-action", participantId: actorId, round: 1,
      });
      const defendedSaved = storage.get("midnight-local-encounters");
      const defendedCalls = random.mock.calls.length;
      await expect(owner.executeDamageAttack(created.id, input)).rejects.toThrow(/manobra continua ativa/);
      expect(storage.get("midnight-local-encounters")).toBe(defendedSaved);
      expect(random.mock.calls.length).toBe(defendedCalls);
      for (let i = 0; i < 3; i++)
        await admin.applyEvent(created.id, { type: "advance-turn" });
      const result = await owner.executeDamageAttack(created.id, input);
      expect(result.summary).toMatchObject({
        mode: "split",
        powerAttackPenalty: 2,
        effectiveDamageRank: 7,
        targetRanks: [3, 4],
      });
      const saved = JSON.parse(
        storage.get("midnight-local-encounters") ?? "[]",
      ) as EncounterDocument[];
      const persisted = saved.find((item) => item.id === created.id);
      expect(
        persisted?.state.participants[actorId].powerAttackManeuver,
      ).toEqual({ penalty: 2 });
      expect(persisted?.state.actionsByParticipant[actorId].standard).toBe(0);
      expect(persisted?.version).toBe(result.encounter.version);
      resetLocalEncounterRepositoryForTests();
      await expect(
        new LocalEncounterRepository(
          actorUserId,
          false,
        ).listDamageAttackOptions(created.id),
      ).resolves.toMatchObject({ activePowerAttackPenalty: 2 });
    } finally {
      random.mockRestore();
      resetLocalEncounterRepositoryForTests();
      vi.unstubAllGlobals();
    }
  });

  it("persists Power Attack through the direct local Affliction path", async () => {
    const storage = new Map<string, string>();
    vi.stubGlobal("window", { addEventListener: () => undefined });
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });
    const actorUserId = "affliction-pa-actor";
    const targetUserId = "affliction-pa-target";
    const actorData = complicationCharacterData(actorUserId);
    actorData.attributes = actorData.attributes.map((attribute) => ({
      ...attribute,
      value:
        attribute.id === "DES"
          ? 4
          : attribute.id === "AGI"
            ? 5
            : attribute.value,
    }));
    actorData.powers = [
      {
        id: "stun",
        name: "Pulso Neural",
        rank: 5,
        descriptors: [],
        modifiers: [],
        effects: [
          {
            id: "aflicao",
            name: "Aflição",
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
      },
    ];
    const targetData = complicationCharacterData(targetUserId);
    const random = vi.spyOn(Math, "random").mockReturnValue(0.7);

    try {
      const actorCharacterId = await new LocalCharacterRepository(
        actorUserId,
      ).saveCharacter(actorData);
      const targetCharacterId = await new LocalCharacterRepository(
        targetUserId,
      ).saveCharacter(targetData);
      const admin = new LocalEncounterRepository("affliction-pa-admin", true);
      const created = await admin.createEncounter({
        title: "Aflição com Ataque Poderoso",
        participants: [
          { userId: actorUserId, characterId: actorCharacterId },
          { userId: targetUserId, characterId: targetCharacterId },
        ],
      });
      const actorId = created.state.initiativeOrder.find(
        (id) => created.state.participants[id].userId === actorUserId,
      );
      const targetId = created.state.initiativeOrder.find(
        (id) => created.state.participants[id].userId === targetUserId,
      );
      if (!actorId || !targetId)
        throw new Error("Encounter participants missing");
      expect(actorId).not.toBe(actorUserId);
      const started = await admin.applyEvent(created.id, {
        type: "start-encounter",
      });
      expect(started.state.activeParticipantId).toBe(actorId);
      const owner = new LocalEncounterRepository(actorUserId, false);
      const input = {
        powerId: "stun",
        effectId: "aflicao",
        targetId,
        powerAttackPenalty: 2,
      };
      const storedBefore = storage.get("midnight-local-encounters");
      const callsBefore = random.mock.calls.length;
      await expect(
        owner.executeAfflictionAttack(created.id, {
          ...input,
          powerAttackPenalty: 3,
        }),
      ).rejects.toThrow(/Power Attack/);
      expect(storage.get("midnight-local-encounters")).toBe(storedBefore);
      expect(random.mock.calls.length).toBe(callsBefore);

      const result = await owner.executeAfflictionAttack(created.id, input);
      expect(result.summary).toMatchObject({
        powerAttackPenalty: 2,
        effectiveAfflictionRank: 7,
        resistance: { difficultyClass: 17 },
      });
      const saved = JSON.parse(
        storage.get("midnight-local-encounters") ?? "[]",
      ) as EncounterDocument[];
      const persisted = saved.find((item) => item.id === created.id);
      expect(
        persisted?.state.participants[actorId].powerAttackManeuver,
      ).toEqual({ penalty: 2 });
      expect(persisted?.state.actionsByParticipant[actorId].standard).toBe(0);
      expect(
        persisted?.state.afflictionRecoverySchedule?.pending[0]?.request
          .difficulty?.value,
      ).toBe(17);
      resetLocalEncounterRepositoryForTests();
      await expect(
        new LocalEncounterRepository(
          actorUserId,
          false,
        ).listAfflictionAttackOptions(created.id),
      ).resolves.toMatchObject({
        activePowerAttackPenalty: 2,
        maxPowerAttackPenalty: 2,
      });
    } finally {
      random.mockRestore();
      resetLocalEncounterRepositoryForTests();
      vi.unstubAllGlobals();
    }
  });
});

describe("local direct Weaken Power Attack persistence", () => {
  it("persists defense-target Weaken loss and reloads posture without writes on rejection", async () => {
    const storage = new Map<string, string>();
    vi.stubGlobal("window", { addEventListener: () => undefined });
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });
    const actorUserId = "weaken-pa-actor",
      targetUserId = "weaken-pa-target";
    const actorData = complicationCharacterData(actorUserId);
    actorData.attributes = actorData.attributes.map((attribute) => ({
      ...attribute,
      value:
        attribute.id === "LUT"
          ? 4
          : attribute.id === "AGI"
            ? 5
            : attribute.value,
    }));
    actorData.powers = [
      {
        id: "drain",
        name: "Dreno de força",
        rank: 5,
        descriptors: [],
        modifiers: [],
        effects: [
          {
            id: "enfraquecer",
            name: "Enfraquecer",
            baseCost: 1,
            description: "",
            category: "ataque",
            action: "padrao",
            range: "perto",
            duration: "instantaneo",
          },
        ],
        effectOptions: {
          enfraquecer: {
            enfraquecerResistencia: "fortitude",
            enfraquecerAlvo: "esquiva",
          },
        },
      },
    ];
    const targetData = complicationCharacterData(targetUserId);
    targetData.defenses = {
      aparar: 0,
      esquiva: 2,
      fortitude: 0,
      resistencia: 0,
      vontade: 0,
    };
    const random = vi.spyOn(Math, "random").mockReturnValue(0.7);
    try {
      const actorCharacterId = await new LocalCharacterRepository(
        actorUserId,
      ).saveCharacter(actorData);
      const targetCharacterId = await new LocalCharacterRepository(
        targetUserId,
      ).saveCharacter(targetData);
      const admin = new LocalEncounterRepository("weaken-pa-admin", true);
      const created = await admin.createEncounter({
        title: "Enfraquecer com Ataque Poderoso",
        participants: [
          { userId: actorUserId, characterId: actorCharacterId },
          { userId: targetUserId, characterId: targetCharacterId },
        ],
      });
      const actorId = created.state.initiativeOrder.find(
        (id) => created.state.participants[id].userId === actorUserId,
      );
      const targetId = created.state.initiativeOrder.find(
        (id) => created.state.participants[id].userId === targetUserId,
      );
      if (!actorId || !targetId)
        throw new Error("Encounter participants missing");
      expect(actorId).not.toBe(actorUserId);
      expect(
        (await admin.applyEvent(created.id, { type: "start-encounter" })).state
          .activeParticipantId,
      ).toBe(actorId);
      const owner = new LocalEncounterRepository(actorUserId, false);
      const input = {
        powerId: "drain",
        effectId: "enfraquecer",
        targetId,
        powerAttackPenalty: 2,
      };
      const before = storage.get("midnight-local-encounters"),
        callsBefore = random.mock.calls.length;
      await expect(
        owner.executeWeakenAttack(created.id, {
          ...input,
          powerAttackPenalty: 3,
        }),
      ).rejects.toThrow(/Power Attack/);
      expect(storage.get("midnight-local-encounters")).toBe(before);
      expect(random.mock.calls.length).toBe(callsBefore);
      random.mockReturnValueOnce(0.7).mockReturnValueOnce(0);
      const result = await owner.executeWeakenAttack(created.id, input);
      expect(result.summary).toMatchObject({
        powerAttackPenalty: 2,
        effectiveWeakenRank: 7,
        resistance: { difficultyClass: 17 },
        lostPoints: 2,
        target: { traitId: "esquiva", weakenedPoints: 2, weakenedMaximum: 7 },
      });
      const saved = JSON.parse(
        storage.get("midnight-local-encounters") ?? "[]",
      ) as EncounterDocument[];
      const persisted = saved.find((item) => item.id === created.id);
      expect(
        persisted?.state.participants[actorId].powerAttackManeuver,
      ).toEqual({ penalty: 2 });
      expect(persisted?.state.actionsByParticipant[actorId].standard).toBe(0);
      expect(persisted?.session?.participants[targetId].weakenedTraits).toEqual(
        [
          expect.objectContaining({
            traitId: "esquiva",
            points: 2,
            maximum: 7,
          }),
        ],
      );
      expect(actorData.powers[0].rank).toBe(5);
      resetLocalEncounterRepositoryForTests();
      await expect(
        new LocalEncounterRepository(
          actorUserId,
          false,
        ).listWeakenAttackOptions(created.id),
      ).resolves.toMatchObject({
        activePowerAttackPenalty: 2,
        maxPowerAttackPenalty: 2,
      });
    } finally {
      random.mockRestore();
      resetLocalEncounterRepositoryForTests();
      vi.unstubAllGlobals();
    }
  });
});

describe("local Weaken Multiattack Power Attack persistence", () => {
  it("persists R+N weakening and locked posture, then reloads Multiattack options", async () => {
    const storage = new Map<string, string>();
    vi.stubGlobal("window", { addEventListener: () => undefined });
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });
    const actorUserId = "weaken-multi-pa-actor";
    const targetUserIds = [
      "weaken-multi-pa-target-1",
      "weaken-multi-pa-target-2",
    ];
    const actorData = complicationCharacterData(actorUserId);
    actorData.attributes = actorData.attributes.map((attribute) => ({
      ...attribute,
      value: attribute.id === "LUT" ? 5 : attribute.value,
    }));
    actorData.powers = [
      {
        id: "weaken-multi",
        name: "Dreno em rajada",
        rank: 5,
        descriptors: [],
        modifiers: [
          {
            id: "multiattack-1",
            modifierId: "multiataque",
            modifier: {
              id: "multiataque",
              name: "Multiataque",
              type: "extra",
              costPerRank: 1,
              description: "",
            },
          },
        ],
        effects: [
          {
            id: "enfraquecer",
            name: "Enfraquecer",
            baseCost: 1,
            description: "",
            category: "ataque",
            action: "padrao",
            range: "perto",
            duration: "instantaneo",
          },
        ],
        effectOptions: {
          enfraquecer: {
            enfraquecerResistencia: "fortitude",
            enfraquecerAlvo: "forca",
          },
        },
      },
    ];
    let random: { mockRestore: () => void } | undefined;
    try {
      const actorCharacterId = await new LocalCharacterRepository(
        actorUserId,
      ).saveCharacter(actorData);
      const targetCharacterIds = await Promise.all(
        targetUserIds.map((userId) =>
          new LocalCharacterRepository(userId).saveCharacter(
            complicationCharacterData(userId),
          ),
        ),
      );
      const admin = new LocalEncounterRepository("weaken-multi-pa-admin", true);
      const created = await admin.createEncounter({
        title: "Weaken Multiattack Power Attack",
        participants: [
          { userId: actorUserId, characterId: actorCharacterId },
          ...targetUserIds.map((userId, index) => ({
            userId,
            characterId: targetCharacterIds[index],
          })),
        ],
      });
      const actorId = created.state.initiativeOrder.find(
        (id) => created.state.participants[id].userId === actorUserId,
      );
      const targetIds = targetUserIds.map((userId) =>
        created.state.initiativeOrder.find(
          (id) => created.state.participants[id].userId === userId,
        ),
      );
      if (!actorId || targetIds.some((id) => !id))
        throw new Error("Encounter participants missing");
      let started = await admin.applyEvent(created.id, {
        type: "start-encounter",
      });
      for (
        let turn = 0;
        started.state.activeParticipantId !== actorId &&
        turn < created.state.initiativeOrder.length;
        turn += 1
      ) {
        started = await admin.applyEvent(created.id, { type: "advance-turn" });
      }
      expect(started.state.activeParticipantId).toBe(actorId);
      const owner = new LocalEncounterRepository(actorUserId, false);
      random = vi
        .spyOn(Math, "random")
        .mockReturnValueOnce(0.99)
        .mockReturnValueOnce(0.99)
        .mockReturnValueOnce(0)
        .mockReturnValueOnce(0);
      const result = await owner.executeWeakenAttack(created.id, {
        mode: "multiattack",
        powerId: "weaken-multi",
        effectId: "enfraquecer",
        targetIds: targetIds as string[],
        powerAttackPenalty: 2,
      });
      expect(result.summary).toMatchObject({
        mode: "multiattack",
        powerAttackPenalty: 2,
        effectiveWeakenRank: 7,
        attacks: [
          { targetId: targetIds[0], target: { weakenedMaximum: 7 } },
          { targetId: targetIds[1], target: { weakenedMaximum: 7 } },
        ],
      });
      const saved = JSON.parse(
        storage.get("midnight-local-encounters") ?? "[]",
      ) as EncounterDocument[];
      const persisted = saved.find((item) => item.id === created.id);
      expect(
        persisted?.state.participants[actorId].powerAttackManeuver,
      ).toEqual({ penalty: 2 });
      expect(persisted?.state.actionsByParticipant[actorId].standard).toBe(0);
      expect(
        persisted?.session?.participants[targetIds[0]!].weakenedTraits?.[0]
          ?.maximum,
      ).toBe(7);
      expect(actorData.powers[0].rank).toBe(5);
      expect(random).toHaveBeenCalledTimes(4);
      resetLocalEncounterRepositoryForTests();
      await expect(
        new LocalEncounterRepository(
          actorUserId,
          false,
        ).listWeakenAttackOptions(created.id),
      ).resolves.toMatchObject({
        activePowerAttackPenalty: 2,
        maxPowerAttackPenalty: 2,
      });
    } finally {
      random?.mockRestore();
      resetLocalEncounterRepositoryForTests();
      vi.unstubAllGlobals();
    }
  });
});

describe("local Weaken Split Power Attack persistence", () => {
  it("persists R+N parcels and reloads the locked Split posture", async () => {
    const storage = new Map<string, string>();
    vi.stubGlobal("window", { addEventListener: () => undefined });
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });
    const actorUserId = "weaken-split-pa-actor";
    const targetUserIds = [
      "weaken-split-pa-target-1",
      "weaken-split-pa-target-2",
    ];
    const actorData = complicationCharacterData(actorUserId);
    actorData.attributes = actorData.attributes.map((attribute) => ({
      ...attribute,
      value: attribute.id === "LUT" ? 5 : attribute.value,
    }));
    actorData.powers = [
      {
        id: "weaken-split",
        name: "Dreno dividido",
        rank: 5,
        descriptors: [],
        modifiers: [
          {
            id: "split-weaken-1",
            modifierId: "dividido",
            modifier: {
              id: "dividido",
              name: "Dividido",
              type: "extra",
              costPerRank: 1,
              isFlat: true,
              description: "Divide o efeito entre alvos.",
            },
          },
        ],
        effects: [
          {
            id: "enfraquecer",
            name: "Enfraquecer",
            baseCost: 1,
            description: "",
            category: "ataque",
            action: "padrao",
            range: "perto",
            duration: "instantaneo",
          },
        ],
        effectOptions: {
          enfraquecer: {
            enfraquecerResistencia: "fortitude",
            enfraquecerAlvo: "forca",
          },
        },
      },
    ];
    let restoreRandom = () => {};

    try {
      const actorCharacterId = await new LocalCharacterRepository(
        actorUserId,
      ).saveCharacter(actorData);
      const targetCharacterIds = await Promise.all(
        targetUserIds.map((userId) =>
          new LocalCharacterRepository(userId).saveCharacter(
            complicationCharacterData(userId),
          ),
        ),
      );
      const admin = new LocalEncounterRepository("weaken-split-pa-admin", true);
      const created = await admin.createEncounter({
        title: "Weaken Split Power Attack",
        participants: [
          { userId: actorUserId, characterId: actorCharacterId },
          ...targetUserIds.map((userId, index) => ({
            userId,
            characterId: targetCharacterIds[index],
          })),
        ],
      });
      const actorId = created.state.initiativeOrder.find(
        (id) => created.state.participants[id].userId === actorUserId,
      );
      const targetIds = targetUserIds.map((userId) =>
        created.state.initiativeOrder.find(
          (id) => created.state.participants[id].userId === userId,
        ),
      );
      if (!actorId || targetIds.some((id) => !id))
        throw new Error("Encounter participants missing");
      let started = await admin.applyEvent(created.id, {
        type: "start-encounter",
      });
      for (
        let turn = 0;
        started.state.activeParticipantId !== actorId &&
        turn < created.state.initiativeOrder.length;
        turn += 1
      ) {
        started = await admin.applyEvent(created.id, { type: "advance-turn" });
      }
      expect(started.state.activeParticipantId).toBe(actorId);
      const random = vi.spyOn(Math, "random");
      restoreRandom = () => random.mockRestore();

      const owner = new LocalEncounterRepository(actorUserId, false);
      const input = {
        mode: "split" as const,
        powerId: "weaken-split",
        effectId: "enfraquecer",
        targetIds: targetIds as string[],
        targetRanks: [3, 4],
        powerAttackPenalty: 2,
      };
      const savedBefore = storage.get("midnight-local-encounters");
      await expect(
        owner.executeWeakenAttack(created.id, {
          ...input,
          targetRanks: [4, 4],
        }),
      ).rejects.toThrow(/rank/i);
      expect(storage.get("midnight-local-encounters")).toBe(savedBefore);
      expect(random).not.toHaveBeenCalled();

      random
        .mockReturnValueOnce(0.99)
        .mockReturnValueOnce(0)
        .mockReturnValueOnce(0);
      const result = await owner.executeWeakenAttack(created.id, input);
      expect(result.summary).toMatchObject({
        mode: "split",
        powerAttackPenalty: 2,
        effectiveWeakenRank: 7,
        targetRanks: [3, 4],
        attacks: [
          { targetId: targetIds[0], rank: 3, outcome: "hit" },
          { targetId: targetIds[1], rank: 4, outcome: "hit" },
        ],
      });
      const saved = JSON.parse(
        storage.get("midnight-local-encounters") ?? "[]",
      ) as EncounterDocument[];
      const persisted = saved.find((item) => item.id === created.id);
      expect(
        persisted?.state.participants[actorId].powerAttackManeuver,
      ).toEqual({ penalty: 2 });
      expect(persisted?.state.actionsByParticipant[actorId].standard).toBe(0);
      expect(
        persisted?.session?.participants[targetIds[0]!].weakenedTraits?.[0]
          ?.maximum,
      ).toBe(3);
      expect(
        persisted?.session?.participants[targetIds[1]!].weakenedTraits?.[0]
          ?.maximum,
      ).toBe(4);
      expect(actorData.powers[0].rank).toBe(5);
      expect(random).toHaveBeenCalledTimes(3);
      resetLocalEncounterRepositoryForTests();
      await expect(
        new LocalEncounterRepository(
          actorUserId,
          false,
        ).listWeakenAttackOptions(created.id),
      ).resolves.toMatchObject({
        activePowerAttackPenalty: 2,
        splits: [expect.objectContaining({ powerId: "weaken-split" })],
      });
    } finally {
      restoreRandom();
      resetLocalEncounterRepositoryForTests();
      vi.unstubAllGlobals();
    }
  });
});

describe("local Affliction Multiattack Power Attack persistence", () => {
  it("persists R+N and posture, then reloads the active Multiattack option", async () => {
    const storage = new Map<string, string>();
    vi.stubGlobal("window", { addEventListener: () => undefined });
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });
    const actorUserId = "affliction-multi-pa-actor";
    const targetUserIds = [
      "affliction-multi-pa-target-1",
      "affliction-multi-pa-target-2",
    ];
    const actorData = complicationCharacterData(actorUserId);
    actorData.attributes = actorData.attributes.map((attribute) => ({
      ...attribute,
      value: attribute.id === "DES" ? 4 : attribute.value,
    }));
    actorData.powers = [
      {
        id: "affliction-multi",
        name: "Pulso Neural em rajada",
        rank: 5,
        descriptors: [],
        modifiers: [
          {
            id: "multiattack-1",
            modifierId: "multiataque",
            modifier: {
              id: "multiataque",
              name: "Multiataque",
              type: "extra",
              costPerRank: 1,
              description: "Atinge múltiplos alvos.",
            },
          },
        ],
        effects: [
          {
            id: "aflicao",
            name: "Aflição",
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
      },
    ];
    const targetData = targetUserIds.map(complicationCharacterData);
    let restoreRandom = () => {};

    try {
      const actorCharacterId = await new LocalCharacterRepository(
        actorUserId,
      ).saveCharacter(actorData);
      const targetCharacterIds = await Promise.all(
        targetUserIds.map((userId, index) =>
          new LocalCharacterRepository(userId).saveCharacter(targetData[index]),
        ),
      );
      const admin = new LocalEncounterRepository(
        "affliction-multi-pa-admin",
        true,
      );
      const created = await admin.createEncounter({
        title: "Affliction Multiattack Power Attack",
        participants: [
          { userId: actorUserId, characterId: actorCharacterId },
          ...targetUserIds.map((userId, index) => ({
            userId,
            characterId: targetCharacterIds[index],
          })),
        ],
      });
      const actorId = created.state.initiativeOrder.find(
        (id) => created.state.participants[id].userId === actorUserId,
      );
      const targetIds = targetUserIds.map((userId) =>
        created.state.initiativeOrder.find(
          (id) => created.state.participants[id].userId === userId,
        ),
      );
      if (!actorId || targetIds.some((id) => !id)) {
        throw new Error("Encounter participants missing");
      }
      let started = await admin.applyEvent(created.id, {
        type: "start-encounter",
      });
      for (
        let turn = 0;
        started.state.activeParticipantId !== actorId &&
        turn < created.state.initiativeOrder.length;
        turn += 1
      ) {
        started = await admin.applyEvent(created.id, { type: "advance-turn" });
      }
      expect(started.state.activeParticipantId).toBe(actorId);

      const random = vi
        .spyOn(Math, "random")
        .mockReturnValueOnce(0.99)
        .mockReturnValueOnce(0.99)
        .mockReturnValueOnce(0.35)
        .mockReturnValueOnce(0.35);
      restoreRandom = () => random.mockRestore();
      const owner = new LocalEncounterRepository(actorUserId, false);
      const input = {
        mode: "multiattack" as const,
        powerId: "affliction-multi",
        effectId: "aflicao",
        targetIds: targetIds as string[],
        powerAttackPenalty: 1,
      } as Parameters<typeof owner.executeAfflictionAttack>[1];
      const result = await owner.executeAfflictionAttack(created.id, input);

      expect(result.summary).toMatchObject({
        mode: "multiattack",
        powerAttackPenalty: 1,
        effectiveAfflictionRank: 6,
        attacks: [
          { targetId: targetIds[0], outcome: "hit" },
          { targetId: targetIds[1], outcome: "hit" },
        ],
      });
      const saved = JSON.parse(
        storage.get("midnight-local-encounters") ?? "[]",
      ) as EncounterDocument[];
      const persisted = saved.find((item) => item.id === created.id);
      expect(
        persisted?.state.participants[actorId].powerAttackManeuver,
      ).toEqual({
        penalty: 1,
      });
      expect(persisted?.state.actionsByParticipant[actorId].standard).toBe(0);
      expect(persisted?.state.afflictionRecoverySchedule?.pending).toHaveLength(
        2,
      );
      expect(random).toHaveBeenCalledTimes(4);
      expect(actorData.powers[0].rank).toBe(5);

      resetLocalEncounterRepositoryForTests();
      await expect(
        new LocalEncounterRepository(
          actorUserId,
          false,
        ).listAfflictionAttackOptions(created.id),
      ).resolves.toMatchObject({
        activePowerAttackPenalty: 1,
        multiattacks: [
          expect.objectContaining({ powerId: "affliction-multi" }),
        ],
      });
    } finally {
      restoreRandom();
      resetLocalEncounterRepositoryForTests();
      vi.unstubAllGlobals();
    }
  });
});

describe("local Affliction Split Power Attack persistence", () => {
  it("persists and reloads the Split budget and rejects invalid allocation without a write", async () => {
    const storage = new Map<string, string>();
    vi.stubGlobal("window", { addEventListener: () => undefined });
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });
    let restoreRandom = () => {};

    try {
      const actorUserId = "affliction-split-pa-actor";
      const targetUserIds = [
        "affliction-split-pa-target-1",
        "affliction-split-pa-target-2",
      ];
      const actorData = complicationCharacterData(actorUserId);
      actorData.attributes = actorData.attributes.map((attribute) => ({
        ...attribute,
        value: attribute.id === "DES" ? 4 : attribute.value,
      }));
      actorData.powers = [
        {
          id: "affliction-split",
          name: "Aflição dividida",
          rank: 5,
          descriptors: [],
          modifiers: [
            {
              id: "split-1",
              modifierId: "dividido",
              modifier: {
                id: "dividido",
                name: "Dividido",
                type: "extra",
                costPerRank: 1,
                isFlat: true,
                description: "Divide a graduação entre alvos.",
              },
            },
          ],
          effects: [
            {
              id: "aflicao",
              name: "Aflição",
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
        },
      ];
      const actorCharacterId = await new LocalCharacterRepository(
        actorUserId,
      ).saveCharacter(actorData);
      const targetCharacterIds = await Promise.all(
        targetUserIds.map((userId) => {
          const targetData = complicationCharacterData(userId);
          targetData.defenses = {
            aparar: 0,
            esquiva: 0,
            fortitude: 0,
            resistencia: 0,
            vontade: 0,
          };
          return new LocalCharacterRepository(userId).saveCharacter(targetData);
        }),
      );
      const admin = new LocalEncounterRepository(
        "affliction-split-pa-admin",
        true,
      );
      const created = await admin.createEncounter({
        title: "Affliction Split Power Attack",
        participants: [
          { userId: actorUserId, characterId: actorCharacterId },
          ...targetUserIds.map((userId, index) => ({
            userId,
            characterId: targetCharacterIds[index],
          })),
        ],
      });
      const actorId = created.state.initiativeOrder.find(
        (id) => created.state.participants[id].userId === actorUserId,
      );
      const targetIds = targetUserIds.map((userId) =>
        created.state.initiativeOrder.find(
          (id) => created.state.participants[id].userId === userId,
        ),
      );
      if (!actorId || targetIds.some((id) => !id)) {
        throw new Error("Encounter participants missing");
      }
      let started = await admin.applyEvent(created.id, {
        type: "start-encounter",
      });
      for (
        let turn = 0;
        started.state.activeParticipantId !== actorId &&
        turn < created.state.initiativeOrder.length;
        turn += 1
      ) {
        started = await admin.applyEvent(created.id, { type: "advance-turn" });
      }
      expect(started.state.activeParticipantId).toBe(actorId);

      const random = vi
        .spyOn(Math, "random")
        .mockReturnValueOnce(0.99)
        .mockReturnValueOnce(0.45)
        .mockReturnValueOnce(0.45);
      restoreRandom = () => random.mockRestore();
      const owner = new LocalEncounterRepository(actorUserId, false);
      const input = {
        mode: "split" as const,
        powerId: "affliction-split",
        effectId: "aflicao",
        targetIds: targetIds as string[],
        targetRanks: [3, 4],
        powerAttackPenalty: 2,
      } as Parameters<typeof owner.executeAfflictionAttack>[1];
      const savedBefore = storage.get("midnight-local-encounters");
      const callsBefore = random.mock.calls.length;
      await expect(
        owner.executeAfflictionAttack(created.id, {
          mode: "split",
          powerId: "affliction-split",
          effectId: "aflicao",
          targetIds: targetIds as string[],
          targetRanks: [3, 3],
          powerAttackPenalty: 2,
        }),
      ).rejects.toThrow(/rank/i);
      expect(storage.get("midnight-local-encounters")).toBe(savedBefore);
      expect(random.mock.calls.length).toBe(callsBefore);

      const result = await owner.executeAfflictionAttack(created.id, input);
      expect(result.summary).toMatchObject({
        mode: "split",
        powerAttackPenalty: 2,
        effectiveAfflictionRank: 7,
        targetRanks: [3, 4],
      });
      if (!("mode" in result.summary) || result.summary.mode !== "split") {
        throw new Error("Expected Split summary");
      }
      expect(result.summary.attacks).toMatchObject([
        {
          targetId: targetIds[0],
          rank: 3,
          outcome: "hit",
          appliedStage: 1,
          recoveryScheduled: true,
          resistance: { difficultyClass: 13, outcome: "failed" },
        },
        {
          targetId: targetIds[1],
          rank: 4,
          outcome: "hit",
          appliedStage: 1,
          recoveryScheduled: true,
          resistance: { difficultyClass: 14, outcome: "failed" },
        },
      ]);
      const saved = JSON.parse(
        storage.get("midnight-local-encounters") ?? "[]",
      ) as EncounterDocument[];
      const persisted = saved.find((item) => item.id === created.id);
      expect(
        persisted?.state.participants[actorId].powerAttackManeuver,
      ).toEqual({
        penalty: 2,
      });
      expect(persisted?.state.actionsByParticipant[actorId].standard).toBe(0);
      const recoveryCount =
        result.encounter.state.afflictionRecoverySchedule?.pending.length ?? 0;
      expect(recoveryCount).toBeGreaterThan(0);
      expect(persisted?.state.afflictionRecoverySchedule?.pending).toHaveLength(
        recoveryCount,
      );
      expect(random).toHaveBeenCalledTimes(3);

      resetLocalEncounterRepositoryForTests();
      await expect(
        new LocalEncounterRepository(
          actorUserId,
          false,
        ).listAfflictionAttackOptions(created.id),
      ).resolves.toMatchObject({
        activePowerAttackPenalty: 2,
        splits: [expect.objectContaining({ powerId: "affliction-split" })],
      });
    } finally {
      restoreRandom();
      resetLocalEncounterRepositoryForTests();
      vi.unstubAllGlobals();
    }
  });
});

describe("local direct encounter actions while Entranced", () => {
  it.each(["transe", "entranced"])(
    "blocks %s across persistence, then allows both actions after a threat",
    async (conditionId) => {
      const { document, participantId, spend, drive, place, breakTrance } =
        createEntrancedVehicleFixture(conditionId);
      const serialized = JSON.stringify([document], null, 2);
      const storage = new Map([["midnight-local-encounters", serialized]]);
      vi.stubGlobal("window", { addEventListener: () => undefined });
      vi.stubGlobal("localStorage", {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => storage.set(key, value),
        removeItem: (key: string) => storage.delete(key),
      });
      try {
        resetLocalEncounterRepositoryForTests();
        const user = new LocalEncounterRepository(participantId, false);
        const gm = new LocalEncounterRepository(document.adminId, true);
        await expect(user.applyEvent(document.id, spend)).rejects.toThrow(
          /cannot take any action/,
        );
        await expect(user.applyEvent(document.id, drive)).rejects.toThrow(
          /cannot take any action/,
        );
        expect(storage.get("midnight-local-encounters")).toBe(serialized);

        const placed = await gm.applyEvent(document.id, place);
        expect(placed.state.participants[participantId].position).toEqual(
          place.position,
        );
        expect(placed.state.actionsByParticipant).toEqual(
          document.state.actionsByParticipant,
        );
        const advanced = await gm.applyEvent(document.id, {
          type: "advance-turn",
        });
        expect(
          advanced.session?.participants[participantId].conditions,
        ).toHaveLength(1);
        const broken = await gm.applyEvent(document.id, breakTrance);
        expect(
          broken.session?.participants[participantId].conditions,
        ).toHaveLength(0);

        await user.applyEvent(document.id, spend);
        const moved = await user.applyEvent(document.id, drive);
        expect(moved.state.participants[participantId].position).toEqual(
          drive.position,
        );
        expect(moved.state.actionsByParticipant[participantId]).toMatchObject({
          standard: 0,
          move: 0,
        });
      } finally {
        resetLocalEncounterRepositoryForTests();
        vi.unstubAllGlobals();
      }
    },
  );
});

describe("local surprise action conversion", () => {
  afterEach(() => resetLocalEncounterRepositoryForTests());

  it("offers an active owner exactly one persisted conversion before movement", async () => {
    const gm = new LocalEncounterRepository("surprise-gm", true);
    const acting = new LocalEncounterRepository("surprise-aware", false);
    const surprised = new LocalEncounterRepository("surprise-other", false);
    const prepared = await gm.createEncounter({
      title: "Abertura local",
      prepareInitiative: true,
      participants: [
        { userId: "surprise-other", label: "Primeiro na iniciativa", initiative: 20 },
        { userId: "surprise-aware", label: "Atento", initiative: 10 },
      ],
    });
    const [first, second] = prepared.state.initiativeOrder;
    const started = await gm.applyEvent(prepared.id, {
      type: "start-encounter",
      awareness: [{ participantId: first, status: "surprised" }, { participantId: second, status: "ready" }],
    });
    const event = { type: "convert-action", participantId: second, from: "standard", to: "move", expectedVersion: started.version } as const;
    await expect(surprised.applyEvent(prepared.id, event)).rejects.toThrow();
    const converted = await acting.applyEvent(prepared.id, event);
    expect(converted.state.actionsByParticipant[second]).toEqual({ standard: 0, move: 1, free: 1 });
    await expect(acting.applyEvent(prepared.id, event)).rejects.toThrow("mudou");
    const result = await acting.applyEvent(prepared.id, { type: "spend-action", participantId: second, actionType: "move" });
    expect(result.state.actionsByParticipant[second].move).toBe(0);
    await expect(acting.applyEvent(prepared.id, { type: "spend-action", participantId: second, actionType: "standard" })).rejects.toThrow();
    const normal = await gm.applyEvent(prepared.id, { type: "advance-turn" });
    expect(normal.state.activeParticipantId).toBe(first);
    expect(normal.state.actionsByParticipant[first]).toEqual({ standard: 1, move: 1, free: 1 });
  });
});

describe("surprise conversion with a movement restriction", () => {
  it.each(["dazed", "immobile"] as const)("preserves the only Standard when the actor is %s", async (conditionId) => {
    const storage = new Map<string, string>();
    vi.stubGlobal("window", { addEventListener: () => undefined });
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });
    try {
      const gm = new LocalEncounterRepository("surprise-gm-blocked", true);
      const created = await gm.createEncounter({
        title: "Abertura com restrição",
        prepareInitiative: true,
        participants: [
          { userId: "opening-other", label: "Surpreendido", initiative: 20 },
          { userId: "opening-ready", label: "Alerta", initiative: 10 },
        ],
      });
      const [first, actingId] = created.state.initiativeOrder;
      const started = await gm.applyEvent(created.id, {
        type: "start-encounter",
        awareness: [{ participantId: first, status: "surprised" }, { participantId: actingId, status: "ready" }],
      });
      const key = "midnight-local-encounters";
      const stored = JSON.parse(storage.get(key) ?? "[]") as EncounterDocument[];
      stored[0]!.session!.participants[actingId]!.conditions = [
        { id: "condition-before-turn", participantId: actingId, conditionId, label: conditionId, components: [conditionId] },
      ];
      const snapshot = JSON.stringify(stored);
      storage.set(key, snapshot);
      resetLocalEncounterRepositoryForTests();
      const owner = new LocalEncounterRepository("opening-ready", false);
      await expect(owner.applyEvent(created.id, {
        type: "convert-action", participantId: actingId, from: "standard", to: "move", expectedVersion: started.version,
      })).rejects.toThrow(/cannot take move/);
      expect(storage.get(key)).toBe(snapshot);
      const used = await owner.applyEvent(created.id, { type: "spend-action", participantId: actingId, actionType: "standard" });
      expect(used.version).toBe(started.version + 1);
      expect(used.state.actionsByParticipant[actingId]).toEqual({ standard: 0, move: 0, free: 1 });
    } finally {
      resetLocalEncounterRepositoryForTests();
      vi.unstubAllGlobals();
    }
  });
});
