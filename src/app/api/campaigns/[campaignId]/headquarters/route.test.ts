import { beforeEach, describe, expect, it, vi } from "vitest";
import type { HeadquartersCommand } from "@/modules/campaigns/domain/headquarters";
import { GET, POST } from "./route";

const fixture = vi.hoisted(() => ({
  docs: new Map<string, Record<string, unknown>>(),
  writes: [] as string[],
}));

vi.mock("@/lib/mappers/character-mapper", () => ({
  mapFirestoreToCharacter: (_id: string, data: unknown) => data,
}));

vi.mock("@/lib/firebaseAdmin", () => ({
  verifyIdToken: async (token: string) => ({ uid: token, admin: true }),
  getAdminDb: () => {
    type Reference = {
      path: string;
      filter?: string;
      sort?: string;
      max?: number;
      collection: (name: string) => Reference;
      doc: (name: string) => Reference;
      limit: (max: number) => Reference;
      where: (field: string) => Reference;
      orderBy: (field: string) => Reference;
    };
    function ref(
      path: string,
      filter?: string,
      sort?: string,
      max?: number,
    ): Reference {
      return {
        path,
        filter,
        sort,
        max,
        collection: (name) => ref(path + "/" + name),
        doc: (name) => ref(path + "/" + name),
        limit: (value) => ref(path, filter, sort, value),
        where: (field) => ref(path, field, sort, max),
        orderBy: (field) => ref(path, filter, field, max),
      };
    }
    const snapshot = (path: string) => ({
      exists: fixture.docs.has(path),
      id: path.split("/").at(-1),
      data: () => fixture.docs.get(path),
    });
    return {
      collection: (name: string) => ref(name),
      runTransaction: (run: (tx: unknown) => Promise<unknown>) =>
        run({
          get: async (reference: Reference) => {
            const { path, max, filter, sort } = reference;
            if (!filter && !sort) return snapshot(path);
            const matches = [...fixture.docs.keys()].filter(
              (entry) =>
                entry.startsWith(path + "/") &&
                !entry.slice(path.length + 1).includes("/") &&
                (!filter || fixture.docs.get(entry)?.[filter] === true),
            );
            if (sort)
              matches.sort((a, b) =>
                String(fixture.docs.get(b)?.[sort]).localeCompare(
                  String(fixture.docs.get(a)?.[sort]),
                ),
              );
            const docs = matches.slice(0, max).map(snapshot);
            return { size: docs.length, docs };
          },
          set: (reference: Reference, data: Record<string, unknown>) => {
            fixture.writes.push(reference.path);
            fixture.docs.set(reference.path, data);
          },
          update: (reference: Reference, values: Record<string, unknown>) => {
            fixture.writes.push(reference.path);
            fixture.docs.set(reference.path, {
              ...fixture.docs.get(reference.path),
              ...values,
            });
          },
          create: (reference: Reference, data: Record<string, unknown>) => {
            if (fixture.docs.has(reference.path))
              throw new Error("already exists");
            fixture.writes.push(reference.path);
            fixture.docs.set(reference.path, data);
          },
        }),
    };
  },
}));

const url = "https://test.local/api/campaigns/camp/headquarters";
const context = { params: Promise.resolve({ campaignId: "camp" }) };
const linked: HeadquartersCommand = {
  type: "link",
  characterId: "sheet",
  assetId: "base",
  communicationsFeature: "Rádio HQ",
};
const message = {
  type: "transmit",
  commandId: "12345678-1234-1234-1234-123456789abc",
  text: "  Coordenadas recebidas.  ",
};

function read(actor?: string, baseId?: string) {
  const request = new Request(url + (baseId ? "?baseId=" + baseId : ""), {
    headers: actor ? { Authorization: "Bearer " + actor } : {},
  });
  return GET(request, context);
}
function write(actor: string, command: unknown) {
  return POST(
    new Request(url, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + actor,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(command),
    }),
    context,
  );
}
async function link(data: HeadquartersCommand = linked): Promise<string> {
  const result = await write("gm", data);
  expect(result.status).toBe(200);
  const payload = await result.json();
  expect(payload.bases[0].id).toMatch(/^[a-f0-9]{64}$/);
  return payload.bases[0].id;
}
function grant(baseId: string) {
  return write("gm", { type: "grant", baseId, userId: "player" });
}

const gm = {
  userId: "gm",
  role: "administrator",
  characterIds: ["sheet"],
  joinedAt: "2026-01-01",
};
const player = {
  userId: "player",
  role: "member",
  characterIds: ["player-sheet"],
  joinedAt: "2026-01-01",
};

