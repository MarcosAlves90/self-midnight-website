import { createHash } from "node:crypto";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { expect, it } from "vitest";
import { parseCanonicalPowerSelection } from "@/lib/canonical-power-selection";
import { previewExplicitlyOwnedDeviceQuote } from "@/modules/character-assets/domain/canonical-asset-pricing";
import type { CharacterAsset } from "@/modules/character-assets/domain/types";

const projectId = "demo-midnight-636-storage-probe";
const retention = 2; // Intentionally tiny to drive the expiry boundary, not a proposed production limit.
type Intent = {
  ordinal: number;
  sheetRevision: number;
  itemGeneration: number;
  itemId: string;
  name: string;
  rank: number;
};
type Receipt = { ordinal: number; fingerprint: string; revision: number };
const fingerprint = (actor: string, i: Intent) => createHash("sha256")
  .update(JSON.stringify(["fixture-v1", actor, i.ordinal, i.sheetRevision, i.itemGeneration, i.itemId, i.name, i.rank]))
  .digest("hex");

it.skipIf(process.env.MIDNIGHT_OWNED_EFFECT_PROBE !== "1")(
  "fictional transaction: disjoint sheet edits, bounded receipts and no duplicate debit",
  async () => {
    if (process.env.FIRESTORE_EMULATOR_HOST !== "127.0.0.1:18557" || process.env.FIREBASE_PROJECT_ID !== projectId) {
      throw Error("This probe requires the isolated local demo emulator");
    }
    const app = initializeApp({ projectId }, "coherence-probe-636");
    try {
      const db = getFirestore(app);
      const sheet = db.doc("probeCoherenceSheets/fictional-sheet");
      const manifest = db.doc("probeCoherenceManifests/fictional-sheet");
      const owner = "fictional-owner";
      const powers = ["legacy-personal-definition"];
      const frozen = { session: "fictional", personalIds: powers };
      await sheet.create({ owner, revision: 1, balance: 30, powers, frozen });
      await manifest.create({ generation: 0, latestOrdinal: 0, receipts: [] });

      const commit = (actor: string, intent: Intent) => db.runTransaction(async (tx) => {
        const item = manifest.collection("items").doc(intent.itemId);
        const [s, m, existing] = await tx.getAll(sheet, manifest, item);
        // A synthetic row check, not a real identity, permission or authorization policy.
        if (actor !== s.get("owner")) throw Error("scope");
        const revision: number = s.get("revision");
        const generation: number = m.get("generation");
        const latestOrdinal: number = m.get("latestOrdinal");
        const receipts: Receipt[] = m.get("receipts");
        const hash = fingerprint(actor, intent);
        const previous = receipts.find((r) => r.ordinal === intent.ordinal);
        if (previous) {
          if (previous.fingerprint !== hash) throw Error("changed intent");
          return { fresh: false, committedRevision: previous.revision, currentRevision: revision };
        }
        if (intent.ordinal <= latestOrdinal) throw Error("expired");
        if (intent.ordinal !== latestOrdinal + 1) throw Error("out of order");
        if (intent.sheetRevision !== revision || intent.itemGeneration !== generation) throw Error("stale");
        if (existing.exists) throw Error("occupied item");

        const definition = {
          id: intent.itemId, name: intent.name, rank: intent.rank, descriptors: [], effectIds: ["imunidade"],
          modifiers: [{ id: "fictional-removable", modifierId: "removivel", options: { removableMode: "easy" } }],
        };
        const root = parseCanonicalPowerSelection(definition);
        if (!root) throw Error("invalid definition");
        const asset: CharacterAsset = {
          id: intent.itemId, kind: "device", name: intent.name, deviceRemovability: "easily-removable", pointCost: 0,
        };
        const quote = previewExplicitlyOwnedDeviceQuote(asset.id, {
          assets: [asset],
          ownership: {
            sheetId: sheet.id, sameSheetItemIds: new Set([asset.id]), reservedLegacyDefinitionIds: new Set(s.get("powers")),
            explicitRoots: [{ root, owner: { kind: "item", sheetId: sheet.id, itemId: asset.id } }],
          },
        });
        const balance: number = s.get("balance");
        if (quote.kind !== "priced" || quote.quote.unit !== "PP" || balance < quote.quote.points) throw Error("unpriced");
        const nextRevision = revision + 1;
        tx.update(sheet, { revision: nextRevision, balance: balance - quote.quote.points });
        tx.update(manifest, {
          generation: generation + 1, latestOrdinal: intent.ordinal,
          receipts: [...receipts, { ordinal: intent.ordinal, fingerprint: hash, revision: nextRevision }].slice(-retention),
        });
        tx.create(item, { definition, points: quote.quote.points });
        return { fresh: true, committedRevision: nextRevision, currentRevision: nextRevision };
      });

      const first = { ordinal: 1, sheetRevision: 1, itemGeneration: 0, itemId: "item-1", name: "Dispositivo fictício", rank: 10 };
      const played = await Promise.all([commit(owner, first), commit(owner, first)]);
      expect(played.filter((r) => r.fresh)).toHaveLength(1);
      expect(played.map((r) => r.committedRevision)).toEqual([2, 2]);
      await expect(commit("non-owner", first)).rejects.toThrow("scope");
      for (const change of [{ sheetRevision: 2 }, { itemGeneration: 1 }, { itemId: "changed" }, { name: "changed" }, { rank: 9 }]) {
        await expect(commit(owner, { ...first, ...change })).rejects.toThrow("changed intent");
      }

      await sheet.update({ revision: 3, display: "fictional disjoint edit" });
      expect((await manifest.get()).get("generation")).toBe(1);
      expect(await commit(owner, first)).toEqual({ fresh: false, committedRevision: 2, currentRevision: 3 });
      const second = { ...first, ordinal: 2, sheetRevision: 3, itemGeneration: 1, itemId: "item-2" };
      await expect(commit(owner, { ...second, sheetRevision: 2 })).rejects.toThrow("stale");
      await expect(commit(owner, { ...second, itemGeneration: 0 })).rejects.toThrow("stale");
      await expect(commit(owner, { ...second, ordinal: 3 })).rejects.toThrow("out of order");
      expect(await commit(owner, second)).toEqual({ fresh: true, committedRevision: 4, currentRevision: 4 });
      const third = { ...second, ordinal: 3, sheetRevision: 4, itemGeneration: 2, itemId: "item-3" };
      expect(await commit(owner, third)).toEqual({ fresh: true, committedRevision: 5, currentRevision: 5 });
      await expect(commit(owner, first)).rejects.toThrow("expired");
      await expect(commit(owner, { ...first, sheetRevision: 5, itemGeneration: 3, itemId: "fresh-spelling" })).rejects.toThrow("expired");
      expect(await commit(owner, second)).toEqual({ fresh: false, committedRevision: 4, currentRevision: 5 });
      expect((await sheet.get()).data()).toMatchObject({ revision: 5, balance: 12, powers, frozen, display: "fictional disjoint edit" });
      const result = await manifest.get();
      expect(result.get("generation")).toBe(3);
      expect((result.get("receipts") as Receipt[]).map((r) => r.ordinal)).toEqual([2, 3]);
      expect((await manifest.collection("items").get()).size).toBe(3);
    } finally {
      await deleteApp(app);
    }
  },
  30000,
);
