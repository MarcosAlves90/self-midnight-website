"use client";

import { isAppearanceStorageField } from "@/modules/character-card-appearance/domain/appearance-storage-field";
import { withoutEquipmentCatalogSource } from "@/modules/character-assets/domain/equipment-catalog-lineage";
import { assertDeviceLinksPreserved } from "@/modules/character-assets/domain/preserve-device-links";
import { assertManualDefenseBonusWrite, reconcileDefenseManualBonuses } from "@/modules/character-defense/domain/manual-bonuses";

import { createPowerReferences, rekeyPowerAdvantages } from "@/lib/character-exchange/power-keys";

import type {
  CharacterDocument,
  CharacterData,
  Folder,
  UpdateResult,
} from "@/lib/types/character";
import {
  doc,
  setDoc,
  getDoc,
  collection,
  getDocs,
  deleteDoc,
  updateDoc,
  query,
  orderBy,
  limit,
  onSnapshot,
  type Unsubscribe,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  normalizeIdentity,
  serializeAttributes,
  serializeSkills,
  mapFirestoreToCharacter,
  toDateSafe,
} from "@/lib/mappers/character-mapper";
import type { Attribute, Skill } from "@/lib/types/character";
import type {
  CharacterImportPlan,
  CharacterImportResult,
} from "@/lib/character-exchange";
import {
  remapImportedAssets,
  remapImportedPowers,
  sanitizeImportedIdentity,
} from "@/lib/character-exchange";
import { INITIAL_ATTRIBUTES } from "@/lib/character/attributes";
import { INITIAL_SKILLS } from "@/lib/character/skills";
import {
  projectCampaignVehicleFunding,
  stripProjectedCampaignAssets,
} from "./campaign-repo";

const USERS_COLLECTION = "users";
const CHARACTERS_SUBCOLLECTION = "characters";
const FOLDERS_SUBCOLLECTION = "folders";
const IMPORT_RESERVED_KEYS = new Set([
  "id",
  "userId",
  "createdAt",
  "updatedAt",
  "version",
  "adminHidden",
  "folderId",
  "identity",
  "attributes",
  "skills",
  "powers",
  "advantages",
  "assets",
  "status",
  "defenses",
  "customDescriptors",
  "campaignVehicleFunding",
  "headquartersAssetWriteLocked",
  "headquartersFundingDeleteLocked",
  "awardedPowerPoints",
]);

function createImportId(prefix: string): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export interface CharacterRepository {
  saveCharacter: (data: CharacterData, characterId?: string) => Promise<string>;
  getCharacter: (characterId: string) => Promise<CharacterDocument | null>;
  listCharacters: () => Promise<CharacterDocument[]>;
  updateCharacter: (
    characterId: string,
    updates: Partial<CharacterData>,
    options?: { baseVersion?: number },
  ) => Promise<UpdateResult>;
  patchCharacter: (
    characterId: string,
    updates: Partial<CharacterData>,
  ) => Promise<void>;
  deleteCharacter: (characterId: string) => Promise<void>;

  // Listeners
  onCharactersChange: (
    callback: (characters: CharacterDocument[]) => void,
    onError?: (error: Error) => void,
  ) => Unsubscribe;
  onRecentCharactersChange: (
    count: number,
    callback: (characters: CharacterDocument[]) => void,
    onError?: (error: Error) => void,
  ) => Unsubscribe;
  onCharacterChange: (
    characterId: string,
    callback: (character: CharacterDocument | null) => void,
    onError?: (error: Error) => void,
  ) => Unsubscribe;

  // Last selected
  setLastSelectedCharacter: (characterId: string) => Promise<void>;
  getLastSelectedCharacterId: () => Promise<string | null>;

  // Folder management
  createFolder: (name: string, parentId?: string | null) => Promise<string>;
  updateFolder: (folderId: string, name: string) => Promise<void>;
  deleteFolder: (folderId: string) => Promise<void>;
  listFolders: () => Promise<Folder[]>;
  moveCharacterToFolder: (
    characterId: string,
    folderId: string | null,
  ) => Promise<void>;
  onFoldersChange: (
    callback: (folders: Folder[]) => void,
    onError?: (error: Error) => void,
  ) => Unsubscribe;
  setFolderAdminHidden: (folderId: string, hidden: boolean) => Promise<void>;
  importCharacterPack: (
    plan: CharacterImportPlan,
  ) => Promise<CharacterImportResult>;
}

