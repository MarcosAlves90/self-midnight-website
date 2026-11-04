import { describe, expect, it } from "vitest";

import type { ReactionDispatchAuditEntry } from "./reaction-dispatch-audit";
import type { ReactionDispatchAuditRecord } from "./reaction-dispatch-audit-record";
import { classifyReactionDispatchAuditWrite } from "./reaction-dispatch-audit-storage-decision";

function entry(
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

function record(
  overrides: Partial<ReactionDispatchAuditRecord> = {},
): ReactionDispatchAuditRecord {
  return {
    recordId: "record-1",
    eventId: "event-1",
    revision: 1,
    recordedAt: 2_000,
    source: "worker-1",
    change: {
      dispatchId: "dispatch-1",
      kind: "updated",
      previous: entry("dispatch-1"),
      current: entry("dispatch-1", { status: "claimed", claimId: "claim-1" }),
    },
    ...overrides,
  };
}

describe("reaction dispatch audit storage decision", () => {
  it("classifies a missing record as append and an equivalent retry as duplicate", () => {
    const incoming = record();

    expect(classifyReactionDispatchAuditWrite(undefined, incoming)).toBe(
      "append",
    );
    expect(
      classifyReactionDispatchAuditWrite(structuredClone(incoming), incoming),
    ).toBe("duplicate");
  });

  it("classifies same-id content changes as conflict", () => {
    const incoming = record();

    expect(
      classifyReactionDispatchAuditWrite(
        record({ recordedAt: 3_000 }),
        incoming,
      ),
    ).toBe("conflict");
    expect(
      classifyReactionDispatchAuditWrite(
        record({
          change: {
            ...incoming.change,
            current: entry("dispatch-1", { status: "completed" }),
          },
        }),
        incoming,
      ),
    ).toBe("conflict");
  });

  it("rejects a comparison across different logical record ids without mutating input", () => {
    const existing = record();
    const incoming = record({ recordId: "record-2" });
    const beforeExisting = structuredClone(existing);
    const beforeIncoming = structuredClone(incoming);

    expect(() =>
      classifyReactionDispatchAuditWrite(existing, incoming),
    ).toThrow("reaction dispatch audit record ids must match");
    expect(existing).toEqual(beforeExisting);
    expect(incoming).toEqual(beforeIncoming);
  });
});
