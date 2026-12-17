import { deleteApp, initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { expect, it, vi } from "vitest";
import { createPrivateItemEffectReader } from "@/lib/private-item-effect-reader";

const projectId = "demo-midnight-636-storage-probe";

it.skipIf(process.env.MIDNIGHT_OWNED_EFFECT_PROBE !== "1")(
  "reads only a coherent owner inventory view through the disabled-by-default application adapter",
  async () => {
    if (process.env.FIRESTORE_EMULATOR_HOST !== "127.0.0.1:18557" ||
        process.env.FIREBASE_PROJECT_ID !== projectId) throw Error("This probe requires the isolated local demo emulator");
    const app = initializeApp({ projectId }, "private-reader-636");
    try {
      const db = getFirestore(app);
      const ownerId = "fictional-reader-owner";
      const sheetId = "fictional-reader-sheet";
      const itemId = "fictional-reader-item";
      const owner = db.collection("probePrivateEffectReaders").doc(ownerId);
      const sheet = owner.collection("sheets").doc(sheetId);
      const manifest = owner.collection("manifests").doc(sheetId);
      const item = (id: string) => manifest.collection("probeReaderItems").doc(id);
      const ownership = { ownerId, sheetId };
      await sheet.create({
        userId: ownerId, version: 3, fixtureGeneration: 1,
        assets: [{ id: itemId, kind: "device" }], powers: [{ id: "legacy-personal-power" }],
      });
      await manifest.create({
        ...ownership, format: 1, generation: 1, entries: [{ itemId, recordRevision: 2 }],
        privateReceipt: "fictional only",
      });
      const selection = { id: "private-device-effect", name: "Proteção fictícia", rank: 1,
        effectIds: ["protecao"], modifiers: [], descriptors: [] };
      await item(itemId).create({ ...ownership, itemId, recordRevision: 2, selection });
      const runTransaction = vi.spyOn(db, "runTransaction");
      const itemReference = vi.fn(item);
      const resolve = vi.fn(() => ({ sheet, manifest, item: itemReference }));
      const storage = { db, paths: resolve, readSheetGeneration: (data: { fixtureGeneration?: unknown }) =>
        data.fixtureGeneration };
      const request = { ...ownership, actorId: ownerId, expected: { sheetRevision: 3, itemGeneration: 1 } };
      expect(await createPrivateItemEffectReader({ storage })(request)).toEqual({ status: "disabled" });
      expect(runTransaction).not.toHaveBeenCalled();
      expect(resolve).not.toHaveBeenCalled();
      const read = createPrivateItemEffectReader({ enabled: true, storage });

      expect(await read({ ...request, actorId: "fictional-other-viewer" })).toEqual({ status: "unavailable" });
      expect(runTransaction).not.toHaveBeenCalled();
      const accepted = await read(request);
      expect(accepted).toEqual({ status: "ready", coordinates: request.expected, items: [{
        itemId, effect: expect.objectContaining({ id: "private-device-effect", name: selection.name,
          effects: [expect.objectContaining({ id: "protecao" })] }),
      }] });
      expect(runTransaction.mock.calls).toHaveLength(1);
      expect(runTransaction).toHaveBeenLastCalledWith(expect.any(Function), { readOnly: true });
      expect(JSON.stringify(accepted)).not.toContain("privateReceipt");
      expect(JSON.stringify(accepted)).not.toContain("legacy-personal-power");

      await sheet.update({ version: 4 });
      expect(await read(request)).toEqual({ status: "stale" });
      expect(await read({ ...request, expected: { sheetRevision: 4, itemGeneration: 1 } }))
        .toMatchObject({ status: "ready", coordinates: { sheetRevision: 4, itemGeneration: 1 } });
      await manifest.update({ generation: 2 });
      const latest = { ...request, expected: { sheetRevision: 4, itemGeneration: 1 } };
      expect(await read(latest)).toEqual({ status: "incoherent" });

      await manifest.update({ generation: 1, format: 2 });
      expect(await read(latest)).toEqual({ status: "incoherent" });
      const itemReads = itemReference.mock.calls.length;
      await manifest.update({ format: 1, entries: Array.from({ length: 33 }, (_, i) =>
        ({ itemId: "too-many-" + i, recordRevision: 1 })) });
      expect(await read(latest)).toEqual({ status: "incoherent" });
      expect(itemReference.mock.calls).toHaveLength(itemReads);
      await manifest.update({ entries: [{ itemId, recordRevision: 2 }], ownerId: "fictional-other-viewer" });
      expect(await read(latest)).toEqual({ status: "incoherent" });
      await manifest.update({ ownerId });
      await item(itemId).update({ recordRevision: 1 });
      expect(await read(latest)).toEqual({ status: "incoherent" });
      await item(itemId).update({ recordRevision: 2, selection: { ...selection, rank: -1 } });
      expect(await read(latest)).toEqual({ status: "incoherent" });
      await item(itemId).update({ selection: { ...selection, id: "legacy-personal-power" } });
      expect(await read(latest)).toEqual({ status: "incoherent" });
      await item(itemId).delete();
      expect(await read(latest)).toEqual({ status: "incoherent" });
      await sheet.update({ userId: "fictional-other-viewer" });
      expect(await read(latest)).toEqual({ status: "unavailable" });
      await sheet.update({ userId: ownerId, fixtureGeneration: FieldValue.delete() });
      expect(await read({ ...request, expected: undefined })).toEqual({ status: "legacy-only" });
      expect(await read(latest)).toEqual({ status: "stale" });
    } finally {
      await deleteApp(app);
    }
  }, 30_000,
);
