import { beforeEach, describe, expect, it, vi } from "vitest";
import { AccountMediaLockedError } from "@/lib/account-erasure-media-store";

const mocks = vi.hoisted(() => ({
  verify: vi.fn(),
  reserve: vi.fn(),
  finalize: vi.fn(),
  claim: vi.fn(),
  quarantine: vi.fn(),
  upload: vi.fn(),
  removeCloud: vi.fn(),
  removeRecord: vi.fn(),
}));
vi.mock("@/lib/firebaseAdmin", () => ({
  getAdminAuth: () => ({ verifyIdToken: mocks.verify }),
  getAdminDb: () => ({}),
}));
vi.mock("@/lib/cloudinary.server", () => ({
  uploadImage: mocks.upload,
  deleteImage: mocks.removeCloud,
}));
vi.mock("@/lib/account-erasure-media-store", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/account-erasure-media-store")>();
  return {
    ...actual,
    reserveMediaUpload: mocks.reserve,
    finalizeMediaUpload: mocks.finalize,
    claimMediaDeletion: mocks.claim,
    quarantineMediaUploadIdentity: mocks.quarantine,
  };
});

import { DELETE, POST } from "./route";

const reservation = {
  publicId: "midnight-blue/account-media/1d04fed0-45a6-46b3-abd7-b8ddafcb4c18",
  assetKey: "1d04fed0-45a6-46b3-abd7-b8ddafcb4c18",
  scope: "character",
};
const trace: string[] = [];
const image = "data:image/png;base64,AA==";

function request(method: "POST" | "DELETE", data: unknown, authenticated = true) {
  return new Request("http://test.invalid/api/upload", {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(authenticated ? { Authorization: "Bearer test-token" } : {}),
    },
    body: JSON.stringify(data),
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  trace.length = 0;
  mocks.verify.mockResolvedValue({ uid: "synthetic-owner" });
  mocks.reserve.mockImplementation(async () => { trace.push("reserve"); return reservation; });
  mocks.upload.mockImplementation(async () => { trace.push("upload"); return { public_id: reservation.publicId }; });
  mocks.finalize.mockImplementation(async () => { trace.push("finalize"); });
});

describe("account media API trust boundary", () => {
  it("does not touch storage without an authenticated account", async () => {
    expect((await POST(request("POST", {}, false))).status).toBe(401);
    mocks.verify.mockRejectedValueOnce(new Error("revoked"));
    expect((await DELETE(request("DELETE", { public_id: reservation.publicId }))).status).toBe(401);
    expect(mocks.verify).toHaveBeenCalledWith("test-token", true);
    expect(mocks.reserve).not.toHaveBeenCalled();
    expect(mocks.removeCloud).not.toHaveBeenCalled();
  });

  it("uses a trusted reservation and the authenticated UID", async () => {
    const response = await POST(request("POST", {
      image, folder: "midnight-blue/characters", public_id: "legacy-id",
    }));
    expect(response.status).toBe(200);
    expect(mocks.reserve).toHaveBeenCalledWith(expect.anything(), "synthetic-owner", "character");
    expect(mocks.upload).toHaveBeenCalledWith(image, { public_id: reservation.publicId, overwrite: false, async: false, timeout: 20000 });
    expect(trace).toEqual(["reserve", "upload", "finalize"]);
    expect(await response.json()).toMatchObject({ result: { public_id: reservation.publicId } });
  });

  it("assigns inventory images to the account-owned inventory scope", async () => {
    const response = await POST(request("POST", { image, folder: "midnight-blue/inventory" }));
    expect(response.status).toBe(200);
    expect(mocks.reserve).toHaveBeenCalledWith(expect.anything(), "synthetic-owner", "inventory-item");
    expect(trace).toEqual(["reserve", "upload", "finalize"]);
  });

  it("does not expose a new image before its ownership is committed", async () => {
    mocks.finalize.mockRejectedValueOnce(new Error("storage failure"));
    const failed = await POST(request("POST", { image, folder: "midnight-blue/characters" }));
    expect(failed.status).toBe(503);
    expect(await failed.text()).not.toContain(reservation.publicId);
    mocks.reserve.mockRejectedValueOnce(new AccountMediaLockedError());
    expect((await POST(request("POST", { image, folder: "midnight-blue/characters" }))).status).toBe(409);
    expect(mocks.upload).toHaveBeenCalledTimes(1);
  });

  it("leaves provider timeouts pending for reconciliation and quarantines a nonmatching response without deleting it", async () => {
    const payload = { image, folder: "midnight-blue/characters" };
    mocks.upload.mockRejectedValueOnce(new Error("fixture timeout"));
    expect((await POST(request("POST", payload))).status).toBe(503);
    expect(mocks.finalize).not.toHaveBeenCalled();
    expect(mocks.quarantine).not.toHaveBeenCalled();
    const unrelated = "midnight-blue/others/foreign";
    mocks.upload.mockResolvedValueOnce({ public_id: unrelated });
    const mismatch = await POST(request("POST", payload));
    expect(mismatch.status).toBe(503);
    expect(await mismatch.text()).not.toContain(unrelated);
    expect(mocks.quarantine).toHaveBeenCalledWith(expect.anything(), "synthetic-owner", reservation);
    expect(mocks.finalize).not.toHaveBeenCalled();
    expect(mocks.removeCloud).not.toHaveBeenCalled();
  });

  it("limits inventory cleanup to a trusted inventory claim; denial never reaches the provider", async () => {
    mocks.claim.mockResolvedValueOnce(undefined);
    const response = await DELETE(request("DELETE", { public_id: reservation.publicId, inventoryOnly: true }));
    expect(response.status).toBe(404);
    expect(mocks.claim).toHaveBeenCalledWith(expect.anything(), "synthetic-owner", reservation.publicId, "inventory-item");
    expect(mocks.removeCloud).not.toHaveBeenCalled();
  });

  it("deletes only after a trusted ownership claim and leaves a retry on provider failure", async () => {
    mocks.claim.mockResolvedValueOnce(undefined).mockResolvedValue({ ref: { delete: mocks.removeRecord } });
    const payload = { public_id: reservation.publicId };
    expect((await DELETE(request("DELETE", payload))).status).toBe(404);
    expect(mocks.removeCloud).not.toHaveBeenCalled();
    mocks.removeCloud.mockRejectedValueOnce(new Error("synthetic outage"));
    expect((await DELETE(request("DELETE", payload))).status).toBe(503);
    expect(mocks.removeRecord).not.toHaveBeenCalled();
    expect((await DELETE(request("DELETE", payload))).status).toBe(200);
    expect(mocks.claim).toHaveBeenCalledWith(expect.anything(), "synthetic-owner", reservation.publicId);
    expect(mocks.removeRecord).toHaveBeenCalledTimes(1);
  });
});
