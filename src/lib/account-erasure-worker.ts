import { PRIVATE_CHARACTER_APPEARANCES } from "@/modules/character-card-appearance/domain/appearance-storage-field";
import { tabletopPersonalPreference } from "@/lib/tabletop-personal-preference-storage";
import { diceViewerPreference } from "@/lib/tabletop-dice-storage";
import { narrativeInventoryOwner } from "./narrative-inventory-paths";
import type { Auth } from "firebase-admin/auth";
import type { Firestore } from "firebase-admin/firestore";
import { executeAccountErasure } from "./account-erasure-execution";
import { isAccountErasureJobId } from "./account-erasure-acceptance";
import {
  ACCOUNT_ERASURE_JOBS_COLLECTION, createAccountErasureLeaseStore,
} from "./account-erasure-lease-store";
import { createAccountErasureInventory, isNarrativeOfferPath, isPrivateEncounterLedgerPath } from "./account-erasure-inventory";
import { planPowerPointGrantErasure } from "./account-erasure-grant-plan";
import { planCampaignMemberErasure } from "./account-erasure-campaign-plan";
import {
  ACCOUNT_ERASURE_LOCKS_COLLECTION, matchOwnedAccountMedia, OWNED_MEDIA_COLLECTION,
} from "./account-erasure-media";

const authAbsent = (error: unknown) =>
  typeof error === "object" && error !== null && "code" in error && error.code === "auth/user-not-found";

function validIds(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) =>
    typeof item === "string" && item !== "." && item !== ".." && item.length > 0 && !item.includes("/"));
}

function privateLedgerPaths(inventory: Record<string, unknown>) {
  const old = inventory.informationOpportunityPaths ?? [];
  const current = inventory.privateEncounterLedgerPaths ?? [];
  if (!Array.isArray(old) || old.some((path) =>
      typeof path !== "string" || !/^encounterInformationOpportunities\/[a-f0-9]{64}$/.test(path)) ||
      !Array.isArray(current) || !current.every(isPrivateEncounterLedgerPath))
    throw new Error("Private encounter ledger inventory invalid");
  return new Set<string>([...old, ...current]);
}

export interface AccountErasureWorkerDeps {
  db: Firestore;
  auth: Pick<Auth, "updateUser" | "revokeRefreshTokens" | "deleteUser">;
  deleteOwnedImage(publicId: string): Promise<void>;
  cloudName: string;
}

/**
 * Trusted worker. It never accepts a UID, provider address, or reference list
 * from an HTTP caller; the locked job is the sole source of authority.
 */
