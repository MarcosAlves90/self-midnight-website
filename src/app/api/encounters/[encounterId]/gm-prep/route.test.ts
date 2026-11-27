import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  docs: new Map<string, Record<string, unknown>>(),
  writes: 0,
}));
vi.mock("@/lib/mappers/character-mapper", () => ({
  mapFirestoreToCharacter: (id: string, data: Record<string, unknown>) => ({
    ...data,
    id,
  }),
}));
vi.mock("@/lib/firebaseAdmin", () => {
  class Ref {
    readonly id: string;
    constructor(readonly path: string) {
      this.id = path.split("/").at(-1)!;
    }
    collection(name: string) {
      return new Collection(`${this.path}/${name}`);
    }
    async get() {
      const data = state.docs.get(this.path);
      return { id: this.id, exists: !!data, data: () => data };
    }
  }
  class Collection {
    constructor(readonly path: string) {}
    doc(id: string) {
      return new Ref(`${this.path}/${id}`);
    }
    where() {
      return {
        get: async () => ({
          docs: await Promise.all(["c1", "c2"].map((id) => this.doc(id).get())),
        }),
      };
    }
  }
  return {
    verifyIdToken: async (token: string) => ({ uid: token }),
    getAdminDb: () => ({
      collection: (name: string) => new Collection(name),
      runTransaction: async (run: (tx: unknown) => Promise<unknown>) => {
        const writes: [Ref, Record<string, unknown>][] = [];
        const result = await run({
          get: (ref: Ref) => ref.get(),
          set: (ref: Ref, data: Record<string, unknown>) =>
            writes.push([ref, data]),
        });
        for (const [ref, data] of writes)
          state.docs.set(ref.path, structuredClone(data));
        state.writes += writes.length;
        return result;
      },
    }),
  };
});

import { GET, POST } from "./route";

const send = (
  user: string | null,
  body?: unknown,
  id = "arena",
  campaign = "c1",
) => {
  const request = new Request(
    `https://midnight.invalid/api/encounters/${id}/gm-prep?campaignId=${campaign}`,
    {
      method: body ? "POST" : "GET",
      ...(user ? { headers: { Authorization: `Bearer ${user}` } } : {}),
      ...(body ? { body: JSON.stringify(body) } : {}),
    },
  );
  const context = { params: Promise.resolve({ encounterId: id }) };
  return body ? POST(request, context) : GET(request, context);
};
const saveNpc = {
  action: "save-npc",
  campaignId: "c1",
  draft: {
    sheetId: "gm-sheet",
    role: "animal",
    animalMinion: true,
    estimatedPowerLevel: 7,
    context: "Protege a ponte.",
  },
};
const obstacle = {
  id: "ch1",
  kind: "hazard",
  label: "Ponte instável",
  check: "Acrobacia",
  difficulty: 15,
  trigger: "A ponte recebe um impacto",
  effect: "O GM decide a queda e as consequências.",
};
const hazard = { action: "save-obstacle", campaignId: "c1", obstacle };

