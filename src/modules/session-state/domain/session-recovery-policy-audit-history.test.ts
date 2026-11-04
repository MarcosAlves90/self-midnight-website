import { describe, expect, it } from "vitest";

import type { SessionRecoveryPolicyAuditChange } from "./session-recovery-policy-audit";
import {
  createSessionRecoveryPolicyAuditRecords,
  type SessionRecoveryPolicyAuditRecord,
} from "./session-recovery-policy-audit-record";
import {
  planSessionRecoveryPolicyAuditRetention,
  querySessionRecoveryPolicyAuditRecords,
  type SessionRecoveryPolicyAuditHistoryQuery,
} from "./session-recovery-policy-audit-history";

function record(
  eventId: string,
  revision: number,
  recordedAt: number,
  participantId: string,
  weakenedTraitId: string,
): SessionRecoveryPolicyAuditRecord {
  const change: SessionRecoveryPolicyAuditChange = {
    participantId,
    weakenedTraitId,
    kind: "created",
    current: {
      participantId,
      weakenedTraitId,
      traitId: "toughness",
      recoveryPolicy: "automatic",
    },
  };
  return createSessionRecoveryPolicyAuditRecords([change], {
    eventId,
    revision,
    recordedAt,
    source: "test",
  })[0]!;
}

const records = [
  record("event-3", 3, 300, "hero-1", "trait-3"),
  record("event-1", 1, 100, "hero-1", "trait-1"),
  record("event-2", 2, 100, "hero-2", "trait-2"),
  record("event-4", 4, 400, "hero-1", "trait-4"),
];

describe("session recovery policy audit history", () => {
  it("filters, orders and limits records deterministically", () => {
    const query: SessionRecoveryPolicyAuditHistoryQuery = {
      participantId: "hero-1",
      fromRecordedAt: 100,
      toRecordedAt: 300,
      limit: 2,
    };

    expect(
      querySessionRecoveryPolicyAuditRecords(records, query).map(
        ({ recordId }) => recordId,
      ),
    ).toEqual([records[1]?.recordId, records[0]?.recordId]);
    expect(
      querySessionRecoveryPolicyAuditRecords(records, { limit: 0 }),
    ).toEqual([]);
  });

  it("returns independent snapshots and accepts an empty history", () => {
    const queried = querySessionRecoveryPolicyAuditRecords(records, {
      eventId: "event-1",
    });

    expect(
      querySessionRecoveryPolicyAuditRecords([], {
        participantId: "hero-1",
      }),
    ).toEqual([]);
    expect(queried[0]).not.toBe(records[1]);
    if (queried[0]?.change.current !== undefined) {
      queried[0].change.current.recoveryPolicy = "manual";
    }
    expect(records[1]?.change.current?.recoveryPolicy).toBe("automatic");
  });

  it("plans boundary retention candidates without including future records", () => {
    expect(
      planSessionRecoveryPolicyAuditRetention(records, {
        now: 300,
        maxAgeMs: 100,
      }),
    ).toEqual([records[1]?.recordId, records[2]?.recordId]);
  });

  it("rejects duplicated records and invalid query or retention policies", () => {
    expect(() =>
      querySessionRecoveryPolicyAuditRecords([records[0]!, records[0]!]),
    ).toThrow("session recovery policy audit record is duplicated");
    expect(() =>
      querySessionRecoveryPolicyAuditRecords(records, {
        fromRecordedAt: 300,
        toRecordedAt: 100,
      }),
    ).toThrow("session recovery policy audit query range is invalid");
    expect(() =>
      querySessionRecoveryPolicyAuditRecords(records, {
        limit: -1,
      }),
    ).toThrow(
      "session recovery policy audit query limit must be a non-negative integer",
    );
    expect(() =>
      planSessionRecoveryPolicyAuditRetention(records, {
        now: 300,
        maxAgeMs: -1,
      }),
    ).toThrow(
      "session recovery policy audit retention max age must be a non-negative finite number",
    );
  });
});
