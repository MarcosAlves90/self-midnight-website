import { describe, expect, it, vi } from "vitest";
import {
  executeAccountErasure,
  type AccountErasureExecutionStore,
  type AccountErasurePhase,
} from "./account-erasure-execution";

const uid = "synthetic-user";
const jobId = "test-job";

function fixture(start: AccountErasurePhase = "locked") {
  let phase = start;
  let leased = false;
  const calls: string[] = [];
  const store = {
    acquire: vi.fn(async (id: string) => {
      if (leased || id !== jobId) return null;
      if (phase === "auth-deleted") return "complete" as const;
      leased = true;
      return { uid, jobId: id, token: "lease", phase };
    }),
    checkpoint: vi.fn(async (lease, next) => {
      if (lease.phase !== phase) return false;
      phase = next;
      return true;
    }),
    release: vi.fn(async () => {
      leased = false;
    }),
  } satisfies AccountErasureExecutionStore;
  const effects = {
    revokeAccess: vi.fn(async (user: string) => { calls.push("access:" + user); }),
    anonymizeSharedData: vi.fn(async (user: string) => { calls.push("shared:" + user); }),
    deletePrivateData: vi.fn(async (user: string) => { calls.push("private:" + user); }),
    deleteAuthentication: vi.fn(async (user: string) => { calls.push("auth:" + user); }),
  };
  return { effects, store, calls, phase: () => phase };
}

describe("account erasure checkpoints", () => {
  it("uses the locked identity, cleans data before auth and does not repeat completed effects", async () => {
    const { effects, store, calls, phase } = fixture();
    await expect(executeAccountErasure("not-the-stored-job", store, effects)).resolves.toEqual({ status: "unavailable" });
    expect(calls).toEqual([]);
    await expect(executeAccountErasure(jobId, store, effects)).resolves.toEqual({ status: "complete" });
    expect(calls).toEqual(["access:" + uid, "shared:" + uid, "private:" + uid, "auth:" + uid]);
    expect(phase()).toBe("auth-deleted");
    await expect(executeAccountErasure(jobId, store, effects)).resolves.toEqual({ status: "complete" });
    expect(calls).toHaveLength(4);
  });

  it("never removes auth on a partial failure and resumes the unfinished step", async () => {
    const { effects, store } = fixture();
    effects.deletePrivateData.mockRejectedValueOnce(new Error("synthetic partial failure"));
    await expect(executeAccountErasure(jobId, store, effects)).resolves.toEqual({
      status: "retry",
      phase: "shared-data-anonymized",
    });
    expect(effects.deleteAuthentication).not.toHaveBeenCalled();
    await expect(executeAccountErasure(jobId, store, effects)).resolves.toEqual({ status: "complete" });
    expect(effects.anonymizeSharedData).toHaveBeenCalledTimes(1);
    expect(effects.deletePrivateData).toHaveBeenCalledTimes(2);
    expect(effects.deleteAuthentication).toHaveBeenCalledWith(uid);
  });

  it("keeps the second worker out and stops if a checkpoint loses its lease", async () => {
    const { effects, store } = fixture();
    store.checkpoint.mockResolvedValueOnce(false);
    const outcomes = await Promise.all([
      executeAccountErasure(jobId, store, effects),
      executeAccountErasure(jobId, store, effects),
    ]);
    expect(outcomes).toEqual([{ status: "unavailable" }, { status: "unavailable" }]);
    expect(effects.revokeAccess).toHaveBeenCalledTimes(1);
    expect(effects.anonymizeSharedData).not.toHaveBeenCalled();
    expect(effects.deleteAuthentication).not.toHaveBeenCalled();
  });

  it("can repeat the final deletion after a crash before persisting the receipt", async () => {
    const { effects, store, phase } = fixture("private-data-deleted");
    store.checkpoint.mockRejectedValueOnce(new Error("synthetic storage timeout"));
    await expect(executeAccountErasure(jobId, store, effects)).resolves.toEqual({
      status: "retry",
      phase: "private-data-deleted",
    });
    await expect(executeAccountErasure(jobId, store, effects)).resolves.toEqual({ status: "complete" });
    expect(phase()).toBe("auth-deleted");
    expect(effects.deleteAuthentication).toHaveBeenCalledTimes(2);
    expect(effects.deletePrivateData).not.toHaveBeenCalled();
  });
});
