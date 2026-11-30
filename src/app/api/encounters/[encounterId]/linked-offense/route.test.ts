import { beforeEach, describe, expect, it, vi } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import { COMMON_EXTRAS } from "@/lib/powers/modifiers";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import { adjudicateDeviceLifecycle } from "@/modules/asset-uses/domain/device-lifecycle";
import type { Power } from "@/modules/powers";
import { GET, POST } from "./route";

const mock = vi.hoisted(() => ({ db: vi.fn(), verify: vi.fn(), map: vi.fn(), dice: vi.fn(), write: vi.fn() }));
vi.mock("@/lib/firebaseAdmin", () => ({ getAdminDb: mock.db, verifyIdToken: mock.verify }));
vi.mock("@/lib/mappers/character-mapper", () => ({ mapFirestoreToCharacter: mock.map }));
vi.mock("node:crypto", async (original) => ({ ...await original<typeof import("node:crypto")>(), randomInt: mock.dice }));
vi.mock("@/lib/encounter-archive/storage", () => ({ captureEncounterArchiveOutcome: vi.fn() }));
const context = { params: Promise.resolve({ encounterId: "disarm-encounter" }) };
const fixture = disarmFixture();
let stored: Record<string, unknown>;
const path = "https://midnight.invalid/api/encounters/disarm-encounter/linked-offense";
const input = { expectedVersion: 1, powerId: "linked", targetId: "holder" };
const send = (body = input, user = "actor") => POST(new Request(path, {
  method: "POST", headers: { Authorization: "Bearer " + user }, body: JSON.stringify(body),
}), context);
const option = (user = "actor") => GET(new Request(path, { headers: { Authorization: "Bearer " + user } }), context);

beforeEach(() => {
  vi.clearAllMocks();
  stored = { state: fixture.encounter, session: fixture.session, adminId: "master",
    participantUserIds: ["actor", "holder"], status: "active", version: 1, createdAt: new Date(0), updatedAt: new Date(0) };
  const linked: Power = {
    id: "linked", name: "Pulso", rank: 4, descriptors: ["energia"],
    modifiers: [{ id: "m", modifierId: "ligado", modifier: COMMON_EXTRAS.find(({ id }) => id === "ligado")! }],
    effects: EFFECTS.filter(({ id }) => id === "dano" || id === "aflicao"),
  };
  const rows = new Map<string, Record<string, unknown>>([
    ["users/actor/characters/char-actor", { ...fixture.actor, powers: [linked] }],
    ["users/holder/characters/char-holder", { ...fixture.holder }],
  ]);
  const ref = (key: string) => ({
    key, collection: (segment: string) => ({ doc: (id: string) => ref(key + "/" + segment + "/" + id) }),
    get: async () => {
      const data = key.startsWith("encounters/") ? stored : rows.get(key);
      return { id: key.split("/").at(-1), exists: data !== undefined, data: () => data };
    },
  });
  mock.verify.mockImplementation(async (uid: string) => ({ uid }));
  mock.map.mockImplementation((_id: string, data: object) => data);
  mock.dice.mockReturnValue(13);
  mock.write.mockImplementation((_ref: object, patch: object) => { stored = { ...stored, ...patch }; });
  mock.db.mockReturnValue({
    collection: (collection: string) => ({ doc: (id: string) => ref(collection + "/" + id) }),
    runTransaction: (operation: (tx: object) => unknown) => operation({
      get: (reference: ReturnType<typeof ref>) => reference.get(), update: mock.write,
    }),
  });
});

describe("offensive Linked HTTP command", () => {
  it("uses only the authenticated active actor, legitimate sheet and exact version", async () => {
    expect((await option("holder")).status).toBe(403);
    expect((await send(input, "holder")).status).toBe(403);
    expect((await send({ ...input, expectedVersion: 2 })).status).toBe(409);
    expect((await send({ ...input, targetId: "object" })).status).toBe(409);
    expect((await send({ ...input, powerId: "fabricated" })).status).toBe(409);
    expect(mock.dice).not.toHaveBeenCalled();
    expect(mock.write).not.toHaveBeenCalled();
    const options = await option();
    expect(options.headers.get("cache-control")).toContain("no-store");
    expect(await options.json()).toMatchObject({ version: 1, options: [{ id: "linked", profile: { status: "verified" } }] });
    const result = await send();
    expect(result.status).toBe(200);
    expect(await result.json()).toMatchObject({ encounter: { version: 2 }, summary: {
      outcome: "hit", components: [{ effectId: "aflicao" }, { effectId: "dano" }],
    } });
    expect(mock.write).toHaveBeenCalledTimes(1);
    expect(mock.dice).toHaveBeenCalledTimes(3);
    expect((await send()).status).toBe(409);
    expect(mock.dice).toHaveBeenCalledTimes(3);
  });

  it("uses persisted Device state in the transaction rather than an earlier option list", async () => {
    expect((await option()).status).toBe(200);
    stored = { ...stored, session: adjudicateDeviceLifecycle(fixture.session, [{
      id: "device", kind: "device", name: "Emissor", pointCost: 5, linkedPowerIds: ["linked"],
    }], new Set(["linked"]), { participantId: "actor", assetId: "device", operation: "off-action-loss" }) };
    expect((await send()).status).toBe(409);
    expect(mock.write).not.toHaveBeenCalled();
    expect(mock.dice).not.toHaveBeenCalled();
    expect(await (await option()).json()).toMatchObject({ options: [] });
  });
});
