import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import { mapStoredEncounter } from "../../encounter-document";
import { GET, POST } from "./route";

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
  return {
    verifyIdToken: async () => ({ uid: fake.identity, admin: fake.admin }),
    getAdminDb: () => ({
      collection: (name: string) => collection("", name),
      runTransaction: (operation: (transaction: unknown) => unknown) =>
        operation({
          get: ({ id, path }: { id: string; path: string }) => ({
            id,
            exists: fake.store.has(path),
            data: () => fake.store.get(path),
          }),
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
