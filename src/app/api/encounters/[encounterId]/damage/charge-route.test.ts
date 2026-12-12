import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import { mapStoredEncounter } from "../../encounter-document";
import { GET, POST } from "./route";
import { POST as finishInterpose } from "../interpose/route";

const fake = vi.hoisted(() => ({
  identity: "actor-account",
  admin: false,
  store: new Map<string, Record<string, unknown>>(),
  write: vi.fn(),
}));
vi.mock("@/lib/encounter-archive/storage", () => ({
  prepareEncounterArchiveCapture: async () => () => {},
}));
vi.mock("@/lib/firebaseAdmin", () => {
  function collection(prefix: string, name: string) {
    return {
      doc(id: string) {
        const path = prefix + "/" + name + "/" + id;
        return {
          id,
          path,
          get: async () => ({ id, exists: fake.store.has(path), data: () => fake.store.get(path) }),
          collection: (next: string) => collection(path, next),
        };
      },
    };
  }
  const read = ({ id, path }: { id: string; path: string }) => ({
    id, exists: fake.store.has(path), data: () => fake.store.get(path),
  });
  return {
    getAdminAuth: () => ({ getUser: async (uid: string) => ({
      uid, customClaims: { admin: uid === "table-gm" },
    }) }),
    verifyIdToken: async () => ({ uid: fake.identity, admin: fake.admin }),
    getAdminDb: () => ({
      collection: (name: string) => collection("", name),
      runTransaction: (operation: (transaction: unknown) => unknown) =>
        operation({
          get: read,
          getAll: (...refs: Array<Parameters<typeof read>[0]>) => refs.map(read),
          set: ({ path }: { path: string }, data: Record<string, unknown>) => fake.store.set(path, data),
          delete: ({ path }: { path: string }) => fake.store.delete(path),
          update: (
            { path }: { path: string },
            fields: Record<string, unknown>,
          ) => {
            fake.write(path, fields);
            fake.store.set(
              path,
              JSON.parse(
                JSON.stringify({ ...fake.store.get(path), ...fields }),
              ),
            );
          },
        }),
    }),
  };
});
vi.mock("@/lib/mappers/character-mapper", () => ({
  mapFirestoreToCharacter: (_id: string, data: unknown) => data,
}));

function sheet(id: string, userId: string): CharacterDocument {
  return {
    id,
    userId,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    version: 1,
    identity: { name: id, heroName: id } as CharacterDocument["identity"],
    attributes: [
      {
        id: "LUT",
        name: "Luta",
        abbreviation: "LUT",
        value: 5,
        color: "",
        type: "attribute",
      },
    ],
    skills: [],
    advantages: [],
    powers: [
      {
        id: "strike",
        name: "Golpe",
        rank: 5,
        modifiers: [],
        descriptors: [],
        effects: [
          {
            id: "dano",
            name: "Dano",
            baseCost: 1,
            description: "",
            category: "ataque",
            action: "padrao",
            range: "perto",
            duration: "instantaneo",
          },
        ],
      },
    ],
    status: { powerLevel: 10, extraPoints: 0 },
    defenses: {
      aparar: 0,
      esquiva: 0,
      fortitude: 0,
      resistencia: 0,
      vontade: 0,
    },
    customDescriptors: [],
  };
}

