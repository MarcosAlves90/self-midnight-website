import type { Firestore } from "firebase-admin/firestore";
import { describe, expect, it, vi } from "vitest";
import { parseInventoryMutation, readInventoryMedia, writeInventoryItem } from "./inventory-item-write";
import {
  ACCOUNT_ERASURE_LOCKS_COLLECTION,
  OWNED_MEDIA_COLLECTION,
} from "./account-erasure-media";
import {
  ABANDONED_UPLOAD_QUARANTINE_MS,
  AccountMediaLockedError,
  quarantineMediaUploadIdentity,
  reconcileAbandonedMediaUpload,
  reconcileInventoryMedia,
  claimMediaDeletion,
  finalizeMediaUpload,
  reserveMediaUpload,
} from "./account-erasure-media-store";

function fixture() {
  type Row = Record<string, unknown>;
  type Ref = { toString: () => string; get: () => Promise<unknown>; delete: () => Promise<void>; collection: (name: string) => { doc: (id: string) => Ref } };
  const records = new Map<string, Row>();
  const lookups: string[] = [];
  const refs = new Map<string, Ref>();
  let tail: Promise<unknown> = Promise.resolve();
  let rejectNextCommit = false;
  const collection = (name: string) => ({
    doc: (id: string): Ref => {
      const key = name + "/" + id;
      let ref = refs.get(key);
      if (!ref) {
        ref = {
          toString: () => key,
          get: async () => ({ data: () => records.get(key) }),
          delete: async () => { records.delete(key); },
          collection: (child: string) => collection(key + "/" + child),
        };
        refs.set(key, ref);
      }
      return ref;
    },
  });
  const firestore = {
    collection,
    runTransaction: <T>(run: (tx: unknown) => Promise<T>) => {
      const result = tail.then(async () => {
        const pending = new Map<string, Row | null>();
        const read = (path: string) => pending.has(path) ? pending.get(path) : records.get(path);
        const result = await run({
          get(ref: Ref) {
            const path = String(ref); lookups.push(path);
            return { exists: !!read(path), data: () => structuredClone(read(path)) };
          },
          create(ref: Ref, row: Row) {
            if (read(String(ref))) throw new Error("Document exists");
            pending.set(String(ref), row);
          },
          update(ref: Ref, row: Row) { pending.set(String(ref), { ...read(String(ref)), ...row }); },
          set(ref: Ref, row: Row) { pending.set(String(ref), row); },
          delete(ref: Ref) { pending.set(String(ref), null); },
        });
        if (rejectNextCommit) {
          rejectNextCommit = false;
          throw new Error("Synthetic transaction interruption");
        }
        for (const [path, row] of pending) {
          if (row) records.set(path, structuredClone(row));
          else records.delete(path);
        }
        return result;
      });
      tail = result.catch(() => undefined);
      return result;
    },
  } as unknown as Firestore;
  return { firestore, records, lookups, failNextCommit: () => { rejectNextCommit = true; } };
}

