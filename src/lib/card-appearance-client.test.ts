import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readHostedCardAppearances, writeHostedCardAppearance } from "./card-appearance-client";

const fixture = vi.hoisted(() => ({ auth: { currentUser: null as null | { uid: string; getIdToken: () => Promise<string> } } }));
vi.mock("@/lib/firebase-auth", () => ({ getClientAuth: () => fixture.auth }));

describe("hosted card appearance transport", () => {
  const send = vi.fn<typeof fetch>();
  const tag = '"' + "a".repeat(64) + '"';
  beforeEach(() => {
    send.mockReset();
    fixture.auth.currentUser = { uid: "fixture-owner", getIdToken: async () => "synthetic-session" };
    vi.stubGlobal("fetch", send);
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it("loads the active owner's sheet revisions in one bounded batch even without saved templates", async () => {
    send.mockResolvedValue(Response.json({ revisions: [{ id: "first", version: 3, editTag: tag }], appearances: [] }));
    const result = await readHostedCardAppearances("fixture-owner", ["first", "first", "second"]);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]?.[0]).toBe("/api/account/character-appearances?id=first&id=second");
    expect(result.get("first")).toEqual({ id: "first", version: 3, editTag: tag });
    expect(result.size).toBe(1);
  });

  it("rejects another account before requesting and discards results after a session switch", async () => {
    await expect(readHostedCardAppearances("owner-elsewhere", ["first"])).rejects.toMatchObject({ status: 401 });
    expect(send).not.toHaveBeenCalled();
    send.mockImplementation(async () => {
      fixture.auth.currentUser = { uid: "fixture-owner", getIdToken: async () => "another-session" };
      return Response.json({ revisions: [{ id: "first", version: 3, editTag: tag }], appearances: [] });
    });
    await expect(readHostedCardAppearances("fixture-owner", ["first"])).rejects.toMatchObject({ status: 401 });
  });

  it("preserves the precondition and reports a stale write without retrying", async () => {
    send.mockResolvedValue(Response.json({ error: "versão mudou" }, { status: 412 }));
    await expect(writeHostedCardAppearance("fixture-owner", "first", tag, '{"version":1}')).rejects.toMatchObject({ status: 412 });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith("/api/characters/first/appearance", expect.objectContaining({
      method: "PUT", cache: "no-store", body: '{"version":1}',
      headers: { authorization: "Bearer synthetic-session", "if-match": tag, "content-type": "application/json" },
    }));
  });

  it("keeps a malformed or unrequested decoration from becoming presentation data", async () => {
    send.mockResolvedValue(Response.json({
      revisions: [{ id: "first", version: 3, editTag: tag }],
      appearances: [{ id: "third", version: 3, appearance: { version: 1 } }, { id: "first", version: 3, appearance: { version: 2 } }],
    }));
    const result = await readHostedCardAppearances("fixture-owner", ["first"]);
    expect(result.get("first")).not.toHaveProperty("appearance");
    expect(result.has("third")).toBe(false);
  });

  it("rejects more than 24 distinct IDs before making a request", async () => {
    await expect(readHostedCardAppearances("fixture-owner", Array.from({ length: 25 }, (_, i) => "sheet-" + i)))
      .rejects.toMatchObject({ status: 400 });
    expect(send).not.toHaveBeenCalled();
  });

  it("resets with no template body and returns the server's next revision", async () => {
    const next = '"' + "b".repeat(64) + '"';
    send.mockResolvedValue(Response.json({ version: 4, editTag: next }));
    await expect(writeHostedCardAppearance("fixture-owner", "first", tag, null)).resolves.toEqual({ version: 4, editTag: next });
    expect(send.mock.calls[0]?.[1]).toMatchObject({ method: "DELETE" });
    expect(send.mock.calls[0]?.[1]).not.toHaveProperty("body");
  });
});
