import { deleteApp, initializeApp } from "firebase-admin/app";
import { getFirestore, type DocumentReference, type Firestore } from "firebase-admin/firestore";
import { expect, it, vi } from "vitest";
import { acceptAccountErasure } from "@/lib/account-erasure-acceptance";
import { ACCOUNT_ERASURE_JOBS_COLLECTION } from "@/lib/account-erasure-lease-store";
import { ACCOUNT_ERASURE_LOCKS_COLLECTION } from "@/lib/account-erasure-media";
import { createAccountErasureInventory } from "@/lib/account-erasure-inventory";
import { runAccountErasureJob } from "@/lib/account-erasure-worker";

const admin = vi.hoisted(() => ({
  db: undefined as Firestore | undefined,
  deleteUser: vi.fn(),
  verifyIdToken: vi.fn(),
}));
vi.mock("@/lib/firebaseAdmin", () => ({
  getAdminDb: () => admin.db,
  getAdminAuth: () => ({ deleteUser: admin.deleteUser }),
  verifyIdToken: admin.verifyIdToken,
}));
import { DELETE as deleteAccount } from "@/app/api/admin/users/[userId]/route";

const projectId = "demo-midnight-636-storage-probe";
const noExternalProvider = () => { throw Error("Unexpected external provider"); };

async function seed(db: Firestore, uid: string) {
  const parent = db.collection("users").doc(uid);
  const sheet = parent.collection("characters").doc("fictional-sheet");
  // Names and data are fictional, scoped beneath the owner for this experiment.
  const manifest = parent.collection("probeOwnedEffectManifests").doc(sheet.id);
  const item = manifest.collection("probeOwnedEffectItems").doc("fictional-item");
  const receipt = manifest.collection("receipts").doc("fictional-receipt");
  const shared = db.collection("encounters").doc("fictional-snapshot-" + uid);
  await Promise.all([
    parent.create({ fixture: true }),
    sheet.create({ userId: uid, version: 1, powers: ["legacy-definition"] }),
    manifest.create({ fixture: true, generation: 1 }),
    item.create({ fixture: true }),
    receipt.create({ fixture: true }),
    shared.create({ fixture: true, revision: 1, snapshot: ["legacy-definition"] }),
  ]);
  return { parent, sheet, manifest, item, receipt, shared, privateRecords: [manifest, item, receipt] };
}

const read = (references: DocumentReference[]) => Promise.all(
  references.map(async (ref) => (await ref.get()).data()),
);

it.skipIf(process.env.MIDNIGHT_OWNED_EFFECT_PROBE !== "1")(
  "fictional private lifecycle: self-erasure, administrator deletion and a non-recursive sheet delete",
  async () => {
    if (process.env.FIRESTORE_EMULATOR_HOST !== "127.0.0.1:18557" ||
        process.env.FIREBASE_PROJECT_ID !== projectId) {
      throw Error("This probe requires the isolated local demo emulator");
    }
    const app = initializeApp({ projectId }, "lifecycle-probe-636");
    try {
      const db = getFirestore(app);
      admin.db = db;
      const self = await seed(db, "fixture-636-self");
      const managed = await seed(db, "fixture-636-admin-subject");
      const waypoint = await seed(db, "fixture-636-sheet-only");
      const waypointRecords = [waypoint.parent, waypoint.sheet, ...waypoint.privateRecords];
      const waypointBefore = await read(waypointRecords);
      expect(waypointBefore).toHaveLength(5);
      expect(waypointBefore.every((row) => row !== undefined)).toBe(true);
      const keeper = await seed(db, "fixture-636-keeper");
      const unrelated = [keeper.parent, keeper.sheet, ...keeper.privateRecords,
        self.shared, managed.shared, waypoint.shared, keeper.shared];
      const unrelatedBefore = await read(unrelated);
      const managedBefore = await read([managed.parent, managed.sheet, ...managed.privateRecords]);
      // The real inventory scans the generic "items" collection group as shared
      // history. A private descendant using that name blocks its own account.
      const collidingItem = self.manifest.collection("items").doc("fictional-collision");
      await collidingItem.create({ fixture: true });
      const inspect = createAccountErasureInventory(db, "fictional");
      await expect(acceptAccountErasure(db, self.parent.id, inspect))
        .resolves.toEqual({ status: "blocked-unresolved-references" });
      expect((await collidingItem.get()).exists).toBe(true);
      expect((await db.collection(ACCOUNT_ERASURE_LOCKS_COLLECTION).doc(self.parent.id).get()).exists).toBe(false);
      expect((await db.collection(ACCOUNT_ERASURE_JOBS_COLLECTION).where("uid", "==", self.parent.id).get()).empty).toBe(true);
      await collidingItem.delete();
      const accepted = await acceptAccountErasure(db, self.parent.id, inspect);
      if (accepted.status !== "accepted") throw Error("Synthetic erasure did not pass: " + accepted.status);
      const auth = {
        updateUser: vi.fn().mockResolvedValue(undefined),
        revokeRefreshTokens: vi.fn().mockResolvedValue(undefined),
        deleteUser: vi.fn().mockImplementation(async () => {
          expect(await read([self.parent, self.sheet, ...self.privateRecords])).toEqual(Array(5).fill(undefined));
        }),
      };
      expect(await runAccountErasureJob(accepted.jobId, {
        db, auth, deleteOwnedImage: noExternalProvider, cloudName: "fictional",
      })).toEqual({ status: "complete" });
      expect(auth.deleteUser.mock.calls).toEqual([[self.parent.id]]);
      expect(await read(waypointRecords)).toEqual(waypointBefore);
      expect(await read([managed.parent, managed.sheet, ...managed.privateRecords])).toEqual(managedBefore);

      const request = () => new Request("http://localhost/administrative-erasure-fixture", {
        method: "DELETE", headers: { Authorization: "Bearer fictional-fixture-token" },
      });
      const context = () => ({ params: Promise.resolve({ userId: managed.parent.id }) });
      admin.verifyIdToken.mockResolvedValueOnce({ uid: "fictional-requester", admin: false });
      expect((await deleteAccount(request(), context())).status).toBe(403);
      expect(admin.deleteUser).not.toHaveBeenCalled();
      expect(await read([managed.parent, managed.sheet, ...managed.privateRecords])).toEqual(managedBefore);

      admin.verifyIdToken.mockResolvedValueOnce({ uid: "fictional-administrator", admin: true });
      admin.deleteUser.mockResolvedValueOnce(undefined);
      expect((await deleteAccount(request(), context())).status).toBe(200);
      expect(admin.deleteUser.mock.calls).toEqual([[managed.parent.id]]);
      expect(await read([managed.parent, managed.sheet, ...managed.privateRecords])).toEqual(Array(5).fill(undefined));
      expect(await read(waypointRecords)).toEqual(waypointBefore);

      // Storage behavior, not a permissions exercise or a proposed application delete.
      await waypoint.sheet.delete();
      expect((await waypoint.sheet.get()).exists).toBe(false);
      expect(await read([waypoint.parent, ...waypoint.privateRecords]))
        .toEqual([waypointBefore[0], ...waypointBefore.slice(2)]);
      expect(await read(unrelated)).toEqual(unrelatedBefore);
    } finally {
      admin.db = undefined;
      await deleteApp(app);
    }
  },
  30_000,
);
