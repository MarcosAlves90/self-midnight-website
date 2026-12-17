import { deleteApp, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { expect, it, vi } from "vitest";
import { parseCanonicalPowerSelection } from "@/lib/canonical-power-selection";
import { canonicalInventoryReceiptKey } from "@/lib/canonical-inventory-intent";
import { createPrivateDevicePurchase } from "@/lib/private-device-purchase";
import { createPrivateItemEffectReader } from "@/lib/private-item-effect-reader";

const projectId = "demo-midnight-636-storage-probe";

it.skipIf(process.env.MIDNIGHT_OWNED_EFFECT_PROBE !== "1")(
  "disabled private Device first-purchase boundary commits one quote, retries and aborts atomically",
  async () => {
    if (process.env.FIRESTORE_EMULATOR_HOST !== "127.0.0.1:18557" ||
        process.env.FIREBASE_PROJECT_ID !== projectId) throw Error("This probe requires the isolated local demo emulator");
    const app = initializeApp({ projectId }, "private-purchase-636");
    try {
      const db = getFirestore(app);
      const ownerId = "fictional-purchaser";
      const sheetId = "fictional-purchase-sheet";
      const operationId = "fictional-operation";
      const owner = db.collection("probePrivatePurchases").doc(ownerId);
      const sheet = owner.collection("sheets").doc(sheetId);
      const manifest = owner.collection("manifests").doc(sheetId);
      const accountLock = owner.collection("locks").doc("fictional-erasure");
      const frozen = owner.collection("frozen").doc(sheetId);
      const items = manifest.collection("probePurchasedDefinitions");
      const paths = vi.fn(() => ({ sheet, manifest, accountLock, item: (id: string) => items.doc(id) }));
      const ownership = { ownerId, sheetId };
      const legacy = parseCanonicalPowerSelection({ id: "legacy-power", name: "Proteção anterior",
        rank: 1, effectIds: ["protecao"], modifiers: [], descriptors: [] });
      expect(legacy).toBeDefined();
      const frozenValue = { definitionIds: ["legacy-power"], text: "fictional history" };
      const legacyDevice = {
        id: "legacy-device", name: "Dispositivo anterior", kind: "device",
        pointCost: 1, linkedPowerIds: ["legacy-power"],
      };
      const mundaneGear = { id: "legacy-equipment", name: "Equipamento anterior",
        kind: "equipment", pointCost: 2 };
      const legacyAssets = [legacyDevice, mundaneGear];
      await sheet.create({ userId: ownerId, version: 7, fixtureGeneration: 0,
        assets: legacyAssets, powers: [legacy], attributes: [], skills: [], advantages: [],
        status: { powerLevel: 10, extraPoints: 0 },
        defenses: { aparar: 0, esquiva: 0, fortitude: 0, resistencia: 0, vontade: 0 },
        unrelated: "original",
      });
      await manifest.create({ ...ownership, format: 1, generation: 0, entries: [] });
      await frozen.create(frozenValue);
      const fixtureGenerationField = "fixtureGeneration";
      const storage = { db, paths, fixtureGenerationField } as const;
      const intent = {
        ...ownership, actorId: ownerId, operationId, expected: { sheetRevision: 7, itemGeneration: 0 },
        quotedPoints: 6,
        selection: { id: "editor-draft", name: "Dispositivo fictício", rank: 10, effectIds: ["imunidade"],
          modifiers: [{ id: "discount", modifierId: "removivel", options: { removableMode: "easy" } }],
          descriptors: [] },
      };
      const readState = async () => ({
        sheet: (await sheet.get()).data(),
        manifest: (await manifest.get()).data(),
        items: (await items.get()).docs.map((row) => [row.id, row.data()]),
        frozen: (await frozen.get()).data(),
      });
      const before = await readState();

      expect(await createPrivateDevicePurchase({ storage })(intent)).toEqual({ status: "disabled" });
      expect(paths).not.toHaveBeenCalled();
      const purchase = createPrivateDevicePurchase({ enabled: true, storage });
      expect(await purchase({ ...intent, actorId: "fictional-other" })).toEqual({ status: "unavailable" });
      expect(paths).not.toHaveBeenCalled();
      // The candidate's delta is insufficient if the pre-purchase Device ledger is ambiguous.
      for (const ambiguous of [
        { ...legacyDevice, linkedPowerIds: ["unknown-legacy-power"] },
        { ...legacyDevice, pointCost: 9 },
        { ...legacyDevice, deviceRemovability: "easily-removable" },
      ]) {
        await sheet.update({ assets: [ambiguous, mundaneGear] });
        const ambiguousBefore = await readState();
        expect(await purchase(intent)).toEqual({ status: "unsupported" });
        expect(await readState()).toEqual(ambiguousBefore);
      }
      await sheet.update({ assets: legacyAssets });
      expect(await readState()).toEqual(before);
      await accountLock.create({ fixture: true });
      expect(await purchase(intent)).toEqual({ status: "unavailable" });
      await accountLock.delete();
      expect(await purchase({ ...intent, expected: { ...intent.expected, itemGeneration: 1 } }))
        .toEqual({ status: "stale" });
      expect(await purchase({ ...intent, quotedPoints: 5 })).toEqual({ status: "rejected" });
      expect(await purchase({ ...intent, quotedPoints: 30, selection: {
        ...intent.selection, rank: 30, effectIds: ["protecao"], modifiers: [],
      } })).toEqual({ status: "rejected" });
      await sheet.update({ "status.extraPoints": -145 });
      const lowBalance = await readState();
      expect(await purchase(intent)).toEqual({ status: "rejected" });
      expect(await readState()).toEqual(lowBalance);
      await sheet.update({ "status.extraPoints": 0 });
      expect(await readState()).toEqual(before);

      // A conflicting persisted record causes tx.create to abort every queued write.
      const occupiedId = "device-" + canonicalInventoryReceiptKey(sheetId, canonicalInventoryReceiptKey(ownerId, operationId));
      await items.doc(occupiedId).create({ sentinel: "unfinished fixture record" });
      const occupied = await readState();
      expect(await purchase(intent)).toEqual({ status: "unavailable" });
      expect(await readState()).toEqual(occupied);
      await items.doc(occupiedId).delete();

      const results = await Promise.all([purchase(intent), purchase(intent)]);
      expect(results.map(({ status }) => status).sort()).toEqual(["committed", "replayed"]);
      const committed = { sheetRevision: 8, itemGeneration: 1 };
      for (const result of results) expect(result).toMatchObject({
        itemId: occupiedId, points: 6, remainingPpAtCommit: 143, committed, current: committed,
      });
      const purchased = await readState();
      const assets = purchased.sheet?.assets as Array<Record<string, unknown>>;
      expect(assets).toHaveLength(3);
      expect(assets.slice(0, 2)).toEqual(legacyAssets);
      expect(assets[2]).toMatchObject({ id: occupiedId, name: intent.selection.name, kind: "device", pointCost: 6 });
      expect(assets[2]).not.toHaveProperty("linkedPowerIds");
      expect(purchased.items).toHaveLength(1);
      expect(purchased.sheet?.powers).toEqual(before.sheet?.powers);
      expect(purchased.frozen).toEqual(frozenValue);

      await sheet.update({ version: 9, unrelated: "kept disjoint edit" });
      const disjoint = await readState();
      expect(await purchase(intent)).toMatchObject({ status: "replayed", remainingPpAtCommit: 143,
        points: 6, committed, current: { sheetRevision: 9, itemGeneration: 1 } });
      expect(await purchase({ ...intent, selection: { ...intent.selection, name: "changed intent" } }))
        .toEqual({ status: "replay-conflict" });
      expect(await purchase({ ...intent, operationId: "different-purchase", expected: { sheetRevision: 9, itemGeneration: 1 } }))
        .toEqual({ status: "replay-conflict" });
      expect(await readState()).toEqual(disjoint);

      const read = createPrivateItemEffectReader({
        enabled: true, storage: { db, paths, readSheetGeneration: (row) => row[fixtureGenerationField] },
      });
      expect(await read({ ...ownership, actorId: ownerId })).toEqual({
        status: "ready", coordinates: { sheetRevision: 9, itemGeneration: 1 },
        items: [{ itemId: occupiedId, effect: expect.objectContaining({ name: intent.selection.name }) }],
      });
      const item = items.doc(occupiedId);
      await item.update({ "selection.name": "coherence mismatch at same revision" });
      const corrupted = await readState();
      expect(await purchase(intent)).toEqual({ status: "replay-conflict" });
      expect(await readState()).toEqual(corrupted);
    } finally {
      await deleteApp(app);
    }
  }, 30_000,
);
