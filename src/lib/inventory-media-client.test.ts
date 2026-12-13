import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { requestAccountMedia } from "./account-media-client";
import { requestInventoryItemWrite } from "./inventory-item-client";

const auth = vi.hoisted(() => ({
  currentUser: null as {
    uid: string;
    getIdToken: () => Promise<string>;
  } | null,
}));
vi.mock("@/lib/firebase-auth", () => ({ getClientAuth: () => auth }));

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("inventory media requests use the editor's captured actor", () => {
  it("blocks upload and save before starting a request when a different account is active", async () => {
    const token = vi.fn(async () => "other");
    auth.currentUser = { uid: "other", getIdToken: token };
    await expect(requestAccountMedia("POST", {}, "owner")).rejects.toThrow(
      /conta ativa mudou/,
    );
    await expect(
      requestInventoryItemWrite(
        "owner",
        "hero",
        1,
        { itemId: "kit", item: null },
        "owner",
      ),
    ).rejects.toThrow(/conta ativa mudou/);
    expect(token).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("blocks an account switch while obtaining the owner's token", async () => {
    const token = vi.fn(async () => {
      auth.currentUser = { uid: "other", getIdToken: async () => "other" };
      return "owner";
    });
    auth.currentUser = { uid: "owner", getIdToken: token };
    await expect(requestAccountMedia("POST", {}, "owner")).rejects.toThrow(
      /conta ativa mudou/,
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("distinguishes a cover conflict from a revision conflict without matching translated text", async () => {
    auth.currentUser = { uid: "owner", getIdToken: async () => "owner" };
    fetchMock.mockResolvedValueOnce(
      Response.json(
        { error: "generic copy", code: "cover-conflict" },
        { status: 409 },
      ),
    );
    fetchMock.mockResolvedValueOnce(
      Response.json({ error: "generic copy" }, { status: 409 }),
    );
    const write = () =>
      requestInventoryItemWrite(
        "owner",
        "hero",
        1,
        { itemId: "kit", item: null },
        "owner",
      );
    await expect(write()).rejects.toMatchObject({ code: "cover-conflict" });
    await expect(write()).rejects.toMatchObject({ code: undefined });
  });
});