describe("Charge through the authenticated Damage endpoint", () => {
  it("rejects forged fields and actors; persists actual movement, miss and action cost atomically", async () => {
    fake.store.clear();
    fake.write.mockClear();
    let state = createEncounterState("map");
    let session = createSessionState();
    for (const [id, x, initiative] of [
      ["actor", 0, 20],
      ["target", 32, 10],
    ] as const) {
      const userId = id + "-account";
      const characterId = id + "-sheet";
      state = applyEncounterEvent(state, {
        type: "add-participant",
        participant: {
          id,
          userId,
          characterId,
          label: id,
          initiative,
          position: { x, y: 0 },
        },
      }).state;
      session = applySessionEvent(session, {
        type: "register-participant",
        participantId: id,
        kind: "character",
      }).state;
      fake.store.set("/users/" + userId + "/characters/" + characterId, {
        ...sheet(characterId, userId),
      });
    }
    state = applyEncounterEvent(state, { type: "start-encounter" }).state;
    fake.store.set("/encounters/map", {
      adminId: "gm",
      title: "Map",
      participantUserIds: ["actor-account", "target-account"],
      status: "active",
      version: 1,
      state,
      session,
      createdAt: new Date(0),
      updatedAt: new Date(0),
    });
    const payload = {
      powerId: "strike",
      effectId: "dano",
      targetId: "target",
      chargeDestination: { x: 28, y: 0 },
    };
    const submit = (body: unknown) =>
      POST(
        new Request("http://localhost/api/encounters/map/damage", {
          method: "POST",
          body: JSON.stringify(body),
          headers: { Authorization: "Bearer mock" },
        }),
        { params: Promise.resolve({ encounterId: "map" }) },
      );

    fake.identity = "target-account";
    expect((await submit(payload)).status).toBe(403);
    fake.identity = "actor-account";
    expect(
      (
        await submit({
          ...payload,
          chargeDestination: { ...payload.chargeDestination, penalty: 0 },
        })
      ).status,
    ).toBe(400);
    expect((await submit({ ...payload, chargeMode: "teleport" })).status).toBe(
      400,
    );
    expect((await submit({ ...payload, chargeMode: "flight" })).status).toBe(
      400,
    );
    expect(
      (
        await submit({
          powerId: "strike",
          effectId: "dano",
          targetId: "target",
          chargeMode: "ground",
        })
      ).status,
    ).toBe(400);
    expect(fake.write).not.toHaveBeenCalled();

    const rolls = vi.spyOn(Math, "random").mockReturnValue(0);
    try {
      const response = await submit(payload);
      expect(response.status).toBe(200);
      const result = await response.json();
      expect(result.summary).toMatchObject({
        attackTotal: 4,
        outcome: "miss",
        charge: { to: { x: 28, y: 0 } },
      });
      expect(fake.write).toHaveBeenCalledTimes(1);
      const reloaded = mapStoredEncounter(
        "map",
        fake.store.get("/encounters/map")!,
      );
      expect(reloaded.state.actionsByParticipant.actor).toMatchObject({
        standard: 0,
        move: 1,
      });
      expect(reloaded.state.participants.actor.position).toEqual({
        x: 28,
        y: 0,
      });
      expect(reloaded.state.lastCharge).toMatchObject({
        actorId: "actor",
        targetId: "target",
        outcome: "miss",
      });

      const replay = await submit({
        ...payload,
        chargeDestination: { x: 29, y: 0 },
      });
      expect(replay.status).toBe(400);
      expect(fake.write).toHaveBeenCalledTimes(1);
      const actorSheet = sheet("actor-sheet", "actor-account");
      actorSheet.powers.push({
        id: "fly",
        name: "Voo",
        rank: 2,
        modifiers: [],
        descriptors: [],
        effects: [
          {
            id: "voo",
            name: "Voo",
            baseCost: 2,
            description: "",
            category: "movimento",
            action: "livre",
            range: "pessoal",
            duration: "sustentado",
          },
        ],
      });
      fake.store.set("/users/actor-account/characters/actor-sheet", {
        ...actorSheet,
      });
      const far = applyEncounterEvent(state, {
        type: "set-position",
        participantId: "target",
        position: { x: 80, y: 0 },
      }).state;
      fake.store.set("/encounters/map", {
        ...fake.store.get("/encounters/map"),
        state: far,
        session,
        version: 1,
      });
      const inFlight = await submit({
        ...payload,
        chargeMode: "flight",
        chargeDestination: { x: 76, y: 0 },
      });
      expect(inFlight.status).toBe(200);
      const withFlight = mapStoredEncounter(
        "map",
        fake.store.get("/encounters/map")!,
      );
      expect(withFlight.state.lastCharge).toMatchObject({
        movementMode: "flight",
        to: { x: 76, y: 0 },
        outcome: "miss",
      });
      expect(withFlight.state.participants.actor.position).toEqual({
        x: 76,
        y: 0,
      });
    } finally {
      rolls.mockRestore();
    }
  });
});


