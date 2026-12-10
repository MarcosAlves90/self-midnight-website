import { narrativeInventoryOwner } from "./narrative-inventory-paths";
import type { Firestore, QuerySnapshot, Transaction } from "firebase-admin/firestore";
import type { ErasureInventory, InspectAccountErasure } from "./account-erasure-acceptance";
import {
  getAccountMediaKey,
  matchOwnedAccountMedia,
  OWNED_MEDIA_COLLECTION,
} from "./account-erasure-media";
import { getAccountErasureCampaignBlock } from "./account-erasure-preflight";
import { planPowerPointGrantErasure } from "./account-erasure-grant-plan";
import { planCampaignMemberErasure } from "./account-erasure-campaign-plan";

const maximumRows = 250;
const collectionGroupsWithSharedState = [
  "encounters", "vehicleRegistry", "narrativeReviews", "campaignHeadquarters",
  "gmCampaignPrep", "gmEncounterPrep", "encounterComplicationProposals",
  "campaignLuck", "encounterLuck", "advancementState",
  "standaloneAdventures", "standaloneAdventureMaps", "standaloneAdventureActive", "standaloneAdventureChecks",
  "advancementHistory", "shopReceipts", "shopCreditGrants", "shopWallets",
  "shopListings", "shopCounts", "adventures", "transmissions", "rolls",
  "pools", "bases", "sessions", "npcTemplates", "history", "items",
] as const;
const PRIVATE_ENCOUNTER_LEDGERS = [
  ["encounterAssessments", ["ownerId", "targetOwnerId", "gmId"]],
  ["encounterInventionProjects", ["ownerId", "gmId"]],
  ["encounterInformationOpportunities", ["ownerId", "targetOwnerId", "gmId"]],
  ["encounterSensoryReceipts", ["ownerId", "targetOwnerId", "gmId"]],
  ["encounterSensoryEffects", ["ownerId", "gmId"]],
  ["encounterSensoryChallenges", ["ownerId", "targetOwnerId", "gmId"]],
] as const;

export function isPrivateEncounterLedgerPath(value: unknown): value is string {
  return typeof value === "string" &&
    (isNarrativeOfferPath(value) || /^(encounterAssessments|encounterInventionProjects|encounterInformationOpportunities|encounterSensoryReceipts|encounterSensoryEffects|encounterSensoryChallenges)\/[a-f0-9]{64}$/.test(value));
}

export function isNarrativeOfferPath(value: unknown): value is string {
  return typeof value === "string" && /^encounters\/(?!\.{1,2}\/)[^/]+\/narrativeOffers\/[a-f0-9]{64}$/.test(value);
}

const privateCollectionsWithMedia = ["characters", "powers", "notes", "folders", "note_folders", "inventoryItemMedia"];

type Subject = { uid: string; characterIds: ReadonlySet<string>; email?: string };

function fields(value: object): Array<[string, unknown]> {
  return Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null
    ? Object.entries(value)
    : [];
}

/** Detect exact durable IDs, not fuzzy name matches or arbitrary data rewriting. */
export function referencesErasureSubject(value: unknown, subject: Subject): boolean {
  if (typeof value === "string") {
    if (value === subject.uid || subject.characterIds.has(value) ||
      (subject.email && value.trim().toLowerCase() === subject.email)) return true;
    // Shared adventure balances key distinct sheet owners as an exact JSON pair.
    if (value.startsWith('["') && value.endsWith('"]') && value.length <= 512) {
      try {
        const key: unknown = JSON.parse(value);
        if (Array.isArray(key) && key.length === 2 && key.every((part) => typeof part === "string") &&
            (key[0] === subject.uid || subject.characterIds.has(key[1]))) return true;
      } catch { /* not an identity pair */ }
    }
    const parts = value.split("/");
    return parts.some((part, index) => part === "users" && parts[index + 1] === subject.uid);
  }
  if (!value || typeof value !== "object") return false;
  if (Array.isArray(value)) return value.some((item) => referencesErasureSubject(item, subject));
  if ("path" in value && "firestore" in value && typeof value.path === "string") {
    return referencesErasureSubject(value.path, subject);
  }
  return fields(value).some(([key, field]) =>
    referencesErasureSubject(key, subject) || referencesErasureSubject(field, subject));
}

