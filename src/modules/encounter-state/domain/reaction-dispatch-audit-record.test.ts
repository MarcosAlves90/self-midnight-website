import { describe, expect, it } from "vitest";

import type { ReactionDispatchAuditEntry } from "./reaction-dispatch-audit";
import type { ReactionDispatchAuditChange } from "./reaction-dispatch-audit-diff";
import { createReactionDispatchAuditRecords } from "./reaction-dispatch-audit-record";

function auditEntry(
  dispatchId: string,
  overrides: Partial<ReactionDispatchAuditEntry> = {},
): ReactionDispatchAuditEntry {
  return {
    dispatchId,
    triggerId: "trigger-1",
    actorId: "hero-1",
    powerId: "power-1",
    effectId: "effect-1",
    priority: 0,
    status: "pending",
    ...overrides,
  };
}

describe("reaction dispatch audit record", () => {
  it("creates stable sorted records with independent snapshots", () => {
    const changes: ReactionDispatchAuditChange[] = [
      {
        dispatchId: "dispatch-z",
        kind: "updated",
        previous: auditEntry("dispatch-z"),
        current: auditEntry("dispatch-z", {
          status: "claimed",
          claimId: "claim-z",
        }),
      },
      {
        dispatchId: "dispatch-a",
        kind: "created",
        current: auditEntry("dispatch-a"),
      },
    ];
    const before = structuredClone(changes);

    const records = createReactionDispatchAuditRecords(changes, {
      eventId: "event-1",
      revision: 7,
      recordedAt: 2_000,
      source: "encounter-worker",
    });

    expect(records).toEqual([
      {
        recordId: JSON.stringify([
          "reaction-dispatch-audit",
          "event-1",
          7,
          "dispatch-a",
        ]),
        eventId: "event-1",
        revision: 7,
        recordedAt: 2_000,
        source: "encounter-worker",
        change: {
          dispatchId: "dispatch-a",
          kind: "created",
          current: auditEntry("dispatch-a"),
        },
      },
      {
        recordId: JSON.stringify([
          "reaction-dispatch-audit",
          "event-1",
          7,
          "dispatch-z",
        ]),
        eventId: "event-1",
        revision: 7,
        recordedAt: 2_000,
        source: "encounter-worker",
        change: {
          dispatchId: "dispatch-z",
          kind: "updated",
          previous: auditEntry("dispatch-z"),
          current: auditEntry("dispatch-z", {
            status: "claimed",
            claimId: "claim-z",
          }),
        },
      },
    ]);
    expect(changes).toEqual(before);
    expect(records[0].change.current).not.toBe(changes[1].current);
  });

  it("returns no records for an empty change batch", () => {
    expect(
      createReactionDispatchAuditRecords([], {
        eventId: "event-1",
        revision: 0,
        recordedAt: 2_000,
        source: "encounter-worker",
      }),
    ).toEqual([]);
  });

  it("rejects invalid metadata and duplicate dispatch changes", () => {
    const change: ReactionDispatchAuditChange = {
      dispatchId: "dispatch-a",
      kind: "created",
      current: auditEntry("dispatch-a"),
    };

    expect(() =>
      createReactionDispatchAuditRecords([change, change], {
        eventId: "event-1",
        revision: 1,
        recordedAt: 2_000,
        source: "encounter-worker",
      }),
    ).toThrow("reaction dispatch audit change is duplicated");
    expect(() =>
      createReactionDispatchAuditRecords([change], {
        eventId: " ",
        revision: 1,
        recordedAt: 2_000,
        source: "encounter-worker",
      }),
    ).toThrow("reaction dispatch audit event id must be a non-empty string");
    expect(() =>
      createReactionDispatchAuditRecords([change], {
        eventId: "event-1",
        revision: -1,
        recordedAt: 2_000,
        source: "encounter-worker",
      }),
    ).toThrow(
      "reaction dispatch audit revision must be a non-negative integer",
    );
    expect(() =>
      createReactionDispatchAuditRecords([change], {
        eventId: "event-1",
        revision: 1,
        recordedAt: Number.NaN,
        source: "encounter-worker",
      }),
    ).toThrow("reaction dispatch audit recorded at must be finite");
    expect(() =>
      createReactionDispatchAuditRecords([change], {
        eventId: "event-1",
        revision: 1,
        recordedAt: 2_000,
        source: " ",
      }),
    ).toThrow("reaction dispatch audit source must be a non-empty string");
  });
});
