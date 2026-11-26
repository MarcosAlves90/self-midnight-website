import { afterEach, describe, expect, it, vi } from "vitest";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

const mocks = vi.hoisted(() => ({
  verify: vi.fn(),
  doc: vi.fn(),
  db: vi.fn(),
}));

vi.mock("@/lib/firebaseAdmin", () => ({
  verifyIdToken: mocks.verify,
  getAdminDb: mocks.db,
}));

import { GET } from "./[encounterId]/archive/route";
import { POST } from "./archive/route";

const url = "https://example.test/api/encounters/";
const owner = "gm";
const params = { params: Promise.resolve({ encounterId: "test-id" }) };
const now = new Date("2026-11-20T00:00:00.000Z");
const source: EncounterDocument = {
  id: "test-id",
  adminId: owner,
  title: "Encontro",
  participantUserIds: [],
  state: {
    id: "test-id",
    started: false,
    round: 0,
    participants: {},
    initiativeOrder: [],
    activeParticipantId: null,
    actionsByParticipant: {},
  },
  status: "active",
  version: 1,
  createdAt: now,
  updatedAt: now,
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

describe("encounter archive routes", () => {
  it("requires an authenticated account and server key", async () => {
    expect((await GET(new Request(url), params)).status).toBe(401);
    expect((await POST(new Request(url, { method: "POST" }))).status).toBe(401);
    mocks.verify.mockResolvedValue({ uid: owner });
    vi.stubEnv("ENCOUNTER_ARCHIVE_SECRET", "");
    expect(
      (
        await GET(
          new Request(url, { headers: { authorization: "Bearer yes" } }),
          params,
        )
      ).status,
    ).toBe(503);
    expect(mocks.db).not.toHaveBeenCalled();
  });

  it("exports owned state and imports it detached without touching Firestore", async () => {
    vi.stubEnv(
      "ENCOUNTER_ARCHIVE_SECRET",
      "test key for detached encounter archive",
    );
    mocks.verify.mockResolvedValue({ uid: owner });
    const collection = vi.fn((name: string) => ({
      doc: () => ({
        get: async () => ({
          exists: name === "encounters",
          id: source.id,
          data: () => (name === "encounters" ? source : undefined),
        }),
      }),
    }));
    mocks.db.mockReturnValue({ collection });
    const headers = { authorization: "Bearer yes" };
    const exported = await GET(new Request(url, { headers }), params);
    expect(exported.status).toBe(200);
    expect(exported.headers.get("content-disposition")).toMatch(/attachment/);
    expect(exported.headers.get("cache-control")).toMatch(/no-store/);
    const file = await exported.text();
    mocks.db.mockClear();
    const imported = await POST(
      new Request(url, { method: "POST", headers, body: file }),
    );
    expect(imported.status).toBe(200);
    expect(await imported.json()).toMatchObject({
      mode: "detached",
      current: { state: source.state },
    });
    expect(mocks.db).not.toHaveBeenCalled();

    mocks.verify.mockResolvedValue({ uid: "other" });
    expect((await GET(new Request(url, { headers }), params)).status).toBe(404);
    expect(
      (await POST(new Request(url, { method: "POST", headers, body: file })))
        .status,
    ).toBe(422);
  });
});