export class FirebaseCharacterRepository implements CharacterRepository {
  public readonly userId: string;
  constructor(userId: string) {
    this.userId = userId;
  }

  private get characterCollection() {
    return collection(
      db,
      USERS_COLLECTION,
      this.userId,
      CHARACTERS_SUBCOLLECTION,
    );
  }

  private get folderCollection() {
    return collection(db, USERS_COLLECTION, this.userId, FOLDERS_SUBCOLLECTION);
  }

  private getDocRef(characterId: string) {
    return doc(
      db,
      USERS_COLLECTION,
      this.userId,
      CHARACTERS_SUBCOLLECTION,
      characterId,
    );
  }

  private mapCharacter(
    id: string,
    data: Record<string, unknown>,
  ): CharacterDocument {
    const character = mapFirestoreToCharacter(id, data);
    const funding = Array.isArray(data.campaignVehicleFunding)
      ? data.campaignVehicleFunding
      : [];
    return projectCampaignVehicleFunding(
      character,
      funding as NonNullable<CharacterDocument["campaignVehicleFunding"]>,
    );
  }

  async saveCharacter(
    data: CharacterData,
    characterId?: string,
  ): Promise<string> {
    const id = characterId ?? doc(this.characterCollection).id;
    const docRef = this.getDocRef(id);
    const payload = this.prepareCharacterPayload(data, id);

    const { runTransaction } = await import("firebase/firestore");
    const savePayload = Object.fromEntries(
      Object.entries(payload).filter(([key]) => key !== "awardedPowerPoints"),
    );
    await runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(docRef);
      const stored = snapshot.exists() ? snapshot.data() : undefined;
      const awardedPowerPoints = stored?.awardedPowerPoints;
      const canonicalAssetReceipts = stored?.canonicalAssetReceipts;
      const campaignVehicleFunding = stored?.campaignVehicleFunding;
      const headquartersAssetWriteLocked = stored?.headquartersAssetWriteLocked;
      const headquartersFundingDeleteLocked = stored?.headquartersFundingDeleteLocked;
      // Full saves must carry the existing trusted receipt exactly; the
      // caller's replacement never establishes catalog lineage.
      const catalogAssetOrigins = stored?.catalogAssetOrigins;
      const cardAppearance = stored?.cardAppearance;
      if (stored) {
        const existing = this.mapCharacter(id, stored);
        assertDeviceLinksPreserved({ assets: existing.assets ?? [], powers: existing.powers },
          { assets: data.assets ?? [], powers: data.powers });
      }
      const nextVersion = stored ? Number(stored.version ?? 0) + 1 : 1;
      if (!Number.isSafeInteger(nextVersion) || nextVersion < 1)
        throw new Error("Versão da ficha indisponível.");
      transaction.set(docRef, {
        ...savePayload,
        version: nextVersion,
        defenses: reconcileDefenseManualBonuses(payload.defenses, stored?.defenses),
        ...(awardedPowerPoints === undefined ? {} : { awardedPowerPoints }),
        ...(canonicalAssetReceipts === undefined ? {} : { canonicalAssetReceipts }),
        ...(campaignVehicleFunding === undefined ? {} : { campaignVehicleFunding }),
        ...(headquartersAssetWriteLocked === undefined ? {} : { headquartersAssetWriteLocked }),
        ...(headquartersFundingDeleteLocked === undefined ? {} : { headquartersFundingDeleteLocked }),
        ...(catalogAssetOrigins === undefined ? {} : { catalogAssetOrigins }),
        ...(cardAppearance === undefined ? {} : { cardAppearance }),
      });
    });
    return id;
  }

  async importCharacterPack(
    plan: CharacterImportPlan,
  ): Promise<CharacterImportResult> {
    const { writeBatch } = await import("firebase/firestore");
    const now = new Date();
    const folderRefs = new Map(
      plan.folders.map((folder) => {
        const ref = doc(this.folderCollection);
        return [folder.key, { id: ref.id, ref }];
      }),
    );
    const characterRefs = plan.characters.map(() =>
      doc(this.characterCollection),
    );
    const orderedFolders = this.orderImportFolders(plan, folderRefs);
    const preparedFolders = orderedFolders.map((folder) => {
      const current = folderRefs.get(folder.key);
      if (!current) throw new Error("Invalid import plan folder key");
      const parentId = folder.parentKey
        ? folderRefs.get(folder.parentKey)?.id
        : null;
      if (folder.parentKey && !parentId)
        throw new Error("Invalid import plan folder hierarchy");
      return {
        ref: current.ref,
        payload: {
          id: current.id,
          name: folder.name,
          createdAt: now,
          updatedAt: now,
          parentId,
          adminHidden: false,
        },
      };
    });
    const preparedCharacters = plan.characters.map((character, index) => {
      const folderId = character.folderKey
        ? folderRefs.get(character.folderKey)?.id
        : null;
      if (character.folderKey && !folderId)
        throw new Error("Invalid import plan character folder");
      const ref = characterRefs[index];
      return {
        ref,
        payload: this.prepareCharacterPayload(
          {
            ...character.data,
            ...(folderId === null ? {} : { folderId }),
          },
          ref.id,
          { now, importMode: true },
        ),
      };
    });

    const batch = writeBatch(db);
    preparedFolders.forEach(({ ref, payload }) => batch.set(ref, payload));
    preparedCharacters.forEach(({ ref, payload }) => batch.set(ref, payload));
    await batch.commit();

    return {
      characterIds: characterRefs.map((ref) => ref.id),
      folderIds: Object.fromEntries(
        [...folderRefs].map(([key, folder]) => [key, folder.id]),
      ),
    };
  }

  async getCharacter(characterId: string): Promise<CharacterDocument | null> {
    const docRef = this.getDocRef(characterId);
    const snap = await getDoc(docRef);
    if (!snap.exists()) return null;
    return this.mapCharacter(snap.id, snap.data());
  }

  async listCharacters(): Promise<CharacterDocument[]> {
    const q = query(this.characterCollection);
    const snapshot = await getDocs(q);
    return snapshot.docs
      .map((d) => this.mapCharacter(d.id, d.data()))
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  }

  async updateCharacter(
    characterId: string,
    updates: Partial<CharacterData>,
    options?: { baseVersion?: number },
  ): Promise<UpdateResult> {
    const docRef = this.getDocRef(characterId);
    const payload = this.prepareUpdatePayload(updates);

    const { runTransaction, serverTimestamp } =
      await import("firebase/firestore");

    return runTransaction(db, async (t) => {
      const snap = await t.get(docRef);
      if (!snap.exists()) throw new Error("Document does not exist");

      const serverData = snap.data();
      const serverVersion = Number((serverData.version as number) ?? 0);

      if (
        typeof options?.baseVersion === "number" &&
        options.baseVersion !== serverVersion
      ) {
        return {
          success: false as const,
          conflict: this.mapCharacter(snap.id, serverData),
        };
      }

      if (updates.powers || updates.assets) {
        const existing = this.mapCharacter(characterId, serverData);
        assertDeviceLinksPreserved(
          { assets: existing.assets ?? [], powers: existing.powers },
          { assets: updates.assets ?? existing.assets ?? [], powers: updates.powers ?? existing.powers },
        );
      }
      const newVersion = serverVersion + 1;
      t.update(docRef, {
        ...payload,
        ...(updates.defenses ? {
          defenses: reconcileDefenseManualBonuses(updates.defenses, serverData.defenses),
        } : {}),
        updatedAt: serverTimestamp(),
        version: newVersion,
      });
      return { success: true as const, newVersion };
    });
  }

  async patchCharacter(
    characterId: string,
    updates: Partial<CharacterData>,
  ): Promise<void> {
    if (updates.defenses || updates.powers || updates.assets) {
      await this.updateCharacter(characterId, updates);
      return;
    }
    const docRef = this.getDocRef(characterId);
    const payload = this.prepareUpdatePayload(updates);

    if (Object.keys(payload).length === 0) return;

    const { updateDoc, serverTimestamp, increment } =
      await import("firebase/firestore");
    await updateDoc(docRef, {
      ...payload,
      updatedAt: serverTimestamp(),
      version: increment(1),
    });
  }

  async deleteCharacter(characterId: string): Promise<void> {
    const ref = this.getDocRef(characterId);
    const data = (await getDoc(ref)).data();
    if (data?.headquartersAssetWriteLocked === true || data?.headquartersFundingDeleteLocked === true)
      throw new Error("Retire a contribuição ou desvincule a sede da campanha antes de excluir esta ficha.");
    await deleteDoc(ref);
  }

  onCharactersChange(
    callback: (characters: CharacterDocument[]) => void,
    onError?: (error: Error) => void,
  ): Unsubscribe {
    return onSnapshot(
      query(this.characterCollection),
      (snapshot) => {
        const chars = snapshot.docs
          .map((d) => this.mapCharacter(d.id, d.data()))
          .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
        callback(chars);
      },
      (error) => {
        console.error(
          "[FirebaseCharacterRepository] error in onCharactersChange:",
          error,
        );
        onError?.(error as Error);
      },
    );
  }

  onRecentCharactersChange(
    count: number,
    callback: (characters: CharacterDocument[]) => void,
    onError?: (error: Error) => void,
  ): Unsubscribe {
    return onSnapshot(
      query(
        this.characterCollection,
        orderBy("updatedAt", "desc"),
        limit(Math.max(0, count)),
      ),
      (snapshot) => {
        callback(snapshot.docs.map((d) => this.mapCharacter(d.id, d.data())));
      },
      (error) => {
        console.error(
          "[FirebaseCharacterRepository] error in onRecentCharactersChange:",
          error,
        );
        onError?.(error as Error);
      },
    );
  }

  onCharacterChange(
    characterId: string,
    callback: (character: CharacterDocument | null) => void,
    onError?: (error: Error) => void,
  ): Unsubscribe {
    return onSnapshot(this.getDocRef(characterId), (snapshot) => {
      callback(
        snapshot.exists()
          ? this.mapCharacter(snapshot.id, snapshot.data())
          : null,
      );
    }, onError);
  }

  async setLastSelectedCharacter(characterId: string): Promise<void> {
    const userDoc = doc(db, USERS_COLLECTION, this.userId);
    const now = new Date();
    const snap = await getDoc(userDoc);
    if (!snap.exists())
      await setDoc(userDoc, {
        lastSelectedCharacterId: characterId,
        updatedAt: now,
      });
    else
      await updateDoc(userDoc, {
        lastSelectedCharacterId: characterId,
        updatedAt: now,
      });
  }

  async getLastSelectedCharacterId(): Promise<string | null> {
    const snap = await getDoc(doc(db, USERS_COLLECTION, this.userId));
    return snap.exists() ? snap.data().lastSelectedCharacterId || null : null;
  }

  async createFolder(
    name: string,
    parentId: string | null = null,
  ): Promise<string> {
    const id = doc(this.folderCollection).id;
    const docRef = doc(this.folderCollection, id);
    const now = new Date();
    await setDoc(docRef, {
      id,
      name,
      createdAt: now,
      updatedAt: now,
      parentId,
      adminHidden: false,
    });
    return id;
  }

  async updateFolder(folderId: string, name: string): Promise<void> {
    const folderRef = doc(this.folderCollection, folderId);
    await updateDoc(folderRef, {
      name,
      updatedAt: new Date(),
    });
  }

  async deleteFolder(folderId: string): Promise<void> {
    const folderRef = doc(this.folderCollection, folderId);
    const snapshot = await getDocs(query(this.characterCollection));
    const batchUpdates = snapshot.docs
      .filter((d) => d.data().folderId === folderId)
      .map((d) => updateDoc(this.getDocRef(d.id), { folderId: null }));

    await Promise.all([...batchUpdates, deleteDoc(folderRef)]);
  }

  async listFolders(): Promise<Folder[]> {
    const snapshot = await getDocs(
      query(this.folderCollection, orderBy("name", "asc")),
    );
    return snapshot.docs.map(
      (d) =>
        ({
          ...d.data(),
          id: d.id,
          createdAt: toDateSafe(d.data().createdAt),
          updatedAt: toDateSafe(d.data().updatedAt),
        }) as Folder,
    );
  }

  async moveCharacterToFolder(
    characterId: string,
    folderId: string | null,
  ): Promise<void> {
    await updateDoc(this.getDocRef(characterId), {
      folderId,
      updatedAt: new Date(),
    });
  }

  async setFolderAdminHidden(folderId: string, hidden: boolean): Promise<void> {
    const folderRef = doc(this.folderCollection, folderId);
    await updateDoc(folderRef, {
      adminHidden: hidden,
      updatedAt: new Date(),
    });
  }

  onFoldersChange(
    callback: (folders: Folder[]) => void,
    onError?: (error: Error) => void,
  ): Unsubscribe {
    return onSnapshot(
      query(this.folderCollection, orderBy("name", "asc")),
      (snapshot) => {
        callback(
          snapshot.docs.map(
            (d) =>
              ({
                ...d.data(),
                id: d.id,
                createdAt: toDateSafe(d.data().createdAt),
                updatedAt: toDateSafe(d.data().updatedAt),
              }) as Folder,
          ),
        );
      },
      (error) => {
        console.error(
          "[FirebaseCharacterRepository] error in onFoldersChange:",
          error,
        );
        onError?.(error as Error);
      },
    );
  }

  private prepareUpdatePayload(
    updates: Partial<CharacterData>,
  ): Record<string, unknown> {
    const payload: Record<string, unknown> = {};
    const updatesRecord = updates as Record<string, unknown>;

    if (process.env.NODE_ENV === "development") {
      console.debug(
        "[CharacterRepo] prepareUpdatePayload - Inputs:",
        Object.keys(updatesRecord),
      );
    }

    this.applySerializedPayload(payload, updatesRecord);
    this.applyDirectPayload(payload, updatesRecord);

    return payload;
  }

  private prepareCharacterPayload(
    data: Partial<CharacterData>,
    id: string,
    options: { now?: Date; importMode?: boolean } = {},
  ) {
    if (options.importMode) assertManualDefenseBonusWrite(data.defenses?.manualBonuses);
    const now = options.now ?? new Date();
    const source = data as Record<string, unknown>;
    const unknownFields = Object.fromEntries(
      Object.entries(source).filter(([key]) => !IMPORT_RESERVED_KEYS.has(key) && key !== "catalogAssetOrigins" && !isAppearanceStorageField(key)),
    );
    const references = createPowerReferences();
    const powers = options.importMode
      ? remapImportedPowers(data.powers ?? [], createImportId, references)
      : (data.powers ?? []);
    const sourceAssets = options.importMode
      ? remapImportedAssets(data.assets, references.powerIds)
      : data.assets;
    const assets = stripProjectedCampaignAssets(sourceAssets);

    return {
      ...unknownFields,
      id,
      userId: this.userId,
      createdAt: options.importMode ? now : (data.createdAt ?? now),
      updatedAt: now,
      version: 1,
      adminHidden: options.importMode ? false : (data.adminHidden ?? false),
      identity: this.normalizeCharacterIdentity(data, options.importMode),
      attributes: serializeAttributes(
        (data.attributes as Attribute[]) ?? INITIAL_ATTRIBUTES,
      ),
      skills: serializeSkills((data.skills as Skill[]) ?? INITIAL_SKILLS),
      powers,
      advantages: options.importMode
        ? rekeyPowerAdvantages(data.advantages ?? [], references)
        : structuredClone(data.advantages ?? []),
      ...(assets === undefined ? {} : { assets: structuredClone(assets.map(withoutEquipmentCatalogSource)) }),
      status: data.status ?? { powerLevel: 10, extraPoints: 0 },
      defenses: data.defenses ?? {
        aparar: 0,
        esquiva: 0,
        fortitude: 0,
        resistencia: 0,
        vontade: 0,
      },
      customDescriptors: data.customDescriptors ?? [],
      folderId: data.folderId ?? null,
    };
  }

  private orderImportFolders(
    plan: CharacterImportPlan,
    folderRefs: Map<string, { id: string }>,
  ) {
    const remaining = new Map(
      plan.folders.map((folder) => [folder.key, folder]),
    );
    const ordered: CharacterImportPlan["folders"] = [];
    while (remaining.size > 0) {
      const next = [...remaining.values()].find(
        (folder) =>
          folder.parentKey === null || !remaining.has(folder.parentKey),
      );
      if (!next || (next.parentKey && !folderRefs.has(next.parentKey))) {
        throw new Error("Invalid import plan folder hierarchy");
      }
      ordered.push(next);
      remaining.delete(next.key);
    }
    return ordered;
  }

  private normalizeCharacterIdentity(
    data: Partial<CharacterData>,
    importMode: boolean | undefined,
  ) {
    const identity = normalizeIdentity(data.identity);
    return importMode ? sanitizeImportedIdentity(identity) : identity;
  }

  private applySerializedPayload(
    payload: Record<string, unknown>,
    updatesRecord: Record<string, unknown>,
  ) {
    if (updatesRecord.attributes) {
      payload.attributes = serializeAttributes(
        updatesRecord.attributes as Attribute[],
      );
    }

    if (updatesRecord.skills) {
      payload.skills = serializeSkills(updatesRecord.skills as Skill[]);
      if (process.env.NODE_ENV === "development") {
        console.debug(
          "[CharacterRepo] Skills serializadas:",
          (payload.skills as unknown[]).length,
        );
      }
    }

    if (updatesRecord.defenses) {
      payload.defenses = updatesRecord.defenses;
    }
  }

  private applyDirectPayload(
    payload: Record<string, unknown>,
    updatesRecord: Record<string, unknown>,
  ) {
    Object.keys(updatesRecord).forEach((key) => {
      const val = updatesRecord[key];
      if (
        val === undefined ||
        key === "attributes" ||
        key === "skills" ||
        key === "defenses" ||
        key === "campaignVehicleFunding" ||
        key === "headquartersAssetWriteLocked" ||
        key === "headquartersFundingDeleteLocked" ||
        key === "awardedPowerPoints" ||
        key === "catalogAssetOrigins" ||
        isAppearanceStorageField(key)
      ) {
        return;
      }

      if (key === "assets") {
        const assets = stripProjectedCampaignAssets(
          val as CharacterData["assets"],
        );
        if (assets !== undefined) payload.assets = structuredClone(assets.map(withoutEquipmentCatalogSource));
        return;
      }

      if (key === "powers" || key === "customDescriptors") {
        payload[key] = this.deepClean(val);
        return;
      }

      if (key === "status" && typeof val === "object" && val !== null) {
        this.applyNestedPayload(
          payload,
          "status",
          val as Record<string, unknown>,
        );
        return;
      }

      if (key === "identity" && typeof val === "object" && val !== null) {
        this.applyNestedPayload(
          payload,
          "identity",
          val as Record<string, unknown>,
        );
        return;
      }

      this.applyGenericPayload(payload, key, val);
    });
  }

  private applyNestedPayload(
    payload: Record<string, unknown>,
    prefix: "status" | "identity",
    values: Record<string, unknown>,
  ) {
    Object.keys(values).forEach((k) => {
      const subVal = values[k];
      if (subVal !== undefined) {
        payload[`${prefix}.${k}`] = subVal;
      }
    });
  }

  private applyGenericPayload(
    payload: Record<string, unknown>,
    key: string,
    val: unknown,
  ) {
    const targetKey = key === "heroName" ? "identity.heroName" : key;
    if (val !== undefined) {
      payload[targetKey] = val;
    }
  }

  private deepClean(obj: unknown): unknown {
    if (obj === null || typeof obj !== "object") return obj;

    // Não recursivo para objetos especiais (Firestore FieldValues, Dates, etc)
    if (obj.constructor !== Object && !Array.isArray(obj)) return obj;

    if (Array.isArray(obj)) {
      return obj.map((v) => this.deepClean(v)).filter((v) => v !== undefined);
    }

    const cleaned: Record<string, unknown> = {};
    const input = obj as Record<string, unknown>;

    Object.keys(input).forEach((key) => {
      const val = this.deepClean(input[key]);
      if (val !== undefined) {
        cleaned[key] = val;
      }
    });
    return cleaned;
  }
}
