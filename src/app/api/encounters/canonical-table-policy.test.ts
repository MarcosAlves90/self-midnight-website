import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CreateEncounterInput } from "@/services/repository/encounter-repo";
import { LocalEncounterRepository, resetLocalEncounterRepositoryForTests } from "@/services/repository/local-encounter-repo";
import { LocalEncounterFixtureRepository } from "@/test/fixtures/local-encounter-fixture-repository";
import { POST as create } from "./route";
import { POST as duplicate } from "./[encounterId]/duplicate/route";

const mocks = vi.hoisted(() => ({
  write: vi.fn(),
  openDb: vi.fn(),
  source: {} as Record<string, unknown>,
}));

vi.mock("@/lib/firebaseAdmin", () => ({
  verifyIdToken: async (token: string) => ({ uid: token, admin: token === "gm" }),
  getAdminDb: mocks.openDb,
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

  it("rejects hosted legacy creation before opening the database", async () => {
    expect((await create(post("", input))).status).toBe(400);
    expect(mocks.openDb).not.toHaveBeenCalled();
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
