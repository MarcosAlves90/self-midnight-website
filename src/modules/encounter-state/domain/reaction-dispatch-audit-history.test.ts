import { describe, expect, it } from "vitest";

import type { ReactionDispatchAuditEntry } from "./reaction-dispatch-audit";
import type { ReactionDispatchAuditRecord } from "./reaction-dispatch-audit-record";
import {
  planReactionDispatchAuditRetention,
  queryReactionDispatchAuditRecords,
} from "./reaction-dispatch-audit-history";

function record(
  recordId: string,
  dispatchId: string,
  eventId: string,
  recordedAt: number,
  revision: number,
): ReactionDispatchAuditRecord {
  const current: ReactionDispatchAuditEntry = {
    dispatchId,
    triggerId: "trigger-1",
    actorId: "hero-1",
    powerId: "power-1",
    effectId: "effect-1",
    priority: 0,
    status: "pending",
  };
  return {
    recordId,
    eventId,
    revision,
    recordedAt,
    source: "worker-1",
    change: { dispatchId, kind: "created", current },
  };
}

describe("reaction dispatch audit history", () => {
  it("queries by identity and inclusive time range in stable order with copies", () => {
    const records = [
      record("record-z", "dispatch-z", "event-2", 3_000, 1),
      record("record-b", "dispatch-b", "event-1", 1_000, 2),
      record("record-a", "dispatch-a", "event-1", 1_000, 1),
    ];
    const before = structuredClone(records);

    const result = queryReactionDispatchAuditRecords(
      [...records].reverse(),
      {
        eventId: "event-1",
        fromRecordedAt: 1_000,
        toRecordedAt: 2_000,
        limit: 2,
      },
    );

    expect(result.map(({ recordId }) => recordId)).toEqual([
      "record-a",
      "record-b",
    ]);
    expect(result[0]).toEqual(records[2]);
    expect(result[0]).not.toBe(records[2]);
    expect(result[0].change.current).not.toBe(records[2].change.current);
    expect(records).toEqual(before);
    expect(
      queryReactionDispatchAuditRecords(records, {
        dispatchId: "dispatch-z",
      }).map(({ recordId }) => recordId),
    ).toEqual(["record-z"]);
    expect(queryReactionDispatchAuditRecords([])).toEqual([]);
    expect(queryReactionDispatchAuditRecords(records, { limit: 0 })).toEqual(
      [],
    );
  });

  it("plans only records at or beyond the retention age", () => {
    const records = [
      record("record-future", "dispatch-future", "event-3", 2_100, 1),
      record("record-boundary", "dispatch-boundary", "event-2", 1_500, 1),
      record("record-old", "dispatch-old", "event-1", 1_000, 1),
    ];

    const before = records.map(({ recordId }) => recordId);

    expect(
      planReactionDispatchAuditRetention(records, {
        now: 2_000,
        maxAgeMs: 500,
      }),
    ).toEqual(["record-old", "record-boundary"]);
    expect(records.map(({ recordId }) => recordId)).toEqual(before);
  });

  it("rejects duplicate records and invalid query or retention bounds", () => {
    const first = record("record-a", "dispatch-a", "event-1", 1_000, 1);

    expect(() =>
      queryReactionDispatchAuditRecords([first, structuredClone(first)]),
    ).toThrow("reaction dispatch audit record is duplicated");
    expect(() =>
      queryReactionDispatchAuditRecords([first], {
        fromRecordedAt: 2_000,
        toRecordedAt: 1_000,
      }),
    ).toThrow("reaction dispatch audit query range is invalid");
    expect(() =>
      queryReactionDispatchAuditRecords([first], { limit: -1 }),
    ).toThrow("reaction dispatch audit query limit must be a non-negative integer");
    expect(() =>
      planReactionDispatchAuditRetention([first], {
        now: 2_000,
        maxAgeMs: -1,
      }),
    ).toThrow("reaction dispatch audit retention max age must be a non-negative finite number");
  });
});