describe("account media ownership transactions", () => {
  it("does not expose a pending upload as deletable, preserves owner, and retries deletion", async () => {
    const { firestore, records } = fixture();
    const avatar = await reserveMediaUpload(firestore, "fixture-a", "avatar");
    const path = OWNED_MEDIA_COLLECTION + "/" + avatar.assetKey;
    expect(records.get(String(path))).toMatchObject({ uid: "fixture-a", state: "uploading", scope: "avatar" });
    expect(await claimMediaDeletion(firestore, "fixture-a", avatar.publicId)).toBeUndefined();
    await expect(finalizeMediaUpload(firestore, "fixture-b", avatar)).rejects.toThrow();
    await finalizeMediaUpload(firestore, "fixture-a", avatar);
    expect(await claimMediaDeletion(firestore, "fixture-b", avatar.publicId)).toBeUndefined();
    expect(records.get(String(path))?.state).toBe("ready");
    const claimed = await claimMediaDeletion(firestore, "fixture-a", avatar.publicId);
    expect(claimed?.scope).toBe("avatar");
    expect(records.get(String(path))?.state).toBe("deleting");
    expect(await claimMediaDeletion(firestore, "fixture-a", avatar.publicId)).toEqual(claimed);
  });

  it("bypasses external ownership changes when an erasure lock already exists", async () => {
    const { firestore, records } = fixture();
    const avatar = await reserveMediaUpload(firestore, "fixture", "avatar");
    await finalizeMediaUpload(firestore, "fixture", avatar);
    records.set(ACCOUNT_ERASURE_LOCKS_COLLECTION + "/fixture", { marker: true });
    await expect(reserveMediaUpload(firestore, "fixture", "avatar")).rejects.toBeInstanceOf(AccountMediaLockedError);
    await expect(claimMediaDeletion(firestore, "fixture", avatar.publicId)).rejects.toBeInstanceOf(AccountMediaLockedError);
    expect(records.get(OWNED_MEDIA_COLLECTION + "/" + avatar.assetKey)?.state).toBe("ready");
  });
});


describe("trusted abandoned-upload reconciliation", () => {
  it.each([false, true])("does not retain a stale ownership record after provider verifies exact reserved ID (%s asset exists)", async (present) => {
    const { firestore, records } = fixture();
    const pending = await reserveMediaUpload(firestore, "synthetic", "avatar");
    const retried = await reserveMediaUpload(firestore, "synthetic", "avatar");
    await finalizeMediaUpload(firestore, "synthetic", retried);
    const path = OWNED_MEDIA_COLLECTION + "/" + pending.assetKey;
    const recorded = Number(records.get(String(path))?.updatedAt);
    const provider = new Set(present ? [pending.publicId, retried.publicId] : [retried.publicId]);
    const destroy = vi.fn(async (id: string) => { provider.delete(id); }); // success or verified not-found
    expect(await reconcileAbandonedMediaUpload(firestore, pending.assetKey, destroy, recorded + 100)).toBe(false);
    expect(destroy).not.toHaveBeenCalled();
    expect(await reconcileAbandonedMediaUpload(firestore, pending.assetKey, destroy, recorded + ABANDONED_UPLOAD_QUARANTINE_MS + 1)).toBe(true);
    expect(destroy).toHaveBeenCalledTimes(1);
    expect(destroy).toHaveBeenCalledWith(pending.publicId);
    expect(records.has(String(path))).toBe(false);
    expect(provider.has(pending.publicId)).toBe(false);
    expect(provider.has(retried.publicId)).toBe(true);
    await expect(finalizeMediaUpload(firestore, "synthetic", pending)).rejects.toThrow();
  });

  it("fences finalization in flight and keeps a provider failure for a later worker retry", async () => {
    const { firestore, records } = fixture();
    const pending = await reserveMediaUpload(firestore, "synthetic", "character");
    const path = OWNED_MEDIA_COLLECTION + "/" + pending.assetKey;
    const now = Number(records.get(String(path))?.updatedAt) + ABANDONED_UPLOAD_QUARANTINE_MS + 1;
    let flush: () => void = () => undefined;
    let began: () => void = () => undefined;
    let fail: (error: Error) => void = () => undefined;
    const started = new Promise<void>((resolve) => { began = resolve; });
    const destroy = vi.fn(() => new Promise<void>((resolve, reject) => { flush = resolve; fail = reject; began(); }));
    const processing = reconcileAbandonedMediaUpload(firestore, pending.assetKey, destroy, now);
    await started;
    await expect(finalizeMediaUpload(firestore, "synthetic", pending)).rejects.toThrow();
    expect(await reconcileAbandonedMediaUpload(firestore, pending.assetKey, destroy, now)).toBe(false);
    fail(new Error("fixture unavailable"));
    await expect(processing).rejects.toThrow("fixture unavailable");
    expect(records.get(String(path))).toMatchObject({ state: "uploading" });
    const retryStarted = now + ABANDONED_UPLOAD_QUARANTINE_MS + 1;
    const retry = reconcileAbandonedMediaUpload(firestore, pending.assetKey, destroy, retryStarted);
    await vi.waitFor(() => expect(destroy).toHaveBeenCalledTimes(2));
    flush();
    expect(await retry).toBe(true);
    expect(records.has(String(path))).toBe(false);
  });

  it("never reconciles untrusted IDs, ready records or an explicitly quarantined mismatch", async () => {
    const { firestore, records } = fixture();
    const pending = await reserveMediaUpload(firestore, "synthetic", "avatar");
    await quarantineMediaUploadIdentity(firestore, "synthetic", pending);
    const stable = await reserveMediaUpload(firestore, "synthetic", "avatar");
    await finalizeMediaUpload(firestore, "synthetic", stable);
    const bad = await reserveMediaUpload(firestore, "synthetic", "avatar");
    const badRow = records.get(OWNED_MEDIA_COLLECTION + "/" + bad.assetKey)!;
    badRow.publicId = stable.publicId;
    const destroy = vi.fn();
    const later = Date.now() + 10 * ABANDONED_UPLOAD_QUARANTINE_MS;
    for (const key of [pending.assetKey, stable.assetKey, bad.assetKey, "foreign-id"]) {
      expect(await reconcileAbandonedMediaUpload(firestore, key, destroy, later)).toBe(false);
    }
    expect(destroy).not.toHaveBeenCalled();
    expect(records.get(OWNED_MEDIA_COLLECTION + "/" + pending.assetKey)?.state).toBe("upload-identity-unverified");
  });
});

