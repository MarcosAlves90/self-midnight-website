import { GET as readEncounterEvent, POST as issueEncounterEvent } from "../encounters/[encounterId]/events/route";
import { GET as readInvention, POST as issueInvention } from "../encounters/[encounterId]/inventions/route";
import { applyEncounterEvent, createEncounterState } from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import { INITIAL_SKILLS } from "@/lib/character/skills";
import { PATCH as changeCampaignMembership } from "../campaigns/[campaignId]/route";
import { GET as readHeadquarters, POST as issueHeadquarters } from "../campaigns/[campaignId]/headquarters/route";
import type { EquipmentHeadquartersProfile } from "@/modules/character-assets";
import { projectCampaignVehicleFunding } from "@/services/repository/campaign-repo";
import { POST as campaignVehicle } from "../campaigns/[campaignId]/vehicles/route";
import { calculateEquipmentPointBreakdown, type CharacterAsset } from "@/modules/character-assets";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import { createAssetFromCatalog, findEquipmentCatalogEntries, readEquipmentCatalogEntry } from "@/modules/character-assets/domain/equipment-catalog";
import { randomUUID } from "node:crypto";
import admin from "firebase-admin";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getAdminAuth, getAdminDb } from "@/lib/firebaseAdmin";
import {
  getAccountMediaKey,
  OWNED_MEDIA_COLLECTION,
} from "@/lib/account-erasure-media";
import { GET, POST } from "./[characterId]/route";
import { DELETE as discard, POST as upload } from "../upload/route";

const provider = vi.hoisted(() => ({
  upload: vi.fn(
    async (_image: string, { public_id }: { public_id: string }) => ({
      public_id,
      secure_url:
        "https://assets.example.invalid/image/upload/" + public_id + ".jpg",
      width: 8,
      height: 8,
      format: "jpg",
      resource_type: "image",
    }),
  ),
  remove: vi.fn(async () => ({ result: "ok" })),
}));
vi.mock("@/lib/cloudinary.server", () => ({
  uploadImage: provider.upload,
  deleteImage: provider.remove,
}));

const project = "demo-midnight-inventory-555";
const authHost = "127.0.0.1:19555";
const firestoreHost = "127.0.0.1:18555";
const fixtureRun = randomUUID();
const owner = "inventory-owner-" + fixtureRun;
const editor = "inventory-administrator-" + fixtureRun;
const referee = "inventory-referee-" + fixtureRun;
const hero = "inventory-hero";
const item = {
  id: "first-aid",
  name: "First aid kit",
  kind: "equipment",
  pointCost: 1,
};
const tokens = new Map<string, string>();
const jpeg =
  "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAoHCAkIBgoJCAkMCwoMDxoRDw4ODx8WGBMaJSEnJiQhJCMpLjsyKSw4LCMkM0Y0OD0/QkNCKDFITUhATTtBQj//2wBDAQsMDA8NDx4RER4/KiQqPz8/Pz8/Pz8/Pz8/Pz8/Pz8/Pz8/Pz8/Pz8/Pz8/Pz8/Pz8/Pz8/Pz8/Pz8/Pz//wAARCAAIAAgDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAABQb/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCeAoQj/9k=";
const context = { params: Promise.resolve({ characterId: hero }) };
const path = "http://localhost/api/inventory/" + hero;
const uploadPath = "http://localhost/api/upload";

const isolated = () =>
  process.env.FIREBASE_PROJECT_ID === project &&
  process.env.FIREBASE_AUTH_EMULATOR_HOST === authHost &&
  process.env.FIRESTORE_EMULATOR_HOST === firestoreHost;