function cloudImageIds(value: unknown, cloudName: string): string[] {
  if (typeof value === "string") {
    if (getAccountMediaKey(value)) return [value];
    try {
      const url = new URL(value);
      if (url.protocol !== "https:" || url.hostname !== "res.cloudinary.com") return [];
      const path = decodeURIComponent(url.pathname).split("/").filter(Boolean);
      if ((cloudName && path[0] !== cloudName) || path[1] !== "image") return [];
      if (path[2] !== "upload") return [""];
      const upload = path.slice(3);
      const versionAt = upload.findIndex((part) => /^v\d+$/.test(part));
      const components = versionAt >= 0 ? upload.slice(versionAt + 1) : upload;
      // A signed ownership namespace has a fixed suffix, also present in
      // URLs with image transformations that do not include a version.
      const accountMedia = components.slice(-3).join("/").replace(/\.[a-z0-9]+$/i, "");
      if (getAccountMediaKey(accountMedia)) return [accountMedia];
      return [components.join("/").replace(/\.[a-z0-9]+$/i, "")];
    } catch {
      return [];
    }
  }
  if (!value || typeof value !== "object") return [];
  if (Array.isArray(value)) return value.flatMap((item) => cloudImageIds(item, cloudName));
  return fields(value).flatMap(([, field]) => cloudImageIds(field, cloudName));
}

const overBudget = (snapshots: readonly QuerySnapshot[]) =>
  snapshots.some((snapshot) => snapshot.size > maximumRows);
const unresolved = { status: "blocked-unresolved-references" } as const;

