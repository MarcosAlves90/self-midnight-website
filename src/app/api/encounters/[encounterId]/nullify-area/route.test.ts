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

describe("character Area Nullify route", () => {
  it("keeps authentication, strict identifier parsing and transactional writes", () => {
    expect(source).toContain('request.headers.get("Authorization")');
    expect(source).toContain('header?.startsWith("Bearer ")');
    expect(source).toContain('"perception",');
    expect(source).toContain("parseGeometry");
    expect(source).toContain("shape");
    expect(source).toContain("origin");
    expect(source).toContain("targetPowerId");
    expect(source).toContain("targetEffectId");
    expect(source).toContain("Array.isArray");
    expect(source).toContain("db.runTransaction");
    expect(source).toContain("transaction.update(encounterReference");
  });

  it("parses strict Line geometry without accepting client dimensions", () => {
    expect(source).toContain("isElevatedDirectedShape(geometry.shape)");
    expect(source).toContain("direction");
    expect(source).toContain("isValidEncounterDirection");
    expect(source).toContain('["shape", "origin", "direction", "elevation"]');
    expect(source).toContain('["shape", "origin", "direction"]');
    expect(source).toContain('geometry.shape !== "line"');
    expect(source).toContain("Line");
    expect(source).toContain("executeCharacterNullifyArea(");
    expect(source).not.toContain("lineLengthFeet:");
    expect(source).not.toContain("selectedTargetIds:");
  });

  it("parses strict Cone geometry without accepting dimensions", () => {
    expect(source).toContain("isElevatedDirectedShape(geometry.shape)");
    expect(source).toContain("direction");
    expect(source).toContain("isValidEncounterDirection");
    expect(source).toContain('["shape", "origin", "direction", "elevation"]');
    expect(source).toContain('["shape", "origin", "direction"]');
    expect(source).toContain("Cone");
    expect(source).not.toContain("widthFeet:");
    expect(source).not.toContain("lengthFeet:");
    expect(source).not.toContain("heightFeet:");
  });

  it("keeps the legacy cylinder and allows only the explicit elevation schema, no client dimensions", () => {
    expect(source).toContain('geometry.shape === "cylinder"');
    expect(source).toContain('new Set(["shape", "origin"])');
    expect(source).toContain('new Set(["shape", "origin", "elevation"])');
    expect(source).toContain(
      "parseNullifyAreaElevation(geometry.shape, geometry.elevation)",
    );
    expect(source).not.toContain("radiusFeet:");
    expect(source).not.toContain("heightFeet:");
  });

  it("parses strict planar Cloud geometry without accepting dimensions or direction", () => {
    expect(source).toContain('geometry.shape === "cloud"');
    expect(source).toContain('geometry.shape !== "cloud"');
    expect(source).toContain("Cloud");
    expect(source).toContain("uma rodada");
    expect(source).toContain('new Set(["shape", "origin"])');
    expect(source).not.toContain("radiusFeet:");
    expect(source).not.toContain("heightFeet:");
  });

  it("parses strict Shape Perception evidence without accepting geometric authority", () => {
    expect(source).toContain('geometry.shape === "perception"');
    expect(source).toContain('new Set(["shape", "origin", "evidence", "expectedVersion"])');
    expect(source).toContain("targetPointPerceived");
    expect(source).toContain("sense");
    expect(source).toContain("Perception");
    expect(source).not.toContain("radiusFeet:");
    expect(source).not.toContain("heightFeet:");
    expect(source).not.toContain("selectedTargetIds:");
  });

  it("parses strict Shapeable cells without accepting client volume or participant authority", () => {
    expect(source).toContain('geometry.shape === "shapeable"');
    expect(source).toContain('["shape", "origin", "cells"]');
    expect(source).toContain("cells");
    expect(source).toContain("validateShapeableArea");
    expect(source).not.toContain("volumeCubicFeet:");
    expect(source).not.toContain("participants:");
    expect(source).not.toContain("selectedTargetIds:");
  });

  it("parses Range Perception evidence separately from Shape Perception", () => {
    expect(source).toContain('"perception",');
    expect(source).toContain("originPerceived");
    expect(source).toContain("targetEvidence");
    expect(source).toContain("parseRangePerception");
    expect(source).toContain("input.perception");
    expect(source).not.toContain("rangeFeet:");
  });

  it("loads every linked sheet before invoking the canonical Area boundary", () => {
    expect(source).toContain("mapFirestoreToCharacter");
    expect(source).toContain("executeCharacterNullifyArea(");
    expect(source).toContain(
      "fixedRoller(checkRolls, 1 + input.targets.length * 2)",
    );
    expect(source).toContain("participant.characterId");
    expect(source).toContain(
      'message: "Não foi possível executar Nulificar em Área"',
    );
    expect(source).not.toContain("targetRank:");
    expect(source).not.toContain("targetResistance:");
    expect(source).toContain("input.geometry");
    expect(source).toContain("getTargetParticipants({ ...current, session: current.session }, actorId)");
    expect(source).toContain("summary: result.summary");
    expect(source).not.toContain("dodge:");
  });
});

describe("GM operating another account's active Area Nullify", () => {
  it("filters protected sheets at lookup and execution, keeps the owner path, and records the real requester", async () => {
    const fixture = disarmFixture();
    const actorPower: Power = {
      id: "area-nullifier", rank: 5, name: "Campo de área", descriptors: ["energia"],
      effects: EFFECTS.filter(({ id }) => id === "nulificar"),
      modifiers: [{ id: "sim-1", modifierId: "area",
        modifier: COMMON_EXTRAS.find(({ id }) => id === "area")!,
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
    function request(uid: string, gmVersion?: number, method = "GET", withGeometry = false) {
      return new Request("https://table.invalid/mesa", {
        method,
        headers: { Authorization: "Bearer " + uid,
          ...(gmVersion === undefined ? {} : { "x-midnight-gm-turn-version": String(gmVersion) }) },
        ...(method === "POST" ? { body: JSON.stringify({ powerId: actorPower.id, effectId: "nulificar", targets: [{ targetId: "holder", targetPowerId: "barrier", targetEffectId: "protecao" }],
          ...(withGeometry ? { geometry: { shape: "burst", origin: { x: 1, y: 0 } } } : {}) }) } : {}),
      });
    }

    expect((await GET(request("director"), context)).status).toBe(403);
    expect((await GET(request("holder", version), context)).status).toBe(403);
    expect((await GET(request("director", version + 1), context)).status).toBe(409);
    const options = await GET(request("director", version), context);
    expect(options.headers.get("Cache-Control")).toContain("no-store");
    expect(await options.json()).toMatchObject({ options: { actorId: "actor",
      attacks: [{ powerId: "area-nullifier" }], targets: [{ participantId: "holder" }] } });
    rows.set("users/holder/characters/char-holder", { ...defenderData, adminHidden: true });
    expect(await (await GET(request("director", version), context)).json()).toMatchObject({ options: { targets: [] } });
    expect((await POST(request("director", version, "POST"), context)).status).toBe(403);
    const areaDenied = await POST(request("director", version, "POST", true), context);
    expect(areaDenied.status).toBe(403);
    expect(await areaDenied.json()).toEqual({ message: "As ações desta ficha não estão disponíveis." });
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
        expect.objectContaining({ id: "mesa" }), "director", "nullify-area");
      expect((await POST(request("director", version, "POST"), context)).status).toBe(409);
      expect(doubles.writes).toHaveBeenCalledTimes(1);
    } finally { roll.mockRestore(); }
  });
});
