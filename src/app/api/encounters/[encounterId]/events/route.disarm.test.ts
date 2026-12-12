import { beforeEach, describe, expect, it, vi } from "vitest";
import { disarmFixture, disarmCharacter } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import { SESSION_EQUIPMENT_PRESETS } from "@/modules/character-assets/domain/session-equipment";
import { applyEncounterEvent, createEncounterState } from "@/modules/encounter-state";
import { applySessionEvent } from "@/modules/session-state";
import { POST } from "./route";
import { POST as postInterpose } from "../interpose/route";

const h = vi.hoisted(() => {
  let identity = "gm";
  let replayTransaction = false;
  const store = new Map<string, Record<string, unknown>>();
  const write = vi.fn((ref: string, next: Record<string, unknown>) =>
    store.set(ref, { ...store.get(ref), ...next }),
  );
  const collection = (path: string) => ({
    doc(id: string) {
      const ref = path + "/" + id;
      return {
        path: ref,
        collection: (name: string) => collection(ref + "/" + name),
      };
    },
  });
  return {
    write,
    store,
    identity: (id: string) => {
      identity = id;
    },
    replay: (enabled: boolean) => {
      replayTransaction = enabled;
    },
    verify: async () => ({ uid: identity, admin: true }),
    db: {
      collection,
      runTransaction: async (
        work: (transaction: unknown) => Promise<unknown>,
      ) => {
        const get = async (ref: { path: string }) => ({
          id: ref.path.split("/").at(-1),
          exists: store.has(ref.path),
          data: () => store.get(ref.path),
        });
        const getAll = (...refs: { path: string }[]) => Promise.all(refs.map(get));
        if (replayTransaction) await work({ get, getAll, update: () => undefined });
        return work({
          get,
          getAll,
          update: (ref: { path: string }, data: Record<string, unknown>) =>
            write(ref.path, data),
        });
      },
    },
  };
});
vi.mock("@/lib/firebaseAdmin", () => ({
  getAdminDb: () => h.db,
  getAdminAuth: () => ({ getUser: async (uid: string) => ({ uid, customClaims: { admin: uid === "gm" } }) }),
  verifyIdToken: h.verify,
}));
vi.mock("@/lib/encounter-archive/storage", () => ({
  captureEncounterArchiveOutcome: vi.fn(),
  prepareEncounterArchiveCapture: vi.fn(async () => () => undefined),
}));
vi.mock("@/lib/mappers/character-mapper", () => ({
  mapFirestoreToCharacter: (_id: string, data: unknown) => data,
}));

function request(event: unknown) {
  return POST(
    new Request("http://localhost/api/encounters/disarm-encounter/events", {
      method: "POST",
      headers: { Authorization: "Bearer test" },
      body: JSON.stringify({ event }),
    }),
    { params: Promise.resolve({ encounterId: "disarm-encounter" }) },
  );
}
const doc = "encounters/disarm-encounter";