const actor = { uid: "owner", admin: false };
const redBag = { id: "item", name: "First aid kit", kind: "equipment" as const, pointCost: 1 };
const sheetPath = "users/owner/characters/sheet";
const bindingPath = "users/owner/inventoryItemMedia/sheet";
const imageLink = (id: string) => "https://res.cloudinary.com/fixture/image/upload/c_fill,w_64/v2/" + id + ".png";
async function upload(db: Firestore, uid = "owner") {
  const reservation = await reserveMediaUpload(db, uid, "inventory-item");
  await finalizeMediaUpload(db, uid, reservation, imageLink(reservation.publicId));
  return reservation;
}
const pathFor = (key: string) => OWNED_MEDIA_COLLECTION + "/" + key;

describe("exact inventory ownership and cleanup", () => {
  it("uses the exact attachment even with more than 500 unrelated sheets; rejects copying or passing its URL as external", async () => {
    const { firestore, records, lookups } = fixture();
    const image = await upload(firestore);
    const linked = { itemId: "item", item: redBag, managedUploadId: image.publicId };
    records.set(sheetPath, { userId: "owner", version: 1 });
    records.set("users/owner/characters/clone", { userId: "owner", version: 1, assets: [redBag] });
    for (let i = 0; i < 520; i++) records.set("users/copy-" + i + "/characters/elsewhere", {
      userId: "copy-" + i, version: 1, assets: [{ ...redBag, imageUrl: imageLink(image.publicId) }],
    });
    const saved = await writeInventoryItem(firestore, actor, "owner", "sheet", 1, linked);
    expect(saved.inventoryItemMedia.item.publicId).toBe(image.publicId);
    expect((await readInventoryMedia(firestore, actor, "owner", "clone")).inventoryItemMedia).toEqual({});
    await expect(writeInventoryItem(firestore, actor, "owner", "clone", 1, linked)).rejects.toThrow("imagem");
    expect(() => parseInventoryMutation({ itemId: "item", item: { ...redBag, imageUrl: imageLink(image.publicId).replaceAll("/", "%2F").replace("https:%2F%2F", "https://") } })).toThrow();
    expect(() => parseInventoryMutation({ itemId: "item", item: { ...redBag, imageUrl: imageLink(image.publicId) } })).toThrow("externo");
    expect(await claimMediaDeletion(firestore, "owner", image.publicId)).toBeUndefined();
    expect(await claimMediaDeletion(firestore, "not-owner", image.publicId)).toBeUndefined();
    const foreign = await upload(firestore, "not-owner");
    await expect(writeInventoryItem(firestore, actor, "owner", "clone", 1,
      { ...linked, managedUploadId: foreign.publicId })).rejects.toThrow("imagem");
    expect(lookups.some((path) => path.includes("copy-"))).toBe(false);
  });

  it("records displacement with the item change and reconciles after a lost browser response and provider failure", async () => {
    const { firestore, records } = fixture();
    const old = await upload(firestore);
    const next = await upload(firestore);
    records.set(sheetPath, { userId: "owner", version: 1 });
    const now = Date.now();
    await writeInventoryItem(firestore, actor, "owner", "sheet", 1,
      { itemId: "item", item: redBag, managedUploadId: old.publicId }, now);
    await expect(writeInventoryItem(firestore, actor, "owner", "sheet", 1,
      { itemId: "item", item: null }, now + 1)).rejects.toMatchObject({ status: 409 });
    expect(records.get(pathFor(old.assetKey))?.inventoryDetached).toBeUndefined();
    const persisted = await writeInventoryItem(firestore, actor, "owner", "sheet", 2,
      { itemId: "item", item: redBag, managedUploadId: next.publicId }, now + 2);
    expect(persisted.newVersion).toBe(3);
    expect(records.get(pathFor(old.assetKey))).toMatchObject({ inventoryDetached: true, inventoryCleanupAfter: new Date(now + 2) });
    // No DELETE from the browser was sent.
    const destroy = vi.fn().mockRejectedValueOnce(new Error("fixture Cloudinary outage")).mockResolvedValue(undefined);
    await expect(reconcileInventoryMedia(firestore, old.assetKey, destroy, now + 2)).rejects.toThrow("outage");
    expect(await reconcileInventoryMedia(firestore, old.assetKey, destroy, now + 3)).toBe(false);
    expect(await reconcileInventoryMedia(firestore, old.assetKey, destroy, now + 2 + ABANDONED_UPLOAD_QUARANTINE_MS)).toBe(true);
    expect(destroy.mock.calls).toEqual([[old.publicId], [old.publicId]]);
    expect(await claimMediaDeletion(firestore, "owner", next.publicId, "inventory-item")).toBeUndefined();
    const kept = await writeInventoryItem(firestore, actor, "owner", "sheet", 3,
      { itemId: "item", item: { ...redBag, notes: "unrelated edit" }, keepManaged: true }, now + 9);
    expect(kept.inventoryItemMedia.item.publicId).toBe(next.publicId);
    await writeInventoryItem(firestore, actor, "owner", "sheet", 4,
      parseInventoryMutation({ itemId: "item", item: { ...redBag, imageUrl: "https://example.com/item.svg" } }), now + 10);
    expect(records.get(pathFor(next.assetKey))).toMatchObject({ inventoryDetached: true, inventoryCleanupAfter: new Date(now + 10) });
    expect(records.has(bindingPath)).toBe(false);
  });

  it.each([true, false])("serializes a bind versus a deletion claim (bind started first: %s)", async (bindFirst) => {
    const { firestore, records } = fixture();
    const media = await upload(firestore);
    records.set(sheetPath, { userId: "owner", version: 1 });
    const save = () => writeInventoryItem(firestore, actor, "owner", "sheet", 1,
      { itemId: "item", item: redBag, managedUploadId: media.publicId });
    const remove = () => claimMediaDeletion(firestore, "owner", media.publicId, "inventory-item");
    const write = bindFirst ? save() : undefined;
    const deletion = remove();
    const [saved, claimed] = await Promise.allSettled([write ?? save(), deletion]);
    if (bindFirst) {
      expect(saved.status).toBe("fulfilled");
      expect(claimed).toEqual({ status: "fulfilled", value: undefined });
    } else {
      expect(saved).toMatchObject({ status: "rejected", reason: { status: 409 } });
      expect(claimed).toMatchObject({ status: "fulfilled", value: { scope: "inventory-item" } });
      expect(records.has(bindingPath)).toBe(false);
    }
  });

  it("handles abandoned uploads and clears a dangling protected binding after out-of-band character deletion", async () => {
    const { firestore, records } = fixture();
    const abandoned = await upload(firestore);
    const pending = await upload(firestore);
    const destroy = vi.fn().mockResolvedValue(undefined);
    const due = Number(records.get(pathFor(abandoned.assetKey))?.inventoryCleanupAfter);
    expect(await reconcileInventoryMedia(firestore, abandoned.assetKey, destroy, due - 1)).toBe(false);
    expect(await reconcileInventoryMedia(firestore, abandoned.assetKey, destroy, due)).toBe(true);
    records.set(sheetPath, { userId: "owner", version: 1 });
    await writeInventoryItem(firestore, actor, "owner", "sheet", 1,
      { itemId: "item", item: redBag, managedUploadId: pending.publicId }, due);
    const nextDue = Number(records.get(pathFor(pending.assetKey))?.inventoryCleanupAfter);
    expect(await reconcileInventoryMedia(firestore, pending.assetKey, destroy, nextDue)).toBe(false);
    records.delete(sheetPath);
    expect(await reconcileInventoryMedia(firestore, pending.assetKey, destroy,
      Number(records.get(pathFor(pending.assetKey))?.inventoryCleanupAfter))).toBe(true);
    expect(records.has(bindingPath)).toBe(false);
  });
});


