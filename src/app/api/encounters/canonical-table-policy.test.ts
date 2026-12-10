import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CreateEncounterInput } from "@/services/repository/encounter-repo";
import { LocalEncounterRepository, resetLocalEncounterRepositoryForTests } from "@/services/repository/local-encounter-repo";
import { LocalEncounterFixtureRepository } from "@/test/fixtures/local-encounter-fixture-repository";
import { POST as create } from "./route";
import { POST as duplicate } from "./[encounterId]/duplicate/route";

const mocks = vi.hoisted(() => ({
  write: vi.fn(),
  openDb: vi.fn(),
  eligible: vi.fn(),
  source: {} as Record<string, unknown>,
}));

vi.mock("@/lib/firebaseAdmin", () => ({
  verifyIdToken: async (token: string) => ({ uid: token, admin: token === "gm" || token === "other-admin" }),
  getAdminDb: mocks.openDb,
}));

vi.mock("@/lib/tabletop-account-access", () => ({
  assertEligibleTabletopAccount: mocks.eligible,
}));

const input: CreateEncounterInput = { title: "Legacy scene", participants: [
  { userId: "gm", label: "Old hero", initiative: 10 },
] };

function post(path: string, payload: unknown, uid = "gm") {
  return new Request("https://example.test/api/encounters" + path, {
    method: "POST",
    headers: { Authorization: "Bearer " + uid },
    body: JSON.stringify(payload),
  });
}

describe("legacy encounter creation and clone protection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetLocalEncounterRepositoryForTests();
  });

  it.each([
    { flag: "omitted", fields: {} },
    { flag: "false", fields: { tabletop: false } },
  ])("rejects hosted legacy creation when tabletop is $flag without touching participant access", async ({ fields }) => {
    const response = await create(post("", {
      ...input, ...fields,
      participants: [{ userId: "other-admin", label: "Other admin's character", initiative: 10 }],
    }));
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ message: expect.stringMatching(/legados/) });
    expect(mocks.openDb).not.toHaveBeenCalled();
    expect(mocks.eligible).not.toHaveBeenCalled();
    expect(mocks.write).not.toHaveBeenCalled();
  });

  it("filters the creator and noncreator admin from canonical tabletop membership without removing placed characters", async () => {
    mocks.openDb.mockReturnValue({
      collection: () => ({ doc: (id = "table") => ({ id, get: async () => ({ exists: true }) }) }),
      runTransaction: async (work: (tx: unknown) => unknown) => work({
        get: async () => ({ exists: false }),
        create: mocks.write,
      }),
    });
    mocks.eligible.mockImplementation(async (_db, _tx, uid: string) => ({ administrator: uid === "other-admin" }));
    const response = await create(post("", { title: "Table", tabletop: true, participants: [
      { userId: "gm", label: "Host hero", initiative: 12 },
      { userId: "other-admin", label: "Guest admin hero", initiative: 10 },
      { userId: "regular", label: "Regular hero", initiative: 8 },
    ] }));
    expect(response.status).toBe(201);
    const { encounter } = await response.json();
    expect(encounter.participantUserIds).toEqual(["regular"]);
    expect(Object.values(encounter.state.participants)).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "other-admin", label: "Guest admin hero" }),
      expect.objectContaining({ id: "regular", label: "Regular hero" }),
    ]));
    expect(mocks.write).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      participantUserIds: ["regular"], verifiedPlayerMemberIds: ["regular"],
    }));
  });

  it("rejects cloning a hosted legacy record even for its original administrator", async () => {
    const historical = await new LocalEncounterFixtureRepository("gm", true).createEncounter(input);
    mocks.source = historical as unknown as Record<string, unknown>;
    mocks.openDb.mockReturnValue({
      collection: () => ({ doc: () => ({}) }),
      runTransaction: async (work: (tx: unknown) => unknown) => work({
        get: async () => ({ id: "legacy", exists: true, data: () => mocks.source }),
        create: mocks.write,
      }),
    });
    const response = await duplicate(post("/legacy/duplicate", { title: "Copy" }), {
      params: Promise.resolve({ encounterId: "legacy" }),
    });
    expect(response.status).toBe(404);
    expect(mocks.write).not.toHaveBeenCalled();
  });

  it("rejects local legacy writes and cloning but still creates and clones a canonical table", async () => {
    const repo = new LocalEncounterRepository("gm", true);
    const historical = await new LocalEncounterFixtureRepository("gm", true).createEncounter(input);
    await expect(repo.createEncounter(input)).rejects.toThrow(/legados/);
    await expect(repo.duplicateEncounter(historical.id, { title: "Copy" })).rejects.toThrow(/não encontrada/);
    const table = await repo.createEncounter({ title: "Mesa nova", tabletop: true, participants: [] });
    const copy = await repo.duplicateEncounter(table.id, { title: "Mesa cópia" });
    expect(copy.tabletop).toBe(true);
    expect(copy.id).not.toBe(table.id);
  });
});
