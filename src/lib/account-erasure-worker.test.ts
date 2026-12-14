import type { Firestore } from "firebase-admin/firestore";
import { afterEach, describe, expect, it, vi } from "vitest";
import { acceptAccountErasure } from "@/lib/account-erasure-acceptance";
import { createAccountErasureInventory } from "@/lib/account-erasure-inventory";
import { ACCOUNT_ERASURE_JOBS_COLLECTION } from "@/lib/account-erasure-lease-store";
import { ACCOUNT_ERASURE_LOCKS_COLLECTION, OWNED_MEDIA_COLLECTION } from "@/lib/account-erasure-media";
import { finalizeMediaUpload, reserveMediaUpload } from "@/lib/account-erasure-media-store";
import { assertAccountNotUnderErasure, withAccountAdministrativeFence } from "./account-erasure-write-guard";
import { runAccountErasureJob } from "@/lib/account-erasure-worker";

type RecordData = Record<string, unknown>;
type TestRef = { path: string; kind: "doc" };
type TestQuery = {
  path: string; kind: "query"; group: boolean; maximum?: number;
  filter?: { field: string; value: unknown };
};

/** Deliberately no Firebase initializeApp or credentials in this test. */
function memoryFirestore() {
  let data = new Map<string, RecordData>();
  function collection(path: string, group = false) {
    const query: TestQuery = { path, group, kind: "query" };
    return {
      doc: (id: string) => doc(path + "/" + id),
      limit: (maximum: number): TestQuery => ({ ...query, maximum }),
      where: (field: string, _operator: string, value: unknown) => ({
        limit: (maximum: number): TestQuery => ({ ...query, maximum, filter: { field, value } }),
      }),
    };
  }
  function doc(path: string) {
    const ref: TestRef = { path, kind: "doc" };
    return {
      ...ref,
      id: path.split("/").at(-1)!,
      collection: (name: string) => collection(path + "/" + name),
      set: (row: RecordData) => data.set(path, row),
      update: (delta: RecordData) => data.set(path, { ...data.get(path), ...delta }),
      delete: () => data.delete(path),
      get: () => snapshot(data, ref),
    };
  }
  function snapshot(records: Map<string, RecordData>, ref: TestRef) {
    return { exists: records.has(ref.path), data: () => records.get(ref.path), ref: doc(ref.path) };
  }
  function all(records: Map<string, RecordData>, query: TestQuery) {
    const docs = [...records.keys()].filter((path) => {
      const parent = path.slice(0, path.lastIndexOf("/"));
      if ((query.group ? parent.split("/").at(-1) : parent) !== query.path) return false;
      return !query.filter || records.get(path)?.[query.filter.field] === query.filter.value;
    }).slice(0, query.maximum ?? Infinity).map((path) => ({
      ...snapshot(records, { path, kind: "doc" }),
      ref: doc(path),
      id: path.split("/").at(-1)!,
    }));
    return { docs, size: docs.length };
  }
  const internal = {
    doc,
    collection: (path: string) => collection(path),
    collectionGroup: (path: string) => collection(path, true),
    recursiveDelete: (ref: TestRef) => {
      for (const path of data.keys()) {
        if (path === ref.path || path.startsWith(ref.path + "/")) data.delete(path);
      }
    },
    runTransaction: async (work: (tx: unknown) => Promise<unknown>) => {
      let wrote = false;
      const pending = new Map(data);
      const result = await work({
        get: (ref: TestRef | TestQuery) => {
          if (wrote) throw new Error("Reads must precede writes");
          return ref.kind === "query" ? all(pending, ref) : snapshot(pending, ref);
        },
        set: (ref: TestRef, row: RecordData) => { wrote = true; pending.set(ref.path, row); },
        create: (ref: TestRef, row: RecordData) => {
          wrote = true;
          if (pending.has(ref.path)) throw new Error("Document exists");
          pending.set(ref.path, row);
        },
        delete: (ref: TestRef) => { wrote = true; pending.delete(ref.path); },
        update: (ref: TestRef, delta: RecordData) => {
          wrote = true;
          if (!pending.has(ref.path)) throw new Error("Document missing");
          pending.set(ref.path, { ...pending.get(ref.path), ...delta });
        },
      });
      data = pending;
      return result;
    },
  };
  return internal as unknown as Firestore;
}

