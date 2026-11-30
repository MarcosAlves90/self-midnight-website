import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { INITIAL_SKILLS } from "@/lib/character/skills";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import { POST } from "./route";

const mock = vi.hoisted(() => ({ getAdminDb: vi.fn(), verifyIdToken: vi.fn(), mapFirestoreToCharacter: vi.fn(), randomInt: vi.fn() }));
vi.mock("@/lib/firebaseAdmin", () => mock);
vi.mock("@/lib/mappers/character-mapper", () => mock);
vi.mock("node:crypto", async (original) => ({ ...await original<typeof import("node:crypto")>(), randomInt: mock.randomInt }));

type Row = Record<string, unknown>;
const rows = new Map<string, Row>();
const targetRef = (path: string) => ({
  id: path.split("/").at(-1),
  path,
  collection: (coll: string) => collection(`${path}/${coll}`),
});
const collection = (path: string) => ({ doc: (id: string) => targetRef(`${path}/${id}`) });
const command = {
  participantId: "actor", expectedVersion: 3, subject: { kind: "participant", participantId: "holder" },
  opportunity: { method: "contacts", difficulty: 10, elapsedSeconds: 60, sceneConfirmed: true, networkAccess: true },
};
const send = (input: object = command, uid = "gm", scene = "first") => POST(new Request(
  `http://localhost/api/encounters/${scene}/information-opportunities`, {
    method: "POST", headers: { Authorization: `Bearer ${uid}` }, body: JSON.stringify(input),
  },
), { params: Promise.resolve({ encounterId: scene }) });

beforeEach(() => {
  vi.clearAllMocks();
  rows.clear();
  mock.verifyIdToken.mockImplementation(async (uid: string) => ({ uid, admin: uid === "gm" || uid === "other-admin" }));
  mock.mapFirestoreToCharacter.mockImplementation((id: string, data: Row) => ({ ...data, id }));
  mock.randomInt.mockReturnValue(18);
  mock.getAdminDb.mockReturnValue({
    collection,
    runTransaction: (fn: (tx: object) => unknown) => fn({
      get: async (ref: ReturnType<typeof targetRef>) => ({ id: ref.id, exists: rows.has(ref.path), data: () => rows.get(ref.path) }),
      set: (ref: ReturnType<typeof targetRef>, value: Row) => rows.set(ref.path, value),
      update: (ref: ReturnType<typeof targetRef>, patch: Row) => rows.set(ref.path, { ...rows.get(ref.path), ...patch }),
    }),
  });
  const f = disarmFixture();
  rows.set("campaigns/campaign", { members: [
    { userId: "gm", role: "administrator" }, { userId: "actor", role: "member", characterIds: ["char-actor"] },
  ] });
  for (const scene of ["first", "second"]) {
    rows.set(`gmEncounterPrep/${scene}`, { campaignId: "campaign" });
    rows.set(`encounters/${scene}`, {
      state: f.encounter, session: f.session, version: 3, adminId: "gm", status: "active",
      participantUserIds: ["actor", "holder"],
    });
  }
  rows.set("users/actor/characters/char-actor", { ...f.actor, skills: INITIAL_SKILLS
    .filter(({ id }) => id === "INVESTIGACAO").map((skill) => ({ ...skill, value: 1 })),
    advantages: [{ id: "contacts", advantageId: "contatos", ranks: 1 }, { id: "informed", advantageId: "bem_informado", ranks: 1 }],
  });
  rows.set("users/holder/characters/char-holder", { ...f.holder });
});