describe("Versioned maneuver events", () => {
  beforeEach(() => {
    const { encounter, session, actor, holder } = disarmFixture();
    h.store.clear();
    h.write.mockClear();
    h.identity("gm");
    h.replay(false);
    h.store.set(doc, {
      state: encounter,
      session,
      status: "active",
      adminId: "gm",
      participantUserIds: ["actor", "holder"],
      version: 3,
      createdAt: new Date(0),
      updatedAt: new Date(0),
    });
    h.store.set("users/actor/characters/char-actor", { ...actor });
    h.store.set("users/holder/characters/char-holder", { ...holder });
  });
  it("writes one outcome and movement on retried commit, and rejects delayed resends before rolling", async () => {
    const dice = vi
      .spyOn(Math, "random")
      .mockReturnValueOnce(0.6)
      .mockReturnValueOnce(0.9)
      .mockReturnValueOnce(0.1);
    try {
      h.replay(true);
      const { event } = disarmFixture();
      const result = await request(event);
      expect(result.status).toBe(200);
      expect(h.write).toHaveBeenCalledTimes(1);
      expect(dice).toHaveBeenCalledTimes(3);
      const body = await result.json();
      expect(body.encounter).toMatchObject({
        version: 4,
        state: { lastDisarm: { outcome: "dropped" } },
      });
      expect(
        body.encounter.state.participants.object.heldByParticipantId,
      ).toBeUndefined();
      expect((await request(event)).status).toBe(409);
      expect(dice).toHaveBeenCalledTimes(3);
    } finally {
      dice.mockRestore();
    }
  });
  it("rejects other admins, client-supplied dice, and a fake linked holder without rolling", async () => {
    const dice = vi.spyOn(Math, "random");
    try {
      const { event } = disarmFixture();
      h.identity("other");
      expect((await request(event)).status).toBe(403);
      h.identity("gm");
      expect((await request({ ...event, d20: 20 })).status).toBe(400);
      h.store.delete("users/holder/characters/char-holder");
      expect((await request(event)).status).toBe(409);
      expect(h.write).not.toHaveBeenCalled();
      expect(dice).not.toHaveBeenCalled();
    } finally {
      dice.mockRestore();
    }
  });
  it("commits scoped GM Aid with a checked version and one die even if the transaction retries", async () => {
    const { encounter, session } = disarmFixture();
    let draft = createEncounterState(encounter.id);
    for (const participant of [encounter.participants.actor, encounter.participants.holder, {
      id: "ally", label: "Ally", userId: "ally", characterId: "char-ally",
      position: { x: 5, y: 0 }, initiative: 4,
    }]) draft = applyEncounterEvent(draft, { type: "add-participant", participant }).state;
    const state = applyEncounterEvent(draft, { type: "start-encounter" }).state;
    const withAlly = applySessionEvent(session, { type: "register-participant",
      participantId: "ally", kind: "character" }).state;
    h.store.set(doc, { ...h.store.get(doc), state, session: withAlly });
    const event = { type: "aid-maneuver", participantId: "actor", allyId: "ally",
      targetId: "holder", benefit: "defense", expectedVersion: 3 };
    const roll = vi.spyOn(Math, "random").mockReturnValue(0.8);
    try {
      h.identity("actor");
      expect((await request(event)).status).toBe(403);
      h.identity("gm");
      expect((await request({ ...event, d20: 20 })).status).toBe(400);
      expect((await request({ ...event, allyId: "holder" })).status).toBe(409);
      expect(roll).not.toHaveBeenCalled();
      expect(h.write).not.toHaveBeenCalled();
      h.replay(true);
      const response = await request(event);
      expect(response.status, JSON.stringify(await response.clone().json())).toBe(200);
      expect(await response.json()).toMatchObject({
        encounter: { version: 4, state: { lastAid: { bonus: 5, benefit: "defense", allyId: "ally", targetId: "holder" } },
          session: { participants: { ally: { temporaryModifiers: [{ value: 5,
            appliesTo: ["defesa"], appliesToDescriptors: ["holder"], duration: { kind: "turns", remaining: 1 },
          }] } } } },
      });
      expect(h.write).toHaveBeenCalledTimes(1);
      expect(roll).toHaveBeenCalledTimes(1);
      expect((await request(event)).status).toBe(409);
      expect(roll).toHaveBeenCalledTimes(1);
    } finally {
      roll.mockRestore();
    }
  });

  it("commits GM Trip once, retains the landing and condition, and never rerolls a retry", async () => {
    const dice = vi.spyOn(Math, "random")
      .mockReturnValueOnce(0.6)
      .mockReturnValueOnce(0.9)
      .mockReturnValueOnce(0.1);
    const event = {
      type: "trip-maneuver", participantId: "actor", targetId: "holder",
      landing: { x: 0, y: 5 }, expectedVersion: 3,
    };
    try {
      h.identity("actor");
      expect((await request(event)).status).toBe(403);
      h.identity("gm");
      expect((await request({ ...event, attackTotal: 100 })).status).toBe(400);
      expect((await request({ ...event, landing: { x: 70, y: 5 } })).status).toBe(409);
      expect(dice).not.toHaveBeenCalled();
      expect(h.write).not.toHaveBeenCalled();
      h.replay(true);
      const response = await request(event);
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        encounter: {
          version: 4,
          state: {
            lastTrip: { actorId: "actor", targetId: "holder", outcome: "tripped" },
            participants: { holder: { position: { x: 0, y: 5 } } },
          },
          session: { participants: { holder: { conditions: [{ conditionId: "prone" }] } } },
        },
      });
      expect(h.write).toHaveBeenCalledTimes(1);
      expect(dice).toHaveBeenCalledTimes(3);
      expect((await request(event)).status).toBe(409);
      expect(dice).toHaveBeenCalledTimes(3);
    } finally {
      dice.mockRestore();
    }
  });

  it("reads Quick Draw from the owned sheet in the same transaction, not from the command", async () => {
    const { actor, session } = disarmFixture();
    const preset = SESSION_EQUIPMENT_PRESETS["light-pistol"];
    const equipment = applySessionEvent(session, {
      type: "register-participant",
      participantId: "actor",
      kind: "character",
      equipmentAssets: [{ id: "sidearm", name: preset.label, kind: "equipment",
        pointCost: preset.pointCost, profile: preset.profile }],
    }).state;
    const stowed = applySessionEvent(equipment, {
      type: "adjudicate-session-equipment", participantId: "actor", assetId: "sidearm", mode: "put-away",
    }).state;
    h.store.set(doc, { ...h.store.get(doc), session: stowed });
    h.store.set("users/actor/characters/char-actor", {
      ...actor,
      advantages: [{ id: "quick", advantageId: "sacar_rapido", ranks: 1 }],
    });
    const event = { type: "draw-session-weapon", participantId: "actor", assetId: "sidearm", expectedVersion: 3 };
    h.identity("holder");
    expect((await request(event)).status).toBe(403);
    h.identity("actor");
    expect((await request({ ...event, actionType: "free" })).status).toBe(400);
    expect(h.write).not.toHaveBeenCalled();
    h.replay(true);
    const result = await request(event);
    expect(result.status).toBe(200);
    expect(await result.json()).toMatchObject({
      encounter: {
        version: 4,
        state: { actionsByParticipant: { actor: { move: 1, standard: 1 } } },
        session: { participants: { actor: { sessionEquipment: {
          readyWeaponIds: ["sidearm"], stowedWeaponIds: [],
        } } } },
      },
    });
    expect(h.write).toHaveBeenCalledTimes(1);
    expect((await request(event)).status).toBe(409);
  });

  it("persists Move-by across an actual standard action, without a second move or forged budget", async () => {
    const { actor } = disarmFixture();
    h.store.set("users/actor/characters/char-actor", {
      ...actor,
      advantages: [{ id: "move", advantageId: "mover_por_acao", ranks: 1 }],
    });
    const before = { type: "move-by-action", participantId: "actor", phase: "before",
      destination: { x: 12, y: 0 }, expectedVersion: 3 };
    const after = { ...before, phase: "after", destination: { x: 30, y: 0 }, expectedVersion: 4 };
    h.identity("holder");
    expect((await request(before)).status).toBe(403);
    h.identity("actor");
    expect((await request({ ...before, maximumFeet: 100 })).status).toBe(400);
    const started = await request(before);
    expect(started.status).toBe(200);
    expect(await started.json()).toMatchObject({
      encounter: { version: 4, state: {
        moveBySequence: { standardUsed: false, maximumFeet: 30 },
        actionsByParticipant: { actor: { standard: 1, move: 0 } },
      } },
    });
    expect((await request(after)).status).toBe(409);
    expect(h.write).toHaveBeenCalledTimes(1);
    expect((await request({ type: "begin-defend", participantId: "actor", expectedVersion: 4 })).status).toBe(200);
    expect((await request(after)).status).toBe(409);
    const finished = await request({ ...after, expectedVersion: 5 });
    expect(finished.status).toBe(200);
    const payload = await finished.json();
    expect(payload).toMatchObject({
      encounter: { version: 6, state: {
        actionsByParticipant: { actor: { standard: 0, move: 0 } },
        participants: { actor: { position: { x: 30, y: 0 } } },
      } },
    });
    expect(payload.encounter.state.moveBySequence).toBeUndefined();
    expect(h.write).toHaveBeenCalledTimes(3);
  });

  it("only the encounter GM can confirm a versioned Set-up and grants one exact target", async () => {
    const { actor, encounter, session } = disarmFixture();
    const ally = { id: "ally", label: "Ally", characterId: "sheet-ally", initiative: 1 };
    const state = {
      ...encounter, participants: { ...encounter.participants, ally },
      actionsByParticipant: { ...encounter.actionsByParticipant, ally: { standard: 1, move: 1, free: 1 } },
      initiativeOrder: [...encounter.initiativeOrder, "ally"],
    };
    const activeSession = applySessionEvent(session, {
      type: "register-participant", participantId: "ally", kind: "character",
    }).state;
    h.store.set(doc, { ...h.store.get(doc), state, session: activeSession });
    h.store.set("users/actor/characters/char-actor", {
      ...actor, advantages: [{ id: "setup", advantageId: "preparar_aliado", ranks: 1 }],
    });
    const command = { type: "feint", actorId: "actor", targetId: "holder", expectedVersion: 3, setUpAllyIds: ["ally"] };
    const dice = vi.spyOn(Math, "random").mockReturnValueOnce(0.95).mockReturnValueOnce(0.15);
    try {
      h.identity("actor");
      expect((await request(command)).status).toBe(403);
      h.identity("gm");
      expect((await request({ ...command, perceived: true })).status).toBe(400);
      expect(dice).not.toHaveBeenCalled();
      h.replay(true);
      const response = await request(command);
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        encounter: { version: 4, state: {
          lastFeint: { outcome: "success", setUpAllyIds: ["ally"] },
          setUpFeints: [{ sourceId: "actor", beneficiaryId: "ally", targetId: "holder", expiresAfterRound: 2 }],
        } },
      });
      expect(h.write).toHaveBeenCalledTimes(1);
      expect((await request(command)).status).toBe(409);
      expect(dice).toHaveBeenCalledTimes(2);
    } finally {
      dice.mockRestore();
    }
  });

  it("only the encounter GM can convert one held scene object into a thrown attack", async () => {
    const { actor, encounter, session } = disarmFixture();
    const state = { ...encounter, participants: { ...encounter.participants,
      object: { ...encounter.participants.object, heldByParticipantId: "actor" },
    } };
    const registered = applySessionEvent(session, {
      type: "register-participant", participantId: "object", kind: "object",
    }).state;
    h.store.set(doc, { ...h.store.get(doc), state, session: registered });
    h.store.set("users/actor/characters/char-actor", {
      ...actor, advantages: [{ id: "mastery", advantageId: "maestria_em_arremesso", ranks: 2 }],
    });
    const command = { type: "scene-object-attack", participantId: "actor", targetId: "holder",
      objectId: "object", mode: "harmless-thrown", expectedVersion: 3 };
    const dice = vi.spyOn(Math, "random").mockReturnValueOnce(0.9).mockReturnValueOnce(0.9);
    try {
      h.identity("actor");
      expect((await request(command)).status).toBe(403);
      h.identity("gm");
      expect((await request({ ...command, baseDamageRank: 40 })).status).toBe(400);
      expect(dice).not.toHaveBeenCalled();
      h.replay(true);
      const attempted = await request(command);
      expect(attempted.status, await attempted.clone().text()).toBe(200);
      const body = await attempted.json();
      expect(body.encounter).toMatchObject({ version: 4, state: {
        lastSceneObjectAttack: { participantId: "actor", objectId: "object", damageRank: 2, outcome: "hit" },
        actionsByParticipant: { actor: { standard: 0 } },
      } });
      expect(body.encounter.state.participants.object.heldByParticipantId).toBeUndefined();
      expect((await request(command)).status).toBe(409);
      expect(dice).toHaveBeenCalledTimes(2);
      expect(h.write).toHaveBeenCalledTimes(1);
    } finally {
      dice.mockRestore();
    }
  });

  it.each([[false, false], [true, false], [true, true]])(
    "commits one versioned Weapon Bind from the correct responder (tabletop: %s, delegated: %s)",
    async (tabletop, delegated) => {
    const { actor, holder, encounter, session } = disarmFixture();
    const state = { ...encounter, participants: { ...encounter.participants,
      object: { ...encounter.participants.object, heldByParticipantId: "actor" },
      holder: { ...encounter.participants.holder, defending: true },
    } };
    const registered = applySessionEvent(session, {
      type: "register-participant", participantId: "object", kind: "object",
      objectProfile: { material: "wood", baseToughness: 3, thicknessRankAdjustment: 0 },
    }).state;
    h.store.set(doc, { ...h.store.get(doc), tabletop, state, session: registered });
    h.store.set("users/actor/characters/char-actor", actor as unknown as Record<string, unknown>);
    const responder = "users/holder/characters/char-holder";
    h.store.set(responder, {
      ...holder, adminHidden: tabletop, advantages: [{ id: "bind", advantageId: "travar_arma", ranks: 1 }],
    });
    const attack = { type: "scene-object-attack", participantId: "actor", targetId: "holder",
      objectId: "object", mode: "improvised-close", baseDamageRank: 2, strengthBased: false, expectedVersion: 3 };
    const bind = { type: "weapon-defense-reaction", kind: "bind", defenderId: "holder", expectedVersion: 4 };
    const dice = vi.spyOn(Math, "random")
      .mockReturnValueOnce(0.95).mockReturnValueOnce(0.02)
      .mockReturnValueOnce(0.99).mockReturnValueOnce(0.98).mockReturnValueOnce(0.01);
    try {
      h.identity(tabletop ? "holder" : "gm");
      expect((await request({ ...bind, expectedVersion: 3 })).status).toBe(409);
      expect(dice).not.toHaveBeenCalled();
      h.replay(true);
      h.identity(tabletop ? "actor" : "gm");
      const attempted = await request(attack);
      expect(attempted.status).toBe(200);
      expect(await attempted.json()).toMatchObject({ encounter: { version: 4, state: {
        lastSceneObjectAttack: { outcome: "miss" }, defendedWeaponWindow: { objectId: "object", options: ["bind"] },
      } } });
      h.identity(tabletop ? "actor" : "holder");
      expect((await request(bind)).status).toBe(403);
      if (tabletop) {
        h.identity("gm");
        expect((await request(bind)).status).toBe(403);
      }
      if (delegated) h.store.set(responder, { ...h.store.get(responder), adminHidden: false });
      h.identity(tabletop && !delegated ? "holder" : "gm");
      expect((await request({ ...bind, objectId: "replacement" })).status).toBe(400);
      const response = await request(bind);
      expect(response.status, await response.clone().text()).toBe(200);
      expect(await response.json()).toMatchObject({ encounter: { version: 5, state: {
        lastWeaponDefenseReaction: { kind: "bind", objectId: "object", outcome: "dropped" },
        actionsByParticipant: { holder: { standard: 1 } },
      } } });
      expect((await request(bind)).status).toBe(delegated ? 403 : 409);
      expect(h.write).toHaveBeenCalledTimes(2);
      expect(dice).toHaveBeenCalledTimes(5);
    } finally {
      dice.mockRestore();
    }
  });

  it("allows only the trickster or GM to consume a Redirect, once on the exact committed version", async () => {
    const { encounter, session, holder } = disarmFixture();
    const third = disarmCharacter("third", 0, 0);
    const state = { ...encounter, participants: { ...encounter.participants,
      third: { id: "third", label: "third", userId: "third", characterId: third.id, initiative: 0, position: { x: 5, y: 5 } },
    }, redirectAttackWindow: { attackerId: "actor", tricksterId: "holder", allowedVersion: 3, round: 1,
      damageRank: 5, attackModifier: 6, penetratingRank: 0, criticalThreatMinimum: 20, incurable: false,
      powerId: "damage", descriptors: [], range: { range: "ranged", rank: 5 } },
    };
    const registered = applySessionEvent(session, { type: "register-participant", kind: "character", participantId: "third" }).state;
    h.store.set(doc, { ...h.store.get(doc), state, session: registered });
    h.store.set("users/holder/characters/char-holder", {
      ...holder, advantages: [{ id: "redirect", advantageId: "redirecionar", ranks: 1 }],
    });
    h.store.set("users/third/characters/char-third", { ...third });
    const command = { type: "redirect-attack", tricksterId: "holder", targetId: "third", expectedVersion: 3 };
    const dice = vi.spyOn(Math, "random").mockReturnValueOnce(0.45).mockReturnValueOnce(0.95);
    try {
      h.identity("actor");
      expect((await request(command)).status).toBe(403);
      h.identity("holder");
      expect((await request({ ...command, damageRank: 50 })).status).toBe(400);
      expect(dice).not.toHaveBeenCalled();
      h.replay(true);
      const response = await request(command);
      expect(response.status, await response.clone().text()).toBe(200);
      expect(await response.json()).toMatchObject({ encounter: { version: 4, state: {
        lastRedirect: { attackerId: "actor", tricksterId: "holder", targetId: "third", outcome: "hit", attackTotal: 16 },
      } } });
      expect((await request(command)).status).toBe(409);
      expect(h.write).toHaveBeenCalledTimes(1);
      expect(dice).toHaveBeenCalledTimes(2);
    } finally {
      dice.mockRestore();
    }
  });

  it("saves one Takedown continuation without a second standard or a client-supplied rank", async () => {
    const { actor, encounter, session } = disarmFixture();
    const third = disarmCharacter("third", 0, 0);
    const state = { ...encounter, minionParticipantIds: ["holder", "third"], participants: { ...encounter.participants,
      third: { id: "third", label: "third", userId: "third", characterId: third.id, initiative: 0, position: { x: 5, y: 5 } },
    }, takedownWindow: { actorId: "actor", priorTargetId: "holder", priorPosition: { x: 3, y: 4 }, ranks: 1,
      allowedVersion: 3, round: 1, damageRank: 5, attackModifier: 6, penetratingRank: 0, criticalThreatMinimum: 20,
      incurable: false, powerId: "damage", descriptors: [], range: { range: "ranged", rank: 5 } },
    };
    const registered = applySessionEvent(session, { type: "register-participant", kind: "character", participantId: "third" }).state;
    h.store.set(doc, { ...h.store.get(doc), state, session: registered });
    h.store.set("users/actor/characters/char-actor", {
      ...actor, advantages: [{ id: "td", advantageId: "derrubada", ranks: 1 }],
    });
    h.store.set("users/third/characters/char-third", { ...third });
    const command = { type: "takedown-attack", actorId: "actor", targetId: "third", expectedVersion: 3 };
    const dice = vi.spyOn(Math, "random").mockReturnValueOnce(0.45).mockReturnValueOnce(0.9);
    try {
      h.identity("holder");
      expect((await request(command)).status).toBe(403);
      h.identity("actor");
      expect((await request({ ...command, ranks: 2 })).status).toBe(400);
      const toggle = { type: "set-minion-category", participantId: "actor", minion: true, expectedVersion: 3 };
      expect((await request(toggle)).status).toBe(403);
      h.identity("gm");
      expect((await request({ ...toggle, expectedVersion: 2 })).status).toBe(409);
      h.identity("actor");
      expect(dice).not.toHaveBeenCalled();
      h.replay(true);
      const response = await request(command);
      expect(response.status, await response.clone().text()).toBe(200);
      expect(await response.json()).toMatchObject({ encounter: { version: 4, state: {
        lastTakedown: { actorId: "actor", targetId: "third", outcome: "hit", incapacitated: true },
        actionsByParticipant: { actor: { standard: 1 } },
      } } });
      expect((await request(command)).status).toBe(409);
      expect(h.write).toHaveBeenCalledTimes(1);
      expect(dice).toHaveBeenCalledTimes(2);
    } finally {
      dice.mockRestore();
    }
  });

  function setupInterpose(kind: "takedown" | "redirect" | "scene") {
    const { actor, encounter, session, holder } = disarmFixture();
    const third = disarmCharacter("third", 0, 0);
    const guard = { ...disarmCharacter("guard", 0, 0), advantages: [{ id: "guard-reaction", advantageId: "interpor", ranks: 1 }] };
    const fallback = disarmCharacter("further", 0, 0);
    const targetId = kind === "scene" ? "holder" : "third";
    const state = { ...encounter, minionParticipantIds: ["holder", "third", "further"],
      interposeAllies: [{ interposerId: "guard", allyId: targetId, movementFeet: 30 }],
      actionsByParticipant: { ...encounter.actionsByParticipant,
        actor: { standard: kind === "scene" ? 1 : 0, move: 1, free: 1 },
        guard: { standard: 1, move: 1, free: 1 },
        third: { standard: 1, move: 1, free: 1 },
        further: { standard: 1, move: 1, free: 1 },
      }, participants: { ...encounter.participants,
        object: { ...encounter.participants.object, heldByParticipantId: "actor" },
        third: { id: "third", label: "third", characterId: third.id, userId: "third", initiative: 0, position: { x: 5, y: 5 } },
        guard: { id: "guard", label: "guard", characterId: guard.id, userId: "guard", initiative: 0, position: { x: 4, y: 6 } },
        further: { id: "further", label: "further", characterId: fallback.id, userId: "further", initiative: 0, position: { x: 8, y: 4 } },
      },
    };
    const snapshot = { round: 1, allowedVersion: 3, damageRank: 5, attackModifier: 6,
      penetratingRank: 0, criticalThreatMinimum: 20, incurable: false, powerId: "damage", descriptors: [],
      range: { range: "ranged", rank: 5 } };
    const withWindow = kind === "takedown" ? { ...state,
      takedownWindow: { ...snapshot, actorId: "actor", priorTargetId: "holder", priorPosition: { x: 3, y: 4 }, ranks: 1 },
    } : kind === "redirect" ? { ...state,
      redirectAttackWindow: { ...snapshot, attackerId: "actor", tricksterId: "holder" },
    } : state;
    const registered = ["third", "guard", "further", "object"].reduce((current, participantId) =>
      applySessionEvent(current, { type: "register-participant", participantId, kind: participantId === "object" ? "object" : "character" }).state, session);
    h.store.set(doc, { ...h.store.get(doc), state: withWindow, session: registered,
      participantUserIds: ["actor", "holder", "third", "guard", "further"], version: 3 });
    h.store.set("users/actor/characters/char-actor", {
      ...actor, advantages: [
        { id: "td", advantageId: "derrubada", ranks: 1 },
        { id: "last", advantageId: "maestria_em_arremesso", ranks: 2 },
      ],
    });
    h.store.set("users/holder/characters/char-holder", {
      ...holder, advantages: [{ id: "redirect", advantageId: "redirecionar", ranks: 1 }],
    });
    h.store.set("users/third/characters/char-third", { ...third });
    h.store.set("users/guard/characters/char-guard", { ...guard });
    h.store.set("users/further/characters/char-further", { ...fallback });
    const command = kind === "takedown" ? { type: "takedown-attack", actorId: "actor", targetId, expectedVersion: 3 }
      : kind === "redirect" ? { type: "redirect-attack", tricksterId: "holder", targetId, expectedVersion: 3 }
        : { type: "scene-object-attack", participantId: "actor", targetId, objectId: "object", mode: "harmless-thrown", expectedVersion: 3 };
    return { command, targetId };
  }

  function replyInterpose(event: unknown) {
    return postInterpose(new Request("http://localhost/api/encounters/disarm-encounter/interpose", {
      method: "POST", headers: { Authorization: "Bearer test" }, body: JSON.stringify(event),
    }), { params: Promise.resolve({ encounterId: "disarm-encounter" }) });
  }

  it.each(["takedown", "redirect", "scene"] as const)(
    "holds only the hit in %s until an actual eligible interposer claims it", async (kind) => {
    const { command, targetId } = setupInterpose(kind);
    const dice = vi.spyOn(Math, "random").mockReturnValueOnce(0.75).mockReturnValueOnce(0.6);
    try {
      h.identity(kind === "takedown" ? "actor" : kind === "redirect" ? "holder" : "gm");
      h.replay(true);
      const attack = await request(command);
      expect(attack.status, await attack.clone().text()).toBe(200);
      const pending = (await attack.json()).encounter;
      expect(pending).toMatchObject({ version: 4, state: { interposeWindow: {
        id: "4", hit: { targetId, outcome: "hit" }, eligibleIds: ["guard"],
      }, actionsByParticipant: { actor: { standard: 0 } } } });
      expect(pending.session.participants[targetId].conditions).toEqual([]);
      expect(dice).toHaveBeenCalledTimes(1);
      if (kind === "scene") expect(pending.state.participants.object.position).toBeUndefined();
      const claim = { command: "claim", version: 4, windowId: "4", interposerId: "guard" };
      h.identity("guard");
      const reaction = await replyInterpose(claim);
      expect(reaction.status, await reaction.clone().text()).toBe(200);
      const settled = (await reaction.json()).encounter;
      expect(settled.version).toBe(5);
      expect(settled.state.interposeWindow).toBeUndefined();
      expect(settled.state.interposeUsedRound.guard).toBe(1);
      expect(settled.session.participants[targetId].conditions).toEqual([]);
      expect(settled.session.participants.guard.temporaryModifiers).toEqual(
        expect.arrayContaining([expect.objectContaining({ value: -1 })]));
      if (kind === "scene") expect(settled.state.participants.object.position).toEqual(settled.state.participants.guard.position);
      if (kind === "takedown") {
        expect(settled.state.takedownWindow).toBeUndefined();
        expect(settled.state.lastTakedown).toMatchObject({ targetId: "guard", incapacitated: false, nonMinionTarget: true });
      }
      expect(await replyInterpose(claim)).toHaveProperty("status", 409);
      expect(h.write).toHaveBeenCalledTimes(2);
      expect(dice).toHaveBeenCalledTimes(2);
    } finally {
      dice.mockRestore();
    }
  });

  it("does not open Interpose for a configured candidate whose linked sheet no longer has the advantage", async () => {
    const { command } = setupInterpose("takedown");
    h.store.set("users/guard/characters/char-guard", { ...disarmCharacter("guard", 0, 0), advantages: [] });
    const dice = vi.spyOn(Math, "random").mockReturnValueOnce(0.75).mockReturnValueOnce(0.85);
    try {
      h.identity("actor");
      const response = await request(command);
      expect(response.status).toBe(200);
      const resolved = (await response.json()).encounter;
      expect(resolved.state.interposeWindow).toBeUndefined();
      expect(resolved.state.lastTakedown).toMatchObject({ targetId: "third", incapacitated: true });
      expect(dice).toHaveBeenCalledTimes(2);
      expect(h.write).toHaveBeenCalledTimes(1);
    } finally {
      dice.mockRestore();
    }
  });

  it("resumes Takedown at the new version only after the GM settles the original capanga", async () => {
    const { command } = setupInterpose("takedown");
    const dice = vi.spyOn(Math, "random").mockReturnValueOnce(0.75).mockReturnValueOnce(0.8);
    try {
      h.identity("actor");
      expect(await request(command)).toHaveProperty("status", 200);
      expect(dice).toHaveBeenCalledTimes(1);
      h.identity("gm");
      const finish = { command: "finish", version: 4, windowId: "4" };
      const response = await replyInterpose(finish);
      expect(response.status, await response.clone().text()).toBe(200);
      const settled = (await response.json()).encounter;
      expect(settled.state.takedownWindow).toMatchObject({ actorId: "actor", priorTargetId: "third", allowedVersion: 5 });
      expect(settled.state.lastTakedown).toMatchObject({ targetId: "third", incapacitated: true });
      expect(await replyInterpose(finish)).toHaveProperty("status", 409);
      expect(dice).toHaveBeenCalledTimes(2);
    } finally {
      dice.mockRestore();
    }
  });

  it("authorizes the active owner to feint once, with stable dice under transaction retry", async () => {
    const dice = vi
      .spyOn(Math, "random")
      .mockReturnValueOnce(0.85)
      .mockReturnValueOnce(0.15);
    try {
      const event = {
        type: "feint",
        actorId: "actor",
        targetId: "holder",
        expectedVersion: 3,
      };
      h.identity("stranger");
      expect((await request(event)).status).toBe(403);
      expect(dice).not.toHaveBeenCalled();
      h.identity("actor");
      h.replay(true);
      const result = await request(event);
      expect(result.status).toBe(200);
      expect(h.write).toHaveBeenCalledTimes(1);
      expect(dice).toHaveBeenCalledTimes(2);
      const payload = await result.json();
      expect(payload.encounter).toMatchObject({
        version: 4,
        state: {
          lastFeint: {
            actorId: "actor",
            targetId: "holder",
            outcome: "success",
          },
        },
      });
      expect((await request(event)).status).toBe(409);
      expect(dice).toHaveBeenCalledTimes(2);
    } finally {
      dice.mockRestore();
    }
  });

  it("commits an owner-authorized grab once with stable dice and rejects forged input and stale resends", async () => {
    const dice = vi.spyOn(Math, "random").mockReturnValueOnce(0.6).mockReturnValueOnce(0.5);
    try {
      const event = {
        type: "grab-maneuver",
        kind: "grab",
        actorId: "actor",
        targetId: "holder",
        expectedVersion: 3,
      };
      h.identity("stranger");
      expect((await request(event)).status).toBe(403);
      h.identity("actor");
      expect((await request({ ...event, rank: 20 })).status).toBe(400);
      expect(dice).not.toHaveBeenCalled();
      h.replay(true);
      const response = await request(event);
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        encounter: {
          version: 4,
          state: {
            lastGrab: { actorId: "actor", participantId: "holder", outcome: "holding" },
            participants: { actor: { grabHold: { targetId: "holder", rank: 4, degree: 1 } } },
          },
        },
      });
      expect(h.write).toHaveBeenCalledTimes(1);
      expect((await request(event)).status).toBe(409);
      expect(dice).toHaveBeenCalledTimes(2);
    } finally {
      dice.mockRestore();
    }
  });

  it("allows the active owner to prepare and only the encounter GM to confirm a resolved trigger", async () => {
    const declaration = {
      type: "ready-maneuver", operation: "declare", actorId: "actor",
      actionKind: "move", action: "Ir até a porta", trigger: "O alarme tocar",
      expectedVersion: 3,
    };
    h.identity("actor");
    expect((await request({ ...declaration, actionKind: "reaction" })).status).toBe(400);
    const declared = await request(declaration);
    expect(declared.status).toBe(200);
    expect(await declared.json()).toMatchObject({ encounter: {
      version: 4, state: {
        actionsByParticipant: { actor: { standard: 0, move: 1 } },
        participants: { actor: { readiedAction: { actionKind: "move", trigger: "O alarme tocar" } } },
      },
    } });
    expect((await request(declaration)).status).toBe(409);
    const doc = h.store.get("encounters/disarm-encounter")!;
    h.store.set("encounters/disarm-encounter", { ...doc, state: {
      ...(doc.state as object),
      activeParticipantId: "holder",
    } });
    const confirm = {
      type: "ready-maneuver", operation: "confirm-adjudicated", actorId: "actor",
      activeId: "holder", expectedVersion: 4,
    };
    expect((await request(confirm)).status).toBe(403);
    h.identity("gm");
    const done = await request(confirm);
    expect(done.status).toBe(200);
    expect(await done.json()).toMatchObject({ encounter: {
      version: 5,
      state: {
        activeParticipantId: "holder", lastReady: {
          actorId: "actor", duringParticipantId: "holder", action: "Ir até a porta",
        },
      },
    } });
    expect((await request(confirm)).status).toBe(409);
  });

  it("reads ground speed from the linked sheet in both ready movement transactions", async () => {
    const actorPath = "users/actor/characters/char-actor";
    const actor = h.store.get(actorPath)!;
    const destination = { x: 60, y: 0 };
    const declaration = {
      type: "ready-maneuver", operation: "declare", actorId: "actor",
      actionKind: "move", action: "Correr", trigger: "Alarme",
      destination, expectedVersion: 3,
    };
    h.identity("actor");
    expect((await request(declaration)).status).toBe(409);
    const speedster = { ...actor, powers: [{
      id: "speed", name: "Velocidade", rank: 1, descriptors: [], modifiers: [],
      effects: [{ id: "velocidade", name: "Velocidade", baseCost: 1,
        description: "", category: "movimento", action: "livre",
        range: "pessoal", duration: "sustentado" }],
    }] };
    h.store.set(actorPath, speedster);
    expect((await request(declaration)).status).toBe(200);
    const declared = h.store.get(doc)!;
    h.store.set(doc, {
      ...declared, state: { ...(declared.state as object), activeParticipantId: "holder" },
    });
    h.identity("gm");
    const confirm = {
      type: "ready-maneuver", operation: "confirm-adjudicated", actorId: "actor",
      activeId: "holder", expectedVersion: 4,
    };
    h.store.set(actorPath, actor);
    expect((await request(confirm)).status).toBe(409);
    expect(h.write).toHaveBeenCalledTimes(1);
    h.store.set(actorPath, speedster);
    const moved = await request(confirm);
    expect(moved.status).toBe(200);
    expect(await moved.json()).toMatchObject({ encounter: { version: 5, state: {
      participants: { actor: { position: destination } },
    } } });
    expect(h.write).toHaveBeenCalledTimes(2);
  });
});
