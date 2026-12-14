import { mapFirestoreToCharacter } from "../src/lib/mappers/character-mapper";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from "@firebase/rules-unit-testing";
import { collection, deleteDoc, doc, getDoc, getDocs, onSnapshot, or, query, setDoc, updateDoc, where } from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { claimMediaDeletion, finalizeMediaUpload, reserveMediaUpload } from "../src/lib/account-erasure-media-store";
import { parseInventoryMutation, readInventoryMedia, writeInventoryItem } from "../src/lib/inventory-item-write";

import { DELETE as deleteAccount, PATCH as patchAccount } from "../src/app/api/admin/users/[userId]/route";
import { GET as personalPrefs, PATCH as updatePersonalPrefs } from "../src/app/api/account/tabletop-preferences/route";
import { GET as discover } from "../src/app/api/encounters/discovery/route";
import { POST as applyEvent } from "../src/app/api/encounters/[encounterId]/events/route";
import { DELETE as resetAppearance, PUT as saveAppearance } from "../src/app/api/characters/[characterId]/appearance/route";
import { GET as batchAppearances } from "../src/app/api/account/character-appearances/route";
import { mapStoredEncounter } from "../src/app/api/encounters/encounter-document";
import { applyEncounterEvent } from "../src/modules/encounter-state";
import { createEncounterDocument, type EncounterDocument } from "../src/services/repository/encounter-repo";
import { watchDiscoveredTables } from "../src/services/repository/discovered-tables-watch";
import { readPrivateTableAccess } from "../src/app/api/encounters/private-table-access";

const backend = vi.hoisted(() => ({
  getAdminAuth: vi.fn(),
  getAdminDb: vi.fn(),
  verifyIdToken: vi.fn(),
}));
vi.mock("@/lib/firebaseAdmin", () => backend);

const projectId = "demo-midnight";
const firestoreEmulatorAvailable = Boolean(process.env.FIRESTORE_EMULATOR_HOST);

const firestoreRulesDescribe = firestoreEmulatorAvailable
  ? describe
  : describe.skip;

