import { beforeEach, describe, expect, it, vi } from "vitest";
import { InventoryWriteError } from "@/lib/inventory-item-write";

const mock = vi.hoisted(() => ({
  verify: vi.fn(),
  read: vi.fn(),
  write: vi.fn(),
}));
vi.mock("@/lib/firebaseAdmin", () => ({
  getAdminAuth: () => ({ verifyIdToken: mock.verify }),
  getAdminDb: () => ({ fixture: true }),
}));
vi.mock("@/lib/inventory-item-write", async (original) => ({
  ...(await original<typeof import("@/lib/inventory-item-write")>()),
  readInventoryMedia: mock.read,
  writeInventoryItem: mock.write,
}));
import { GET, POST } from "./route";

const path = "http://test.invalid/api/inventory/hero";
const route = { params: Promise.resolve({ characterId: "hero" }) };
const identity = { Authorization: "Bearer synthetic-id" };

beforeEach(() => {
  vi.resetAllMocks();
  mock.verify.mockResolvedValue({ uid: "real-actor", admin: false });
  mock.read.mockResolvedValue({ newVersion: 2, inventoryItemMedia: {} });
  mock.write.mockResolvedValue({ newVersion: 3, inventoryItemMedia: {} });
});

describe("private inventory HTTP boundary", () => {
  it("rejects unsigned/bad credentials and does not touch a character", async () => {
    expect(
      (await GET(new Request(path + "?ownerId=owner"), route)).status,
    ).toBe(401);
    mock.verify.mockRejectedValueOnce(new Error("revoked"));
    expect(
      (
        await POST(
          new Request(path, { method: "POST", headers: identity }),
          route,
        )
      ).status,
    ).toBe(401);
    expect(mock.read).not.toHaveBeenCalled();
    expect(mock.write).not.toHaveBeenCalled();
  });

  it("derives actor/role only from the verified token and preserves the requested CAS revision", async () => {
    const response = await POST(
      new Request(path, {
        method: "POST",
        headers: identity,
        body: JSON.stringify({
          actor: { uid: "owner", admin: true },
          ownerId: "owner",
          baseVersion: 2,
          mutation: { itemId: "item", item: null },
        }),
      }),
      route,
    );
    expect(response.status).toBe(200);
    expect(mock.verify).toHaveBeenCalledWith("synthetic-id", true);
    expect(mock.write).toHaveBeenCalledWith(
      expect.anything(),
      { uid: "real-actor", admin: false },
      "owner",
      "hero",
      2,
      { itemId: "item", item: null },
    );
  });

  it("keeps attachment reads private/no-cache and forwards an authorization denial", async () => {
    mock.read.mockRejectedValueOnce(
      new InventoryWriteError(404, "Ficha indisponível."),
    );
    expect(
      (
        await GET(
          new Request(path + "?ownerId=owner", { headers: identity }),
          route,
        )
      ).status,
    ).toBe(404);
    expect(mock.read).toHaveBeenCalledWith(
      expect.anything(),
      { uid: "real-actor", admin: false },
      "owner",
      "hero",
    );
    const own = await GET(
      new Request(path + "?ownerId=real-actor", { headers: identity }),
      route,
    );
    expect(own.headers.get("Cache-Control")).toBe("no-store, private");
    expect(await own.json()).toEqual({ newVersion: 2, inventoryItemMedia: {} });
  });
});
