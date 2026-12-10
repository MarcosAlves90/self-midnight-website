import type { Firestore } from "firebase-admin/firestore";
import { describe, expect, it, vi } from "vitest";
import { demoteTabletopAdministrator, provenTabletopPlayerIds } from "./tabletop-membership";

type Row = Record<string, unknown>;
function database(rows: Record<string, Row>) {
  function snapshot(ref: string) {
    return { ref, data: () => rows[ref] };
  }
  return {
    collection: () => ({
      where: (_field: string, _op: string, uid: string) => ({ uid }),
    }),
    runTransaction: (run: (tx: unknown) => unknown) => run({
      get: async ({ uid }: { uid: string }) => ({ docs: Object.keys(rows).filter((id) =>
        (rows[id]?.participantUserIds as string[] | undefined)?.includes(uid)).map(snapshot) }),
      getAll: async (...refs: string[]) => refs.map(snapshot),
      update: (id: string, updates: Row) => { rows[id] = { ...rows[id], ...updates }; },
    }),
  } as unknown as Firestore;
}

const noOp = async () => {};
const roleWasRemoved = async () => false;

describe("tabletop membership provenance", () => {
  it("only treats currently enrolled, recorded regular-player grants as verified", () => {
    expect(provenTabletopPlayerIds({
      participantUserIds: ["verified", "legacy"], verifiedPlayerMemberIds: ["verified", "stale", "verified", 4],
    })).toEqual(["verified"]);
  });

  it("archives only the demoted account's unverified grants and is retry-safe", async () => {
    const rows: Record<string, Row> = {
      expired: { tabletop: true, status: "ended", participantUserIds: ["guest", "other"], version: 4 },
      active: { tabletop: true, participantUserIds: ["guest", "other"], version: 3, state: { preserve: true } },
      proven: { tabletop: true, participantUserIds: ["guest"], verifiedPlayerMemberIds: ["guest"], version: 7 },
      foreign: { tabletop: true, participantUserIds: ["other"], version: 6 },
      legacyEncounter: { participantUserIds: ["guest"], version: 5 },
    };
    const db = database(rows);
    await demoteTabletopAdministrator(db, "guest", async () => {
      expect(rows.active.participantUserIds).toEqual(["other"]);
    }, roleWasRemoved);
    await demoteTabletopAdministrator(db, "guest", noOp, roleWasRemoved);
    expect(rows.active).toMatchObject({
      participantUserIds: ["other"], suspendedLegacyPlayerMemberIds: ["guest"], version: 4,
      state: { preserve: true },
    });
    expect(rows.expired).toMatchObject({
      status: "ended", participantUserIds: ["other"], suspendedLegacyPlayerMemberIds: ["guest"], version: 5,
    });
    expect(rows.proven).toMatchObject({ participantUserIds: ["guest"], version: 7 });
    expect(rows.foreign).toEqual({ tabletop: true, participantUserIds: ["other"], version: 6 });
    expect(rows.legacyEncounter).toEqual({ participantUserIds: ["guest"], version: 5 });
  });

  it("restores only this transition when the role write fails and the account remains admin", async () => {
    const rows: Record<string, Row> = {
      table: { tabletop: true, participantUserIds: ["guest", "other"], version: 4 },
      older: { tabletop: true, participantUserIds: ["other"], suspendedLegacyPlayerMemberIds: ["guest"], version: 2 },
    };
    const db = database(rows);
    const providerFailure = new Error("provider rejected");
    await expect(demoteTabletopAdministrator(db, "guest", async () => { throw providerFailure; }, async () => true))
      .rejects.toBe(providerFailure);
    expect(rows.table.participantUserIds).toEqual(["other", "guest"]);
    expect(rows.table.suspendedLegacyPlayerMemberIds).toEqual([]);
    expect(rows.table.version).toBe(6);
    expect(rows.older.suspendedLegacyPlayerMemberIds).toEqual(["guest"]);
    expect(rows.older.version).toBe(2);
  });

  it("accepts a role write confirmed by Auth after a transport error", async () => {
    const rows: Record<string, Row> = { table: { tabletop: true, participantUserIds: ["guest"], version: 4 } };
    await expect(demoteTabletopAdministrator(database(rows), "guest", async () => { throw Error("timeout"); },
      roleWasRemoved)).resolves.toBeUndefined();
    expect(rows.table.participantUserIds).toEqual([]);
    expect(rows.table.suspendedLegacyPlayerMemberIds).toEqual(["guest"]);
  });

  it("does not restore ambiguous grants when the provider outcome is unknown", async () => {
    const rows: Record<string, Row> = { table: { tabletop: true, participantUserIds: ["guest"], version: 4 } };
    await expect(demoteTabletopAdministrator(database(rows), "guest", async () => { throw Error("timeout"); },
      async () => { throw Error("cannot check"); })).rejects.toThrow("Não foi possível confirmar");
    expect(rows.table.participantUserIds).toEqual([]);
    expect(rows.table.suspendedLegacyPlayerMemberIds).toEqual(["guest"]);
  });

  it("leaves all records intact rather than partially applying an oversized transition", async () => {
    const rows = Object.fromEntries(Array.from({ length: 401 }, (_, n) =>
      ["table-" + n, { tabletop: true, participantUserIds: ["guest"], version: 4 }]));
    const update = vi.fn(async () => {});
    await expect(demoteTabletopAdministrator(database(rows), "guest", update, roleWasRemoved))
      .rejects.toThrow("muitas mesas");
    expect(update).not.toHaveBeenCalled();
    expect(Object.values(rows).every((table) => table.version === 4 && table.participantUserIds[0] === "guest")).toBe(true);
  });
});
