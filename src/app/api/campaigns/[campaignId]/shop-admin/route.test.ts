import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "./route";

const { getAdminDb, verifyIdToken } = vi.hoisted(() => ({
  getAdminDb: vi.fn(),
  verifyIdToken: vi.fn(),
}));

vi.mock("@/lib/firebaseAdmin", () => ({ getAdminDb, verifyIdToken }));
vi.mock("@/lib/mappers/character-mapper", () => ({
  mapFirestoreToCharacter: vi.fn(),
}));

const campaignId = "campaign-1";
const catalogPath = `campaigns/${campaignId}/shopListings`;
const listingId = "listing-1";
const listingPath = `${catalogPath}/${listingId}`;
const campaignPath = `campaigns/${campaignId}`;
const listing = {
  name: "Rádio",
  description: "Para comunicação em missão.",
  kind: "equipment",
  price: 24,
  stock: 3,
  limitPerMember: 1,
  published: true,
};

type StoredData = Record<string, unknown>;

function fakeDb() {
  const fixture = new Map<string, StoredData>([
    [
      campaignPath,
      {
        name: "Campanha de teste",
        ownerUserId: "gm",
        members: [
          { userId: "gm", role: "administrator", characterIds: [] },
          { userId: "player", role: "member", characterIds: ["hero"] },
        ],
      },
    ],
    ["users/player/characters/hero", { powerPoints: 120, equipmentPoints: 5 }],
    ["assets/radio", { pointCost: 4 }],
  ]);
  const snapshot = vi.fn((path: string) => {
    const data = fixture.get(path);
    return {
      id: path.split("/").at(-1)!,
      exists: data !== undefined,
      data: () => data,
    };
  });
  const set = vi.fn((reference: { path: string }, data: StoredData) => {
    fixture.set(reference.path, data);
  });
  const get = vi.fn(async (reference: { path: string }) =>
    snapshot(reference.path),
  );
  const transaction = { get, set };

  const entries = {
    doc: vi.fn((id = listingId) => ({ id, path: `${catalogPath}/${id}` })),
    get: vi.fn(async () => ({
      docs: [...fixture.keys()]
        .filter((key) => key.startsWith(`${catalogPath}/`))
        .map(snapshot),
    })),
  };
  const campaigns = {
    doc: vi.fn((id: string) => ({
      id,
      path: `campaigns/${id}`,
      get: async () => snapshot(`campaigns/${id}`),
      collection: vi.fn((name: string) => {
        if (name !== "shopListings")
          throw new Error(`Unexpected collection: ${name}`);
        return entries;
      }),
    })),
  };

  return {
    fixture,
    get,
    set,
    collection: vi.fn((name: string) => {
      if (name === "privateAccountErasureLocks") {
        return {
          doc: (id: string) => ({
            id,
            path: name + "/" + id,
            get: async () => snapshot(name + "/" + id),
          }),
        };
      }
      if (name !== "campaigns")
        throw new Error(`Unexpected collection: ${name}`);
      return campaigns;
    }),
    runTransaction: vi.fn(
      async (callback: (tx: typeof transaction) => unknown) =>
        callback(transaction),
    ),
  };
}

const context = () => ({ params: Promise.resolve({ campaignId }) });

function request(method: "GET" | "POST", token?: string, body?: unknown) {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return new Request(
    `https://example.test/api/campaigns/${campaignId}/shop-admin`,
    {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    },
  );
}

let db: ReturnType<typeof fakeDb>;

beforeEach(() => {
  vi.resetAllMocks();
  db = fakeDb();
  getAdminDb.mockReturnValue(db);
  verifyIdToken.mockImplementation(async (token: string) => {
    if (token === "test-gm") return { uid: "gm", admin: false };
    if (token === "test-player") return { uid: "player", admin: true };
    throw new Error("Invalid test token");
  });
});

describe("campaign GM shop catalog API", () => {
  it("returns 401 for missing or invalid authentication before any database work", async () => {
    const missing = await GET(request("GET"), context());
    const invalid = await POST(
      request("POST", "expired-test-token", { listing }),
      context(),
    );

    expect(missing.status).toBe(401);
    expect(invalid.status).toBe(401);
    expect(verifyIdToken).toHaveBeenCalledWith("expired-test-token");
    expect(getAdminDb).not.toHaveBeenCalled();
  });

  it("rejects catalog reads and writes from non-GMs even with a platform admin claim", async () => {
    const read = await GET(request("GET", "test-player"), context());
    const write = await POST(
      request("POST", "test-player", { listing }),
      context(),
    );

    expect(read.status).toBe(403);
    expect(write.status).toBe(403);
    expect(db.set).not.toHaveBeenCalled();
    expect(db.fixture.has(listingPath)).toBe(false);
  });

  it("stores the credit price in the catalog only and returns the published listing", async () => {
    const before = [...db.fixture.entries()];
    const create = await POST(
      request("POST", "test-gm", { listing }),
      context(),
    );

    expect(create.status).toBe(200);
    expect(await create.json()).toEqual({
      listing: { ...listing, id: listingId, version: 1 },
    });

    const read = await GET(request("GET", "test-gm"), context());
    expect(read.status).toBe(200);
    expect(await read.json()).toEqual({
      listings: [{ ...listing, id: listingId, version: 1 }],
    });

    expect(db.set).toHaveBeenCalledTimes(1);
    expect(db.set).toHaveBeenCalledWith(
      expect.objectContaining({ path: listingPath }),
      { ...listing, version: 1 },
    );
    expect([...db.fixture.entries()]).toEqual([
      ...before,
      [listingPath, { ...listing, version: 1 }],
    ]);
    expect(db.collection.mock.calls.map(([path]) => path)).toEqual([
      "campaigns",
      "privateAccountErasureLocks",
      "campaigns",
    ]);
  });

  it("withdraws a listing without deleting it and rejects stale updates without further writes", async () => {
    db.fixture.set(listingPath, { ...listing, version: 1 });
    const withdrawn = { ...listing, published: false };
    const unpublish = await POST(
      request("POST", "test-gm", {
        id: listingId,
        version: 1,
        listing: withdrawn,
      }),
      context(),
    );

    expect(unpublish.status).toBe(200);
    expect(await unpublish.json()).toEqual({
      listing: { ...withdrawn, id: listingId, version: 2 },
    });
    expect(db.fixture.get(listingPath)).toEqual({ ...withdrawn, version: 2 });

    const stale = await POST(
      request("POST", "test-gm", {
        id: listingId,
        version: 1,
        listing,
      }),
      context(),
    );

    expect(stale.status).toBe(409);
    expect(db.set).toHaveBeenCalledTimes(1);
    expect(db.fixture.get(listingPath)).toEqual({ ...withdrawn, version: 2 });
  });
});