describe("canonical asset and power transaction", () => {
  const asset = { id: "device", name: "Synthetic Protection Device", kind: "device" as const, pointCost: 5,
    linkedPowerIds: ["shield"] };
  const operation = {
    operationId: "synthetic-checkout",
    quote: { unit: "PP", points: 5 },
    powerChange: { type: "add", power: {
      id: "shield", name: "Synthetic Protection", rank: 5, effectIds: ["protecao"],
      descriptors: [], modifiers: [],
    } },
  };
  const makePayload = () => ({ itemId: asset.id, item: asset, canonical: operation });
  const setup = () => {
    const f = fixture();
    f.records.set(sheetPath, { userId: "owner", version: 10,
      assets: [{ ...redBag, imageUrl: "https://example.com/legacy-cover.png" }], powers: [] });
    return f;
  };

  it("checks the quote and authorization, atomically commits, and replays without a new debit", async () => {
    const { records, firestore } = setup();
    const write = (override?: unknown, version = 10) => writeInventoryItem(firestore, actor, "owner", "sheet", version,
      parseInventoryMutation(override ?? makePayload()));
    await expect(write({ ...makePayload(), item: { ...asset, pointCost: 1 },
      canonical: { ...operation, quote: { unit: "PP", points: 1 } } }))
      .rejects.toMatchObject({ status: 409, diagnosis: "price-mismatch" });
    await expect(writeInventoryItem(firestore, { uid: "admin", admin: true }, "owner", "sheet", 10,
      parseInventoryMutation(makePayload()))).rejects.toMatchObject({ status: 404 });
    expect(records.get(sheetPath)).toMatchObject({ version: 10, powers: [] });
    expect(await write()).toMatchObject({ newVersion: 11, committedVersion: 11 });
    expect(await write()).toMatchObject({ newVersion: 11, committedVersion: 11, replayed: true });
    await expect(write({ ...makePayload(), item: { ...asset, name: "Stale alternative" } }))
      .rejects.toMatchObject({ status: 409, diagnosis: "idempotency-conflict" });
    await expect(write({ ...makePayload(), canonical: { ...operation, operationId: "different" } }))
      .rejects.toMatchObject({ status: 409 });
    expect(records.get(sheetPath)).toMatchObject({
      version: 11, assets: [{ ...redBag, imageUrl: "https://example.com/legacy-cover.png" }, asset],
      powers: [{ id: "shield", rank: 5 }], canonicalAssetReceipts: [{ committedVersion: 11 }],
    });
  });

  it("rolls back every queued write after a simulated interruption and retries the same intent once", async () => {
    const { records, firestore, failNextCommit } = setup();
    const before = structuredClone(records.get(sheetPath));
    failNextCommit();
    const write = () => writeInventoryItem(firestore, actor, "owner", "sheet", 10,
      parseInventoryMutation(makePayload()));
    await expect(write()).rejects.toThrow("Synthetic transaction interruption");
    expect(records.get(sheetPath)).toEqual(before);
    expect(records.has(bindingPath)).toBe(false);
    expect(await write()).toMatchObject({ newVersion: 11 });
    expect(await write()).toMatchObject({ newVersion: 11, replayed: true });
  });

  it("does not accept caller-supplied effect definitions or computed surcharge fields", () => {
    expect(() => parseInventoryMutation({ ...makePayload(), canonical: {
      ...operation, powerChange: { ...operation.powerChange, power: {
        ...operation.powerChange.power, effects: [{ id: "protecao", baseCost: 0 }],
      } },
    } })).toThrow("canônica");
  });
  it.each(["external", "managed"] as const)(
    "preserves an omitted %s image change, then honors explicit removal and fingerprints the distinction",
    async (mode) => {
      const { records, firestore } = setup();
      const parsed = parseInventoryMutation(makePayload());
      const canon = parsed.canonical!;
      const savedDevice = { ...asset, ...(mode === "external" ? { imageUrl: "https://example.com/device.png" } : {}) };
      records.set(sheetPath, { userId: "owner", version: 10,
        assets: [savedDevice], powers: [canon.powerChange!.power] });
      let baseVersion = 10;
      const attachment = mode === "managed" ? await upload(firestore) : undefined;
      if (attachment) {
        const bound = await writeInventoryItem(firestore, actor, "owner", "sheet", baseVersion,
          { itemId: asset.id, item: asset, managedUploadId: attachment.publicId });
        baseVersion = bound.newVersion;
      }
      const quote = { itemId: asset.id, item: asset,
        canonical: { operationId: "preserve-image", quote: operation.quote } };
      const apply = (request: unknown, version: number) =>
        writeInventoryItem(firestore, actor, "owner", "sheet", version, parseInventoryMutation(request));
      const preserved = await apply(quote, baseVersion);
      if (attachment) expect(preserved.inventoryItemMedia.device.publicId).toBe(attachment.publicId);
      else expect(records.get(sheetPath)?.assets).toEqual([savedDevice]);

      await expect(apply({ ...quote, removeImage: true }, baseVersion))
        .rejects.toMatchObject({ diagnosis: "idempotency-conflict" });
      const removed = await apply({ ...quote, removeImage: true,
        canonical: { ...quote.canonical, operationId: "remove-image" } }, preserved.newVersion);
      expect(removed.inventoryItemMedia).toEqual({});
      expect(records.get(sheetPath)?.assets).toEqual([asset]);
      if (attachment)
        expect(records.get(pathFor(attachment.assetKey))).toMatchObject({ inventoryDetached: true });
    },
  );

  it("admits an explicitly canonical configuration but rejects unpriced effective options at the wire boundary", () => {
    const canonical = operation;
    const setOptions = (options: Record<string, unknown>) => ({
      ...makePayload(), canonical: {
        ...canonical,
        powerChange: { ...canonical.powerChange, power: {
          ...canonical.powerChange.power, effectOptions: { protecao: options },
        } },
      },
    });
    expect(parseInventoryMutation(setOptions({ rank: 5, duration: "permanente", range: "pessoal" })))
      .toMatchObject({ canonical: { powerChange: { power: { rank: 5 } } } });
    for (const changed of [{ range: "distancia" }, { action: "livre" }, { duration: "sustentado" }])
      expect(() => parseInventoryMutation(setOptions(changed))).toThrow("canônica");
  });

});
