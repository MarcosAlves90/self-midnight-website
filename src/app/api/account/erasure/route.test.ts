import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({
  verifyIdToken: vi.fn(), getUser: vi.fn(), accept: vi.fn(),
  inspect: vi.fn(), doc: vi.fn(), worker: vi.fn(),
  collection: vi.fn(),
}));
vi.mock("@/lib/firebaseAdmin", () => ({
  getAdminAuth: () => ({ verifyIdToken: mock.verifyIdToken, getUser: mock.getUser }),
  getAdminDb: () => ({ collection: mock.collection }),
}));
vi.mock("@/lib/account-erasure-acceptance", async (load) => ({
  ...await load<typeof import("@/lib/account-erasure-acceptance")>(),
  acceptAccountErasure: mock.accept,
}));
vi.mock("@/lib/account-erasure-inventory", () => ({ createAccountErasureInventory: mock.inspect }));
vi.mock("@/lib/account-erasure-worker", () => ({ runAccountErasureJob: mock.worker }));

import { GET, POST } from "./route";
import { POST as STATUS } from "./status/route";
import { POST as WORKER } from "../../internal/account-erasure-worker/route";

const receipt = "1d04fed0-45a6-46b3-abd7-b8ddafcb4c18";
const auth = { Authorization: "Bearer synthetic-proof" };

function request(body: unknown, headers: Record<string, string> = {}) {
  return new Request("http://test.invalid/api/account/erasure", {
    method: "POST", headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("MIDNIGHT_ACCOUNT_ERASURE_ENABLED", "true");
  vi.stubEnv("MIDNIGHT_ACCOUNT_ERASURE_WORKER_SECRET", "test-fixture-secret-not-for-deployment");
  mock.verifyIdToken.mockResolvedValue({
    uid: "synthetic", auth_time: Math.floor(Date.now() / 1000) - 5,
  });
  mock.getUser.mockResolvedValue({ email: "synthetic@example.invalid", disabled: false });
  mock.inspect.mockReturnValue("checked inventory");
  mock.collection.mockImplementation(() => ({ doc: mock.doc }));
  mock.doc.mockReturnValue({ get: async () => ({ data: () => ({
    checkedAt: { toMillis: () => Date.now() - 5000 },
  }) }) });
  mock.accept.mockResolvedValue({ status: "accepted", jobId: receipt, alreadyAccepted: false });
});
afterEach(() => vi.unstubAllEnvs());

describe("self-erasure HTTP trust boundaries", () => {
  it("does not accept a job with the release switch disabled", async () => {
    vi.stubEnv("MIDNIGHT_ACCOUNT_ERASURE_ENABLED", "false");
    expect(await (await GET()).json()).toEqual({ status: "execution-unavailable" });
    expect((await POST(request({ confirmation: "EXCLUIR" }, auth))).status).toBe(503);
    expect(mock.verifyIdToken).not.toHaveBeenCalled();
    expect(mock.accept).not.toHaveBeenCalled();
  });

  it("drains accepted jobs and keeps receipts available while acceptance is paused", async () => {
    vi.stubEnv("MIDNIGHT_ACCOUNT_ERASURE_ENABLED", "false");
    const heartbeat = vi.fn();
    mock.doc.mockImplementation((id: string) => ({
      get: async () => ({ data: () => id === receipt ? { phase: "purged" } : undefined }),
      set: heartbeat,
    }));
    mock.collection.mockImplementation((name: string) => ({
      doc: mock.doc,
      where: (field: string) => {
        if (name === "privateAccountMedia") throw new Error("synthetic index unavailable");
        const pending = name === "privateAccountErasureJobs" && field === "nextAttemptAt";
        const query = {
          orderBy: () => query, limit: () => query,
          get: async () => ({ size: pending ? 1 : 0, docs: pending ? [{ id: receipt }] : [] }),
        };
        return query;
      },
    }));
    mock.worker.mockResolvedValue({ status: "complete" });
    const response = await WORKER(new Request("http://test.invalid/internal", {
      method: "POST", headers: { Authorization: "Bearer test-fixture-secret-not-for-deployment" },
    }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ attempted: 1, completed: 1, uploadReconciliationUnavailable: true });
    expect(mock.worker).toHaveBeenCalledWith(receipt, expect.anything());
    expect(heartbeat).toHaveBeenCalledTimes(1);
    expect(await (await STATUS(request({ receipt }))).json()).toEqual({ status: "processing" });
    expect((await POST(request({ confirmation: "EXCLUIR" }, auth))).status).toBe(503);
    expect(mock.accept).not.toHaveBeenCalled();
  });

  it("cannot accept when the queued worker is not healthy", async () => {
    mock.doc.mockReturnValue({ get: async () => ({ data: () => undefined }) });
    expect(await (await GET()).json()).toEqual({ status: "execution-unavailable" });
    expect((await POST(request({ confirmation: "EXCLUIR" }, auth))).status).toBe(503);
    expect(mock.accept).not.toHaveBeenCalled();
  });

  it("requires explicit intent and a fresh authenticated identity with no client UID", async () => {
    expect((await POST(request({ confirmation: "excluir" }, auth))).status).toBe(400);
    expect((await POST(request({ confirmation: "EXCLUIR", uid: "not-the-owner" }, auth))).status).toBe(400);
    expect((await POST(request({ confirmation: "EXCLUIR" }))).status).toBe(401);
    mock.verifyIdToken.mockResolvedValueOnce({ uid: "synthetic", auth_time: 10 });
    expect((await POST(request({ confirmation: "EXCLUIR" }, auth))).status).toBe(401);
    mock.getUser.mockResolvedValueOnce({ disabled: false, customClaims: { admin: true } });
    expect((await POST(request({ confirmation: "EXCLUIR" }, auth))).status).toBe(409);
    expect(mock.accept).not.toHaveBeenCalled();
    const queued = await POST(request({ confirmation: "EXCLUIR" }, auth));
    expect(queued.status).toBe(202);
    expect(await queued.json()).toEqual({ status: "accepted", receipt, alreadyAccepted: false });
    expect(mock.verifyIdToken).toHaveBeenCalledWith("synthetic-proof", true);
    expect(mock.getUser).toHaveBeenLastCalledWith("synthetic");
    expect(mock.accept).toHaveBeenCalledWith(expect.anything(), "synthetic", "checked inventory");
    expect(mock.worker).not.toHaveBeenCalled();
  });

  it("only exposes a status with an opaque receipt and never invokes an unauthenticated worker", async () => {
    const declined = new Request("http://test.invalid/internal", { method: "POST" });
    expect((await WORKER(declined)).status).toBe(404);
    expect(mock.worker).not.toHaveBeenCalled();
    const invalid = await STATUS(request({ uid: "synthetic" }));
    expect(invalid.status).toBe(400);
    mock.doc.mockReturnValue({ get: async () => ({ data: () => ({
      phase: "auth-deleted", uid: "do-not-expose", expiresAt: { toMillis: () => Date.now() + 3000 },
    }) }) });
    expect(await (await STATUS(request({ receipt }))).json()).toEqual({ status: "complete" });
    expect(mock.doc).toHaveBeenCalledWith(receipt);
  });
});
