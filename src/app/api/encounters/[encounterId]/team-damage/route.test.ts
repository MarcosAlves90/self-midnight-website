import { vi } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import type { Power } from "@/modules/powers";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import { applyEncounterEvent, createEncounterState } from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import { GET, POST } from "./route";

const doubles = vi.hoisted(() => ({ db: vi.fn(), writes: vi.fn(), archive: vi.fn() }));
vi.mock("@/lib/firebaseAdmin", () => ({
  getAdminDb: doubles.db,
  verifyIdToken: async (uid: string) => ({ uid, admin: uid === "master" }),
  getAdminAuth: () => ({ getUser: async (uid: string) => ({ uid, customClaims: { admin: uid === "master" } }) }),
}));
vi.mock("@/lib/mappers/character-mapper", () => ({ mapFirestoreToCharacter: (_id: string, data: object) => data }));
vi.mock("@/lib/encounter-archive/storage", () => ({
  prepareEncounterArchiveCapture: (...args: unknown[]) => { doubles.archive(...args); return () => {}; },
}));
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("./route.ts", import.meta.url), "utf8").replace(/\r\n/g, "\n");

describe("Team Attack Damage route", () => {
  it("keeps authentication, strict payload parsing and transactional writes", () => {
    expect(source).toContain('request.headers.get("Authorization")');
    expect(source).toContain('header?.startsWith("Bearer ")');
    expect(source).toContain('new Set(["targetId", "members"])');
    expect(source).toContain(
      'new Set([\n      "participantId",\n      "powerId",\n      "effectId",\n      "role",\n    ])',
    );
    expect(source).toContain("db.runTransaction");
    expect(source).toContain("transaction.update(encounterReference");
  });

  it("resolves selected powers from linked sheets before calling the domain pipeline", () => {
    expect(source).toContain("mapCharacterSnapshot");
    expect(source).toContain("executeCharacterTeamDamageAttack(");
    expect(source).toContain("rollForAttempt()");
    expect(source).toContain("participant.characterId");
    expect(source).toContain(
      'message: "Não foi possível executar o Team Attack com Dano"',
    );
  });
});

it("fences Team Damage to eligible aliased sheets, and rechecks delayed contributors before executing", async () => {
  let state = createEncounterState("mesa");
  let session = createSessionState();
  const rows = new Map<string, Record<string, unknown>>();
  const fixture = disarmFixture();
  const power: Power = { id: "blast", name: "Rajada", rank: 5, descriptors: [], modifiers: [],
    effects: EFFECTS.filter(({ id }) => id === "dano").map((effect) => ({ ...effect, range: "distancia" })) };
  for (const [id, initiative] of [["ally", 30], ["active", 20], ["opponent", 10]] as const) {
    const owner = id + "-owner";
    const characterId = "char-" + id;
    rows.set("users/" + owner + "/characters/" + characterId,
      { ...fixture.actor, id: characterId, userId: owner, powers: [power] });
    state = applyEncounterEvent(state, { type: "add-participant",
      participant: { id, userId: owner, initiative, label: id, characterId } }).state;
    session = applySessionEvent(session, { type: "register-participant", participantId: id, kind: "character" }).state;
  }
  state = applyEncounterEvent(state, { type: "start-encounter" }).state;
  state = applyEncounterEvent(state, { type: "delay-turn", participantId: "ally" }).state;
  let encounter = { tabletop: true, adminId: "master", participantUserIds: ["opponent-owner"],
    status: "active", version: 1, session, state };
  const ref = (path: string) => ({
    collection: (name: string) => ({ doc: (id: string) => ref(path + "/" + name + "/" + id) }),
    get: async () => {
      const row = path === "encounters/mesa" ? encounter : rows.get(path);
      return { id: path.split("/").at(-1), exists: Boolean(row), data: () => row };
    },
  });
  doubles.db.mockReturnValue({
    collection: (name: string) => ({ doc: (id: string) => ref(name + "/" + id) }),
    runTransaction: (fn: (tx: object) => unknown) => fn({
      get: (doc: ReturnType<typeof ref>) => doc.get(),
      getAll: (...docs: ReturnType<typeof ref>[]) => Promise.all(docs.map((doc) => doc.get())),
      update: (_doc: unknown, patch: Partial<typeof encounter>) => {
        doubles.writes(patch);
        encounter = { ...encounter, ...patch };
      },
    }),
  });
  const context = { params: Promise.resolve({ encounterId: "mesa" }) };
  const input = { targetId: "opponent", members: [
    { participantId: "ally", effectId: "dano", powerId: "blast", role: "main" },
    { participantId: "active", effectId: "dano", powerId: "blast", role: "support" },
  ] };
  const request = (uid: string, version?: number, method = "GET") => new Request("https://table.invalid/team-damage", {
    method, headers: { Authorization: "Bearer " + uid,
      ...(version === undefined ? {} : { "x-midnight-gm-turn-version": String(version) }) },
    ...(method === "POST" ? { body: JSON.stringify(input) } : {}),
  });
  expect((await GET(request("master"), context)).status).toBe(403);
  expect((await GET(request("opponent-owner", 1), context)).status).toBe(403);
  const allow = await GET(request("master", 1), context);
  expect(await allow.json()).toMatchObject({ options: { actorId: "active", participants: [
    { participantId: "ally" }, { participantId: "active" },
  ] } });
  const key = "users/ally-owner/characters/char-ally";
  const ally = rows.get(key)!;
  rows.set(key, { ...ally, adminHidden: true });
  const later = await GET(request("master", 1), context);
  expect(await later.json()).toMatchObject({ options: { participants: [{ participantId: "active" }] } });
  expect((await POST(request("master", 1, "POST"), context)).status).toBe(403);
  expect(doubles.writes).not.toHaveBeenCalled();
  rows.set(key, ally);
  expect((await POST(request("master", 2, "POST"), context)).status).toBe(409);
  expect((await POST(request("master", 1, "POST"), context)).status).toBe(200);
  expect(doubles.writes).toHaveBeenCalledTimes(1);
  expect(encounter.participantUserIds).toEqual(["opponent-owner"]);
  expect(doubles.archive).toHaveBeenLastCalledWith(expect.anything(), expect.anything(),
    expect.objectContaining({ id: "mesa" }), "master", "team-damage");
});
