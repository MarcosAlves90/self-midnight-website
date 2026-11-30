import { afterEach, describe, expect, it, vi } from "vitest";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import { GET, POST } from "./route";

const tests = vi.hoisted(() => ({
  verify: vi.fn(),
  database: vi.fn(),
  map: vi.fn(),
}));
vi.mock("@/lib/firebaseAdmin", () => ({
  verifyIdToken: tests.verify,
  getAdminDb: tests.database,
}));
vi.mock("@/lib/mappers/character-mapper", () => ({
  mapFirestoreToCharacter: tests.map,
}));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

describe("GM Device authority", () => {
  it.each([false, true])("reads the owner sheet, preserves it, and records an authorized loss (array: %s)", async (array) => {
    vi.stubEnv("ENCOUNTER_ARCHIVE_SECRET", "");
    let state = applyEncounterEvent(createEncounterState("encounter"), {
      type: "add-participant",
      participant: {
        id: "hero",
        userId: "owner",
        characterId: "character",
        label: "Hero",
        initiative: 10,
      },
    }).state;
    state = applyEncounterEvent(state, { type: "start-encounter" }).state;
    const session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "hero",
      kind: "character",
    }).state;
    let stored = {
      state,
      session,
      status: "active",
      adminId: "gm",
      participantUserIds: ["owner"],
      title: "E",
      version: 1,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const character = {
      powers: [{ id: "power", ...(array ? { alternatives: [{ id: "alt" }, { id: "another" }] } : {}) }],
      assets: [
        {
          id: "device",
          kind: "device",
          name: "Bastão",
          pointCost: 0,
          linkedPowerIds: ["power"],
          deviceRemovability: "easily-removable",
        },
      ],
    };
    const before = structuredClone(character);
    const update = vi.fn((_ref, patch) => {
      stored = { ...stored, ...patch };
    });
    const encounterRef = {
      id: "encounter",
      get: async () => ({ id: "encounter", data: () => stored }),
    };
    const sheetRef = {
      id: "character",
      get: async () => ({ id: "character", data: () => character }),
    };
    const characterDoc = vi.fn(() => sheetRef);
    const userDoc = vi.fn(() => ({
      collection: () => ({ doc: characterDoc }),
    }));
    tests.database.mockReturnValue({
      collection: (name: string) => ({
        doc: name === "users" ? userDoc : () => encounterRef,
      }),
      runTransaction: (work: (tx: unknown) => unknown) =>
        work({
          get: async (ref: unknown) =>
            ref === encounterRef
              ? { id: "encounter", data: () => stored }
              : { id: "character", data: () => character },
          update,
        }),
    });
    tests.map.mockReturnValue(character);
    const call = (operation: string, extras = {}) =>
      POST(
        new Request("https://example.test", {
          method: "POST",
          headers: {
            authorization: "Bearer token",
            "content-type": "application/json",
          },
          body: JSON.stringify({
            participantId: "hero",
            assetId: "device",
            operation,
            expectedVersion: 1,
            ...extras,
          }),
        }),
        { params: Promise.resolve({ encounterId: "encounter" }) },
      );
    const list = () =>
      GET(
        new Request("https://example.test?participantId=hero", {
          headers: { authorization: "Bearer token" },
        }),
        {
          params: Promise.resolve({ encounterId: "encounter" }),
        },
      );
    tests.verify.mockResolvedValue({ uid: "owner" });
    expect((await call("disarm-or-grab")).status).toBe(403);
    expect((await list()).status).toBe(403);
    expect(userDoc).not.toHaveBeenCalled();
    tests.verify.mockResolvedValue({ uid: "gm" });
    expect((await call("disarm-or-grab", { links: ["forged"] })).status).toBe(
      400,
    );
    expect(
      (await call("disarm-or-grab", { expectedVersion: null })).status,
    ).toBe(400);
    expect(
      (await call("disarm-or-grab", { expectedVersion: 1.5 })).status,
    ).toBe(400);
    const response = await call("disarm-or-grab");
    expect(response.status).toBe(200);
    expect(userDoc).toHaveBeenCalledWith("owner");
    expect(characterDoc).toHaveBeenCalledWith("character");
    expect(
      (await response.json()).encounter.session.participants.hero
        .deviceLifecycle.assets[0].linkedPowerIds,
    ).toEqual(array ? ["power", "alt", "another"] : ["power"]);
    expect((await call("disarm-or-grab")).status).toBe(409);
    expect((await call("disarm-or-grab", { expectedVersion: 2 })).status).toBe(
      200,
    );
    expect(update).toHaveBeenCalledOnce();
    expect(update.mock.lastCall?.[0]).toBe(encounterRef);
    const listing = await list();
    expect(listing.status).toBe(200);
    expect(listing.headers.get("cache-control")).toContain("no-store");
    const listed = await listing.json();
    expect(listed.version).toBe(2);
    expect(listed.devices).toEqual([
      {
        id: "device",
        name: "Bastão",
        condition: "lost",
        removability: "easily-removable",
        indestructible: false,
      },
    ]);
    expect(
      (await call("recover", { expectedVersion: listed.version })).status,
    ).toBe(200);
    expect(stored.version).toBe(3);
    const recovered = structuredClone(stored.session);
    expect((await call("off-action-loss", { expectedVersion: 2 })).status).toBe(
      409,
    );
    expect(stored.version).toBe(3);
    expect(stored.session).toEqual(recovered);
    expect(update).toHaveBeenCalledTimes(2);
    expect(character).toEqual(before);
  });
});