/** No positive plan on truncated inventories, unresolved history, or legacy media. */
export function createAccountErasureInventory(
  db: Pick<Firestore, "collection" | "collectionGroup">,
  cloudName: string,
  email?: string,
  externalMediaAvailable = true,
): InspectAccountErasure {
  return async (transaction: Transaction, uid: string): Promise<ErasureInventory> => {
    const user = db.collection("users").doc(uid);
    const profile = (await transaction.get(user)).data();
    if (profile?.isAdmin === true) return { status: "blocked-privileged" };
    const [campaigns, media, ...privateData] = await Promise.all([
      transaction.get(db.collection("campaigns").limit(maximumRows + 1)),
      transaction.get(db.collection(OWNED_MEDIA_COLLECTION).where("uid", "==", uid).limit(maximumRows + 1)),
      ...privateCollectionsWithMedia.map((name) =>
        transaction.get(user.collection(name).limit(maximumRows + 1))),
    ]);
    if (overBudget([campaigns, media, ...privateData])) return unresolved;
    const subject: Subject = {
      uid,
      characterIds: new Set(privateData[0].docs.map((doc) => doc.id)),
      email: (email || (typeof profile?.email === "string" ? profile.email : ""))?.trim().toLowerCase(),
    };
    const campaignRows = campaigns.docs.filter((doc) => referencesErasureSubject(doc.data(), subject));
    const role = getAccountErasureCampaignBlock(uid, campaignRows.map((doc) => {
      const data = doc.data();
      return { ownerUserId: data.ownerUserId, members: data.members };
    }));
    if (role) return { status: role };
    const campaignIds: string[] = [];
    for (const doc of campaignRows) {
      const plan = planCampaignMemberErasure(uid, doc.data() as Parameters<typeof planCampaignMemberErasure>[1]);
      if (plan.status !== "detached") return unresolved;
      campaignIds.push(doc.id);
    }

    const mediaKeys: string[] = [];
    const attestedPublicIds = new Set<string>();
    for (const snapshot of media.docs) {
      const row = snapshot.data();
      const scope = typeof row.publicId === "string" ? matchOwnedAccountMedia(row.publicId, row) : undefined;
      if (!externalMediaAvailable || !scope || snapshot.id !== row.assetKey || row.uid !== uid || scope === "shared-power")
        return { status: "blocked-unverified-media" };
      if (row.state !== "ready") return { status: "blocked-media-pending" };
      mediaKeys.push(snapshot.id);
      attestedPublicIds.add(row.publicId);
    }
    if (
      [profile, ...privateData.flatMap((snapshot) => snapshot.docs.map((doc) => doc.data()))]
        .flatMap((item) => cloudImageIds(item, cloudName))
        .some((publicId) => !attestedPublicIds.has(publicId))
    ) return { status: "blocked-unverified-media" };
    const usesOwnedMedia = (value: unknown) =>
      attestedPublicIds.size > 0 &&
      cloudImageIds(value, cloudName).some((publicId) => attestedPublicIds.has(publicId));
    // Ownership alone does not establish that deleting a file will not
    // remove a portrait or other image retained in shared history.
    if (campaigns.docs.some((doc) => usesOwnedMedia(doc.data())))
      return { status: "blocked-unverified-media" };

    const grants = await transaction.get(db.collectionGroup("powerPointGrants").limit(maximumRows + 1));
    if (overBudget([grants])) return unresolved;
    const grantPaths: string[] = [];
    for (const grant of grants.docs) {
      const row = grant.data();
      if (usesOwnedMedia(row)) return { status: "blocked-unverified-media" };
      if (!referencesErasureSubject(row, subject) && !referencesErasureSubject(grant.ref.path, subject)) continue;
      if (!/^campaigns\/[^/]+\/powerPointGrants\/[^/]+$/.test(grant.ref.path) ||
        referencesErasureSubject(grant.ref.path, subject)) return unresolved;
      const preview = planPowerPointGrantErasure(uid, row, subject.characterIds);
      if (!preview || referencesErasureSubject({ ...row, ...preview }, subject)) return unresolved;
      grantPaths.push(grant.ref.path);
    }

    const privateLookups = PRIVATE_ENCOUNTER_LEDGERS.flatMap(([collection, fields]) =>
      fields.map((field) =>
        transaction.get(db.collection(collection).where(field, "==", uid).limit(maximumRows + 1)),
      ));
    const privateTables = await Promise.all(privateLookups);
    const itemPointers = await transaction.get(narrativeInventoryOwner(db, uid)
      .collection("offers").limit(maximumRows + 1));
    const itemOfferPaths: unknown[] = itemPointers.docs.map((row) => row.data().path);
    if (itemPointers.size > maximumRows || !itemOfferPaths.every(isNarrativeOfferPath)) return unresolved;
    if (overBudget(privateTables)) return unresolved;
    const privateEncounterLedgerPaths = [...new Set(privateTables.flatMap((rows) =>
      rows.docs.map((doc) => doc.ref.path)).concat(itemOfferPaths))];
    if (privateEncounterLedgerPaths.length > maximumRows ||
        privateEncounterLedgerPaths.some((path) => !isPrivateEncounterLedgerPath(path)))
      return unresolved;

    // Until each historical schema has its own scrubber, never treat a
    // reference in those ledgers as anonymous or discard another player's data.
    const history = await Promise.all(collectionGroupsWithSharedState.map((name) =>
      transaction.get(db.collectionGroup(name).limit(maximumRows + 1))));
    if (overBudget(history)) return unresolved;
    if (history.some((snapshot) => snapshot.docs.some((doc) => usesOwnedMedia(doc.data()))))
      return { status: "blocked-unverified-media" };
    if (history.some((snapshot) => snapshot.docs.some((doc) =>
      referencesErasureSubject(doc.ref.path, subject) || referencesErasureSubject(doc.data(), subject),
    ))) return unresolved;

    return {
      status: "complete", campaignIds, mediaKeys, grantPaths,
      ...(privateEncounterLedgerPaths.length > 0 ? { privateEncounterLedgerPaths } : {}),
      ownedCharacterIds: Array.from(subject.characterIds),
      ...(subject.email ? { subjectEmail: subject.email } : {}),
    };
  };
}