it("accepts the verified tabletop GM's own active sheet without inviting the GM or relaxing linked ownership", async () => {
  fake.store.clear();
  fake.write.mockClear();
  let state = createEncounterState("table");
  let session = createSessionState();
  for (const [id, x, initiative] of [["actor",0,20],["target",5,10]] as const) {
    const userId = id + "-account";
    const characterId = id + "-sheet";
    state = applyEncounterEvent(state,{type:"add-participant",participant:{
      id,userId,characterId,label:id,initiative,position:{x,y:0},
    }}).state;
    session=applySessionEvent(session,{type:"register-participant",participantId:id,kind:"character"}).state;
    fake.store.set("/users/"+userId+"/characters/"+characterId,{...sheet(characterId,userId)});
  }
  state=applyEncounterEvent(state,{type:"start-encounter"}).state;
  const path = "/encounters/table";
  const document = {adminId:"actor-account",tabletop:true,title:"Table",participantUserIds:["target-account"],
    status:"active",version:1,state,session,createdAt:new Date(0),updatedAt:new Date(0)};
  fake.store.set(path,document);
  const params={params:Promise.resolve({encounterId:"table"})};
  const url="http://127.0.0.1/api/encounters/table/damage";
  const request=()=>new Request(url,{headers:{Authorization:"Bearer mock"}});
  const submitDamage=()=>POST(new Request(url,{method:"POST",headers:{Authorization:"Bearer mock"},
    body:JSON.stringify({powerId:"strike",effectId:"dano",targetId:"target"})}),params);
  try {
    fake.identity="other-admin";fake.admin=true;
    expect((await GET(request(),params)).status).toBe(403);
    expect((await submitDamage()).status).toBe(403);
    fake.identity="actor-account";fake.admin=false;
    expect((await GET(request(),params)).status).toBe(403);
    expect((await submitDamage()).status).toBe(403);
    fake.admin=true;fake.store.set(path,{...document,tabletop:false});
    expect((await GET(request(),params)).status).toBe(403);
    expect((await submitDamage()).status).toBe(403);
    expect(fake.write).not.toHaveBeenCalled();

    fake.store.set(path,document);
    expect((await GET(request(),params)).status).toBe(200);
    const response=await submitDamage();
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({encounter:{tabletop:true,version:2},summary:{actorId:"actor",targetId:"target"}});
    expect(fake.write).toHaveBeenCalledOnce();
  } finally {
    fake.admin=false;
    fake.identity="actor-account";
  }
});