firestoreRulesDescribe("Firestore security rules", () => {
  let testEnvironment:
    | Awaited<ReturnType<typeof initializeTestEnvironment>>
    | undefined;
  let serverApp: ReturnType<typeof initializeApp> | undefined;
  let serverDb: ReturnType<typeof getFirestore> | undefined;

  beforeAll(async () => {
    if (!process.env.FIRESTORE_EMULATOR_HOST) {
      throw new Error("FIRESTORE_EMULATOR_HOST is required for these tests.");
    }

    testEnvironment = await initializeTestEnvironment({
      projectId,
      firestore: {
        rules: readFileSync(
          fileURLToPath(new URL("./firestore.rules", import.meta.url)),
          "utf8",
        ),
      },
    });
    serverApp = initializeApp(
      { projectId },
      `firestore-rules-admin-${Date.now()}`,
    );
    serverDb = getFirestore(serverApp);
  });

  afterAll(async () => {
    await testEnvironment?.cleanup();
    if (serverApp) await deleteApp(serverApp);
  });

  beforeEach(async () => {
    if (!testEnvironment)
      throw new Error("Rules test environment is not ready.");

    await testEnvironment.clearFirestore();
    await testEnvironment.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "users/player/characters/hero"), {
        userId: "player",
        name: "Hero",
        awardedPowerPoints: 2,
      });
      await setDoc(
        doc(context.firestore(), "campaigns/c1/powerPointGrants/existing"),
        { amount: 1, createdBy: "gm" },
      );
    });
  });

  it("allows sheet details but reserves inventory and unlinking of a linked headquarters for the server", async () => {
    const env = testEnvironment!;
    const path = "users/player/characters/linked-hq";
    const assets = [{ id: "hq", kind: "equipment", pointCost: 7 }];
    await env.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), path), {
        userId: "player", assets, version: 1, headquartersAssetWriteLocked: true,
      });
    });
    const owner = env.authenticatedContext("player").firestore();
    const sheet = doc(owner, path);
    await assertSucceeds(updateDoc(sheet, { name: "Updated hero" }));
    await assertFails(updateDoc(sheet, { assets: [], version: 2 }));
    await assertFails(updateDoc(sheet, { headquartersAssetWriteLocked: false }));
    await assertFails(deleteDoc(sheet));
    await assertFails(setDoc(doc(owner, "users/player/characters/new-hq"), {
      userId: "player", headquartersAssetWriteLocked: false,
    }));
    await env.withSecurityRulesDisabled(async (context) => {
      await updateDoc(doc(context.firestore(), path), { headquartersAssetWriteLocked: false });
    });
    await assertSucceeds(updateDoc(sheet, { assets: [], version: 2 }));
    await assertSucceeds(deleteDoc(sheet));
  });

  it("blocks deletion of a contributor sheet without freezing its ordinary Inventory edits", async () => {
    const env = testEnvironment!;
    const path = "users/player/characters/contributing-hq";
    await env.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), path), {
        userId: "player", assets: [], version: 1, headquartersFundingDeleteLocked: true,
      });
    });
    const owner = env.authenticatedContext("player").firestore();
    const sheet = doc(owner, path);
    await assertSucceeds(updateDoc(sheet, { assets: [{ id: "fictional-item" }], version: 2 }));
    await assertFails(deleteDoc(sheet));
    await assertFails(updateDoc(sheet, { headquartersFundingDeleteLocked: false }));
    await env.withSecurityRulesDisabled(async (context) => {
      await updateDoc(doc(context.firestore(), path), { headquartersFundingDeleteLocked: false });
    });
    await assertSucceeds(deleteDoc(sheet));
  });

  it("reserves archived card appearance for its explicit writer while preserving ordinary sheet updates", async () => {
    const env = testEnvironment!;
    const path = "users/player/characters/appearance-test";
    const owner = doc(env.authenticatedContext("player").firestore(), path);
    const operator = doc(env.authenticatedContext("administrator", { admin: true }).firestore(), path);
    const sheet = { userId: "player", version: 1 };
    const stored = "saved template marker";
    await assertFails(setDoc(owner, { ...sheet, cardAppearance: stored }));
    await assertFails(setDoc(operator, { ...sheet, cardAppearance: stored }));
    await env.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), path), { ...sheet, cardAppearance: stored });
    });
    await assertFails(updateDoc(owner, { cardAppearance: "replacement" }));
    await assertFails(updateDoc(operator, { cardAppearance: "replacement" }));
    await assertFails(setDoc(owner, { ...sheet, version: 2 }));
    await assertSucceeds(updateDoc(owner, { version: 2, "identity.name": "Fictícia" }));
    await assertSucceeds(setDoc(owner, { ...sheet, version: 3, cardAppearance: stored }));
    expect((await getDoc(owner)).data()?.cardAppearance).toBe(stored);
  });

  it("saves and resets an appearance only for the owner with a current version through the real route", async () => {
    const env = testEnvironment!;
    const path = "users/player/characters/appearance-route-fixture";
    const owner = doc(env.authenticatedContext("player").firestore(), path);
    const sheet = { userId: "player", version: 7, identity: { name: "Ficha sintética" } };
    await assertSucceeds(setDoc(owner, sheet));
    backend.getAdminDb.mockReturnValue(serverDb!);
    backend.getAdminAuth.mockReturnValue({ verifyIdToken: async (token: string) => {
      if (token === "owner") return { uid: "player" };
      if (token === "other") return { uid: "administrator", admin: true };
      throw new Error("Fixture token revoked");
    }});
    const params = { params: Promise.resolve({ characterId: "appearance-route-fixture" }) };
    const template = JSON.stringify({ version: 1, name: "Corsário fictício", frame: "corsair",
      accent: { mode: "custom", value: "#aabbcc" }, layout: "classic", portrait: { fit: "cover" }, ornaments: [] });
    const query = "id=appearance-route-fixture";
    const batch = (token: string, q: string) =>
      batchAppearances(new Request("http://localhost/api/account/character-appearances?" + q, {
        headers: { Authorization: `Bearer ${token}` },
      }));
    const draftStart = await (await batch("owner", query)).json();
    expect(draftStart.appearances).toEqual([]);
    expect(draftStart.revisions).toMatchObject([{ id: "appearance-route-fixture", version: 7 }]);
    const tag = draftStart.revisions[0].editTag as string;
    function request(method: "PUT" | "DELETE", token: string, editTag: string, body?: string) {
      return new Request("http://localhost/api/characters/appearance-route-fixture/appearance", {
        method, headers: { Authorization: `Bearer ${token}`, "If-Match": editTag, "Content-Type": "application/json" },
        ...(body === undefined ? {} : { body }),
      });
    }
    expect((await saveAppearance(request("PUT", "revoked", tag, template), params)).status).toBe(401);
    expect((await saveAppearance(request("PUT", "other", tag, template), params)).status).toBe(404);
    expect((await saveAppearance(request("PUT", "owner", '"6"', template), params)).status).toBe(400);
    expect((await saveAppearance(request("PUT", "owner", tag, '{"version":2}'), params)).status).toBe(422);
    expect((await getDoc(owner)).data()).toEqual(sheet);

    const saved = await saveAppearance(request("PUT", "owner", tag, template), params);
    expect(saved.status).toBe(200);
    const updated = await saved.json();
    expect(updated).toMatchObject({ version: 8 });
    expect((await saveAppearance(request("PUT", "owner", tag, template), params)).status).toBe(412);
    const stored = (await getDoc(owner)).data()!;
    expect(stored).toMatchObject({ version: 8, identity: sheet.identity });
    expect(stored).not.toHaveProperty("cardAppearance");
    const privatePath = "privateCharacterAppearances/player/sheets/appearance-route-fixture";
    const privateRef = serverDb!.doc(privatePath);
    expect(JSON.parse((await privateRef.get()).data()?.cardAppearance)).toMatchObject({
      frame: "corsair", accent: { mode: "custom", value: "#AABBCC" },
    });
    await assertFails(getDoc(doc(owner.firestore, privatePath)));
    const operator = env.authenticatedContext("administrator", { admin: true }).firestore();
    await assertFails(getDoc(doc(operator, privatePath)));
    await assertFails(setDoc(doc(operator, privatePath), { cardAppearance: "not a trusted write" }));
    const own = await batch("owner", "id=appearance-route-fixture&id=not-owned&id=appearance-route-fixture");
    expect(own.status).toBe(200);
    expect(own.headers.get("Cache-Control")).toContain("no-store");
    expect(await own.json()).toMatchObject({ appearances: [{ id: "appearance-route-fixture", version: 8, appearance: { frame: "corsair" } }] });
    expect(await (await batch("other", "id=appearance-route-fixture")).json()).toMatchObject({ appearances: [] });
    const limit = Array.from({ length: 24 }, (_, i) => "id=" + (i === 0 ? "appearance-route-fixture" : `absent-${i}`)).join("&");
    expect(await (await batch("owner", limit)).json()).toMatchObject({ revisions: [{ id: "appearance-route-fixture" }] });
    expect((await batch("owner", limit + "&id=one-too-many")).status).toBe(400);
    const previousPrivate = (await privateRef.get()).data()!;
    await privateRef.update({ generation: "0:0" });
    expect(await (await batch("owner", "id=appearance-route-fixture")).json()).toMatchObject({ appearances: [] });
    await privateRef.set(previousPrivate);

    const same = await saveAppearance(request("PUT", "owner", updated.editTag, template), params);
    expect(await same.json()).toEqual(updated);
    const reset = await resetAppearance(request("DELETE", "owner", updated.editTag), params);
    const resetRevision = await reset.json();
    expect(resetRevision).toMatchObject({ version: 9 });
    const after = (await getDoc(owner)).data()!;
    expect(after).toMatchObject({ version: 9, identity: sheet.identity });
    expect(after).not.toHaveProperty("cardAppearance");
    expect((await privateRef.get()).exists).toBe(false);
    // A leftover private record from a deleted and recreated ID must not
    // resolve against that new document even under the same owner.
    await privateRef.set(previousPrivate);
    await assertSucceeds(deleteDoc(owner));
    expect(await (await batch("owner", "id=appearance-route-fixture")).json()).toMatchObject({ appearances: [] });
    await assertSucceeds(setDoc(owner, { ...sheet, version: 9 }));
    const recreated = await (await batch("owner", query)).json();
    expect(recreated.revisions).toMatchObject([{ id: "appearance-route-fixture", version: 9 }]);
    expect(recreated.revisions[0].editTag).not.toBe(resetRevision.editTag);
    expect((await saveAppearance(request("PUT", "owner", resetRevision.editTag, template), params)).status).toBe(412);
    expect((await resetAppearance(request("DELETE", "owner", resetRevision.editTag), params)).status).toBe(412);
    expect((await getDoc(owner)).data()?.version).toBe(9);

    expect(await (await batch("owner", "id=appearance-route-fixture")).json()).toMatchObject({ appearances: [] });

    await serverDb!.doc("privateAccountErasureLocks/player").set({ pending: true });
    expect((await batch("owner", query)).status).toBe(423);
    expect((await saveAppearance(request("PUT", "owner", recreated.revisions[0].editTag, template), params)).status).toBe(423);
    expect((await getDoc(owner)).data()).not.toHaveProperty("cardAppearance");
  });

  it("keeps trusted catalog lineage behind the Inventory writer across legacy sheet saves", async () => {
    const env = testEnvironment!;
    const path = "users/player/characters/catalog-lineage-test";
    const owner = env.authenticatedContext("player").firestore();
    const operator = env.authenticatedContext("administrator", { admin: true }).firestore();
    const hero = doc(owner, path);
    const asset = { id: "authored-item", name: "Item fictício", kind: "equipment", pointCost: 1 };
    const origin = { assetId: asset.id, source: { id: "midnight-field-beacon", version: 1 } };
    const base = { userId: "player", version: 1, assets: [asset] };
    await assertFails(setDoc(hero, { ...base, catalogAssetOrigins: [origin] }));
    await assertFails(setDoc(doc(operator, path), { ...base, catalogAssetOrigins: [origin] }));
    await env.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), path), { ...base, catalogAssetOrigins: [origin] });
    });
    await assertFails(updateDoc(hero, { catalogAssetOrigins: [] }));
    await assertFails(updateDoc(doc(operator, path), { catalogAssetOrigins: [] }));
    await assertSucceeds(updateDoc(hero, { version: 2, assets: [{ ...asset, name: "Editado sem o recibo" }] }));
    const result = (await getDoc(hero)).data()!;
    expect(result.catalogAssetOrigins).toEqual([origin]);
    expect(mapFirestoreToCharacter("catalog-lineage-test", result).assets?.[0]).toMatchObject({
      name: "Editado sem o recibo", catalogSource: origin.source,
    });
    await assertSucceeds(setDoc(hero, { ...result, version: 3, assets: [{ ...asset, name: "Salvamento completo" }] }));
    expect(mapFirestoreToCharacter("catalog-lineage-test", (await getDoc(hero)).data()!).assets?.[0]).toMatchObject({
      name: "Salvamento completo", catalogSource: origin.source,
    });
  });

  it("protects canonical receipts and commits a Device and its linked power in one server transaction", async () => {
    if (!testEnvironment || !serverDb) throw new Error("Firestore fixture unavailable");
    const path = "users/player/characters/hero";
    const player = testEnvironment.authenticatedContext("player").firestore();
    const admin = testEnvironment.authenticatedContext("admin", { admin: true }).firestore();
    const hero = doc(player, path);
    await assertFails(updateDoc(hero, { canonicalAssetReceipts: [] }));
    await assertFails(updateDoc(doc(admin, path), { canonicalAssetReceipts: [] }));
    await assertFails(setDoc(doc(player, "users/player/characters/copy"), {
      userId: "player", canonicalAssetReceipts: [],
    }));
    await assertSucceeds(updateDoc(hero, { name: "Fixture owner can still edit" }));
    await serverDb.doc(path).set({ version: 10, assets: [], powers: [] }, { merge: true });
    const mutation = parseInventoryMutation({
      itemId: "device",
      item: { id: "device", kind: "device", name: "Synthetic", pointCost: 3, linkedPowerIds: ["power-a"] },
      canonical: { operationId: "purchase-a", quote: { unit: "PP", points: 3 },
        powerChange: { type: "add", power: {
          id: "power-a", name: "Protection", rank: 3, effectIds: ["protecao"], modifiers: [], descriptors: [],
        } } },
    });
    const actor = { uid: "player", admin: false };
    const calls = await Promise.all([
      writeInventoryItem(serverDb, actor, "player", "hero", 10, mutation),
      writeInventoryItem(serverDb, actor, "player", "hero", 10, mutation),
    ]);
    expect(calls.filter((receipt) => receipt.replayed)).toHaveLength(1);
    expect(calls.map(({ committedVersion }) => committedVersion)).toEqual([11, 11]);
    const after = (await getDoc(hero)).data();
    expect(after).toMatchObject({ version: 11, assets: [{ id: "device", linkedPowerIds: ["power-a"] }],
      powers: [{ id: "power-a", rank: 3 }], canonicalAssetReceipts: [{ committedVersion: 11 }] });
    await assertFails(updateDoc(hero, { canonicalAssetReceipts: [] }));
    await assertFails(updateDoc(hero, { version: 10 }));
    await assertFails(updateDoc(hero, { powers: [] }));
    await assertSucceeds(updateDoc(hero, { status: { powerLevel: 10 } }));
  });

  it("commits a two-effect Inventory draft with its descriptors, notes and a single Device reference", async () => {
    if (!testEnvironment || !serverDb) throw new Error("Firestore fixture unavailable");
    const path = "users/player/characters/hero";
    await serverDb.doc(path).set({ version: 20, assets: [], powers: [] }, { merge: true });
    const actor = { uid: "player", admin: false };
    const payload = {
      itemId: "device",
      item: { id: "device", kind: "device", name: "Traje sintético", pointCost: 6, linkedPowerIds: ["power-new"] },
      canonical: { operationId: "device-two-effects", quote: { unit: "PP", points: 6 },
        powerChange: { type: "add", power: {
          id: "power-new", name: "Núcleo sintético", rank: 3, effectIds: ["protecao", "salto"],
          descriptors: ["Tecnológico"], effectDescriptors: { protecao: ["Escudo"] }, notes: "Notas sintéticas.",
          modifiers: [],
        } } },
    };
    // Before the outer save the Power exists only in the serialized draft.
    expect((await serverDb.doc(path).get()).data()?.powers).toEqual([]);
    const receipt = await writeInventoryItem(serverDb, actor, "player", "hero", 20, parseInventoryMutation(payload));
    expect(receipt.committedVersion).toBe(21);
    expect((await serverDb.doc(path).get()).data()).toMatchObject({
      version: 21,
      assets: [{ id: "device", pointCost: 6, linkedPowerIds: ["power-new"] }],
      powers: [{ id: "power-new", effects: [{ id: "protecao" }, { id: "salto" }],
        descriptors: ["Tecnológico"], effectDescriptors: { protecao: ["Escudo"] }, notes: "Notas sintéticas." }],
    });
  });

  it("keeps account-wide tabletop preferences server-only even for the owner and a claimed admin", async () => {
    if (!testEnvironment) throw new Error("Firestore fixture unavailable");
    const path = "privateTabletopPreferences/player";
    await testEnvironment.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), path), { showObjectActionButtons: true });
    });
    const contexts = [testEnvironment.unauthenticatedContext(), testEnvironment.authenticatedContext("player"),
      testEnvironment.authenticatedContext("other"), testEnvironment.authenticatedContext("gm", { admin: true })];
    for (const context of contexts) {
      const db = context.firestore();
      const ref = doc(db, path);
      await assertFails(getDoc(ref));
      await assertFails(updateDoc(ref, { showObjectActionButtons: false }));
      await assertFails(getDocs(collection(db, "privateTabletopPreferences")));
    }
  });

  it("keeps manual defense bonuses owner-editable and validates the signed fields", async () => {
    if (!testEnvironment) throw new Error("Firestore fixture unavailable");
    const own = doc(testEnvironment.authenticatedContext("player").firestore(), "users/player/characters/hero");
    const other = doc(testEnvironment.authenticatedContext("other").firestore(), "users/player/characters/hero");
    await assertSucceeds(updateDoc(own, { defenses: { aparar: 2, manualBonuses: { aparar: -2, resistencia: 3 } } }));
    expect((await getDoc(own)).data()?.defenses).toEqual({ aparar: 2, manualBonuses: { aparar: -2, resistencia: 3 } });
    for (const manualBonuses of [null, [2], { aparar: 2.5 }, { aparar: "2" }, { resistencia: 10000 }, { vigor: 2 }]) {
      await assertFails(updateDoc(own, { "defenses.manualBonuses": manualBonuses }));
    }
    await assertFails(updateDoc(other, { "defenses.manualBonuses.vontade": 2 }));
    // An older client submits the whole rank map without the newly supported field.
    await assertFails(updateDoc(own, { defenses: { aparar: 8 } }));
    expect((await getDoc(own)).data()?.defenses?.manualBonuses).toEqual({ aparar: -2, resistencia: 3 });
    await assertSucceeds(updateDoc(own, { defenses: { aparar: 8, manualBonuses: { aparar: -2, resistencia: 3 } } }));
    await assertSucceeds(updateDoc(own, { "defenses.manualBonuses": {} }));
    await assertSucceeds(updateDoc(own, { defenses: { aparar: 9 } }));
    const clone = doc(testEnvironment.authenticatedContext("player").firestore(), "users/player/characters/invalid");
    await assertFails(setDoc(clone, { userId: "player", defenses: { manualBonuses: { esquiva: -10000 } } }));
  });

  it("keeps inventory image bindings server-written and prevents a concurrent bind/delete pair", async () => {
    if (!testEnvironment || !serverDb) throw new Error("Firestore fixture unavailable");
    const player = testEnvironment.authenticatedContext("player").firestore();
    const gm = testEnvironment.authenticatedContext("gm", { admin: true }).firestore();
    const path = "users/player/inventoryItemMedia/hero";
    const clone = doc(player, "users/player/characters/clone");
    const actor = { uid: "player", admin: false };
    const item = { id: "kit", kind: "equipment" as const, name: "Kit", pointCost: 1 };

    // Firestore stores funding separately, without any projected ownership
    // flags or synthetic contribution row in the character's assets array.
    const funded = { ...item, id: "funded-child" };
    const funding = {
      campaignId: "campaign",
      vehicleAssetId: "vehicle",
      groupAssetIds: [funded.id],
      vehicleName: "Campaign vehicle",
      canonicalEquipmentCost: 5,
      contributionPoints: 2,
      ownerUserId: "player",
      ownerCharacterId: "funded",
      role: "owner",
    };
    const fundedRef = serverDb.doc("users/player/characters/funded");
    await fundedRef.set({
      userId: "player", version: 2, assets: [funded], campaignVehicleFunding: [funding],
    });
    for (const newItem of [{ ...funded, name: "Modified" }, null]) {
      await expect(writeInventoryItem(serverDb, actor, "player", "funded", 2, {
        itemId: funded.id, item: newItem,
      })).rejects.toMatchObject({ status: 403 });
    }
    await serverDb.doc("users/player/characters/contributor").set({
      userId: "player", version: 0, assets: [],
      campaignVehicleFunding: [{ ...funding, role: "contributor" }],
    });
    const contribution = { ...item, id: "campaign-contribution:campaign:vehicle" };
    await expect(writeInventoryItem(serverDb, actor, "player", "contributor", 0, {
      itemId: contribution.id, item: contribution,
    })).rejects.toMatchObject({ status: 403 });
    expect((await fundedRef.get()).data()).toMatchObject({ version: 2, assets: [funded] });

    const reservation = await reserveMediaUpload(serverDb, "player", "inventory-item");
    await finalizeMediaUpload(serverDb, "player", reservation,
      "https://res.cloudinary.com/fixture/image/upload/" + reservation.publicId + ".png");
    await assertFails(setDoc(doc(player, path), { photos: {} }));
    await assertFails(setDoc(doc(gm, path), { photos: {} }));
    await assertFails(getDoc(doc(player, path)));
    await assertSucceeds(setDoc(clone, { userId: "player", assets: [item] }));
    expect((await readInventoryMedia(serverDb, actor, "player", "clone")).inventoryItemMedia).toEqual({});
    await writeInventoryItem(serverDb, actor, "player", "hero", 0,
      { itemId: "kit", item, managedUploadId: reservation.publicId });
    for (const untrusted of [player, gm]) {
      await assertFails(updateDoc(doc(untrusted, path), { photos: {} }));
      await assertFails(deleteDoc(doc(untrusted, path)));
    }
    await assertSucceeds(updateDoc(doc(player, "users/player/characters/hero"), { name: "Renamed hero" }));
    expect((await readInventoryMedia(serverDb, actor, "player", "hero")).inventoryItemMedia.kit.publicId).toBe(reservation.publicId);

    const second = await reserveMediaUpload(serverDb, "player", "inventory-item");
    await finalizeMediaUpload(serverDb, "player", second,
      "https://res.cloudinary.com/fixture/image/upload/" + second.publicId + ".jpg");
    const [saved, claimed] = await Promise.allSettled([
      writeInventoryItem(serverDb, actor, "player", "clone", 0,
        { itemId: "kit", item, managedUploadId: second.publicId }),
      claimMediaDeletion(serverDb, "player", second.publicId, "inventory-item"),
    ]);
    expect(claimed.status).toBe("fulfilled");
    if (saved.status === "fulfilled") {
      expect(claimed).toEqual({ status: "fulfilled", value: undefined });
      expect((await readInventoryMedia(serverDb, actor, "player", "clone")).inventoryItemMedia.kit.publicId).toBe(second.publicId);
    } else {
      expect(saved.reason).toMatchObject({ status: 409 });
      expect(claimed).toMatchObject({ value: { scope: "inventory-item" } });
      expect((await readInventoryMedia(serverDb, actor, "player", "clone")).inventoryItemMedia).toEqual({});
    }

  }, 60_000);

  function adminClient() {
    if (!testEnvironment)
      throw new Error("Rules test environment is not ready.");
    return testEnvironment
      .authenticatedContext("gm", { admin: true })
      .firestore();
  }

  function adminServer() {
    if (!serverDb) throw new Error("Admin SDK Firestore is not ready.");
    return serverDb;
  }

  it("excludes another admin from a private table and its artwork, even with an old member row", async () => {
    const host = testEnvironment!.authenticatedContext("host", { admin: true }).firestore();
    const player = testEnvironment!.authenticatedContext("player").firestore();
    const siteAdmin = adminClient();
    const outsider = testEnvironment!.authenticatedContext("outsider").firestore();
    const base = "encounters/shared-board";
    const row = adminServer().doc(base);
    const drawing = base + "/mapArt/drawing";
    await row.set({ adminId: "host", tabletop: true, participantUserIds: ["player", "gm"], version: 1, status: "active" });
    await adminServer().doc(drawing).set({ sample: true });
    await adminServer().doc("privateTableAccountRoles/host").set({ admin: true });
    await assertSucceeds(getDoc(doc(siteAdmin, base)));
    await assertSucceeds(getDoc(doc(siteAdmin, drawing)));
    await assertFails(getDocs(collection(siteAdmin, "encounters")));
    await assertFails(getDocs(query(collection(player, "encounters"), where("participantUserIds", "array-contains", "player"))));
    await assertFails(getDoc(doc(outsider, base)));

    let stop: () => void = () => undefined;
    let stopPlayer: () => void = () => undefined;
    try {
      const playerStillConnected = new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("The invited player did not receive the private update")), 15_000);
        stopPlayer = onSnapshot(doc(player, base), { includeMetadataChanges: true }, snapshot => {
          if (!snapshot.metadata.fromCache && snapshot.data()?.hiddenFromOtherAdmins) {
            clearTimeout(timer);
            if (snapshot.data()?.version === 2) resolve();
            else reject(new Error("The player received an unexpected table version"));
          }
        }, error => { clearTimeout(timer); reject(error); });
      });
      const adminRevoked = new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("The unauthorized table listener was not revoked")), 15_000);
        let hid = false;
        const fail = (error: unknown) => { clearTimeout(timer); reject(error); };
        stop = onSnapshot(doc(siteAdmin, base), { includeMetadataChanges: true }, (snapshot) => {
          if (snapshot.metadata.fromCache) return;
          if (snapshot.data()?.hiddenFromOtherAdmins) {
            fail(new Error("Excluded administrator received the private document"));
            return;
          }
          if (!hid) {
            hid = true;
            void row.update({ hiddenFromOtherAdmins: true, version: 2 }).catch(fail);
          }
        }, error => {
          clearTimeout(timer);
          if (!hid || error.code !== "permission-denied") reject(error);
          else resolve();
        });
      });
      await Promise.all([playerStillConnected, adminRevoked]);
    } finally { stop(); stopPlayer(); }

    await assertSucceeds(getDoc(doc(host, base)));
    await assertSucceeds(getDoc(doc(player, base)));
    await assertSucceeds(getDoc(doc(player, drawing)));
    await assertFails(getDoc(doc(siteAdmin, base)));
    await assertFails(getDoc(doc(siteAdmin, drawing)));
    await assertFails(updateDoc(doc(host, base), { hiddenFromOtherAdmins: false }));
    await assertFails(getDoc(doc(siteAdmin, "privateTableAccountRoles/player")));
    await assertFails(setDoc(doc(siteAdmin, "privateTableAccountRoles/player"), { admin: false }));

    await adminServer().doc("privateTableAccountRoles/player").set({ admin: true });
    await assertFails(getDoc(doc(player, base)));
    await assertFails(getDoc(doc(player, drawing)));
    await adminServer().doc("privateTableAccountRoles/player").set({ admin: false, blocked: true });
    await assertFails(getDoc(doc(player, base)));
    await adminServer().doc("privateTableAccountRoles/player").set({ admin: false });
    await assertSucceeds(getDoc(doc(player, base)));
    await adminServer().doc("privateTableAccountRoles/host").set({ admin: false });
    await assertFails(getDoc(doc(host, base)));

    await row.update({ hiddenFromOtherAdmins: false, version: 3 });
    await assertSucceeds(getDoc(doc(siteAdmin, base)));
    await assertSucceeds(getDoc(doc(player, base)));
    await row.update({ participantUserIds: ["gm"], version: 4 });
    await assertFails(getDoc(doc(player, base)));
  }, 25_000);

  it("publishes committed hosted Mesa moves and turns to both authorized live clients", async () => {
    const db = adminServer();
    const gm = "sync-gm";
    const player = "sync-player";
    const outsider = "sync-outsider";
    const gmPiece = "sync-gm-piece";
    const playerPiece = "sync-player-piece";
    const table = createEncounterDocument({
      title: "Synthetic live Mesa",
      tabletop: true,
      participants: [
        { participantId: gmPiece, userId: gm, characterId: "gm-sheet", label: "GM", initiative: 15 },
        { participantId: playerPiece, userId: player, characterId: "player-sheet", label: "Player", initiative: 5 },
      ],
    }, "mesa-sync", gm);
    const start = applyEncounterEvent(table.state, { type: "start-encounter" }).state;
    const initialPosition = { x: 0, y: 0 };
    const position = { x: 10, y: 5 };
    const state = applyEncounterEvent(start, {
      type: "set-position", participantId: gmPiece, position: initialPosition,
    }).state;
    expect(state.activeParticipantId).toBe(gmPiece);
    const path = "encounters/" + table.id;
    const row = db.doc(path);
    await row.set({ ...table, state });

    const knownAccounts = new Set([gm, player, outsider]);
    async function verify(uid: string) {
      if (!knownAccounts.has(uid)) throw new Error("Unknown synthetic account");
      return { uid, admin: uid === gm };
    }
    const auth = {
      getUser: async (uid: string) => ({
        uid,
        disabled: false,
        customClaims: { admin: (await verify(uid)).admin },
      }),
    };
    const headers = (uid: string) => ({ authorization: "Bearer " + uid, "content-type": "application/json" });
    const list = (uid: string, signal?: AbortSignal) =>
      discover(new Request("http://localhost/encounters/discovery", { headers: headers(uid), signal }));
    const send = (uid: string, event: object) =>
      applyEvent(new Request("http://localhost/encounters/mesa-sync/events", {
        method: "POST", headers: headers(uid), body: JSON.stringify({ event }),
      }), { params: Promise.resolve({ encounterId: table.id }) });
    const client = (uid: string) => testEnvironment!.authenticatedContext(uid, { admin: uid === gm }).firestore();

    await backend.getAdminDb.withImplementation(() => db, () =>
      backend.getAdminAuth.withImplementation(() => auth, () =>
        backend.verifyIdToken.withImplementation(verify, async () => {
          // Firestore uses two distinct authenticated SDK contexts. Only the
          // HTTP ID-token verifier and Auth account lookup are synthetic.
          const errors: unknown[] = [];
          const views = new Map<string, EncounterDocument[]>();
          const stops = [gm, player].map((uid) => {
            const firestore = client(uid);
            return watchDiscoveredTables<EncounterDocument>({
              discover: async (signal) => {
                const response = await list(uid, signal);
                if (response.status !== 200) throw new Error("Discovery rejected " + uid);
                return (await response.json()).tableIds;
              },
              watch: (id, change, unavailable) => onSnapshot(
                doc(firestore, "encounters", id), { includeMetadataChanges: true },
                (snapshot) => {
                  if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
                  if (!snapshot.exists()) { unavailable(); return; }
                  change(mapStoredEncounter(snapshot.id, snapshot.data()));
                },
                (error) => { errors.push(error); unavailable(); },
              ),
              update: (rows) => { views.set(uid, rows); },
              error: (error) => { errors.push(error); },
              intervalMs: 60_000,
            });
          });
          const expectBoth = (version: number, activeParticipantId: string, expectedPosition: typeof position) =>
            vi.waitFor(() => {
              expect(errors).toEqual([]);
              for (const uid of [gm, player]) {
                expect(views.get(uid)).toEqual([expect.objectContaining({
                  id: table.id,
                  version,
                  state: expect.objectContaining({
                    activeParticipantId,
                    participants: expect.objectContaining({
                      [gmPiece]: expect.objectContaining({ position: expectedPosition }),
                    }),
                  }),
                })]);
              }
            }, { timeout: 10_000 });
          try {
            await expectBoth(1, gmPiece, initialPosition);
            await expect((await list(outsider)).json()).resolves.toEqual({ tableIds: [] });
            await assertFails(getDoc(doc(client(outsider), path)));
            await assertFails(updateDoc(doc(client(player), path), { version: 100 }));
            const move = { type: "set-position", participantId: gmPiece, position, expectedVersion: 1 };
            expect((await send(player, move)).status).toBe(403);
            expect((await send(player, { type: "advance-turn", expectedVersion: 1 })).status).toBe(403);
            expect((await row.get()).data()).toMatchObject({ version: 1, state });
            expect((await send(gm, move)).status).toBe(200);
            await expectBoth(2, gmPiece, position);
            expect((await send(gm, { ...move, position: initialPosition })).status).toBe(409);
            expect((await row.get()).data()).toMatchObject({
              version: 2, state: { participants: { [gmPiece]: { position } } },
            });
            expect((await send(gm, { type: "advance-turn", expectedVersion: 2 })).status).toBe(200);
            await expectBoth(3, playerPiece, position);
            expect((await send(player, { type: "advance-turn", expectedVersion: 3 })).status).toBe(200);
            await expectBoth(4, gmPiece, position);
          } finally { stops.forEach((stop) => stop()); }
        }),
      ),
    );
  }, 60_000);

  async function privateLifecycleFixture() {
    const db = adminServer();
    const paths = {
      base: "encounters/lifecycle-table",
      drawing: "encounters/lifecycle-table/mapArt/drawing",
    };
    const table = db.doc(paths.base);
    await table.set({
      adminId: "host", tabletop: true, participantUserIds: ["player", "legacy-admin"],
      verifiedPlayerMemberIds: ["player"], version: 1, status: "active", hiddenFromOtherAdmins: true,
    });
    await db.doc(paths.drawing).set({ sample: true });
    await db.doc("privateTableAccountRoles/host").set({ admin: true });
    await db.doc("privateTableAccountRoles/legacy-admin").set({ admin: true });
    const identities = new Map([
      ["host", { uid: "host", disabled: false, customClaims: { admin: true } }],
      ["player", { uid: "player", disabled: false, customClaims: { admin: false } }],
      ["legacy-admin", { uid: "legacy-admin", disabled: false, customClaims: { admin: true } }],
    ]);

    const notFound = () => Object.assign(new Error("Synthetic account absent"), { code: "auth/user-not-found" });
    const auth = {
      verifyIdToken: vi.fn(async (uid: string) => {
        const identity = identities.get(uid);
        if (!identity) throw notFound();
        return { uid, admin: identity.customClaims.admin };
      }),
      getUser: vi.fn(async (uid: string) => {
        const identity = identities.get(uid);
        if (!identity) throw notFound();
        return identity;
      }),
      setCustomUserClaims: vi.fn(async (uid: string, claims: { admin: boolean }) => {
        const identity = identities.get(uid);
        if (!identity) throw notFound();
        identities.set(uid, { ...identity, customClaims: claims });
      }),
      updateUser: vi.fn(async (uid: string, { disabled }: { disabled: boolean }) => {
        const identity = identities.get(uid);
        if (!identity) throw notFound();
        identities.set(uid, { ...identity, disabled });
      }),
      deleteUser: vi.fn(async (uid: string) => {
        if (!identities.delete(uid)) throw notFound();
      }),
    };
    backend.getAdminDb.mockReturnValue(db);
    backend.getAdminAuth.mockReturnValue(auth);
    backend.verifyIdToken.mockImplementation(async (uid: string) =>
      ({ uid, admin: uid === "operator" || uid === "host" || uid === "legacy-admin" }));
    const preferenceRequest = (uid: string, patch?: boolean) => new Request("http://localhost/api/account/tabletop-preferences", {
      method: patch === undefined ? "GET" : "PATCH",
      headers: { authorization: "Bearer " + uid, "content-type": "application/json" },
      ...(patch === undefined ? {} : { body: JSON.stringify({ showObjectActionButtons: patch }) }),
    });
    const context = (uid: string) => ({ params: Promise.resolve({ userId: uid }) });
    const adminRequest = (method: "PATCH" | "DELETE", change?: object) => new Request("http://localhost/admin/users", {
      method, headers: { authorization: "Bearer operator", "content-type": "application/json" },
      ...(change ? { body: JSON.stringify(change) } : {}),
    });
    return {
      db, paths, table, auth,
      preference: (uid: string) => db.doc("privateTabletopPreferences/" + uid),
      readPreference: (uid: string) => personalPrefs(preferenceRequest(uid)),
      setPreference: (uid: string, value: boolean) => updatePersonalPrefs(preferenceRequest(uid, value)),
      role: async (uid: string) => (await db.doc("privateTableAccountRoles/" + uid).get()).data(),
      fenced: async (uid: string) => (await db.doc("privateAccountPrivilegeMutations/" + uid).get()).exists,
      patch: (uid: string, change: object) => patchAccount(adminRequest("PATCH", change), context(uid)),
      remove: (uid: string) => deleteAccount(adminRequest("DELETE"), context(uid)),
      discover: (uid: string) => discover(new Request("http://localhost/encounters/discovery", {
        headers: { authorization: "Bearer " + uid },
      })),
      access: (uid: string) => db.runTransaction(async tx =>
        readPrivateTableAccess(db, tx, (await tx.get(table)).data(), uid), { readOnly: true }),
    };
  }

  it("durably revokes a deleted owner and invited member through the supported admin route", async () => {
    const f = await privateLifecycleFixture();
    const host = testEnvironment!.authenticatedContext("host", { admin: true }).firestore();
    const player = testEnvironment!.authenticatedContext("player").firestore();
    for (const uid of ["player", "host", "legacy-admin"])
      await f.preference(uid).set({ showObjectActionButtons: true });
    for (const [uid, client] of [["player", player], ["host", host]] as const) {
      for (const path of Object.values(f.paths)) await assertSucceeds(getDoc(doc(client, path)));
      expect((await f.remove(uid)).status).toBe(200);
      expect((await f.preference(uid).get()).exists).toBe(false);
      expect((await f.preference("legacy-admin").get()).data()).toEqual({ showObjectActionButtons: true });
      expect(await f.fenced(uid)).toBe(false);
      expect(await f.role(uid)).toMatchObject({ blocked: true, deletionPending: false, deleted: true });
      expect(await f.access(uid)).toBe("unavailable");
      expect((await f.discover(uid)).status).toBe(403);
      for (const path of Object.values(f.paths)) await assertFails(getDoc(doc(client, path)));
    }
    expect((await f.table.get()).data()).toMatchObject({ adminId: "host", participantUserIds: ["player", "legacy-admin"] });
  });

  it("stays unavailable after an uncertain deletion, with recovery only through idempotent deletion", async () => {
    const f = await privateLifecycleFixture();
    const player = testEnvironment!.authenticatedContext("player").firestore();
    expect((await f.setPreference("player", false)).status).toBe(200);
    f.auth.deleteUser.mockRejectedValueOnce(new Error("Synthetic provider timeout"));
    expect((await f.remove("player")).status).toBe(500);
    expect((await f.readPreference("player")).status).toBe(409);
    expect((await f.setPreference("player", true)).status).toBe(409);
    expect((await f.preference("player").get()).data()).toEqual({ showObjectActionButtons: false });
    expect(await f.fenced("player")).toBe(false);
    expect(await f.role("player")).toMatchObject({ blocked: true, deletionPending: true });
    expect(await f.access("player")).toBe("unavailable");
    expect((await f.discover("player")).status).toBe(403);
    for (const path of Object.values(f.paths)) await assertFails(getDoc(doc(player, path)));
    expect((await f.patch("player", { disabled: false })).status).toBe(409);
    expect((await f.remove("player")).status).toBe(200);
    expect((await f.remove("player")).status).toBe(200);
    expect(await f.role("player")).toMatchObject({ deleted: true, deletionPending: false, blocked: true });
  });

  it("uses the same fail-closed recovery for a rolled-back demotion; a confirmed retry restores correct roles", async () => {
    const f = await privateLifecycleFixture();
    const host = testEnvironment!.authenticatedContext("host", { admin: true }).firestore();
    // The owner also has a historical non-verified membership on a different table.
    const legacy = f.db.doc("encounters/legacy-admin-row");
    await legacy.set({ adminId: "another", tabletop: true, participantUserIds: ["host"], version: 1 });
    f.auth.setCustomUserClaims.mockRejectedValueOnce(new Error("Synthetic provider rejected demotion"));
    expect((await f.patch("host", { isAdmin: false })).status).toBe(500);
    expect((await legacy.get()).data()?.participantUserIds).toEqual(["host"]);
    expect(await f.fenced("host")).toBe(false);
    expect(await f.role("host")).toMatchObject({ blocked: true });
    expect(await f.access("host")).toBe("unavailable");
    expect((await f.discover("host")).status).toBe(403);
    for (const path of Object.values(f.paths)) await assertFails(getDoc(doc(host, path)));

    expect((await f.patch("host", { isAdmin: true })).status).toBe(200);
    expect(await f.role("host")).toEqual({ admin: true, disabled: false, blocked: false });
    expect(await f.access("host")).toBe("owner-gm");
    expect(await (await f.discover("host")).json()).toMatchObject({
      tableIds: expect.arrayContaining(["lifecycle-table"]),
    });
    for (const path of Object.values(f.paths)) await assertSucceeds(getDoc(doc(host, path)));

    expect((await f.patch("host", { isAdmin: false })).status).toBe(200);
    expect((await legacy.get()).data()?.participantUserIds).toEqual([]);
    expect(await f.role("host")).toEqual({ admin: false, disabled: false, blocked: false });
    expect(await f.access("host")).toBe("unavailable");
    expect(await (await f.discover("host")).json()).toEqual({ tableIds: [] });
    for (const path of Object.values(f.paths)) await assertFails(getDoc(doc(host, path)));

    const player = testEnvironment!.authenticatedContext("player").firestore();
    // Even a successful provider call is not enough without matching readback.
    f.auth.updateUser.mockResolvedValueOnce(undefined);
    expect((await f.patch("player", { disabled: true })).status).toBe(500);
    expect(await f.role("player")).toMatchObject({ blocked: true });
    expect(await f.access("player")).toBe("unavailable");
    expect((await f.discover("player")).status).toBe(403);
    for (const path of Object.values(f.paths)) await assertFails(getDoc(doc(player, path)));
    expect((await f.patch("player", { disabled: true })).status).toBe(200);
    expect(await f.access("player")).toBe("unavailable");
    expect((await f.discover("player")).status).toBe(403);
    for (const path of Object.values(f.paths)) await assertFails(getDoc(doc(player, path)));
    expect((await f.patch("player", { disabled: false })).status).toBe(200);
    expect(await f.access("player")).toBe("player");
    for (const path of Object.values(f.paths)) await assertSucceeds(getDoc(doc(player, path)));
  }, 25_000);

  it("isolates table art by membership and keeps binary files server-only", async () => {
    const base = "encounters/map-art-table";
    await adminServer().doc(base).set({ adminId: "host", tabletop: true, participantUserIds: ["guest"], status: "active" });
    for (const layer of ["image", "drawing", "pointer", "imageFile"]) {
      await adminServer().doc(base + "/mapArt/" + layer).set({ sample: true });
    }
    const guest = testEnvironment!.authenticatedContext("guest").firestore();
    const siteAdmin = testEnvironment!.authenticatedContext("another-admin", { admin: true }).firestore();
    const outsider = testEnvironment!.authenticatedContext("outsider").firestore();
    const drawing = base + "/mapArt/drawing";
    await assertSucceeds(getDoc(doc(guest, drawing)));
    await assertSucceeds(getDoc(doc(siteAdmin, drawing)));
    await assertFails(getDoc(doc(outsider, drawing)));
    await assertFails(getDoc(doc(siteAdmin, base + "/mapArt/imageFile")));
    await assertFails(getDocs(collection(guest, base + "/mapArt")));
    await assertFails(updateDoc(doc(siteAdmin, drawing), { sample: false }));
    await adminServer().doc(base).update({ participantUserIds: [] });
    await assertFails(getDoc(doc(guest, drawing)));
    await adminServer().doc(base).update({ status: "ended" });
    await assertFails(getDoc(doc(siteAdmin, drawing)));
  });

  it("keeps table sheet offers server-only, including for site admins", async () => {
    const path = "encounters/shared-board/sheetOffers/guest-hero";
    await adminServer().doc("encounters/shared-board").set({ adminId: "host", participantUserIds: ["guest"] });
    await adminServer().doc(path).set({ userId: "guest", characterId: "hero" });
    for (const client of [
      testEnvironment!.authenticatedContext("host").firestore(),
      testEnvironment!.authenticatedContext("guest").firestore(),
      testEnvironment!.authenticatedContext("outsider").firestore(),
      testEnvironment!.unauthenticatedContext().firestore(),
      adminClient(),
    ]) {
      const offer = doc(client, path);
      await assertFails(getDoc(offer));
      await assertFails(getDocs(collection(client, "encounters/shared-board/sheetOffers")));
      await assertFails(setDoc(offer, { userId: "guest", characterId: "other" }));
      await assertFails(deleteDoc(offer));
    }
    expect((await adminServer().doc(path).get()).data()).toEqual({ userId: "guest", characterId: "hero" });
  });

  it("locks user writes during erasure without allowing an admin fallback to bypass it", async () => {
    const player = testEnvironment!.authenticatedContext("player").firestore();
    const other = testEnvironment!.authenticatedContext("other").firestore();
    const rulesAdmin = adminClient();
    await assertSucceeds(setDoc(doc(player, "users/player/notes/before"), { text: "fixture" }));
    await adminServer().doc("privateAccountErasureLocks/player").set({ jobId: "synthetic-job" });
    await adminServer().doc("privateAccountErasureJobs/synthetic-job").set({ phase: "locked" });
    await adminServer().doc("privateAccountMedia/fake-media").set({ uid: "player" });
    await adminServer().doc("privateAccountPrivilegeMutations/player").set({ token: "synthetic" });

    for (const client of [player, rulesAdmin]) {
      await assertFails(setDoc(doc(client, "users/player"), { displayName: "no write" }));
      await assertFails(updateDoc(doc(client, "users/player/characters/hero"), { name: "no write" }));
      await assertFails(deleteDoc(doc(client, "users/player/notes/before")));
      await assertFails(setDoc(doc(client, "users/player/folders/late"), { title: "no write" }));
      for (const serverOnly of [
        "privateAccountErasureLocks/player",
        "privateAccountErasureJobs/synthetic-job",
        "privateAccountMedia/fake-media",
        "privateAccountPrivilegeMutations/player",
      ]) {
        await assertFails(getDoc(doc(client, serverOnly)));
        await assertFails(updateDoc(doc(client, serverOnly), { state: "no write" }));
        await assertFails(deleteDoc(doc(client, serverOnly)));
      }
    }
    await assertSucceeds(setDoc(doc(other, "users/other/notes/new"), { text: "available" }));
    expect((await adminServer().doc("users/player/notes/before").get()).exists).toBe(true);
  });

  it("keeps Luck pools and encounter roll links private even to site-admin clients", async () => {
    const player = testEnvironment!.authenticatedContext("player").firestore();
    for (const path of [
      "campaignLuck/series/adventures/first/pools/hero",
      "encounterLuck/battle",
    ]) {
      const server = adminServer().doc(path);
      await server.set({ value: "server-only" });
      for (const client of [player, adminClient()]) {
        const reference = doc(client, path);
        await assertFails(getDoc(reference));
        await assertFails(updateDoc(reference, { value: "client edit" }));
        await assertFails(deleteDoc(reference));
        await assertFails(setDoc(doc(client, path + "-new"), { value: "forged" }));
      }
      expect((await server.get()).data()).toEqual({ value: "server-only" });
    }
  });

  it("keeps private GM prep inaccessible to ordinary and site-admin clients", async () => {
    const player = testEnvironment!.authenticatedContext("player").firestore();
    for (const path of [
      "gmCampaignPrep/series/npcTemplates/template",
      "gmEncounterPrep/scene",
    ]) {
      const server = adminServer().doc(path);
      await server.set({ value: "server-only" });
      for (const client of [player, adminClient()]) {
        const reference = doc(client, path);
        await assertFails(getDoc(reference));
        await assertFails(updateDoc(reference, { value: "client edit" }));
        await assertFails(deleteDoc(reference));
        await assertFails(
          setDoc(doc(client, path + "-new"), { value: "forged" }),
        );
      }
      expect((await server.get()).data()).toEqual({ value: "server-only" });
    }
  });

  it("never permits client reads or writes to secret assessments, including admin claims", async () => {
    const path = "encounterAssessments/assessment-a";
    const owner = testEnvironment!.authenticatedContext("actor").firestore();
    const reference = adminServer().doc(path);
    await reference.set({ ownerId: "actor", status: "pending" });
    for (const db of [owner, adminClient()]) {
      await assertFails(getDoc(doc(db, path)));
      await assertFails(updateDoc(doc(db, path), { status: "published" }));
      await assertFails(deleteDoc(doc(db, path)));
      await assertFails(setDoc(doc(db, "encounterAssessments/assessment-b"), {
        ownerId: "actor", status: "published",
      }));
    }
    expect((await reference.get()).data()?.status).toBe("pending");
  });

  it("keeps attempted information opportunities server-only for the owner and for site admins", async () => {
    const path = "encounterInformationOpportunities/private-ledger";
    const owner = testEnvironment!.authenticatedContext("actor").firestore();
    await adminServer().doc(path).set({ ownerId: "actor", ledger: { investigated: true } });
    for (const db of [owner, adminClient()]) {
      await assertFails(getDoc(doc(db, path)));
      await assertFails(updateDoc(doc(db, path), { ledger: { investigated: false } }));
      await assertFails(deleteDoc(doc(db, path)));
      await assertFails(setDoc(doc(db, "encounterInformationOpportunities/forged"), { ownerId: "actor" }));
    }
  });

  it("keeps sensory receipts server-only for both endpoints, spectators and global admins", async () => {
    const clients = ["sender", "recipient", "spectator"].map((id) => testEnvironment!.authenticatedContext(id).firestore());
    for (const collection of ["encounterSensoryReceipts", "encounterSensoryEffects", "encounterSensoryChallenges"]) {
      const path = collection + "/" + "a".repeat(64);
      await adminServer().doc(path).set({ ownerId: "sender", targetOwnerId: "recipient", outcome: { text: "private" } });
      for (const db of [...clients, adminClient()]) {
        await assertFails(getDoc(doc(db, path)));
        await assertFails(updateDoc(doc(db, path), { outcome: { text: "forged" } }));
        await assertFails(deleteDoc(doc(db, path)));
        await assertFails(setDoc(doc(db, collection + "/forged"), { ownerId: "sender" }));
      }
    }
  });

  it("keeps deferred action authority on the server even for the acting GM", async () => {
    const path = "encounters/delegated-combat/actionAuthority/interpose";
    await adminServer().doc(path).set({ windowId: "current", gmId: "GM", ownerId: "actor" });
    const player = testEnvironment!.authenticatedContext("actor").firestore();
    for (const db of [player, adminClient()]) {
      await assertFails(getDoc(doc(db, path)));
      await assertFails(updateDoc(doc(db, path), { ownerId: "other" }));
      await assertFails(deleteDoc(doc(db, path)));
    }
  });

  it("keeps inventions inaccessible directly even to the owner and site admins", async () => {
    const path = "encounterInventionProjects/project-a";
    const owner = testEnvironment!.authenticatedContext("actor").firestore();
    await adminServer().doc(path).set({ ownerId: "actor", gmId: "GM" });
    for (const db of [owner, adminClient()]) {
      await assertFails(getDoc(doc(db, path)));
      await assertFails(updateDoc(doc(db, path), { ownerId: "someone-else" }));
      await assertFails(deleteDoc(doc(db, path)));
    }
  });

  it("keeps complication proposals readable and writable only through the server", async () => {
    const path = "encounterComplicationProposals/scene/items/proposal-a";
    const player = testEnvironment!.authenticatedContext("player").firestore();
    const serverReference = adminServer().doc(path);
    await serverReference.set({ proposerId: "player", status: "pending" });
    for (const db of [player, adminClient()]) {
      await assertFails(getDoc(doc(db, path)));
      await assertFails(updateDoc(doc(db, path), { status: "confirmed" }));
      await assertFails(
        setDoc(doc(db, "encounterComplicationProposals/scene/items/proposal-b"), {
          proposerId: "player",
          status: "confirmed",
        }),
      );
    }
    expect((await serverReference.get()).data()?.status).toBe("pending");
  });

  it("keeps narrative review history accessible only to the authenticated server", async () => {
    if (!testEnvironment)
      throw new Error("Rules test environment is not ready.");
    const historyPath = "narrativeReviews/review/history/1";
    const decision = { kind: "approved", actorId: "gm" };
    await adminServer().doc(historyPath).create(decision);

    for (const db of [
      adminClient(),
      testEnvironment.authenticatedContext("player").firestore(),
    ]) {
      const record = doc(db, historyPath);
      await assertFails(getDoc(record));
      await assertFails(updateDoc(record, { kind: "revoked" }));
      await assertFails(deleteDoc(record));
      await assertFails(
        setDoc(doc(db, "narrativeReviews/review/history/2"), decision),
      );
    }
    expect((await adminServer().doc(historyPath).get()).data()).toEqual(
      decision,
    );
  });

  it("keeps standalone adventure balances and rolls private to the server", async () => {
    const player = testEnvironment!.authenticatedContext("player").firestore();
    for (const path of [
      "standaloneAdventures/story",
      "standaloneAdventures/story/standaloneAdventureChecks/check",
      "standaloneAdventureMaps/map",
      "standaloneAdventureActive/gm",
    ]) {
      await adminServer().doc(path).set({ ownerId: "player", gmId: "gm", value: 3 });
      for (const db of [player, adminClient()]) {
        const reference = doc(db, path);
        await assertFails(getDoc(reference));
        await assertFails(setDoc(reference, { value: 99 }));
      }
    }
  });

  it("keeps signed encounter history private to Admin SDK", async () => {
    const path = "encounterArchives/private-encounter";
    await adminServer().doc(path).set({ file: "signed checkpoint" });
    const reference = doc(adminClient(), path);
    await assertFails(getDoc(reference));
    await assertFails(setDoc(reference, { file: "replacement" }));
    await assertFails(deleteDoc(reference));
    expect((await adminServer().doc(path).get()).data()).toEqual({
      file: "signed checkpoint",
    });
  });

  it("blocks raw Headquarters history access and client writes, even with site-admin claims", async () => {
    if (!testEnvironment)
      throw new Error("Rules test environment is not ready.");
    const path =
      "campaignHeadquarters/c1/bases/hq/sessions/1/transmissions/receipt";
    const event = {
      type: "communications",
      senderId: "player",
      text: "Mensagem",
    };
    await adminServer().doc(path).set(event);
    const playerDb = testEnvironment.authenticatedContext("player").firestore();
    for (const db of [adminClient(), playerDb]) {
      const receipt = doc(db, path);
      await assertFails(getDoc(receipt));
      await assertFails(updateDoc(receipt, { text: "Forjada" }));
      await assertFails(deleteDoc(receipt));
      await assertFails(
        setDoc(doc(db, "campaignHeadquarters/c1/bases/hq"), { active: false }),
      );
    }
    expect((await adminServer().doc(path).get()).data()).toEqual(event);
  });

  it("admin client cannot create campaign power point grants", async () => {
    await assertFails(
      setDoc(doc(adminClient(), "campaigns/c1/powerPointGrants/new"), {
        amount: 3,
        createdBy: "gm",
      }),
    );
  });

  it("admin client cannot update campaign power point grants", async () => {
    await assertFails(
      updateDoc(doc(adminClient(), "campaigns/c1/powerPointGrants/existing"), {
        amount: 2,
      }),
    );
  });

  it("admin client cannot delete campaign power point grants", async () => {
    await assertFails(
      deleteDoc(doc(adminClient(), "campaigns/c1/powerPointGrants/existing")),
    );
  });

  it("admin client cannot create a character with awarded power points", async () => {
    await assertFails(
      setDoc(doc(adminClient(), "users/player/characters/new"), {
        userId: "player",
        awardedPowerPoints: 5,
      }),
    );
  });

  it("admin client cannot update awarded power points", async () => {
    await assertFails(
      updateDoc(doc(adminClient(), "users/player/characters/hero"), {
        awardedPowerPoints: 5,
      }),
    );
  });

  it("admin client can read grants and update ordinary character fields", async () => {
    const db = adminClient();

    await assertSucceeds(
      getDoc(doc(db, "campaigns/c1/powerPointGrants/existing")),
    );
    await assertSucceeds(
      updateDoc(doc(db, "users/player/characters/hero"), { name: "Updated" }),
    );
  });

  it("admin client retains writes to unrelated collections", async () => {
    await assertSucceeds(
      setDoc(doc(adminClient(), "system/config"), { mode: "test" }),
    );
  });

  it("admin client retains writes to the user powers library", async () => {
    await assertSucceeds(
      setDoc(doc(adminClient(), "users/gm/powers/power-1"), {
        name: "Flight",
      }),
    );
  });

  it("admin client can create its own user profile", async () => {
    await assertSucceeds(
      setDoc(doc(adminClient(), "users/gm"), {
        displayName: "GM",
        isAdmin: true,
      }),
    );
  });

  it("Admin SDK transaction can still create a grant and credit its recipient", async () => {
    const db = adminServer();
    const characterRef = db.doc("users/player/characters/hero");
    const grantRef = db.doc("campaigns/c1/powerPointGrants/server-grant");

    await db.runTransaction(async (transaction) => {
      const character = await transaction.get(characterRef);
      const previousBalance = character.get("awardedPowerPoints") as number;
      transaction.create(grantRef, { amount: 3, createdBy: "gm" });
      transaction.update(characterRef, {
        awardedPowerPoints: previousBalance + 3,
      });
    });

    const [grant, character] = await Promise.all([
      grantRef.get(),
      characterRef.get(),
    ]);
    expect(grant.exists).toBe(true);
    expect(character.get("awardedPowerPoints")).toBe(5);
  });

  it("keeps item offers, inventory and offer pointers behind the authorized table API", async () => {
    const owner = testEnvironment!.authenticatedContext("player").firestore();
    const other = testEnvironment!.authenticatedContext("other").firestore();
    const admin = adminClient();
    const paths = [
      "encounters/table/narrativeOffers/offer",
      "encounters/table/narrativeSceneItems/stock",
      "encounterArchives/narrative-inventory/owners/player/sheets/hero/stacks/stack",
      "encounterArchives/narrative-inventory/owners/player/offers/offer",
    ];
    for (const path of paths) await adminServer().doc(path).set({ quantity: 1 });
    for (const client of [owner, other, admin]) {
      for (const path of paths) {
        await assertFails(getDoc(doc(client, path)));
        await assertFails(setDoc(doc(client, path), { quantity: 2 }));
      }
    }
  });
});
