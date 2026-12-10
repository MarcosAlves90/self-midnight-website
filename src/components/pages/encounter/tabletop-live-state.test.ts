import { describe, expect, it } from "vitest";
import { createEncounterState } from "@/modules/encounter-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { acceptTabletopCommit, reconcileTabletopSnapshot } from "./tabletop-live-state";

const table = (id: string, version: number): EncounterDocument => ({
  id, version, title: id, tabletop: true, adminId: "gm", status: "active",
  state: createEncounterState(id), participantUserIds: [],
  createdAt: new Date(0), updatedAt: new Date(version),
});

describe("tabletop authoritative updates and live snapshots", () => {
  it("renders a committed response before the listener, without accepting older versions", () => {
    const before = table("mesa", 2);
    const committed = table("mesa", 3);
    const other = table("other", 2);
    const current = [before, other];
    const updated = acceptTabletopCommit(current, committed);
    expect(updated).toEqual([committed, other]);
    expect(reconcileTabletopSnapshot(updated, [table("mesa", 2), other])[0]).toBe(committed);
    expect(acceptTabletopCommit(updated, before)).toBe(updated);
    expect(reconcileTabletopSnapshot(updated, [table("mesa", 4), other])[0].version).toBe(4);
  });

  it("treats snapshot membership as authoritative, never resurrecting absent or legacy rooms", () => {
    const current = [table("mesa", 3), table("other", 4)];
    const next = reconcileTabletopSnapshot(current, [table("other", 4), {
      ...table("legacy", 6), tabletop: undefined,
    }]);
    expect(next.map(({ id }) => id)).toEqual(["other"]);
    expect(acceptTabletopCommit(next, table("mesa", 999))).toBe(next);
    expect(reconcileTabletopSnapshot(next, [table("mesa", 1000)])[0].version).toBe(1000);
  });
});