describe("live privacy for Damage and Interpose through the GM sheet", () => {
  const encounterId = "scope-table";
  const encounterPath = "/encounters/" + encounterId;
  const receiptPath = encounterPath + "/actionAuthority/interpose";
  const targetSheet = "/users/target-account/characters/target-sheet";
  const interposerSheet = "/users/helper-account/characters/helper-sheet";
  const params = { params: Promise.resolve({ encounterId }) };
  function submit(path: string, body: object, scopedVersion?: number) {
    return new Request("http://127.0.0.1/api/encounters/" + encounterId + "/" + path, {
      method: "POST",
      headers: {
        Authorization: "Bearer test-fixture",
        ...(scopedVersion === undefined ? {} : { "x-midnight-gm-turn-version": String(scopedVersion) }),
      },
      body: JSON.stringify(body),
    });
  }
  function attack(version?: number) {
    return POST(submit("damage", { powerId: "strike", effectId: "dano", targetId: "target" }, version), params);
  }
  async function withTable(run: () => Promise<void>) {
    fake.store.clear();
    fake.write.mockClear();
    fake.identity = "table-gm";
    fake.admin = true;
    const dice = vi.spyOn(Math, "random").mockReturnValue(0.75);
    try {
      let state = createEncounterState("table");
      let session = createSessionState();
      for (const [id, x, initiative] of [["actor", 0, 30], ["target", 5, 20], ["helper", 2, 10]] as const) {
        const userId = id + "-account";
        const characterId = id + "-sheet";
        state = applyEncounterEvent(state, { type: "add-participant", participant: {
          id, userId, characterId, label: id, initiative, position: { x, y: 0 },
        } }).state;
        session = applySessionEvent(session, { type: "register-participant", participantId: id, kind: "character" }).state;
        fake.store.set("/users/" + userId + "/characters/" + characterId, {
          ...sheet(characterId, userId),
          ...(id === "helper" ? { advantages: [{ advantageId: "interpor", ranks: 1 }] } : {}),
        });
      }
      state = applyEncounterEvent(state, { type: "start-encounter" }).state;
      state = { ...state, interposeAllies: [{ interposerId: "helper", allyId: "target", movementFeet: 30 }] };
      fake.store.set(encounterPath, { adminId: "table-gm", tabletop: true, title: "Table",
        participantUserIds: ["actor-account", "target-account", "helper-account"],
        status: "active", version: 1, state, session, createdAt: new Date(0), updatedAt: new Date(0),
      });
      await run();
    } finally {
      dice.mockRestore();
      fake.identity = "actor-account";
      fake.admin = false;
    }
  }

  it.each(["hidden-sheet", "frozen-account"])("preserves scoped target privacy for a %s", (change) => withTable(async () => {
    if (change === "hidden-sheet") fake.store.set(targetSheet, { ...fake.store.get(targetSheet), adminHidden: true });
    else fake.store.set("/users/target-account", { disabled: true });
    const denied = await attack(1);
    expect(denied.status).toBe(403);
    expect(await denied.json()).toEqual({ message: "As ações desta ficha não estão disponíveis." });
    expect(fake.write).not.toHaveBeenCalled();
    expect(fake.store.has(receiptPath)).toBe(false);
  }));

  it("omits an unavailable optional Interpose sheet without changing the ordinary owner path", () => withTable(async () => {
    const before = fake.store.get(encounterPath)!;
    fake.store.set(interposerSheet, { ...fake.store.get(interposerSheet), adminHidden: true });
    const delegated = await attack(1);
    expect(delegated.status, await delegated.clone().text()).toBe(200);
    expect(await delegated.json()).toMatchObject({ summary: { outcome: "hit" } });
    expect(mapStoredEncounter(encounterId, fake.store.get(encounterPath)!).state.interposeWindow).toBeUndefined();
    expect(fake.store.has(receiptPath)).toBe(false);

    fake.store.set(encounterPath, before);
    fake.identity = "actor-account";
    fake.admin = false;
    const owner = await attack();
    expect(owner.status, await owner.clone().text()).toBe(200);
    expect(mapStoredEncounter(encounterId, fake.store.get(encounterPath)!).state.interposeWindow?.eligibleIds).toEqual(["helper"]);
  }));

  it.each(["hidden original target", "missing original target", "hidden replacement target"])("closes safely for a %s", (change) => withTable(async () => {
    const delegated = await attack(1);
    expect(delegated.status, await delegated.clone().text()).toBe(200);
    const before = mapStoredEncounter(encounterId, fake.store.get(encounterPath)!);
    expect(before.state.interposeWindow?.eligibleIds).toEqual(["helper"]);
    expect(fake.store.has(receiptPath)).toBe(true);
    const replacement = change === "hidden replacement target";
    const changedSheet = replacement ? interposerSheet : targetSheet;
    if (change === "missing original target") fake.store.delete(changedSheet);
    else fake.store.set(changedSheet, { ...fake.store.get(changedSheet), adminHidden: true });
    const windowId = before.state.interposeWindow!.id;
    if (replacement) {
      fake.identity = "helper-account";
      fake.admin = false;
    }
    const body = replacement ? { command: "claim", interposerId: "helper" }
      : { command: "finish" };
    const closed = await finishInterpose(submit("interpose", { ...body, version: 2, windowId }), params);
    expect(closed.status, await closed.clone().text()).toBe(200);
    const after = mapStoredEncounter(encounterId, fake.store.get(encounterPath)!);
    expect(after.version).toBe(3);
    expect(after.state.interposeWindow).toBeUndefined();
    expect(after.session).toEqual(before.session);
    expect(after.state.participants).toEqual(before.state.participants);
    expect(after.state.actionsByParticipant).toEqual(before.state.actionsByParticipant);
    expect(fake.store.has(receiptPath)).toBe(false);
  }));
});
