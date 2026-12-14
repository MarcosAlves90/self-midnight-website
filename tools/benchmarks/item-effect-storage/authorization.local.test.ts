import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc } from "firebase/firestore";
import { expect, it } from "vitest";

const projectId = "demo-midnight-636-storage-probe";

// Isolated policy fixture only. This is not loaded by any build, application or deployment.
const probeRules = `
rules_version = '2';
service cloud.firestore {
 match /databases/{database}/documents {
  match /probePolicyUsers/{owner}/sheets/{sheet} {
   function participant() {
    return request.auth != null && (request.auth.uid == owner || request.auth.token.get("probeAdmin", false) == true);
   }
   function writer() {
    return participant() && request.auth.token.get("probeDisabled", false) != true;
   }
   function marked() {
    return resource.data.keys().hasAny(['probeStorageEpoch']);
   }
   allow get: if participant();
   allow create: if writer() && !request.resource.data.keys().hasAny(['probeStorageEpoch']);
   allow delete: if writer() && !marked();
   allow update: if writer() &&
    !request.resource.data.diff(resource.data).affectedKeys().hasAny(['probeStorageEpoch']) &&
    (!marked() || (
     resource.data.probeStorageEpoch == 1 &&
     request.resource.data.diff(resource.data).affectedKeys().hasOnly(['name', 'version']) &&
     request.resource.data.version is int &&
     request.resource.data.version == resource.data.version + 1
    ));
  }
  match /probePolicyPrivate/{scope}/{document=**} {
   allow read, write: if false;
  }
 }
}
`;

it.skipIf(process.env.MIDNIGHT_OWNED_EFFECT_PROBE !== "1")(
  "fictional policy: direct legacy clients preserve the private graph and a disjoint edit remains possible",
  async () => {
    if (process.env.FIRESTORE_EMULATOR_HOST !== "127.0.0.1:18557" || process.env.FIREBASE_PROJECT_ID !== projectId) {
      throw Error("This probe requires the isolated local demo emulator");
    }
    const env = await initializeTestEnvironment({
      projectId, firestore: { host: "127.0.0.1", port: 18557, rules: probeRules },
    });
    const scopedPath = "probePolicyUsers/fictional-owner/sheets/scoped";
    const unknownPath = "probePolicyUsers/fictional-owner/sheets/future";
    const legacyPath = "probePolicyUsers/fictional-owner/sheets/legacy";
    const manifestPath = "probePolicyPrivate/fictional-owner/sheets/scoped";
    const itemPath = manifestPath + "/items/probe-item";
    const sheet = { name: "Fictional hero", version: 1, powers: ["personal-only"], assets: ["purchase"], balance: 14 };
    const manifest = { generation: 1, fictionalReceipts: ["private"] };
    const item = { effect: "fictional-private-effect" };
    const claims = { probeAdmin: false, probeDisabled: false };
    try {
      await env.withSecurityRulesDisabled(async (ctx) => {
        const db = ctx.firestore();
        await setDoc(doc(db, scopedPath), { ...sheet, probeStorageEpoch: 1 });
        await setDoc(doc(db, unknownPath), { ...sheet, probeStorageEpoch: 2 });
        await setDoc(doc(db, legacyPath), sheet);
        await setDoc(doc(db, manifestPath), manifest);
        await setDoc(doc(db, itemPath), item);
      });

      const owner = env.authenticatedContext("fictional-owner", claims).firestore();
      const admin = env.authenticatedContext("fictional-admin", { ...claims, probeAdmin: true }).firestore();
      const disabled = env.authenticatedContext("fictional-owner", { ...claims, probeDisabled: true }).firestore();
      const other = env.authenticatedContext("other-fictional-user", claims).firestore();
      const signedOut = env.unauthenticatedContext().firestore();
      expect((await assertSucceeds(getDoc(doc(owner, scopedPath)))).data()).toEqual({ ...sheet, probeStorageEpoch: 1 });
      await assertSucceeds(getDoc(doc(admin, scopedPath)));
      await assertFails(getDoc(doc(other, scopedPath)));
      await assertFails(getDoc(doc(signedOut, scopedPath)));
      for (const client of [owner, admin, disabled, other, signedOut]) {
        await assertFails(getDoc(doc(client, manifestPath)));
        await assertFails(getDoc(doc(client, itemPath)));
        await assertFails(getDocs(collection(client, manifestPath + "/items")));
        await assertFails(setDoc(doc(client, itemPath), item));
      }

      const ownerSheet = doc(owner, scopedPath);
      await assertFails(setDoc(ownerSheet, { ...sheet, name: "Legacy replacement", version: 2 }));
      await assertFails(updateDoc(ownerSheet, { assets: [], version: 2 }));
      await assertFails(updateDoc(doc(admin, scopedPath), { balance: 50, version: 2 }));
      await assertFails(deleteDoc(ownerSheet));
      await assertSucceeds(getDoc(doc(owner, unknownPath)));
      await assertFails(updateDoc(doc(owner, unknownPath), { name: "Unrecognized policy", version: 2 }));
      await assertFails(deleteDoc(doc(owner, unknownPath)));
      await assertFails(updateDoc(doc(disabled, scopedPath), { name: "Disabled", version: 2 }));
      await assertFails(setDoc(doc(owner, "probePolicyUsers/fictional-owner/sheets/new"), { ...sheet, probeStorageEpoch: 1 }));
      await assertSucceeds(updateDoc(ownerSheet, { name: "Disjoint edit", version: 2 }));
      await assertFails(updateDoc(ownerSheet, { name: "Stale edit", version: 2 }));
      await assertSucceeds(setDoc(doc(owner, legacyPath), { ...sheet, name: "Old client still works", version: 2 }));

      await env.withSecurityRulesDisabled(async (ctx) => {
        const db = ctx.firestore();
        expect((await getDoc(doc(db, scopedPath))).data()).toEqual({
          ...sheet, probeStorageEpoch: 1, name: "Disjoint edit", version: 2,
        });
        expect((await getDoc(doc(db, manifestPath))).data()).toEqual(manifest);
        expect((await getDoc(doc(db, itemPath))).data()).toEqual(item);
      });
    } finally {
      await env.cleanup();
    }
  },
  30000,
);
