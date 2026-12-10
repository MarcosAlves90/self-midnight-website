import type { Firestore } from "firebase-admin/firestore";
import { describe, expect, it } from "vitest";
import { provenTabletopPlayerIds, suspendUnverifiedTabletopMemberships } from "./tabletop-membership";

function database(rows: Record<string, Record<string, unknown>>) {
  const collection = {
    where: (_field: string, _op: string, uid: string) => ({
      get: async () => ({ docs: Object.keys(rows).filter((id) =>
        (rows[id]?.participantUserIds as string[] | undefined)?.includes(uid)).map((ref) => ({ ref })),
      }),
    }),
  };
  return {
    collection: () => collection,
    runTransaction: (run: (tx: unknown) => unknown) => run({
      get: async (id: string) => ({ data: () => rows[id] }),
      update: (id: string, updates: Record<string, unknown>) => { rows[id] = { ...rows[id], ...updates }; },
    }),
  } as unknown as Firestore;
}

describe("tabletop membership provenance", () => {
  it("only treats currently enrolled, recorded regular-player grants as verified", () => {
    expect(provenTabletopPlayerIds({
      participantUserIds: ["verified", "legacy"], verifiedPlayerMemberIds: ["verified", "stale", "verified", 4],
    })).toEqual(["verified"]);
  });

  it("archives only the demoted account's unverified grants and is retry-safe", async () => {
    const rows: Record<string, Record<string, unknown>> = {
      expired: { tabletop: true, status: "ended", participantUserIds: ["guest", "other"], version: 4 },
      active: { tabletop: true, participantUserIds: ["guest", "other"], version: 3, state: { preserve: true } },
      proven: { tabletop: true, participantUserIds: ["guest"], verifiedPlayerMemberIds: ["guest"], version: 7 },
      foreign: { tabletop: true, participantUserIds: ["other"], version: 6 },
      legacyEncounter: { participantUserIds: ["guest"], version: 5 },
    };
    const db = database(rows);
    await suspendUnverifiedTabletopMemberships(db, "guest");
    await suspendUnverifiedTabletopMemberships(db, "guest");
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
});