beforeEach(() => {
  state.docs.clear();
  state.writes = 0;
  state.docs.set("campaigns/c1", {
    name: "Primeira",
    members: [
      { userId: "gm", role: "administrator", characterIds: ["gm-sheet"] },
      { userId: "player", role: "member", characterIds: ["player-sheet"] },
    ],
  });
  state.docs.set("campaigns/c2", {
    name: "Segunda",
    members: [
      { userId: "gm", role: "administrator", characterIds: ["other-sheet"] },
    ],
  });
  const actor = {
    id: "npc",
    label: "Lobo",
    userId: "gm",
    characterId: "gm-sheet",
    npcCampaignId: "c1",
  };
  const ownerPc = {
    id: "gm-as-pc",
    label: "PC do GM",
    userId: "gm",
    characterId: "gm-sheet",
  };
  const pc = {
    id: "pc",
    label: "Jogador",
    userId: "player",
    characterId: "player-sheet",
  };
  for (const [id, participants] of Object.entries({
    arena: { npc: actor, "gm-as-pc": ownerPc, pc },
    challenge: { pc },
    unrelated: {},
    mixed: { npc: { ...actor, npcCampaignId: "c2" }, pc },
  }))
    state.docs.set(`encounters/${id}`, {
      adminId: "gm",
      status: "active",
      participantUserIds: ["player"],
      state: { id, participants, round: 1 },
      session: { unchanged: "combat" },
    });
  state.docs.set("users/gm/characters/gm-sheet", {
    userId: "gm",
    version: 4,
    identity: { name: "Lobo" },
    attributes: [
      { id: "AGI", value: 3 },
      { id: "VIG", value: 2 },
    ],
    defenses: { esquiva: 2 },
    powers: [
      {
        id: "bite",
        name: "Mordida",
        rank: 5,
        descriptors: ["mordida"],
        modifiers: [],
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
  });
});

describe("GM threat preparation API", () => {
  it("restricts preparation to both owning GMs and rejects forged stats and foreign sheets", async () => {
    expect((await send(null)).status).toBe(401);
    expect((await send("player")).status).toBe(403);
    expect((await send("player", hazard)).status).toBe(403);
    state.docs.set("encounters/player-scene", {
      ...state.docs.get("encounters/arena"),
      adminId: "player",
    });
    expect((await send("player", hazard, "player-scene")).status).toBe(403);
    expect(
      (
        await send("gm", {
          ...saveNpc,
          draft: { ...saveNpc.draft, sheetId: "player-sheet" },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await send("gm", {
          ...saveNpc,
          draft: { ...saveNpc.draft, defenses: [] },
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await send("gm", {
          ...hazard,
          obstacle: { ...obstacle, automaticRoll: true },
        })
      ).status,
    ).toBe(400);
    expect(state.writes).toBe(0);
  });

  it("uses server sheet stats and links only real NPCs, never a duplicate or ordinary PC", async () => {
    const saved = await send("gm", saveNpc);
    expect(saved.status).toBe(200);
    const { template } = await saved.json();
    expect(template).toMatchObject({
      ownerId: "gm",
      sheetVersion: 4,
      role: "animal",
      usesMinionRules: true,
      powers: ["Mordida"],
    });
    expect(template.defenses).toContainEqual({ id: "esquiva", value: 5 });
    expect(template.effects).toContainEqual({
      powerId: "bite",
      effectId: "dano",
      label: "Mordida · Dano",
      rank: 5,
    });
    const attach = {
      action: "link-npc",
      campaignId: "c1",
      sheetId: "gm-sheet",
      participantId: "npc",
    };
    expect(
      (await send("gm", { ...attach, participantId: "gm-as-pc" })).status,
    ).toBe(409);
    expect((await send("gm", { ...attach, participantId: "pc" })).status).toBe(
      409,
    );
    expect((await send("gm", attach)).status).toBe(200);
    expect((await send("gm", attach)).status).toBe(200);
    const before = state.docs.get("users/gm/characters/gm-sheet")!;
    state.docs.set("users/gm/characters/gm-sheet", { ...before, version: 5 });
    expect((await send("gm", attach)).status).toBe(409);
    const current = await (await send("gm")).json();
    expect(current.prep.npcs).toEqual([{ participantId: "npc", template }]);
    expect(current.participants.map(({ id }: { id: string }) => id)).toEqual([
      "npc",
    ]);
    expect(
      Object.keys(
        (state.docs.get("encounters/arena")?.state as { participants: object })
          .participants,
      ),
    ).toHaveLength(3);
  });

  it.each([
    ["villain", false],
    ["minion", true],
    ["animal", false],
  ])(
    "sets typed role %s without inventing minion status",
    async (role, usesMinionRules) => {
      const response = await send("gm", {
        ...saveNpc,
        draft: {
          ...saveNpc.draft,
          role,
          animalMinion: false,
          estimatedPowerLevel: null,
        },
      });
      expect(response.status).toBe(200);
      expect((await response.json()).template).toMatchObject({
        role,
        usesMinionRules,
        estimatedPowerLevel: null,
      });
    },
  );

  it("retains preparation after reopening a trusted encounter without any combat mutation", async () => {
    expect((await send("gm", hazard, "unrelated")).status).toBe(409);
    expect((await send("gm", hazard, "mixed")).status).toBe(409);
    expect((await send("gm", hazard, "challenge")).status).toBe(200);
    expect(
      (
        await send(
          "gm",
          {
            ...hazard,
            obstacle: { ...obstacle, kind: "challenge", difficulty: 17 },
          },
          "challenge",
        )
      ).status,
    ).toBe(200);
    const snapshot = state.docs.get("encounters/challenge");
    for (const [key, value] of state.docs)
      state.docs.set(key, JSON.parse(JSON.stringify(value)));
    const reopened = await send("gm", undefined, "challenge");
    expect(reopened.status).toBe(200);
    expect((await reopened.json()).prep).toEqual({
      campaignId: "c1",
      npcs: [],
      obstacles: [{ ...obstacle, kind: "challenge", difficulty: 17 }],
    });
    expect(state.docs.get("encounters/challenge")).toEqual(snapshot);
  });
});
