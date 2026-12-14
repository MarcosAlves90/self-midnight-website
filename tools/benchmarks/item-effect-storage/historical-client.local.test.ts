import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestContext } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { expect, it, vi } from "vitest";

const client = vi.hoisted(() => ({ db: undefined as ReturnType<RulesTestContext["firestore"]> | undefined }));
vi.mock("@/lib/firebase", () => ({ get db() { return client.db; }, auth: null }));
const projectId = "demo-midnight-636-storage-probe";

const rules = `
rules_version = '2';
service cloud.firestore {
 match /databases/{db}/documents {
  match /users/{owner}/characters/{sheet} {
   function owned() { return request.auth != null && owner == request.auth.uid; }
   function protectedSheet() { return resource.data.keys().hasAny(['probeStorageEpoch']); }
   allow get: if owned();
   allow create: if owned() && !request.resource.data.keys().hasAny(['probeStorageEpoch']);
   allow update: if owned() &&
    !request.resource.data.diff(resource.data).affectedKeys().hasAny(['probeStorageEpoch']) &&
    (!protectedSheet() || (
     resource.data.probeStorageEpoch == 1 &&
     request.resource.data.diff(resource.data).affectedKeys().hasOnly(['identity', 'updatedAt', 'version']) &&
     request.resource.data.identity.diff(resource.data.identity).affectedKeys().hasOnly(['heroName']) &&
     request.resource.data.version is int && request.resource.data.version == resource.data.version + 1
    ));
   allow delete: if owned() && !protectedSheet();
  }
  match /probeHistoricalPrivate/{path=**} { allow read, write: if false; }
 }
}
`;

it.skipIf(process.env.MIDNIGHT_OWNED_EFFECT_PROBE !== "1" ||
  process.env.MIDNIGHT_HISTORICAL_SOURCE !== "5d6e680addc490ed534e85bcb5f4cb6c281f762a")(
  "runs historic character repository get, metadata patch, full save and delete against a fictional fence",
  async () => {
    if (process.env.FIRESTORE_EMULATOR_HOST !== "127.0.0.1:18557" || process.env.FIREBASE_PROJECT_ID !== projectId)
      throw Error("Requires an isolated demo emulator");
    const env = await initializeTestEnvironment({ projectId, firestore: { host: "127.0.0.1", port: 18557, rules } });
    const prefix = "users/fictional-owner/characters/";
    const itemPath = "probeHistoricalPrivate/scoped/items/fictional-device";
    const seed = {
      userId: "fictional-owner", identity: { heroName: "Fictional hero", name: "Fictional person" },
      assets: [], powers: [], version: 1, status: { powerLevel: 10, extraPoints: 0 },
    };
    try {
      await env.withSecurityRulesDisabled(async (context) => {
        const db = context.firestore();
        await setDoc(doc(db, prefix + "scoped"), { ...seed, probeStorageEpoch: 1 });
        await setDoc(doc(db, prefix + "legacy"), seed);
        await setDoc(doc(db, prefix + "sparse"), { ...seed, identity: { heroName: "Fictional sparse identity" }, probeStorageEpoch: 1 });
        await setDoc(doc(db, itemPath), { fictionalDefinition: "private" });
      });
      client.db = env.authenticatedContext("fictional-owner").firestore();
      const { FirebaseCharacterRepository } = await import("@/services/repository/character-repo");
      const repo = new FirebaseCharacterRepository("fictional-owner");
      const scoped = await repo.getCharacter("scoped");
      const legacy = await repo.getCharacter("legacy");
      const sparse = await repo.getCharacter("sparse");
      if (!scoped || !legacy || !sparse) throw Error("Missing historical fixtures");
      expect(scoped.powers).toEqual([]);
      expect(scoped).not.toHaveProperty("probeStorageEpoch");
      expect(scoped).not.toHaveProperty("fictionalDefinition");
      await assertFails(repo.saveCharacter(scoped, scoped.id));
      await assertFails(repo.deleteCharacter(scoped.id));
      await assertSucceeds(repo.patchCharacter(scoped.id, { identity: { ...scoped.identity, heroName: "Renamed by historical repository" } }));
      await assertSucceeds(repo.saveCharacter(legacy, legacy.id));
      // Legacy normalization adds an absent civil name. This is not a disjoint hero-name-only edit.
      expect(sparse.identity.name).toBe("");
      await assertFails(repo.patchCharacter(sparse.id, { identity: { ...sparse.identity, heroName: "Sparse rename rejected" } }));
      expect(await repo.getCharacter(scoped.id)).toMatchObject({ powers: [], version: 2, identity: { heroName: "Renamed by historical repository" } });
      expect(await repo.getCharacter(legacy.id)).toMatchObject({ powers: [], version: 2 });
      await env.withSecurityRulesDisabled(async (context) => {
        const db = context.firestore();
        expect((await getDoc(doc(db, prefix + "scoped"))).data()?.probeStorageEpoch).toBe(1);
        expect((await getDoc(doc(db, prefix + "sparse"))).data()).toMatchObject({ identity: { heroName: "Fictional sparse identity" }, version: 1, probeStorageEpoch: 1 });
        expect((await getDoc(doc(db, prefix + "sparse"))).data()?.identity).not.toHaveProperty("name");
        expect((await getDoc(doc(db, itemPath))).data()).toEqual({ fictionalDefinition: "private" });
      });
    } finally {
      client.db = undefined;
      await env.cleanup();
    }
  },
  30000,
);
