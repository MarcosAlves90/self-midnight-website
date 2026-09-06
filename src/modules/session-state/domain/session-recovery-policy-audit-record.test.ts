import { describe, expect, it } from "vitest";

import type {
  SessionRecoveryPolicyAuditChange,
  SessionRecoveryPolicyAuditEntry,
} from "./session-recovery-policy-audit";
import {
  createSessionRecoveryPolicyAuditRecords,
  type SessionRecoveryPolicyAuditRecordMetadata,
} from "./session-recovery-policy-audit-record";

const metadata: SessionRecoveryPolicyAuditRecordMetadata = {
  eventId: "session-event-7",
  revision: 7,
  recordedAt: 7_000,
  source: "session-adapter",
};

function entry(
  overrides: Partial<SessionRecoveryPolicyAuditEntry> &
    Pick<SessionRecoveryPolicyAuditEntry, "participantId" | "weakenedTraitId">,
): SessionRecoveryPolicyAuditEntry {
  const { participantId, weakenedTraitId, ...optionalFields } = overrides;
  return {
    participantId,
    weakenedTraitId,
    traitId: "toughness",
    recoveryPolicy: "automatic",
    ...optionalFields,
  };
}

function created(
  current: SessionRecoveryPolicyAuditEntry,
): SessionRecoveryPolicyAuditChange {
  return {
    participantId: current.participantId,
    weakenedTraitId: current.weakenedTraitId,
    kind: "created",
    current,
  };
}

function updated(
  previous: SessionRecoveryPolicyAuditEntry,
  current: SessionRecoveryPolicyAuditEntry,
): SessionRecoveryPolicyAuditChange {
  return {
    participantId: current.participantId,
    weakenedTraitId: current.weakenedTraitId,
    kind: "updated",
    previous,
    current,
  };
}

function removed(
  previous: SessionRecoveryPolicyAuditEntry,
): SessionRecoveryPolicyAuditChange {
  return {
    participantId: previous.participantId,
    weakenedTraitId: previous.weakenedTraitId,
    kind: "removed",
    previous,
  };
}

describe("session recovery policy audit records", () => {
  it("sorts changes and creates deterministic records with external metadata", () => {
    const records = createSessionRecoveryPolicyAuditRecords(
      [
        created(
          entry({
            participantId: "hero-2",
            weakenedTraitId: "trait-b",
            recoveryPolicy: "manual",
          }),
        ),
        created(
          entry({
            participantId: "hero-1",
            weakenedTraitId: "trait-a",
          }),
        ),
      ],
      metadata,
    );

    expect(records).toEqual([
      {
        recordId: JSON.stringify([
          "session-recovery-policy-audit",
          "session-event-7",
          7,
          "hero-1",
          "trait-a",
        ]),
        ...metadata,
        change: created(
          entry({
            participantId: "hero-1",
            weakenedTraitId: "trait-a",
          }),
        ),
      },
      {
        recordId: JSON.stringify([
          "session-recovery-policy-audit",
          "session-event-7",
          7,
          "hero-2",
          "trait-b",
        ]),
        ...metadata,
        change: created(
          entry({
            participantId: "hero-2",
            weakenedTraitId: "trait-b",
            recoveryPolicy: "manual",
          }),
        ),
      },
    ]);
  });

  it("returns an empty list and does not mutate or alias changes", () => {
    const change = updated(
      entry({ participantId: "hero-1", weakenedTraitId: "trait-1" }),
      entry({
        participantId: "hero-1",
        weakenedTraitId: "trait-1",
        recoveryPolicy: "manual",
      }),
    );
    const input = [change];
    const records = createSessionRecoveryPolicyAuditRecords(input, metadata);

    expect(createSessionRecoveryPolicyAuditRecords([], metadata)).toEqual([]);
    expect(records[0]?.change).not.toBe(change);
    expect(records[0]?.change.current).not.toBe(change.current);

    if (records[0]?.change.current !== undefined) {
      records[0].change.current.recoveryPolicy = "automatic";
    }
    expect(change.current?.recoveryPolicy).toBe("manual");
  });

  it("validates metadata, change shapes and duplicate identities", () => {
    const current = entry({
      participantId: "hero-1",
      weakenedTraitId: "trait-1",
    });

    expect(() =>
      createSessionRecoveryPolicyAuditRecords([created(current)], {
        ...metadata,
        source: "",
      }),
    ).toThrow(
      "session recovery policy audit source must be a non-empty string",
    );
    expect(() =>
      createSessionRecoveryPolicyAuditRecords(
        [created(current), created({ ...current, recoveryPolicy: "manual" })],
        metadata,
      ),
    ).toThrow("session recovery policy audit change is duplicated");
    expect(() =>
      createSessionRecoveryPolicyAuditRecords(
        [
          {
            participantId: "hero-1",
            weakenedTraitId: "trait-1",
            kind: "created",
          },
        ] as SessionRecoveryPolicyAuditChange[],
        metadata,
      ),
    ).toThrow("created session recovery policy audit change needs current");
  });

  it("requires snapshots to match the change identity", () => {
    expect(() =>
      createSessionRecoveryPolicyAuditRecords(
        [
          {
            participantId: "hero-1",
            weakenedTraitId: "trait-1",
            kind: "updated",
            previous: entry({
              participantId: "hero-1",
              weakenedTraitId: "trait-1",
            }),
            current: entry({
              participantId: "hero-2",
              weakenedTraitId: "trait-1",
              recoveryPolicy: "manual",
            }),
          },
        ],
        metadata,
      ),
    ).toThrow(
      "session recovery policy audit current snapshot identity must match",
    );
    expect(() =>
      createSessionRecoveryPolicyAuditRecords(
        [
          removed(
            entry({
              participantId: "hero-1",
              weakenedTraitId: "trait-1",
            }),
          ),
        ],
        {
          ...metadata,
          revision: -1,
        },
      ),
    ).toThrow(
      "session recovery policy audit revision must be a non-negative integer",
    );
  });
});