export async function runAccountErasureJob(jobId: string, dependencies: AccountErasureWorkerDeps) {
  if (!isAccountErasureJobId(jobId)) return { status: "unavailable" as const };
  const { db, auth, deleteOwnedImage, cloudName } = dependencies;
  const job = db.collection(ACCOUNT_ERASURE_JOBS_COLLECTION).doc(jobId);
  const lockFor = (uid: string) => db.collection(ACCOUNT_ERASURE_LOCKS_COLLECTION).doc(uid);

  async function verifyLock(uid: string) {
    if ((await lockFor(uid).get()).data()?.jobId !== jobId)
      throw new Error("Account erasure lock no longer matches the job");
  }
  async function authMethod(method: () => Promise<unknown>) {
    try {
      await method();
    } catch (error) {
      if (!authAbsent(error)) throw error;
    }
  }

  return executeAccountErasure(jobId, createAccountErasureLeaseStore(db), {
    async revokeAccess(uid) {
      await verifyLock(uid);
      await authMethod(() => auth.updateUser(uid, { disabled: true }));
      await authMethod(() => auth.revokeRefreshTokens(uid));
    },
    async anonymizeSharedData(uid) {
      await db.runTransaction(async (tx) => {
        if ((await tx.get(lockFor(uid))).data()?.jobId !== jobId)
          throw new Error("Account erasure lock no longer matches the job");
        const saved = (await tx.get(job)).data()?.inventory;
        if (saved?.status !== "complete" || !validIds(saved.campaignIds) || !validIds(saved.mediaKeys))
          throw new Error("Account erasure inventory missing");
        const originalGrants: unknown = saved.grantPaths ?? [];
        if (!Array.isArray(originalGrants) || originalGrants.some((path) =>
          typeof path !== "string" || !/^campaigns\/[^/]+\/powerPointGrants\/[^/]+$/.test(path),
        )) throw new Error("Shared grant inventory invalid");
        const originalLedgers = privateLedgerPaths(saved);
        const latest = await createAccountErasureInventory(
          db, cloudName, typeof saved.subjectEmail === "string" ? saved.subjectEmail : undefined,
        )(tx, uid);
        if (latest.status !== "complete" ||
          latest.campaignIds.some((id) => !saved.campaignIds.includes(id)) ||
          latest.mediaKeys.some((id) => !saved.mediaKeys.includes(id)) ||
          latest.grantPaths?.some((path) => !originalGrants.includes(path)) ||
          latest.privateEncounterLedgerPaths?.some((path) => !originalLedgers.has(path))) {
          throw new Error("Shared references changed during account erasure");
        }
        const writes = await Promise.all(latest.campaignIds.map(async (id) => {
          const ref = db.collection("campaigns").doc(id);
          const snapshot = await tx.get(ref);
          const row = snapshot.data();
          if (!row) return null;
          const patch = planCampaignMemberErasure(uid, row as Parameters<typeof planCampaignMemberErasure>[1]);
          if (patch.status === "unchanged") return null;
          if (patch.status !== "detached") throw new Error("Campaign cannot be safely detached");
          return { ref, patch };
        }));
        const grantWrites = await Promise.all((latest.grantPaths ?? []).map(async (path) => {
          const ref = db.doc(path);
          const row = (await tx.get(ref)).data();
          if (!row) return null;
          const patch = planPowerPointGrantErasure(uid, row, new Set(latest.ownedCharacterIds));
          if (!patch) throw new Error("Historical grant could not be anonymized");
          return { ref, patch };
        }));
        for (const write of grantWrites) {
          if (write) tx.update(write.ref, write.patch);
        }
        for (const write of writes) {
          if (!write) continue;
          const { ref, patch } = write;
          tx.update(ref, {
            members: patch.members, memberUserIds: patch.memberUserIds,
            invitations: patch.invitations, version: patch.expectedVersion + 1,
            updatedAt: new Date(),
          });
        }
      });
    },
    async deletePrivateData(uid) {
      await verifyLock(uid);
      const inventory = (await job.get()).data()?.inventory;
      if (!validIds(inventory?.mediaKeys))
        throw new Error("Private data inventory missing");
      for (const key of inventory.mediaKeys) {
        const ref = db.collection(OWNED_MEDIA_COLLECTION).doc(key);
        const snapshot = await ref.get();
        if (!snapshot.exists) continue;
        const tree = snapshot.data();
        const scope = typeof tree?.publicId === "string"
          ? matchOwnedAccountMedia(tree.publicId, tree)
          : undefined;
        if (!tree || tree.uid !== uid || tree.assetKey !== key || !scope || scope === "shared-power")
          throw new Error("External media ownership has not been verified");
        await deleteOwnedImage(tree.publicId);
        await ref.delete();
      }
      for (const path of privateLedgerPaths(inventory)) {
        const ref = db.doc(path);
        await db.runTransaction(async (tx) => {
          if ((await tx.get(lockFor(uid))).data()?.jobId !== jobId)
            throw new Error("Account erasure lock no longer matches the job");
          const row = (await tx.get(ref)).data();
          if (!row) return;
          if (![row.ownerId, row.gmId, row.targetOwnerId].includes(uid))
            throw new Error("Private encounter ledger ownership could not be verified");
          if (isNarrativeOfferPath(path)) {
            const owners: unknown = [row.ownerId, row.targetOwnerId];
            if (!validIds(owners)) throw new Error("Narrative offer owner references are invalid");
            for (const owner of new Set(owners)) {
              tx.delete(narrativeInventoryOwner(db, owner).collection("offers").doc(ref.id));
            }
          }
          tx.delete(ref);
        });
      }
      await db.recursiveDelete(narrativeInventoryOwner(db, uid));
      await db.collection("privateTableAccountRoles").doc(uid).delete();
      await diceViewerPreference(db, uid).delete();
      await tabletopPersonalPreference(db, uid).delete();
      await db.recursiveDelete(db.collection(PRIVATE_CHARACTER_APPEARANCES).doc(uid));
      await db.recursiveDelete(db.collection("users").doc(uid));
    },
    async deleteAuthentication(uid) {
      await verifyLock(uid);
      await authMethod(() => auth.deleteUser(uid));
    },
  });
}
