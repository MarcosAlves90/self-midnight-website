import { describe, expect, it } from "vitest";

import type { SessionRecoveryPolicyAuditChange } from "./session-recovery-policy-audit";
import { createSessionRecoveryPolicyAuditRecords } from "./session-recovery-policy-audit-record";
import {
  classifySessionRecoveryPolicyAuditRecordWrite,
  type SessionRecoveryPolicyAuditWriteDecision,
} from "./session-recovery-policy-audit-storage-decision";

const change: SessionRecoveryPolicyAuditChange = {
  participantId: "hero-1",
  weakenedTraitId: "trait-1",
  kind: "created",
  current: {
    participantId: "hero-1",
    weakenedTraitId: "trait-1",
    traitId: "toughness",
    recoveryPolicy: "manual",
  },
};

const record = createSessionRecoveryPolicyAuditRecords([change], {
  eventId: "event-1",
  revision: 1,
  recordedAt: 100,
  source: "adapter-a",
})[0]!;

describe("session recovery policy audit storage decision", () => {
  it("classifies append, duplicate and conflict explicitly", () => {
    const decisions: SessionRecoveryPolicyAuditWriteDecision[] = [
      classifySessionRecoveryPolicyAuditRecordWrite(undefined, record),
      classifySessionRecoveryPolicyAuditRecordWrite(
        record,
        structuredClone(record),
      ),
      classifySessionRecoveryPolicyAuditRecordWrite(record, {
        ...record,
        source: "adapter-b",
      }),
    ];

    expect(decisions).toEqual(["append", "duplicate", "conflict"]);
  });

  it("rejects retries with a different logical record id", () => {
    expect(() =>
      classifySessionRecoveryPolicyAuditRecordWrite(record, {
        ...record,
        recordId: "different-record",
      }),
    ).toThrow("session recovery policy audit record ids must match");
  });
});