afterEach(() => vi.unstubAllEnvs());

describe("account erasure with a credential-free Firestore test double", () => {
  it.each([
    (id: string) => "https://res.cloudinary.com/synthetic/image/upload/w_256/v42/" + id + ".png",
    (id: string) => "https://res.cloudinary.com/synthetic/image/upload/w_256/" + id + ".png",
    (id: string) => id,
  ])("blocks erasure before locking when shared history uses an owned image (%#)", async (imageRef) => {
    const db = memoryFirestore();
    const uid = "synthetic-image-owner";
    const media = await reserveMediaUpload(db, uid, "character");
    await finalizeMediaUpload(db, uid, media);
    await db.doc("encounters/shared-snapshot").set({
      replay: [{ portrait: imageRef(media.publicId) }],
    });
    await expect(acceptAccountErasure(
      db, uid, createAccountErasureInventory(db, "synthetic"),
    )).resolves.toEqual({ status: "blocked-unverified-media" });
    expect((await db.doc(ACCOUNT_ERASURE_LOCKS_COLLECTION + "/" + uid).get()).exists).toBe(false);
  });

  it("leaves shared media and Auth untouched if a reference appears after acceptance", async () => {
    const db = memoryFirestore();
    const uid = "synthetic-referenced-later";
    const media = await reserveMediaUpload(db, uid, "avatar");
    await finalizeMediaUpload(db, uid, media);
    const accepted = await acceptAccountErasure(db, uid, createAccountErasureInventory(db, "synthetic"));
    if (accepted.status !== "accepted") throw new Error("Fixture was not accepted");
    await db.doc("encounters/synthetic-late-history").set({ portrait: media.publicId });
    const auth = {
      updateUser: vi.fn().mockResolvedValue(undefined),
      revokeRefreshTokens: vi.fn().mockResolvedValue(undefined),
      deleteUser: vi.fn().mockResolvedValue(undefined),
    };
    const deleteOwnedImage = vi.fn().mockResolvedValue(undefined);
    await expect(runAccountErasureJob(accepted.jobId, { db, auth, deleteOwnedImage, cloudName: "synthetic" }))
      .resolves.toEqual({ status: "retry", phase: "access-revoked" });
    expect(deleteOwnedImage).not.toHaveBeenCalled();
    expect(auth.deleteUser).not.toHaveBeenCalled();
    expect((await db.doc(OWNED_MEDIA_COLLECTION + "/" + media.assetKey).get()).exists).toBe(true);
  });

  it("does not accept erasure during a privileged external operation and fences writes afterwards", async () => {
    vi.stubEnv("MIDNIGHT_ACCOUNT_ERASURE_ENABLED", "true");
    const db = memoryFirestore();
    const uid = "synthetic-lock-subject";
    const changed = withAccountAdministrativeFence(db, uid, async () =>
      await acceptAccountErasure(db, uid, createAccountErasureInventory(db, "fixture")));
    await expect(changed).resolves.toEqual({ status: "blocked-unresolved-references" });
    const accepted = await acceptAccountErasure(db, uid, createAccountErasureInventory(db, "fixture"));
    expect(accepted.status).toBe("accepted");
    const operation = vi.fn().mockResolvedValue(undefined);
    await expect(withAccountAdministrativeFence(db, uid, operation)).rejects.toThrow();
    await expect(assertAccountNotUnderErasure(db, uid)).rejects.toThrow();
    await expect(assertAccountNotUnderErasure(db, "other")).resolves.toBeUndefined();
    expect(operation).not.toHaveBeenCalled();
  });

  it("erases only private encounter ledgers referencing the subject, before deleting Auth", async () => {
    const db = memoryFirestore();
    const uid = "synthetic-intel-owner";
    const owned = db.doc("encounterInformationOpportunities/" + "a".repeat(64));
    const targeting = db.doc("encounterInformationOpportunities/" + "b".repeat(64));
    const unrelated = db.doc("encounterInformationOpportunities/" + "c".repeat(64));
    const assessment = db.doc("encounterAssessments/" + "d".repeat(64));
    const project = db.doc("encounterInventionProjects/" + "e".repeat(64));
    const unrelatedProject = db.doc("encounterInventionProjects/" + "f".repeat(64));
    const sensitiveTarget = db.doc("encounterSensoryReceipts/" + "1".repeat(64));
    const unrelatedReceipt = db.doc("encounterSensoryReceipts/" + "2".repeat(64));
    const appearance = db.doc(`privateCharacterAppearances/${uid}/sheets/fictional-sheet`);
    const unrelatedAppearance = db.doc("privateCharacterAppearances/other/sheets/fictional-sheet");
    await appearance.set({ cardAppearance: "synthetic retained value" });
    await unrelatedAppearance.set({ cardAppearance: "unrelated synthetic value" });

    await sensitiveTarget.set({ ownerId: "other", targetOwnerId: uid, gmId: "other", outcome: { text: "private" } });
    await unrelatedReceipt.set({ ownerId: "other", targetOwnerId: "other-2", gmId: "other", outcome: { text: "unrelated" } });
    await assessment.set({ ownerId: "other", targetOwnerId: uid, gmId: "other", draft: { degree: 2 } });
    await project.set({ ownerId: "other", gmId: uid, ledger: { status: "rush-offer" } });
    await unrelatedProject.set({ ownerId: "other", gmId: "another", ledger: { status: "active" } });
    await owned.set({ ownerId: uid, gmId: "other", ledger: { investigated: true } });
    await targeting.set({ ownerId: "other", targetOwnerId: uid, gmId: "other", ledger: { investigated: true } });
    await unrelated.set({ ownerId: "other", gmId: "other", ledger: { investigated: true } });
    const accepted = await acceptAccountErasure(db, uid, createAccountErasureInventory(db, "synthetic"));
    if (accepted.status !== "accepted") throw new Error("Unexpected block: " + accepted.status);
    const auth = {
      updateUser: vi.fn().mockResolvedValue(undefined), revokeRefreshTokens: vi.fn().mockResolvedValue(undefined),
      deleteUser: vi.fn().mockImplementation(async () => {
        expect((await owned.get()).exists).toBe(false);
        expect((await appearance.get()).exists).toBe(false);
        expect((await unrelatedAppearance.get()).exists).toBe(true);
        expect((await targeting.get()).exists).toBe(false);
        expect((await assessment.get()).exists).toBe(false);
        expect((await project.get()).exists).toBe(false);
        expect((await sensitiveTarget.get()).exists).toBe(false);
      }),
    };
    expect(await runAccountErasureJob(accepted.jobId, { db, auth, deleteOwnedImage: vi.fn(), cloudName: "synthetic" }))
      .toEqual({ status: "complete" });
    expect((await unrelated.get()).exists).toBe(true);
    expect((await unrelatedProject.get()).exists).toBe(true);
    expect((await unrelatedReceipt.get()).exists).toBe(true);
    expect(auth.deleteUser).toHaveBeenCalledWith(uid);
  });

  it("anonymizes a shared grant, retries partial deletion, then deletes Auth last", async () => {
    const db = memoryFirestore();
    const uid = "synthetic-erasure-user";
    const other = "synthetic-keeper";
    const char = "synthetic-erasure-character";
    const user = db.doc("users/" + uid);
    const tableRole = db.doc("privateTableAccountRoles/" + uid);
    const personalPreference = db.doc("privateTabletopPreferences/" + uid);
    const otherPreference = db.doc("privateTabletopPreferences/" + other);
    await tableRole.set({ admin: false, blocked: false, disabled: false });
    await personalPreference.set({ showObjectActionButtons: true });
    await otherPreference.set({ showObjectActionButtons: true });
    const campaign = db.doc("campaigns/synthetic-erasure-campaign");
    const grant = campaign.collection("powerPointGrants").doc("synthetic-shared-grant");
    const membership = (userId: string, role: "member" | "administrator", characterIds: string[]) =>
      ({ userId, role, characterIds, joinedAt: new Date(0) });
    await user.set({ email: "synthetic@example.invalid" });
    await user.collection("characters").doc(char).set({ userId: uid });
    await user.collection("notes").doc("synthetic-notes").set({ value: "erase locally" });
    await campaign.set({
      ownerUserId: other,
      members: [membership(other, "administrator", []), membership(uid, "member", [char])],
      memberUserIds: [other, uid],
      invitations: [],
      version: 1,
    });
    await grant.set({
      createdBy: other,
      reason: "private fixture",
      amount: 2,
      recipients: [{ userId: uid, characterId: char, balanceBefore: 4, balanceAfter: 6 }],
    });
    const media = await reserveMediaUpload(db, uid, "character");
    await finalizeMediaUpload(db, uid, media);

    const auth = {
      updateUser: vi.fn().mockResolvedValue(undefined),
      revokeRefreshTokens: vi.fn().mockResolvedValue(undefined),
      deleteUser: vi.fn().mockResolvedValue(undefined),
    };
    const deleteOwnedImage = vi.fn().mockRejectedValueOnce(new Error("synthetic provider failure"))
      .mockResolvedValue(undefined);
    const deps = { db, auth, deleteOwnedImage, cloudName: "synthetic" };
    const accepted = await acceptAccountErasure(db, uid, createAccountErasureInventory(db, "synthetic"));
    if (accepted.status !== "accepted") throw new Error("Unexpected block: " + accepted.status);
    expect(accepted.alreadyAccepted).toBe(false);
    expect(await runAccountErasureJob(accepted.jobId, deps)).toEqual({
      status: "retry", phase: "shared-data-anonymized",
    });
    expect(auth.deleteUser).not.toHaveBeenCalled();
    expect((await user.get()).exists).toBe(true);
    expect((await campaign.get()).data()?.memberUserIds).toEqual([other]);
    const history = (await grant.get()).data()!;
    expect(history.amount).toBe(2);
    expect(history.recipients[0]).toMatchObject({ balanceBefore: 4, balanceAfter: 6 });
    expect(JSON.stringify(history)).not.toContain(uid);
    expect(JSON.stringify(history)).not.toContain(char);

    expect(await runAccountErasureJob(accepted.jobId, deps)).toEqual({ status: "complete" });
    expect((await user.get()).exists).toBe(false);
    expect((await tableRole.get()).exists).toBe(false);
    expect((await personalPreference.get()).exists).toBe(false);
    expect((await otherPreference.get()).exists).toBe(true);
    expect((await user.collection("notes").doc("synthetic-notes").get()).exists).toBe(false);
    expect((await db.doc(OWNED_MEDIA_COLLECTION + "/" + media.assetKey).get()).exists).toBe(false);
    expect(deleteOwnedImage).toHaveBeenCalledWith(media.publicId);
    expect(auth.deleteUser).toHaveBeenCalledTimes(1);
    expect(auth.deleteUser).toHaveBeenCalledWith(uid);
    expect(auth.updateUser).toHaveBeenCalledWith(uid, { disabled: true });
    const receipt = (await db.doc(ACCOUNT_ERASURE_JOBS_COLLECTION + "/" + accepted.jobId).get()).data();
    expect(Object.keys(receipt ?? {}).sort()).toEqual(["expiresAt", "phase"]);
    const tombstone = (await db.doc(ACCOUNT_ERASURE_LOCKS_COLLECTION + "/" + uid).get()).data();
    expect(Object.keys(tombstone ?? {})).toEqual(["expiresAt"]);
    expect(await runAccountErasureJob(accepted.jobId, deps)).toEqual({ status: "complete" });
    expect(auth.deleteUser).toHaveBeenCalledTimes(1);
  }, 60000);
});