describe("private information opportunities", () => {
  it("checks GM, linked target and version before RNG, and never writes private output to shared data", async () => {
    expect((await send(command, "actor")).status).toBe(403);
    expect((await send(command, "other-admin")).status).toBe(403);
    expect((await send({ ...command, expectedVersion: 2 })).status).toBe(409);
    expect((await send({ ...command, subject: {kind: "participant", participantId: "invented"} })).status).toBe(409);
    expect((await send({ ...command, result: "forged" })).status).toBe(400);
    expect(mock.randomInt).not.toHaveBeenCalled();
    const response = await send();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toMatchObject({ encounterVersion: 4, result: { outcome: "learned", tier: "specific", total: 19 } });
    expect(mock.randomInt).toHaveBeenCalledTimes(1);
    const stored = [...rows.entries()].find(([key]) => key.startsWith("encounterInformationOpportunities/"));
    expect(stored?.[1]).toEqual({
      scope: { kind: "campaign", id: "campaign" },
      ownerId: "actor", targetOwnerId: "holder", ledger: { investigated: true },
    });
    expect(rows.get("encounters/first")).not.toHaveProperty("result");
  });

  it("isolates standalone GMs with the same actor and subject and ignores legacy mixed history", async () => {
    rows.delete("gmEncounterPrep/first");
    rows.delete("gmEncounterPrep/second");
    rows.set("encounters/second", { ...rows.get("encounters/second"), adminId: "other-admin" });
    const short = { ...command, subject: { kind: "group", canonicalName: "Liga do Eclipse" } };
    const oldKey = createHash("sha256").update(JSON.stringify([
      null, "actor", "char-actor", ["collective", "liga do eclipse"],
    ])).digest("hex");
    const oldPath = `encounterInformationOpportunities/${oldKey}`;
    const old = { ownerId: "actor", gmId: "third-gm", ledger: { investigated: true } };
    rows.set(oldPath, old);
    expect((await send(short)).status).toBe(200);
    const firstPath = [...rows.keys()].find(key => key.startsWith("encounterInformationOpportunities/") && key !== oldPath)!;
    const firstRow = rows.get(firstPath);
    expect(firstRow).toMatchObject({ scope: { kind: "encounter", id: "first", gmId: "gm" } });
    const repeat = { ...short, opportunity: {
      method: "well-informed", skill: "INVESTIGACAO", difficulty: 10, sceneConfirmed: true,
    } };
    expect((await send({ ...repeat, expectedVersion: 4 })).status).toBe(200);
    const firstAfterWellInformed = rows.get(firstPath);
    expect((await send(short, "other-admin", "second")).status).toBe(200);
    expect((await send({ ...repeat, expectedVersion: 4 }, "other-admin", "second")).status).toBe(200);
    expect((await send({ ...short, expectedVersion: 5 }, "other-admin", "second")).status).toBe(409);
    expect(rows.get(firstPath)).toEqual(firstAfterWellInformed);
    expect(rows.get(oldPath)).toEqual(old);
    expect(mock.randomInt).toHaveBeenCalledTimes(4);
  });

  it("checks live campaign GM authority and rejects stale linkage before consulting or rolling", async () => {
    rows.set("encounters/second", { ...rows.get("encounters/second"), adminId: "other-admin" });
    expect((await send(command, "other-admin", "second")).status).toBe(403);
    rows.set("gmEncounterPrep/second", { campaignId: "missing" });
    expect((await send(command, "other-admin", "second")).status).toBe(409);
    rows.set("gmEncounterPrep/second", { campaignId: "campaign" });
    rows.set("campaigns/campaign", { members: [{ userId: "other-admin", role: "administrator" }] });
    expect((await send(command, "other-admin", "second")).status).toBe(409);
    expect(mock.randomInt).not.toHaveBeenCalled();
  });

  it("does not reset the shortened Contacts roll when maps or participant aliases change", async () => {
    expect((await send()).status).toBe(200);
    const old = rows.get("encounters/second")!;
    const f = disarmFixture();
    rows.set("encounters/second", { ...old, state: { ...f.encounter, participants: {
      ...f.encounter.participants, witness: { ...f.encounter.participants.holder, id: "witness" },
    } } });
    expect((await send({ ...command, subject: { kind: "participant", participantId: "witness" } }, "gm", "second")).status).toBe(409);
    expect(mock.randomInt).toHaveBeenCalledTimes(1);
  });

  it("continues across authorized campaign GMs but never reads a row with a conflicting scope", async () => {
    expect((await send()).status).toBe(200);
    const campaign = rows.get("campaigns/campaign")!;
    rows.set("campaigns/campaign", { members: [
      ...(campaign.members as Row[]), { userId: "other-admin", role: "administrator" },
    ] });
    rows.set("encounters/second", { ...rows.get("encounters/second"), adminId: "other-admin" });
    expect((await send(command, "other-admin", "second")).status).toBe(409);
    const key = [...rows.keys()].find((path) => path.startsWith("encounterInformationOpportunities/"))!;
    expect(rows.get(key)).not.toHaveProperty("gmId");
    const mislabeled = { ...rows.get(key), scope: { kind: "campaign", id: "another" } };
    rows.set(key, mislabeled);
    const next = { ...command, opportunity: { ...command.opportunity, method: "investigate", elapsedSeconds: 3600 } };
    expect((await send(next, "other-admin", "second")).status).toBe(409);
    expect(rows.get(key)).toEqual(mislabeled);
    expect(mock.randomInt).toHaveBeenCalledTimes(1);
  });

  it("enforces canonical group identity and later authorization without exposing the name", async () => {
    const opportunity = { method: "well-informed", sceneConfirmed: true, skill: "PERSUASAO", difficulty: 10 };
    const first = { ...command, opportunity, subject: { kind: "group", canonicalName: "Liga do Éclipse" } };
    expect((await send(first)).status).toBe(200);
    const other = { ...first, subject: { kind: "organization", canonicalName: " LIGA  DO ECLIPSE " } };
    expect((await send(other, "gm", "second")).status).toBe(409);
    expect((await send({ ...other, opportunity: { ...opportunity, significantTimePassed: true } }, "gm", "second")).status).toBe(200);
    const data = [...rows.entries()].filter(([key]) => key.startsWith("encounterInformationOpportunities/"));
    expect(data).toHaveLength(1);
    expect(JSON.stringify(data).toLowerCase()).not.toContain("eclipse");
  });
});