function request(url: string, uid: string, method: string, body?: unknown) {
  return new Request(url, {
    method,
    headers: {
      Authorization: "Bearer " + tokens.get(uid),
      "Content-Type": "application/json",
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}
function save(uid: string, baseVersion: number, mutation: object) {
  return POST(
    request(path, uid, "POST", { ownerId: owner, baseVersion, mutation }),
    context,
  );
}
function read() {
  return GET(request(path + "?ownerId=" + owner, owner, "GET"), context);
}
async function jpegUpload(uid: string) {
  const response = await upload(
    request(uploadPath, uid, "POST", {
      image: jpeg,
      folder: "midnight-blue/inventory",
    }),
  );
  expect(response.status, await response.clone().text()).toBe(200);
  const data = await response.json();
  expect(data).toMatchObject({ ok: true, result: { format: "jpg" } });
  expect(typeof data.result.public_id).toBe("string");
  const mediaId: string = data.result.public_id;
  const key = getAccountMediaKey(mediaId);
  if (!key) throw new Error("Upload did not return managed media");
  const ref = getAdminDb().collection(OWNED_MEDIA_COLLECTION).doc(key);
  expect((await ref.get()).data()).toMatchObject({
    uid,
    state: "ready",
    scope: "inventory-item",
    inventoryProtocol: 1,
    inventoryUrl: data.result.secure_url,
  });
  return { mediaId, ref, url: data.result.secure_url as string };
}

describe.skipIf(process.env.MIDNIGHT_INVENTORY_EMULATOR !== "1")(
  "inventory cover from authorized JPEG upload to reload",
  () => {
    beforeAll(async () => {
      if (!isolated())
        throw new Error(
          "Refusing to run outside the dedicated loopback Auth and Firestore emulators",
        );
      admin.initializeApp({ projectId: project });
      for (const uid of [owner, editor, referee]) {
        const email = uid + "@inventory-fixture.invalid";
        const password = "synthetic-inventory-only";
        await getAdminAuth().createUser({ uid, email, password });
        if (uid === editor || uid === referee)
          await getAdminAuth().setCustomUserClaims(uid, { admin: true });
        const result = await fetch(
          "http://" +
            authHost +
            "/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fixture",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, password, returnSecureToken: true }),
          },
        );
        const { idToken } = await result.json();
        if (!result.ok || typeof idToken !== "string")
          throw new Error("Isolated emulator sign-in failed");
        tokens.set(uid, idToken);
      }
    }, 45_000);
    afterAll(async () => {
      if (isolated()) await Promise.all(admin.apps.map((app) => app?.delete()));
    });

    it("keeps the current owner-only policy and persists valid owner covers", async () => {
      const sheet = getAdminDb().doc("users/" + owner + "/characters/" + hero);
      await sheet.set({ userId: owner, version: 1, assets: [] });
      const created = await jpegUpload(owner);
      const first = await save(owner, 1, {
        itemId: item.id,
        item,
        managedUploadId: created.mediaId,
      });
      expect(first.status, await first.clone().text()).toBe(200);
      expect(await (await read()).json()).toEqual({
        newVersion: 2,
        inventoryItemMedia: {
          [item.id]: { imageUrl: created.url, publicId: created.mediaId },
        },
      });

      const adminDraft = await jpegUpload(editor);
      const denied = await save(editor, 2, {
        itemId: item.id,
        item,
        managedUploadId: adminDraft.mediaId,
      });
      expect(denied.status).toBe(409);
      expect((await denied.json()).error).toMatch(/somente o dono da ficha/i);
      expect(await (await read()).json()).toMatchObject({
        newVersion: 2,
        inventoryItemMedia: {
          [item.id]: { publicId: created.mediaId },
        },
      });
      expect(
        (await adminDraft.ref.get()).data()?.inventoryBinding,
      ).toBeUndefined();
      expect(
        (
          await discard(
            request(uploadPath, editor, "DELETE", {
              public_id: adminDraft.mediaId,
              inventoryOnly: true,
            }),
          )
        ).status,
      ).toBe(200);
      expect(provider.remove).toHaveBeenCalledWith(adminDraft.mediaId);

      const replacement = await jpegUpload(owner);
      expect(
        (
          await save(owner, 1, {
            itemId: item.id,
            item,
            managedUploadId: replacement.mediaId,
          })
        ).status,
      ).toBe(409);
      expect(
        (await replacement.ref.get()).data()?.inventoryBinding,
      ).toBeUndefined();
      expect(
        (
          await save(owner, 2, {
            itemId: item.id,
            item,
            managedUploadId: replacement.mediaId,
          })
        ).status,
      ).toBe(200);
      expect(await (await read()).json()).toEqual({
        newVersion: 3,
        inventoryItemMedia: {
          [item.id]: {
            imageUrl: replacement.url,
            publicId: replacement.mediaId,
          },
        },
      });
      expect((await created.ref.get()).data()?.inventoryDetached).toBe(true);

      const edited = { ...item, notes: "Preserve the current cover" };
      expect(
        (
          await save(editor, 3, {
            itemId: item.id,
            item: edited,
            keepManaged: true,
          })
        ).status,
      ).toBe(200);
      expect(await (await read()).json()).toMatchObject({
        newVersion: 4,
        inventoryItemMedia: {
          [item.id]: { publicId: replacement.mediaId },
        },
      });
      expect(
        (
          await discard(
            request(uploadPath, owner, "DELETE", {
              public_id: replacement.mediaId,
              inventoryOnly: true,
            }),
          )
        ).status,
      ).toBe(404);
      expect(provider.remove).not.toHaveBeenCalledWith(replacement.mediaId);

      const link = "https://example.invalid/fixture-cover.jpg";
      expect(
        (
          await save(owner, 4, {
            itemId: item.id,
            item: { ...item, imageUrl: link },
          })
        ).status,
      ).toBe(200);
      expect((await sheet.get()).data()?.assets).toEqual([
        { ...item, imageUrl: link },
      ]);
      expect(await (await read()).json()).toEqual({
        newVersion: 5,
        inventoryItemMedia: {},
      });
      expect((await save(owner, 5, { itemId: item.id, item })).status).toBe(
        200,
      );
      expect((await sheet.get()).data()?.assets).toEqual([item]);
    }, 35_000);

    it("admits all ten matched catalog models with canonical quotes and owner funding", async () => {
      const entries = findEquipmentCatalogEntries().filter(({ costDecision }) => costDecision === "matched");
      expect(entries).toHaveLength(10);
      for (const entry of entries) {
        const id = "inventory-match-" + entry.id;
        const sheet = getAdminDb().doc(`users/${owner}/characters/${id}`);
        await sheet.set({ userId: owner, version: 1, assets: [],
          status: { powerLevel: 10, extraPoints: 50 },
          advantages: [{ id: "catalog-funding", advantageId: "equipamento", ranks: 5 }],
        });
        const source = createAssetFromCatalog(entry.id, "owned-catalog-item")!;
        expect(source.pointCost).toBe(entry.auditedPoints);
        const response = await POST(request("http://localhost/api/inventory/" + id, owner, "POST", {
          ownerId: owner, baseVersion: 1, mutation: { itemId: source.id, item: source,
            canonical: { operationId: "admit-catalog-model", quote: { unit: "EP", points: entry.auditedPoints } },
          },
        }), { params: Promise.resolve({ characterId: id }) });
        expect(response.status, entry.id + ": " + await response.text()).toBe(200);
        const persisted = (await sheet.get()).data()!;
        expect(persisted.version).toBe(2);
        expect(mapFirestoreToCharacter(id, persisted).assets).toEqual([source]);
      }
    }, 35_000);

    it("round-trips an owned catalog customization without repricing the source or selecting restricted references", async () => {
      const id = "inventory-catalog";
      const sheet = getAdminDb().doc(`users/${owner}/characters/${id}`);
      const context = { params: Promise.resolve({ characterId: id }) };
      const uri = `http://localhost/api/inventory/${id}`;
      const send = (uid: string, baseVersion: number, mutation: object) => POST(
        request(uri, uid, "POST", { ownerId: owner, baseVersion, mutation }), context,
      );
      await sheet.set({ userId: owner, version: 1, assets: [],
        status: { powerLevel: 10, extraPoints: 50 },
        advantages: [{ id: "catalog-funding", advantageId: "equipamento", ranks: 5 }],
      });
      const source = createAssetFromCatalog("midnight-training-shield", "catalog-shield")!;
      const origin = readEquipmentCatalogEntry(source.catalogSource!.id);
      const first = { itemId: source.id, item: source,
        canonical: { operationId: "admit-catalog-shield", quote: { unit: "EP", points: 2 } } };
      expect((await send(editor, 1, first)).status).toBe(422);
      expect((await send(owner, 1, { ...first, item: { ...source,
        catalogSource: { id: "midnight-scene-area-reference", version: 1 },
      } })).status).toBe(422);
      expect((await send(owner, 1, { itemId: source.id, item: source })).status).toBe(422);
      await sheet.update({ advantages: [] });
      expect((await send(owner, 1, first)).status).toBe(422);
      expect((await sheet.get()).data()?.version).toBe(1);
      expect((await sheet.get()).data()?.catalogAssetOrigins).toBeUndefined();
      await sheet.update({ advantages: [{ id: "catalog-funding", advantageId: "equipamento", ranks: 5 }] });
      const created = await send(owner, 1, first);
      expect(created.status, await created.clone().text()).toBe(200);
      expect((await send(owner, 1, first)).status).toBe(200);
      const mapped = async () => mapFirestoreToCharacter(id, (await sheet.get()).data()!);
      expect((await mapped()).assets).toEqual([source]);
      expect((await sheet.get()).data()?.assets[0]).not.toHaveProperty("catalogSource");
      expect((await sheet.get()).data()?.catalogAssetOrigins).toEqual([{ assetId: source.id, source: source.catalogSource }]);

      const changed = { ...source, name: "Escudo fictício ajustado", pointCost: 4, notes: "Nota do jogador",
        profile: { kind: "armor", category: "shield", activeDefenseBonus: 2 } as const,
        imageUrl: "https://assets.example.invalid/catalog-synthetic-cover.png",
      };
      const edit = { itemId: source.id, item: changed,
        canonical: { operationId: "customize-catalog-shield", quote: { unit: "EP", points: 4 } } };
      expect((await send(owner, 1, edit)).status).toBe(409);
      const revised = await send(owner, 2, edit);
      expect(revised.status, await revised.clone().text()).toBe(200);
      expect((await mapped()).assets).toEqual([changed]);
      expect(readEquipmentCatalogEntry(source.catalogSource!.id)).toEqual(origin);

      const wrong = { ...changed, catalogSource: { id: "midnight-practice-emitter", version: 1 } };
      expect((await send(owner, 3, { itemId: source.id, item: wrong })).status).toBe(422);
      const { catalogSource: _stripped, ...olderClient } = changed;
      const receipt = await send(owner, 3, { itemId: source.id, item: { ...olderClient, notes: "Preserve lineage" } });
      expect(receipt.status, await receipt.clone().text()).toBe(200);
      expect((await mapped()).assets?.[0]).toMatchObject({ catalogSource: source.catalogSource, notes: "Preserve lineage" });
    }, 35_000);

    it("atomically confirms an alternate equipment quote and keeps the retired item and legacy vehicle records", async () => {
      const id = "inventory-groups";
      const sheet = getAdminDb().doc(`users/${owner}/characters/${id}`);
      const context = { params: Promise.resolve({ characterId: id }) };
      const url = `http://localhost/api/inventory/${id}`;
      const armor = { id: "guard", name: "Escudo sintético", kind: "equipment", pointCost: 8,
        profile: { kind: "armor", category: "shield", activeDefenseBonus: 4 } };
      const action = { id: "cast", name: "Modo sintético", kind: "equipment", pointCost: 6,
        profile: { kind: "weapon", category: "ranged", effect: { effectId: "dano", rank: 3 }, criticalRange: 20 } };
      const layer = { id: "cover", name: "Proteção sintética", kind: "equipment", pointCost: 4,
        profile: { kind: "armor", category: "archaic", protectionRank: 4 } };
      const profile = { kind: "vehicle", size: "medium", strength: 0, toughness: 5, defense: 0, speed: [] };
      const legacy = [
        { id: "vehicle", name: "Base de treino", kind: "equipment", pointCost: 5, profile },
        { id: "alt-vehicle", name: "Alternativo de treino", kind: "equipment", pointCost: 1, profile,
          alternateVehicle: { baseVehicleAssetId: "vehicle", fullPointCost: 5 } },
      ];
      await sheet.set({
        userId: owner, version: 1, assets: [armor, action, layer, ...legacy],
        advantages: [{ id: "gear", advantageId: "equipamento", ranks: 5 }],
      });
      const issue = (uid: string, baseVersion: number, groupEdit: object) => POST(
        request(url, uid, "POST", { ownerId: owner, baseVersion, groupEdit }), context,
      );
      const group = { operationId: "create-gear-group", selection: {
        groupId: "group", label: "Cinto de treino", memberIds: ["guard", "cast", "cover"],
      }, expected: { previousPoints: 18, nextPoints: 10 } };
      expect((await issue(editor, 1, group)).status).toBe(404);
      expect((await issue(owner, 1, { ...group, expected: { ...group.expected, nextPoints: 11 } })).status).toBe(409);
      expect((await sheet.get()).data()?.version).toBe(1);
      const first = await issue(owner, 1, group);
      expect(first.status, await first.clone().text()).toBe(200);
      expect(await first.json()).toMatchObject({ newVersion: 2, committedVersion: 2 });
      expect(await (await issue(owner, 1, group)).json()).toMatchObject({ replayed: true, committedVersion: 2 });
      const before = (await sheet.get()).data();
      expect(before?.assets.map(({ pointCost }: { pointCost: number }) => pointCost)).toEqual([8, 6, 4, 5, 1]);
      expect(before?.assets.slice(-2)).toEqual(legacy);
      expect(before?.assets[0].alternateEquipment).toMatchObject({ groupId: "group", baseAssetId: "guard" });
      const deletion = await POST(request(url, owner, "POST", {
        ownerId: owner, baseVersion: 2, mutation: { itemId: "guard", item: null },
      }), context);
      expect(deletion.status).toBe(409);

      const reprice = { ...group, operationId: "edit-gear-group", selection: {
        ...group.selection, memberIds: ["cast", "cover"],
      }, expected: { previousPoints: 10, nextPoints: 15 } };
      const simultaneous = await Promise.all([issue(owner, 2, reprice),
        issue(owner, 2, { ...reprice, operationId: "concurrent-gear-group" })]);
      expect(simultaneous.map(({ status }) => status).sort()).toEqual([200, 409]);
      const after = (await sheet.get()).data();
      expect(after?.version).toBe(3);
      expect(after?.assets[0]).toEqual(armor);
      expect(after?.assets[1].alternateEquipment).toMatchObject({ groupId: "group", baseAssetId: "cast" });
      expect(after?.assets.slice(-2)).toEqual(legacy);
    }, 35_000);

    it("registers and funds a structured vehicle group once with real Auth and Firestore", async () => {
      const campaignId = "vehicle-fixture-" + fixtureRun;
      const ownerSheetId = "scene-vehicle-owner";
      const memberSheetId = "scene-vehicle-contributor";
      const baseId = "scene-vehicle-" + fixtureRun;
      const airId = baseId + "-air";
      const db = getAdminDb();
      const campaign = db.doc("campaigns/" + campaignId);
      const ownerSheet = db.doc("users/" + owner + "/characters/" + ownerSheetId);
      const memberSheet = db.doc("users/" + editor + "/characters/" + memberSheetId);
      const registry = db.doc("vehicleRegistry/" + baseId);
      const profile = {
        kind: "vehicle", size: "medium", strength: 0, toughness: 5, defense: 0,
        speed: [{ mode: "ground", effectId: "velocidade", rank: 5 },
          { mode: "water", effectId: "natacao", rank: 4 }],
        construction: { version: 1, movementBilling: "alternate",
          features: [{ id: "remote-control", rank: 1 }] },
      } as const;
      const base: CharacterAsset = { id: baseId, kind: "equipment", name: "Anfíbio sintético",
        pointCost: 7, profile: { ...profile, speed: [...profile.speed] } };
      const alternate: CharacterAsset = { id: airId, kind: "equipment", name: "Alternativo sintético", pointCost: 1,
        profile: { ...profile, speed: [{ mode: "air", effectId: "voo", rank: 2 }],
          construction: { version: 1, movementBilling: "alternate", features: [] } },
        alternateVehicle: { baseVehicleAssetId: baseId, fullPointCost: 4 } };
      const advantages = [{ id: "vehicle-equipment", advantageId: "equipamento", ranks: 2 }];
      const now = new Date();
      await Promise.all([
        campaign.set({
          name: "Campanha sintética", ownerUserId: owner, version: 1, createdAt: now, updatedAt: now,
          invitations: [], vehicleAssetIds: [], members: [
            { userId: owner, role: "administrator", joinedAt: now, characterIds: [ownerSheetId] },
            { userId: editor, role: "member", joinedAt: now, characterIds: [memberSheetId] },
          ],
        }),
        ownerSheet.set({ userId: owner, version: 1, assets: [base, alternate], advantages }),
        memberSheet.set({ userId: editor, version: 1, assets: [], advantages }),
      ]);
      const issue = (uid: string, body: object) => campaignVehicle(
        request("http://localhost/api/campaigns/" + campaignId + "/vehicles", uid, "POST", body),
        { params: Promise.resolve({ campaignId }) },
      );
      const register = { type: "register", characterId: ownerSheetId, assetId: baseId };
      const created = await issue(owner, register);
      expect(created.status, await created.clone().text()).toBe(200);
      expect((await registry.get()).data()).toMatchObject({
        groupAssetIds: [baseId, airId], equipmentCost: 8, constructionPricingVersion: 1, version: 1,
      });
      expect((await campaign.get()).data()?.vehicleAssetIds).toEqual([baseId]);
      expect((await issue(owner, register)).ok).toBe(false);
      const shares = [{ userId: owner, characterId: ownerSheetId, equipmentPoints: 5 },
        { userId: editor, characterId: memberSheetId, equipmentPoints: 3 }];
      const funding = { type: "cost-shares", assetId: baseId, expectedVersion: 1, shares };
      expect((await issue(editor, funding)).ok).toBe(false);
      expect((await registry.get()).data()?.version).toBe(1);
      const attempts = await Promise.all([issue(owner, funding), issue(owner, funding)]);
      const outcomes = await Promise.all(attempts.map(async (response) => ({ status: response.status, body: await response.json() })));
      expect(outcomes.filter(({ status }) => status === 200), JSON.stringify(outcomes)).toHaveLength(1);
      expect(outcomes.find(({ status }) => status !== 200)?.body.message).toMatch(/mudou/);
      expect((await registry.get()).data()).toMatchObject({ costShares: shares, version: 2 });
      expect((await campaign.get()).data()?.vehicleAssetIds).toEqual([baseId]);
      const ownerData = (await ownerSheet.get()).data()!;
      const memberData = (await memberSheet.get()).data()!;
      const storedOwner = mapFirestoreToCharacter(ownerSheetId, ownerData);
      const storedMember = mapFirestoreToCharacter(memberSheetId, memberData);
      expect(storedOwner.assets).toEqual([base, alternate]);
      expect(ownerData.campaignVehicleFunding).toMatchObject([{ role: "owner", contributionPoints: 5 }]);
      expect(memberData.campaignVehicleFunding).toMatchObject([{ role: "contributor", contributionPoints: 3 }]);
      const projectedOwner = projectCampaignVehicleFunding(storedOwner, ownerData.campaignVehicleFunding);
      const projectedMember = projectCampaignVehicleFunding(storedMember, memberData.campaignVehicleFunding);
      expect(calculateEquipmentPointBreakdown(projectedOwner.advantages, projectedOwner.assets ?? []).spent).toBe(5);
      expect(calculateEquipmentPointBreakdown(projectedMember.advantages, projectedMember.assets ?? []).spent).toBe(3);

      const inventory = (uid: string, characterId: string, version: number, item: CharacterAsset) =>
        POST(request("http://localhost/api/inventory/" + characterId, uid, "POST", {
          ownerId: uid, baseVersion: version, mutation: {
            itemId: item.id, item,
            canonical: { operationId: "edit-" + item.id, quote: { unit: "EP", points: item.pointCost } },
          },
        }), { params: Promise.resolve({ characterId }) });
      const ground = (id: string, points: number): CharacterAsset => ({
        id, kind: "equipment", name: "Veículo terrestre de cobertura", pointCost: points,
        profile: { ...profile, speed: [{ mode: "ground", effectId: "velocidade", rank: points }],
          construction: { version: 1, movementBilling: "alternate", features: [] } },
      });
      const added = await inventory(owner, ownerSheetId, ownerData.version, ground("second-ground", 3));
      expect(added.status, await added.clone().text()).toBe(200);
      expect((await ownerSheet.get()).data()?.assets).toEqual([base, alternate, ground("second-ground", 3)]);
      expect((await ownerSheet.get()).data()?.campaignVehicleFunding).toEqual(ownerData.campaignVehicleFunding);

      const over = await inventory(editor, memberSheetId, memberData.version, ground("over-budget-ground", 8));
      expect(over.status).toBe(422);
      expect((await over.json()).diagnosis).toBe("ep-overflow");
      expect((await memberSheet.get()).data()).toMatchObject({
        assets: [], version: memberData.version, campaignVehicleFunding: memberData.campaignVehicleFunding,
      });

      const extraAlternate = { ...ground("extra-alternate", 3), pointCost: 1,
        alternateVehicle: { baseVehicleAssetId: baseId, fullPointCost: 3 } };
      const currentOwner = (await ownerSheet.get()).data()!;
      const noNewAlternate = await inventory(owner, ownerSheetId, currentOwner.version, extraAlternate);
      expect(noNewAlternate.status).toBe(403);
      expect((await ownerSheet.get()).data()).toEqual(currentOwner);
      expect((await registry.get()).data()).toMatchObject({ groupAssetIds: [baseId, airId], costShares: shares, version: 2 });

      const standaloneId = "unregistered-vehicle-sheet";
      const standaloneSheet = db.doc("users/" + owner + "/characters/" + standaloneId);
      const standalone = ground("unregistered-ground", 7);
      const dependent = { ...alternate, id: "unregistered-alternate", alternateVehicle: {
        baseVehicleAssetId: standalone.id, fullPointCost: 4,
      } };
      await standaloneSheet.set({ userId: owner, version: 1, assets: [standalone, dependent], advantages });
      const reduced = await inventory(owner, standaloneId, 1, ground(standalone.id, 3));
      expect(reduced.status, await reduced.clone().text()).toBe(422);
      expect((await reduced.json()).diagnosis).toBe("bad-asset");
      expect((await standaloneSheet.get()).data()).toMatchObject({ version: 1, assets: [standalone, dependent] });
    }, 45_000);

    it("funds and rebuilds a fictional headquarters atomically while preserving access and media", async () => {
      const db = getAdminDb();
      const campaignId = "hq-fixture-" + fixtureRun;
      const otherCampaignId = campaignId + "-other";
      const ownerSheetId = "hq-owner";
      const otherSheetId = "hq-member";
      const ownerSheet = db.doc("users/" + owner + "/characters/" + ownerSheetId);
      const otherSheet = db.doc("users/" + editor + "/characters/" + otherSheetId);
      const now = new Date();
      const state = {
        name: "Campanha de teste de sede", ownerUserId: owner, version: 1, createdAt: now, updatedAt: now,
        members: [
          { userId: owner, role: "administrator", joinedAt: now, characterIds: [ownerSheetId] },
          { userId: editor, role: "member", joinedAt: now, characterIds: [otherSheetId] },
        ],
      };
      const profile: EquipmentHeadquartersProfile = { kind: "headquarters", size: "medium", toughness: 10,
        construction: { version: 1, facilities: [
          { id: "communications" }, { id: "computer" }, { id: "library" }, { id: "living-space" },
        ] } };
      const imageUrl = "https://assets.example.invalid/fictional-hq.jpg";
      const base: CharacterAsset = { id: "bound-hq", name: "Sede fictícia", kind: "equipment", pointCost: 7, profile, imageUrl };
      const advantage = (ranks: number) => [{ id: "hq-budget", advantageId: "equipamento", ranks }];
      await Promise.all([
        db.doc("campaigns/" + campaignId).set(state), db.doc("campaigns/" + otherCampaignId).set(state),
        ownerSheet.set({ userId: owner, version: 1, assets: [base], advantages: advantage(2) }),
        otherSheet.set({ userId: editor, version: 1, assets: [], advantages: advantage(1) }),
      ]);
      const url = (id: string) => "http://localhost/api/campaigns/" + id + "/headquarters";
      const issue = (uid: string, body: object, id = campaignId) =>
        issueHeadquarters(request(url(id), uid, "POST", body), { params: Promise.resolve({ campaignId: id }) });
      const list = (uid: string, baseId?: string) =>
        readHeadquarters(request(url(campaignId) + (baseId ? "?baseId=" + baseId : ""), uid, "GET"),
          { params: Promise.resolve({ campaignId }) });
      const link = { type: "link", characterId: ownerSheetId, assetId: base.id, communicationsFeature: "communications" };
      const initial = await issue(owner, link);
      expect(initial.status, await initial.clone().text()).toBe(200);
      const linked = (await initial.json()).bases[0];
      expect(linked).toMatchObject({ assetId: base.id, constructionPrice: 7, generation: 1, fundingRevision: 0 });
      expect((await ownerSheet.get()).data()).toMatchObject({ headquartersAssetWriteLocked: true });
      expect((await issue(owner, link, otherCampaignId)).status).toBe(409);
      const shares = [{ userId: owner, characterId: ownerSheetId, equipmentPoints: 4 },
        { userId: editor, characterId: otherSheetId, equipmentPoints: 3 }];
      const split = { type: "share", baseId: linked.id, expectedRevision: 0, contributions: shares };
      expect((await issue(editor, split)).status).toBe(403);
      const low = await issue(owner, { ...split, contributions: [
        { ...shares[0], equipmentPoints: 1 }, { ...shares[1], equipmentPoints: 6 },
      ] });
      expect(low.status).toBe(409);
      expect((await otherSheet.get()).data()?.version).toBe(1);

      const results = await Promise.all([issue(owner, split), issue(owner, split)]);
      expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
      const membership = (uid: string, command: object) => changeCampaignMembership(
        request("http://localhost/api/campaigns/" + campaignId, uid, "PATCH", {
          expectedVersion: 1, ...command,
        }), { params: Promise.resolve({ campaignId }) },
      );
      const leaveWhilePaying = await membership(editor, { type: "leave" });
      expect(leaveWhilePaying.status).toBe(409);
      expect((await leaveWhilePaying.json()).message).toMatch(/rateio/);
      expect((await membership(owner, { type: "remove-member", userId: editor })).status).toBe(409);
      expect((await otherSheet.get()).data()).toMatchObject({ headquartersFundingDeleteLocked: true,
        headquartersAssetWriteLocked: false });
      expect(await (await list(editor)).json()).toEqual({ bases: [] });
      expect((await issue(owner, { type: "grant", baseId: linked.id, userId: editor })).status).toBe(200);
      const channel = (await (await list(editor, linked.id)).json()).bases[0];
      expect(channel.access).toEqual([]);
      expect(channel).not.toHaveProperty("contributions");
      const send = { type: "transmit", baseId: linked.id, generation: 1, text: "Mensagem fictícia de teste", commandId: randomUUID() };
      expect((await issue(editor, send)).status).toBe(200);
      const rebuilt: EquipmentHeadquartersProfile = { ...profile, construction: { version: 1, facilities: [
        { id: "communications" }, { id: "garage" }, { id: "library" }, { id: "living-space" },
      ] } };
      const rebuild = { type: "rebuild", baseId: linked.id, expectedRevision: 1, profile: rebuilt,
        communicationsFeature: "communications" };
      expect((await issue(owner, { ...rebuild, profile: { ...rebuilt, toughness: 12 } })).status).toBe(409);
      const replaced = await issue(owner, rebuild);
      expect(replaced.status, await replaced.clone().text()).toBe(200);
      expect((await replaced.json()).bases[0]).toMatchObject({ id: linked.id, assetId: base.id,
        generation: 2, fundingRevision: 2, contributions: expect.arrayContaining(shares) });
      expect((await issue(owner, rebuild)).status).toBe(409);
      expect((await issue(editor, send)).status).toBe(409);
      expect(await (await list(editor, linked.id)).json()).toMatchObject({ transmissions: [], bases: [{ generation: 2 }] });
      const rawOwner = (await ownerSheet.get()).data()!;
      const rawOther = (await otherSheet.get()).data()!;
      expect(rawOwner.assets).toEqual([{ ...base, profile: rebuilt }]);
      expect(rawOther.assets).toEqual([]);
      const ownerModel = projectCampaignVehicleFunding(mapFirestoreToCharacter(ownerSheetId, rawOwner), rawOwner.campaignVehicleFunding);
      const memberModel = projectCampaignVehicleFunding(mapFirestoreToCharacter(otherSheetId, rawOther), rawOther.campaignVehicleFunding);
      expect(calculateEquipmentPointBreakdown(ownerModel.advantages, ownerModel.assets ?? []).spent).toBe(4);
      expect(calculateEquipmentPointBreakdown(memberModel.advantages, memberModel.assets ?? []).spent).toBe(3);
      expect((await db.doc(`campaignHeadquarters/${campaignId}/bases/${linked.id}/rebuilds/1`).get())
        .data()).toMatchObject({ priorProfile: profile });
      const ended = await issue(owner, { type: "unlink", baseId: linked.id });
      expect(ended.status, await ended.clone().text()).toBe(200);
      expect((await ownerSheet.get()).data()).toMatchObject({ campaignVehicleFunding: [], headquartersAssetWriteLocked: false });
      expect((await otherSheet.get()).data()).toMatchObject({ campaignVehicleFunding: [], headquartersFundingDeleteLocked: false });
      expect((await list(editor, linked.id)).status).toBe(404);
      const left = await membership(editor, { type: "leave" });
      expect(left.status, await left.clone().text()).toBe(200);
      const endedOwner = (await ownerSheet.get()).data()!;
      const second: CharacterAsset = { id: "private-hq", kind: "equipment", name: "Anexo fictício", pointCost: 2,
        profile: { kind: "headquarters", size: "small", toughness: 8,
          construction: { version: 1, facilities: [{ id: "library" }] } } };
      const invPath = "http://localhost/api/inventory/" + ownerSheetId;
      const ctx = { params: Promise.resolve({ characterId: ownerSheetId }) };
      const purchased = await POST(request(invPath, owner, "POST", {
        ownerId: owner, baseVersion: endedOwner.version, mutation: { itemId: second.id, item: second,
          canonical: { operationId: "buy-personal-hq", quote: { unit: "EP", points: 2 } } },
      }), ctx);
      expect(purchased.status, await purchased.clone().text()).toBe(200);
      const groups = { operationId: "group-hq", selection: { label: "Sedes", groupId: "hq-alternates",
        memberIds: [base.id, second.id], kind: "headquarters" }, expected: { previousPoints: 9, nextPoints: 8 } };
      const grouped = await POST(request(invPath, owner, "POST", {
        ownerId: owner, baseVersion: endedOwner.version + 1, groupEdit: groups,
      }), ctx);
      expect(grouped.status, await grouped.clone().text()).toBe(200);
      const archive = (await ownerSheet.get()).data()!;
      expect(archive.assets).toMatchObject([{ id: base.id, pointCost: 7, imageUrl, profile: rebuilt },
        { id: second.id, pointCost: 2 }]);
      const groupedBudget = mapFirestoreToCharacter(ownerSheetId, archive);
      expect(calculateEquipmentPointBreakdown(groupedBudget.advantages, groupedBudget.assets ?? []).spent).toBe(8);
      const personal = await issue(owner, link);
      expect(personal.status, await personal.clone().text()).toBe(200);
      const personalBase = (await personal.json()).bases[0];
      expect(personalBase).toMatchObject({ id: linked.id, contributions: [], generation: 3 });
      const cantShareGroup = await issue(owner, { ...split, expectedRevision: personalBase.fundingRevision });
      expect(cantShareGroup.status).toBe(409);
      const alongside = await issue(owner, {
        ...link, assetId: second.id, communicationsFeature: null,
      }, otherCampaignId);
      expect(alongside.status, await alongside.clone().text()).toBe(200);
      const differentBase = (await alongside.json()).bases[0];
      expect((await issue(owner, { type: "unlink", baseId: linked.id })).status).toBe(200);
      expect((await ownerSheet.get()).data()).toMatchObject({ headquartersAssetWriteLocked: true });
      expect((await issue(owner, { type: "unlink", baseId: differentBase.id }, otherCampaignId)).status).toBe(200);
      expect((await ownerSheet.get()).data()).toMatchObject({ headquartersAssetWriteLocked: false, campaignVehicleFunding: [] });
    }, 45_000);

    it("lets an owner remove an old HQ share when its former sheet is unavailable", async () => {
      const db = getAdminDb();
      const campaignId = "hq-recovery-" + fixtureRun;
      const ownerSheetId = "hq-recovery-owner";
      const formerSheetId = "hq-recovery-former";
      const ownerSheet = db.doc("users/" + owner + "/characters/" + ownerSheetId);
      const formerSheet = db.doc("users/" + editor + "/characters/" + formerSheetId);
      const now = new Date();
      await Promise.all([
        db.doc("campaigns/" + campaignId).set({ name: "Sede de recuperação fictícia", ownerUserId: owner,
          version: 1, createdAt: now, updatedAt: now, members: [
            { userId: owner, role: "administrator", joinedAt: now, characterIds: [ownerSheetId] },
            { userId: editor, role: "member", joinedAt: now, characterIds: [formerSheetId] },
          ] }),
        ownerSheet.set({ userId: owner, version: 1, advantages: [{ id: "budget", advantageId: "equipamento", ranks: 1 }],
          assets: [{ id: "hq", kind: "equipment", name: "Sede de ensaio", pointCost: 2,
            profile: { kind: "headquarters", size: "small", toughness: 10, construction: { version: 1, facilities: [] } } }] }),
        formerSheet.set({ userId: editor, version: 1, assets: [],
          advantages: [{ id: "budget", advantageId: "equipamento", ranks: 1 }] }),
      ]);
      const url = "http://localhost/api/campaigns/" + campaignId + "/headquarters";
      const issue = (body: object) => issueHeadquarters(request(url, owner, "POST", body), {
        params: Promise.resolve({ campaignId }),
      });
      const initial = await issue({ type: "link", characterId: ownerSheetId, assetId: "hq", communicationsFeature: null });
      expect(initial.status, await initial.clone().text()).toBe(200);
      const { id: baseId } = (await initial.json()).bases[0];
      const split = { type: "share", baseId, expectedRevision: 0,
        contributions: [{ userId: owner, characterId: ownerSheetId, equipmentPoints: 1 },
          { userId: editor, characterId: formerSheetId, equipmentPoints: 1 }] };
      expect((await issue(split)).status).toBe(200);
      // Model an administrative erasure outside ordinary sheet editing.
      await formerSheet.delete();
      expect((await issue({ ...split, expectedRevision: 1 })).status).toBe(404);
      const released = await issue({ ...split, expectedRevision: 1, contributions: [] });
      expect(released.status, await released.clone().text()).toBe(200);
      expect((await ownerSheet.get()).data()).toMatchObject({ headquartersFundingDeleteLocked: true,
        campaignVehicleFunding: [{ headquarters: { markerOnly: true }, contributionPoints: 2 }] });
      expect((await formerSheet.get()).exists).toBe(false);
      expect((await issue({ type: "unlink", baseId })).status).toBe(200);
      expect((await ownerSheet.get()).data()).toMatchObject({ headquartersFundingDeleteLocked: false,
        headquartersAssetWriteLocked: false, campaignVehicleFunding: [] });
    }, 35_000);

    it("converts an approved temporary invention once with real Auth and Firestore", async () => {
      const db = getAdminDb();
      const encounterId = "invention-fixture-" + fixtureRun;
      const sheetId = "project-owner";
      const sheet = db.doc("users/" + owner + "/characters/" + sheetId);
      const encounter = db.doc("encounters/" + encounterId);
      const now = new Date();
      const technology = INITIAL_SKILLS.find(({ id }) => id === "TECNOLOGIA")!;
      await sheet.set({ userId: owner, version: 1, status: { powerLevel: 10, extraPoints: 0 },
        advantages: [{ id: "creation-advantage", advantageId: "inventor", ranks: 1 }],
        skills: [{ ...technology, value: 20, others: 0 }], assets: [], powers: [] });
      let state = createEncounterState(encounterId);
      state = applyEncounterEvent(state, { type: "add-participant", participant: {
        id: "creator", userId: owner, characterId: sheetId, initiative: 10, label: "Criador fictício",
      } }).state;
      state = applyEncounterEvent(state, { type: "start-encounter" }).state;
      const session = applySessionEvent(createSessionState(), { type: "register-participant",
        participantId: "creator", kind: "character",
      }).state;
      await encounter.set({ title: "Cena de invenção fictícia", status: "active", version: 1,
        adminId: editor, participantUserIds: [owner], state, session, createdAt: now, updatedAt: now });
      const url = "http://localhost/api/encounters/" + encounterId + "/inventions";
      const context = { params: Promise.resolve({ encounterId }) };
      const issue = (uid: string, body: object) => issueInvention(
        request(url, uid, "POST", { actorId: "creator", expectedVersion: 1, ...body }), context);
      const read = (uid: string) => readInvention(request(url + "?actorId=creator", uid, "GET"), context);
      const send = async (uid: string, body: object) => {
        const result = await issue(uid, body);
        expect(result.status, await result.clone().text()).toBe(200);
        return result.json();
      };
      const opened = await send(owner, { action: "submit-recipe", method: "inventor", candidate: {
        id: "fixture-permanent-design", name: "Gerador narrativo de treino", rank: 10,
        effectIds: ["imunidade"], modifiers: [], descriptors: [],
      } });
      const projectId = opened.invention.project.id;
      expect(opened.invention).not.toHaveProperty("ruling");
      expect((await sheet.get()).data()?.assets).toEqual([]);
      await send(editor, { action: "approve-recipe", projectId, clock: 0 });
      await send(editor, { action: "complete", projectId, clock: 36_000, rollMode: "routine" });
      await send(editor, { action: "prepare-execution", projectId, clock: 36_000 });
      await send(editor, { action: "complete", projectId, clock: 180_000, rollMode: "routine" });
      await send(editor, { action: "use", projectId });
      expect((await (await read(owner)).json()).invention).toMatchObject({ thisScene: true });
      await send(editor, { action: "approve-permanent", projectId, mode: "normal" });
      const purchase = { action: "purchase-permanent", projectId, expectedSheetVersion: 1, expectedPoints: 8, expectedMode: "normal" };
      expect((await issue(editor, purchase)).status).toBe(403);
      expect((await issue(owner, { ...purchase, expectedSheetVersion: 2 })).status).toBe(409);
      const responses = await Promise.all([issue(owner, purchase), issue(owner, purchase)]);
      for (const response of responses) {
        expect(response.status, await response.clone().text()).toBe(200);
        expect((await response.json()).invention).toMatchObject({ purchased: { points: 8 }, thisScene: false,
          canAcceptRenew: false });
      }
      const persisted = (await sheet.get()).data()!;
      expect(persisted.version).toBe(2);
      expect(persisted.assets).toHaveLength(1);
      expect(persisted.powers).toHaveLength(1);
      expect(persisted.assets[0]).toMatchObject({ kind: "device", linkedPowerIds: [persisted.powers[0].id],
        pointCost: 8, deviceRemovability: "removable" });
      expect((await encounter.get()).data()?.version).toBe(2);
      expect((await issue(editor, { action: "approve-renew", expectedVersion: 2, projectId })).status).toBe(409);
    }, 45_000);

    it("preserves an authored ten-PP rush after refusal and charges a fresh consent only once", async () => {
      const db = getAdminDb();
      const encounterId = "rush-fixture-" + fixtureRun;
      const sheetId = "rush-owner";
      const encounter = db.doc("encounters/" + encounterId);
      const now = new Date();
      await db.doc("users/" + owner + "/characters/" + sheetId).set({
        userId: owner, version: 1, status: { powerLevel: 10, extraPoints: 0 },
        advantages: [{ id: "rush-advantage", advantageId: "inventor", ranks: 1 }], assets: [], powers: [],
      });
      let state = createEncounterState(encounterId);
      state = applyEncounterEvent(state, { type: "add-participant", participant: {
        id: "creator", userId: owner, characterId: sheetId, initiative: 10, label: "Criador fictício",
      } }).state;
      state = applyEncounterEvent(state, { type: "start-encounter" }).state;
      let session = applySessionEvent(createSessionState(), { type: "register-participant",
        participantId: "creator", kind: "character",
      }).state;
      session = applySessionEvent(session, { type: "grant-hero-point", participantId: "creator",
        occurrenceId: "synthetic-rush-point", reason: "Somente teste", source: "roleplaying",
      }).state;
      const openingPoints = session.participants.creator.heroPoints;
      await encounter.set({ title: "Improviso fictício", status: "active", version: 1, adminId: editor,
        participantUserIds: [owner], state, session, createdAt: now, updatedAt: now });
      const url = "http://localhost/api/encounters/" + encounterId + "/inventions";
      const context = { params: Promise.resolve({ encounterId }) };
      const issue = (uid: string, body: object) => issueInvention(
        request(url, uid, "POST", { actorId: "creator", expectedVersion: 1, ...body }), context);
      const send = async (uid: string, body: object) => {
        const result = await issue(uid, body);
        expect(result.status, await result.clone().text()).toBe(200);
        return result.json();
      };
      const proposal = await send(owner, { action: "submit-recipe", method: "inventor", candidate: {
        id: "fixture-rush-design", name: "Preparação fictícia", rank: 10, effectIds: ["imunidade"],
        modifiers: [], descriptors: [],
      } });
      const { id: projectId } = proposal.invention.project;
      const offer = { action: "approve-recipe", projectId, clock: state.round, rush: true };
      expect((await send(editor, offer)).invention).toMatchObject({ stage: "rush-offer", draftRushRevision: 1,
        project: { work: { unit: "rounds", amount: 10 } }, ruling: { difficulty: 25 } });
      const declined = await send(owner, { action: "decline-rush", projectId, expectedOfferRevision: 1 });
      expect(declined.invention).toMatchObject({ stage: "recipe-draft", project: { id: projectId } });
      expect((await encounter.get()).data()?.session.participants.creator.heroPoints).toBe(openingPoints);
      expect((await send(editor, offer)).invention).toMatchObject({ draftRushRevision: 2 });
      const accept = { action: "accept-rush", projectId, expectedOfferRevision: 2 };
      expect((await issue(owner, { ...accept, expectedOfferRevision: 1 })).status).toBe(409);
      await send(owner, accept);
      await send(owner, { ...accept, expectedVersion: 2 });
      const persisted = (await encounter.get()).data()!;
      expect(persisted.version).toBe(2);
      expect(persisted.session.participants.creator.heroPoints).toBe(openingPoints - 1);
    }, 45_000);

    it("verifies Construct authority, current Move, repair and two authorized reloads", async () => {
      const db = getAdminDb();
      const encounterId = "construct-fixture-" + fixtureRun;
      const encounter = db.doc("encounters/" + encounterId);
      const now = new Date();
      let state = createEncounterState(encounterId);
      for (const [id, initiative] of [["controller", 20], ["unit", 10]] as const) {
        state = applyEncounterEvent(state, { type: "add-participant", participant: {
          id, userId: owner, characterId: "sheet-" + id, initiative,
          label: id === "unit" ? "Constructo fictício" : "Controlador fictício",
        } }).state;
      }
      state = applyEncounterEvent(state, { type: "start-encounter" }).state;
      let session = applySessionEvent(createSessionState(), {
        type: "register-participant", participantId: "controller", kind: "character",
      }).state;
      session = applySessionEvent(session, {
        type: "register-participant", participantId: "unit", kind: "character",
        noStamina: true, absentAbilities: ["VIG", "INT", "PRE"], constructBasePair: "intellect-presence",
      }).state;
      session = applySessionEvent(session, {
        type: "apply-temporary-modifier", modifier: {
          id: "construct-damage-penalty", participantId: "unit", label: "Dano de teste", value: -1,
          source: "damage-resistance", appliesTo: ["salvamento"],
        },
      }).state;
      await encounter.set({ title: "Constructo na Mesa fictícia", status: "active", version: 1, tabletop: true,
        adminId: editor, participantUserIds: [owner, editor, referee], state, session, createdAt: now, updatedAt: now });
      const url = "http://localhost/api/encounters/" + encounterId + "/events";
      const context = { params: Promise.resolve({ encounterId }) };
      const issue = (uid: string, event: object) =>
        issueEncounterEvent(request(url, uid, "POST", { event }), context);
      const assertStatus = async (uid: string, event: object, status: number) => {
        const response = await issue(uid, event);
        expect(response.status, await response.clone().text()).toBe(status);
      };
      const assign = { type: "set-construct-authority", participantId: "unit",
        ownerParticipantId: "controller", expectedVersion: 1 };
      await assertStatus(owner, assign, 403);
      await assertStatus(referee, assign, 403);
      await assertStatus(editor, assign, 200);
      const order = { type: "issue-construct-order", participantId: "unit",
        text: "Aguarde no ponto fictício.", expectedVersion: 2 };
      await assertStatus(owner, { ...order, expectedVersion: 1 }, 409);
      await assertStatus(editor, order, 403);
      await assertStatus(owner, order, 200);
      await assertStatus(owner, order, 409);
      const repair = { type: "repair-construct", participantId: "unit", expectedVersion: 3,
        source: "technology-check", check: { skillId: "TECNOLOGIA", outcome: "success" } };
      await assertStatus(owner, repair, 403);
      await assertStatus(editor, { ...repair, expectedVersion: 2 }, 409);
      await assertStatus(referee, repair, 200);
      await assertStatus(referee, repair, 409);
      const persisted = (await encounter.get()).data()!;
      expect(persisted).toMatchObject({ version: 4, state: {
        actionsByParticipant: { controller: { move: 0 } },
        constructAuthorityById: { unit: { lastOrder: { text: order.text, issuedBy: "controller" } } },
      }, session: { participants: { unit: { noStamina: true, temporaryModifiers: [] } },
        constructDamageHistory: expect.arrayContaining([expect.objectContaining({ kind: "repair", participantId: "unit" })]) } });
      for (const uid of [editor, owner]) {
        const res = await readEncounterEvent(request(url, uid, "GET"), context);
        expect(res.status, await res.clone().text()).toBe(200);
        const body = await res.json();
        const snapshot = body.encounter ?? body;
        expect(snapshot.version).toBe(4);
        expect(snapshot.state.constructAuthorityById.unit.lastOrder.text).toBe(order.text);
        expect(snapshot.session.participants.unit.temporaryModifiers).toEqual([]);
      }
    }, 45_000);
  },
);