function setMembership(members: unknown[]) {
  fixture.docs.set("campaigns/camp", {
    name: "Campanha",
    ownerUserId: "gm",
    members,
  });
}
function setAsset(features: string[], pointCost = 4) {
  fixture.docs.set("users/gm/characters/sheet", {
    userId: "gm",
    advantages: [{ id: "equip", advantageId: "equipamento", ranks: 1 }],
    assets: [
      {
        id: "base",
        kind: "equipment",
        name: "Base Azul",
        pointCost,
        profile: {
          kind: "headquarters",
          size: "medium",
          toughness: 8,
          features,
        },
      },
    ],
  });
}
beforeEach(() => {
  fixture.docs.clear();
  fixture.writes = [];
  setMembership([gm, player]);
  setAsset(["Rádio HQ", "Sistema de segurança"]);
});

describe("operational campaign Headquarters", () => {
  it("restricts mutations to campaign GMs and links only an authorized paid asset", async () => {
    expect((await read()).status).toBe(401);
    expect((await read("nonmember")).status).toBe(403);
    expect((await write("player", linked)).status).toBe(403);
    expect((await write("gm", { ...linked, ownerId: "player" })).status).toBe(
      400,
    );
    expect(
      (await write("gm", { ...linked, characterId: "player-sheet" })).status,
    ).toBe(403);
    expect((await write("gm", { ...linked, assetId: "fake" })).status).toBe(
      409,
    );
    expect(
      (await write("gm", { ...linked, communicationsFeature: "Security" }))
        .status,
    ).toBe(409);
    setAsset(["Rádio HQ", "Sistema de segurança"], 3);
    expect((await write("gm", linked)).status).toBe(409);
    expect(fixture.writes).toHaveLength(0);
  });

  it("does not infer Operations from text; only a paid explicit Communications selection enables the channel", async () => {
    const baseId = await link({ ...linked, communicationsFeature: null });
    expect((await grant(baseId)).status).toBe(200);
    expect((await write("player", { ...message, baseId })).status).toBe(409);
    expect(await (await read("player", baseId)).json()).toMatchObject({
      bases: [
        {
          communicationsFeature: null,
          descriptions: ["Rádio HQ", "Sistema de segurança"],
          access: [],
        },
      ],
      transmissions: [],
    });
    expect(await link()).toBe(baseId);
    expect((await write("player", { ...message, baseId })).status).toBe(200);
    setAsset(["Sistema de segurança"]);
    expect(
      (
        await write("player", {
          ...message,
          baseId,
          commandId: "22345678-1234-1234-1234-123456789abc",
        })
      ).status,
    ).toBe(409);
  });

  it("persists attributed transmissions once and enforces current membership on all reads and writes", async () => {
    const baseId = await link();
    expect(await (await read("player")).json()).toEqual({ bases: [] });
    expect((await write("player", { ...message, baseId })).status).toBe(404);
    expect((await grant(baseId)).status).toBe(200);
    expect(
      (await write("player", { ...message, baseId, senderId: "gm" })).status,
    ).toBe(400);
    expect(
      (await write("player", { ...message, baseId, text: "x".repeat(501) }))
        .status,
    ).toBe(400);
    expect((await write("player", { ...message, baseId })).status).toBe(200);
    expect((await write("player", { ...message, baseId })).status).toBe(200);
    expect(
      (await write("player", { ...message, baseId, text: "other" })).status,
    ).toBe(409);
    expect(await (await read("gm", baseId)).json()).toMatchObject({
      transmissions: [
        {
          senderId: "player",
          type: "communications",
          text: "Coordenadas recebidas.",
        },
      ],
    });
    setMembership([gm]);
    expect((await read("player", baseId)).status).toBe(403);
    setMembership([gm, { ...player, joinedAt: "2026-02-01" }]);
    expect((await read("player", baseId)).status).toBe(404);
    expect((await grant(baseId)).status).toBe(200);
    expect(
      (await write("gm", { type: "revoke", baseId, userId: "player" })).status,
    ).toBe(200);
    expect((await read("player", baseId)).status).toBe(404);
  });

  it("archives the channel and clears previous player rights when relinking an unlinked base", async () => {
    const baseId = await link();
    await grant(baseId);
    await write("player", { ...message, baseId });
    expect((await write("gm", { type: "unlink", baseId })).status).toBe(200);
    expect((await read("gm", baseId)).status).toBe(404);
    expect(await link()).toBe(baseId);
    expect(await (await read("player")).json()).toEqual({ bases: [] });
    expect(await (await read("gm", baseId)).json()).toMatchObject({
      transmissions: [],
      bases: [{ generation: 2 }],
    });
    expect(
      [...fixture.docs.keys()].some((path) =>
        path.includes("/sessions/1/transmissions/"),
      ),
    ).toBe(true);
  });
});
