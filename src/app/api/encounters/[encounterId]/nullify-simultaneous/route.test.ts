import { vi } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import { COMMON_EXTRAS } from "@/lib/powers/modifiers";
import type { Power } from "@/modules/powers";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import { GET, POST } from "./route";

const doubles = vi.hoisted(() => ({ db: vi.fn(), writes: vi.fn(), archive: vi.fn() }));
vi.mock("@/lib/firebaseAdmin", () => ({
  getAdminDb: doubles.db,
  verifyIdToken: async (uid: string) => ({ uid, admin: uid === "director" }),
  getAdminAuth: () => ({ getUser: async (uid: string) => ({ uid, customClaims: { admin: uid === "director" } }) }),
}));
vi.mock("@/lib/mappers/character-mapper", () => ({ mapFirestoreToCharacter: (_id: string, data: object) => data }));
vi.mock("@/lib/encounter-archive/storage", () => ({
  prepareEncounterArchiveCapture: (...args: unknown[]) => { doubles.archive(...args); return () => {}; },
}));

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("./route.ts", import.meta.url), "utf8");

describe("character Simultaneous Nullify route", () => {
  it("keeps authentication, strict identifier parsing and transactional writes", () => {
    expect(source).toContain('request.headers.get("Authorization")');
    expect(source).toContain('header?.startsWith("Bearer ")');
    expect(source).toContain(
      'new Set(["powerId", "effectId", "targetId", "targetEffectIds"])',
    );
    expect(source).toContain("targetEffectIds");
    expect(source).toContain("Array.isArray");
    expect(source).toContain("db.runTransaction");
    expect(source).toContain("transaction.update(encounterReference");
  });

  it("resolves linked sheets before invoking the canonical Simultaneous boundary", () => {
    expect(source).toContain("mapCharacterSnapshot");
    expect(source).toContain("executeCharacterNullifySimultaneous(");
    expect(source).toContain("fixedRoller(checkRolls)");
    expect(source).toContain("participant.characterId");
    expect(source).toContain(
      'message: "Não foi possível executar Nulificar Simultâneo"',
    );
    expect(source).not.toContain("targetEffects:");
    expect(source).not.toContain("attackBonus:");
  });
});

describe("GM operating another account's active Simultaneous Nullify", () => {
  it("filters protected sheets at lookup and execution, keeps the owner path, and records the real requester", async () => {
    const fixture = disarmFixture();
    const actorPower: Power = {
      id: "simultaneous", rank: 5, name: "Campo nulo", descriptors: ["energia"],
      effects: EFFECTS.filter(({ id }) => id === "nulificar"),
      modifiers: [{ id: "sim-1", modifierId: "simultaneo",
        modifier: COMMON_EXTRAS.find(({ id }) => id === "simultaneo")!,
        appliesTo: ["nulificar"] }],
    };
    const defenderPower: Power = { id: "barrier", rank: 4, name: "Escudo",
      descriptors: ["energia"], modifiers: [], effects: EFFECTS.filter(({ id }) => id === "protecao") };
    const actorData = { ...fixture.actor, powers: [actorPower] };
    const defenderData = { ...fixture.holder, powers: [defenderPower] };
    const version = 1;
    let encounter = { state: fixture.encounter, session: fixture.session, adminId: "director",
      tabletop: true, participantUserIds: ["holder"], status: "active", version };
    const rows = new Map<string, Record<string, unknown>>([
      ["users/actor/characters/char-actor", actorData],
      ["users/holder/characters/char-holder", defenderData],
    ]);
    const ref = (path: string) => ({
      collection: (name: string) => ({ doc: (id: string) => ref(path + "/" + name + "/" + id) }),
      get: async () => {
        const value = path === "encounters/mesa" ? encounter : rows.get(path);
        return { exists: Boolean(value), id: path.split("/").at(-1), data: () => value };
      },
    });
    doubles.db.mockReturnValue({
      collection: (name: string) => ({ doc: (id: string) => ref(name + "/" + id) }),
      runTransaction: (callback: (tx: object) => unknown) => callback({
        get: (doc: ReturnType<typeof ref>) => doc.get(),
        getAll: (...docs: ReturnType<typeof ref>[]) => Promise.all(docs.map((doc) => doc.get())),
        update: (_doc: unknown, patch: Partial<typeof encounter>) => {
          doubles.writes(patch);
          encounter = { ...encounter, ...patch };
        },
      }),
    });
    const context = { params: Promise.resolve({ encounterId: "mesa" }) };
    function request(uid: string, gmVersion?: number, method = "GET") {
      return new Request("https://table.invalid/mesa", {
        method,
        headers: { Authorization: "Bearer " + uid,
          ...(gmVersion === undefined ? {} : { "x-midnight-gm-turn-version": String(gmVersion) }) },
        ...(method === "POST" ? { body: JSON.stringify({ powerId: actorPower.id, effectId: "nulificar", targetId: "holder" }) } : {}),
      });
    }

    expect((await GET(request("director"), context)).status).toBe(403);
    expect((await GET(request("holder", version), context)).status).toBe(403);
    expect((await GET(request("director", version + 1), context)).status).toBe(409);
    const options = await GET(request("director", version), context);
    expect(options.headers.get("Cache-Control")).toContain("no-store");
    expect(await options.json()).toMatchObject({ options: { actorId: "actor",
      attacks: [{ powerId: "simultaneous" }], targets: [{ participantId: "holder" }] } });
    rows.set("users/holder/characters/char-holder", { ...defenderData, adminHidden: true });
    expect(await (await GET(request("director", version), context)).json()).toMatchObject({ options: { targets: [] } });
    expect((await POST(request("director", version, "POST"), context)).status).toBe(403);
    rows.set("users/holder/characters/char-holder", defenderData);
    rows.set("users/actor/characters/char-actor", { ...actorData, adminHidden: true });
    expect((await GET(request("director", version), context)).status).toBe(403);
    expect((await POST(request("director", version, "POST"), context)).status).toBe(403);
    expect(doubles.writes).not.toHaveBeenCalled();
    rows.set("users/actor/characters/char-actor", actorData);
    encounter = { ...encounter, participantUserIds: ["actor", "holder"] };
    expect((await GET(request("actor"), context)).status).toBe(200);
    encounter = { ...encounter, participantUserIds: ["holder"] };
    const roll = vi.spyOn(Math, "random").mockReturnValue(0.8);
    try {
      expect((await POST(request("director", version, "POST"), context)).status).toBe(200);
      expect(doubles.writes).toHaveBeenCalledTimes(1);
      expect(encounter.participantUserIds).toEqual(["holder"]);
      expect(doubles.archive).toHaveBeenLastCalledWith(expect.anything(), expect.anything(),
        expect.objectContaining({ id: "mesa" }), "director", "nullify-simultaneous");
      expect((await POST(request("director", version, "POST"), context)).status).toBe(409);
      expect(doubles.writes).toHaveBeenCalledTimes(1);
    } finally { roll.mockRestore(); }
  });
});
