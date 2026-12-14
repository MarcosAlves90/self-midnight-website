import { decideAppearanceChange, readStoredAppearance } from "@/modules/character-card-appearance/domain/appearance-change";
import { withoutUntrustedAppearance } from "@/modules/character-card-appearance/domain/appearance-storage-field";
import type { CharacterAsset } from "@/modules/character-assets";
import { getNewDependentAlternateVehicleViolation } from "@/modules/character-assets/domain/alternate-vehicles";
import { equipmentCatalogSourceAllowed } from "@/modules/character-assets/domain/equipment-catalog";
import { parseEquipmentCatalogSource, withoutEquipmentCatalogSource } from "@/modules/character-assets/domain/equipment-catalog-lineage";
import { createPowerReferences, rekeyPowerAdvantages } from "@/lib/character-exchange/power-keys";
import type {
  CharacterData,
  CharacterDocument,
  Folder,
  UpdateResult,
} from "@/lib/types/character";
import type { CharacterRepository } from "./character-repo";
import type {
  CharacterImportPlan,
  CharacterImportResult,
} from "@/lib/character-exchange";
import {
  remapImportedAssets,
  remapImportedPowers,
  sanitizeImportedIdentity,
} from "@/lib/character-exchange";
import { normalizeIdentity } from "@/lib/mappers/character-mapper";
import {
  campaignPowerPointRecipientKey,
  projectCampaignVehicleFunding,
  stripProjectedCampaignAssets,
} from "./campaign-repo";
import {
  getLocalPowerPointBalance,
  tryReadLocalPowerPointGrantState,
  withLocalPowerPointGrantLock,
} from "./local-power-point-state";

type LocalStoredCharacter = Omit<CharacterDocument, "cardAppearance"> & {
  cardAppearance?: unknown;
  localAppearanceEpoch?: unknown;
};
type LocalAppearanceRevision = { version: number; editEpoch: string };
type Unsubscribe = () => void;
type CharacterListener = (characters: CharacterDocument[]) => void;
type CharacterListenerMap = Map<string, Set<CharacterListener>>;
type RecentCharacterListener = {
  count: number;
  callback: CharacterListener;
};
type RecentCharacterListenerMap = Map<string, Set<RecentCharacterListener>>;
type FolderListener = (folders: Folder[]) => void;
type FolderListenerMap = Map<string, Set<FolderListener>>;

const CHARACTERS_STORAGE_PREFIX = "midnight-local-characters:";
const FOLDERS_STORAGE_PREFIX = "midnight-local-folders:";
const LAST_SELECTED_STORAGE_PREFIX = "midnight-local-last-selected:";

const charactersByUser = new Map<string, LocalStoredCharacter[]>();
const foldersByUser = new Map<string, Folder[]>();
const lastSelectedByUser = new Map<string, string | null>();
const characterListeners: CharacterListenerMap = new Map();
const recentCharacterListeners: RecentCharacterListenerMap = new Map();
const folderListeners: FolderListenerMap = new Map();

function canUseStorage() {
  return typeof window !== "undefined" && typeof localStorage !== "undefined";
}

function clone<T>(value: T): T {
  if (typeof structuredClone === "function") return structuredClone(value);
  return JSON.parse(JSON.stringify(value)) as T;
}

function hydrateCharacterEconomy<T extends { advantages?: unknown }>(
  character: T,
): T & { advantages: NonNullable<T["advantages"]> | [] } {
  return {
    ...character,
    advantages: character.advantages ?? [],
  } as T & { advantages: NonNullable<T["advantages"]> | [] };
}

function storageKey(prefix: string, userId: string) {
  return `${prefix}${encodeURIComponent(userId)}`;
}

function readStorage<T>(key: string): T | null {
  if (!canUseStorage()) return null;

  try {
    const value = localStorage.getItem(key);
    return value ? (JSON.parse(value) as T) : null;
  } catch {
    return null;
  }
}

function writeStorage<T>(key: string, value: T) {
  if (!canUseStorage()) return;
  localStorage.setItem(key, JSON.stringify(value));
}

function writeStorageTransaction(entries: Array<[string, unknown]>) {
  if (!canUseStorage()) return;

  const previous = entries.map(
    ([key]) => [key, localStorage.getItem(key)] as const,
  );
  try {
    entries.forEach(([key, value]) =>
      localStorage.setItem(key, JSON.stringify(value)),
    );
  } catch (error) {
    previous.forEach(([key, value]) => {
      try {
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
      } catch {
        // Preserve the original storage failure for the caller.
      }
    });
    throw error;
  }
}

function reviveCharacter(value: unknown): LocalStoredCharacter | null {
  if (!value || typeof value !== "object") return null;

  const character = hydrateCharacterEconomy(clone(value as LocalStoredCharacter));
  character.createdAt = new Date(character.createdAt);
  character.updatedAt = new Date(character.updatedAt);
  character.version = Number(character.version ?? 1);
  return character;
}

function reviveFolder(value: unknown): Folder | null {
  if (!value || typeof value !== "object") return null;

  const folder = clone(value as Folder);
  folder.createdAt = new Date(folder.createdAt);
  folder.updatedAt = new Date(folder.updatedAt);
  return folder;
}

function ensureLoaded(userId: string) {
  if (!charactersByUser.has(userId)) {
    const savedCharacters = readStorage<unknown[]>(
      storageKey(CHARACTERS_STORAGE_PREFIX, userId),
    );
    charactersByUser.set(
      userId,
      (savedCharacters ?? [])
        .map(reviveCharacter)
        .filter(
          (character): character is LocalStoredCharacter => character !== null,
        ),
    );
  }

  if (!foldersByUser.has(userId)) {
    const savedFolders = readStorage<unknown[]>(
      storageKey(FOLDERS_STORAGE_PREFIX, userId),
    );
    foldersByUser.set(
      userId,
      (savedFolders ?? [])
        .map(reviveFolder)
        .filter((folder): folder is Folder => folder !== null),
    );
  }

  if (!lastSelectedByUser.has(userId)) {
    const savedLastSelected = canUseStorage()
      ? localStorage.getItem(storageKey(LAST_SELECTED_STORAGE_PREFIX, userId))
      : null;
    lastSelectedByUser.set(userId, savedLastSelected);
  }
}

function sortCharacters(characters: LocalStoredCharacter[]) {
  return [...characters].sort(
    (a, b) => b.updatedAt.getTime() - a.updatedAt.getTime(),
  );
}

function emitCharacters(userId: string) {
  const listeners = characterListeners.get(userId);
  const recentListeners = recentCharacterListeners.get(userId);
  if (!listeners && !recentListeners) return;

  const characters = sortCharacters(charactersByUser.get(userId) ?? []);
  const projected = characters.map(projectCharacter);
  listeners?.forEach((listener) => listener(projected.map(clone)));
  recentListeners?.forEach(({ count, callback }) =>
    callback(projected.slice(0, Math.max(0, count)).map(clone)),
  );
}

function localAppearanceRevision(character: LocalStoredCharacter): LocalAppearanceRevision {
  const epoch = character.localAppearanceEpoch;
  // Existing sheets remain readable without a migration; full saves and new
  // documents always receive a fresh epoch, including after ID reuse.
  return { version: character.version, editEpoch: typeof epoch === "string" ? epoch : "legacy" };
}

function projectCharacter(character: LocalStoredCharacter): CharacterDocument {
  const { cardAppearance: raw, localAppearanceEpoch: _epoch, ...stored } = character;
  void _epoch;
  const cardAppearance = readStoredAppearance(raw);
  return projectCampaignVehicleFunding(
    { ...clone(stored), ...(cardAppearance === undefined ? {} : { cardAppearance }) },
    character.campaignVehicleFunding ?? [],
  );
}

function emitFolders(userId: string) {
  const listeners = folderListeners.get(userId);
  if (!listeners) return;

  const folders = [...(foldersByUser.get(userId) ?? [])]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(clone);
  listeners.forEach((listener) => listener(folders));
}

function createId(prefix: string) {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}-${crypto.randomUUID()}`;
  }

  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function preserveLocalCatalogLineage(
  before: CharacterData["assets"], next: CharacterData["assets"], allowNew: boolean,
): CharacterData["assets"] {
  const existing = new Map((before ?? []).map((asset) => [asset.id, asset]));
  return stripProjectedCampaignAssets(next)?.map((raw) => {
    const previous = existing.get(raw.id);
    const candidate = allowNew && parseEquipmentCatalogSource(raw.catalogSource);
    const source = previous ? parseEquipmentCatalogSource(previous.catalogSource)
      : candidate && equipmentCatalogSourceAllowed(candidate) ? candidate : undefined;
    return { ...withoutEquipmentCatalogSource(raw), ...(source ? { catalogSource: source } : {}) };
  });
}

function assertLocalAlternateVehicleChanges(
  current: LocalStoredCharacter,
  editedAssets: CharacterData["assets"],
) {
  if (editedAssets === undefined) return;
  const before = current.assets ?? [];
  const after = stripProjectedCampaignAssets(editedAssets) ?? [];
  const protectedBases = new Set(
    (current.campaignVehicleFunding ?? []).flatMap((entry) =>
      entry.role === "owner" ? [entry.vehicleAssetId, ...entry.groupAssetIds] : []),
  );
  for (const item of before) {
    for (const id of item.campaignVehicleCostShare?.groupAssetIds ?? []) protectedBases.add(id);
  }
  const protectedLinks = (assets: readonly CharacterAsset[]) =>
    assets.flatMap((asset) => {
      const baseId = asset.alternateVehicle?.baseVehicleAssetId;
      return baseId && protectedBases.has(baseId) ? [JSON.stringify([asset.id, baseId])] : [];
    }).sort();
  if (JSON.stringify(protectedLinks(before)) !== JSON.stringify(protectedLinks(after)))
    throw new Error("Não é possível mudar os alternativos de um veículo registrado na campanha.");
  const referencedBases = new Set(after.flatMap((item) =>
    item.alternateVehicle ? [item.alternateVehicle.baseVehicleAssetId] : []),
  );
  for (const baseId of referencedBases) {
    const issue = getNewDependentAlternateVehicleViolation(before, after, baseId);
    if (issue) throw new Error(issue);
  }
}

function mergeCharacter(
  current: LocalStoredCharacter,
  updates: Partial<CharacterData>,
): LocalStoredCharacter {
  const updateRecord = updates as Record<string, unknown>;
  const {
    campaignVehicleFunding: _clientFunding,
    awardedPowerPoints: _clientAwardedPowerPoints,
    catalogAssetOrigins: _hostedCatalogOrigins,
    ...safeUpdates
  } = updates as Partial<CharacterData> & {
    campaignVehicleFunding?: unknown;
    awardedPowerPoints?: unknown;
    catalogAssetOrigins?: unknown;
  };
  void _hostedCatalogOrigins;
  void _clientFunding;
  void _clientAwardedPowerPoints;
  const identityUpdates = updateRecord.identity as
    | Partial<CharacterDocument["identity"]>
    | undefined;
  const statusUpdates = updateRecord.status as
    | Partial<CharacterDocument["status"]>
    | undefined;
  const defenseUpdates = updateRecord.defenses as
    | Partial<NonNullable<CharacterDocument["defenses"]>>
    | undefined;
  const currentDefenses = current.defenses ?? {
    aparar: 0,
    esquiva: 0,
    fortitude: 0,
    resistencia: 0,
    vontade: 0,
  };

  const assets = safeUpdates.assets === undefined ? clone(current.assets)
    : preserveLocalCatalogLineage(current.assets, safeUpdates.assets, true);

  return {
    ...clone(current),
    ...clone(withoutUntrustedAppearance(safeUpdates)),
    assets,
    campaignVehicleFunding: clone(current.campaignVehicleFunding ?? []),
    identity: identityUpdates
      ? { ...clone(current.identity), ...clone(identityUpdates) }
      : clone(current.identity),
    status: statusUpdates
      ? { ...clone(current.status), ...clone(statusUpdates) }
      : clone(current.status),
    defenses: defenseUpdates
      ? ({ ...clone(currentDefenses), ...clone(defenseUpdates) } as NonNullable<
          CharacterDocument["defenses"]
        >)
      : clone(current.defenses),
  };
}

export class LocalCharacterRepository implements CharacterRepository {
  public readonly userId: string;

  constructor(userId: string) {
    this.userId = userId;
    ensureLoaded(userId);
  }

  private runCharacterWrite<T>(operation: () => T | Promise<T>): Promise<T> {
    return withLocalPowerPointGrantLock(async () => {
      this.refreshFromStorage();
      return operation();
    });
  }

  async saveCharacter(
    data: CharacterData,
    characterId?: string,
  ): Promise<string> {
    return this.runCharacterWrite(() =>
      this.saveCharacterUnlocked(data, characterId),
    );
  }

  private saveCharacterUnlocked(
    data: CharacterData,
    characterId?: string,
  ): string {
    const characters = charactersByUser.get(this.userId) ?? [];
    const id = characterId ?? createId("character");
    const current = characters.find((character) => character.id === id);
    if (current) assertLocalAlternateVehicleChanges(current, data.assets);
    const now = new Date();
    const cardAppearance = current?.cardAppearance;
    const character: LocalStoredCharacter = {
      ...hydrateCharacterEconomy(clone(withoutUntrustedAppearance(data))),
      ...(cardAppearance === undefined ? {} : { cardAppearance: clone(cardAppearance) }),
      localAppearanceEpoch: createId("appearance-epoch"),
      id,
      userId: this.userId,
      createdAt: current?.createdAt ?? data.createdAt ?? now,
      updatedAt: now,
      version: current?.version ?? data.version ?? 1,
      adminHidden: data.adminHidden ?? false,
      assets: preserveLocalCatalogLineage(current?.assets, data.assets, false),
      campaignVehicleFunding: clone(current?.campaignVehicleFunding ?? []),
      awardedPowerPoints: current?.awardedPowerPoints ?? 0,
    };

    const nextCharacters = characters.filter((item) => item.id !== id);
    nextCharacters.push(character);
    writeStorage(
      storageKey(CHARACTERS_STORAGE_PREFIX, this.userId),
      nextCharacters,
    );
    charactersByUser.set(this.userId, nextCharacters);
    emitCharacters(this.userId);
    return id;
  }

  async importCharacterPack(
    plan: CharacterImportPlan,
  ): Promise<CharacterImportResult> {
    return this.runCharacterWrite(() => this.importCharacterPackUnlocked(plan));
  }

  private async importCharacterPackUnlocked(
    plan: CharacterImportPlan,
  ): Promise<CharacterImportResult> {
    const now = new Date();
    const folderIds = new Map<string, string>();
    const remaining = new Map(
      plan.folders.map((folder) => [folder.key, folder]),
    );
    const importedFolders: Folder[] = [];

    while (remaining.size > 0) {
      const folder = [...remaining.values()].find(
        (candidate) =>
          candidate.parentKey === null || !remaining.has(candidate.parentKey),
      );
      if (!folder || (folder.parentKey && !folderIds.has(folder.parentKey))) {
        throw new Error("Invalid import plan folder hierarchy");
      }
      const id = createId("folder");
      folderIds.set(folder.key, id);
      importedFolders.push({
        id,
        name: folder.name,
        parentId: folder.parentKey ? folderIds.get(folder.parentKey) : null,
        createdAt: now,
        updatedAt: now,
        adminHidden: false,
      });
      remaining.delete(folder.key);
    }

    const importedCharacters = plan.characters.map((character) => {
      const folderId = character.folderKey
        ? folderIds.get(character.folderKey)
        : undefined;
      if (character.folderKey && !folderId) {
        throw new Error("Invalid import plan character folder");
      }
      const references = createPowerReferences();
      const powers = remapImportedPowers(
        character.data.powers ?? [],
        createId,
        references,
      );
      const assets = remapImportedAssets(character.data.assets, references.powerIds);
      const { campaignVehicleFunding: _campaignFunding, ...importedData } =
        character.data;
      void _campaignFunding;
      return {
        ...hydrateCharacterEconomy(clone(withoutUntrustedAppearance(importedData))),
        localAppearanceEpoch: createId("appearance-epoch"),
        id: createId("character"),
        userId: this.userId,
        createdAt: now,
        updatedAt: now,
        version: 1,
        adminHidden: false,
        identity: sanitizeImportedIdentity(
          normalizeIdentity(clone(character.data.identity)),
        ),
        powers,
        advantages: rekeyPowerAdvantages(importedData.advantages ?? [], references),
        ...(assets === undefined
          ? {}
          : { assets: stripProjectedCampaignAssets(assets)?.map(withoutEquipmentCatalogSource) }),
        campaignVehicleFunding: [],
        awardedPowerPoints: 0,
        folderId,
      } as LocalStoredCharacter;
    });
    const nextFolders = [
      ...(foldersByUser.get(this.userId) ?? []),
      ...importedFolders,
    ];
    const nextCharacters = [
      ...(charactersByUser.get(this.userId) ?? []),
      ...importedCharacters,
    ];

    writeStorageTransaction([
      [storageKey(FOLDERS_STORAGE_PREFIX, this.userId), nextFolders],
      [storageKey(CHARACTERS_STORAGE_PREFIX, this.userId), nextCharacters],
    ]);
    foldersByUser.set(this.userId, nextFolders);
    charactersByUser.set(this.userId, nextCharacters);
    emitFolders(this.userId);
    emitCharacters(this.userId);

    return {
      characterIds: importedCharacters.map((character) => character.id),
      folderIds: Object.fromEntries(folderIds),
    };
  }

  async getCharacter(characterId: string): Promise<CharacterDocument | null> {
    return this.readCharacterSnapshot(characterId);
  }

  readCharacterSnapshot(characterId: string): CharacterDocument | null {
    this.applyLocalPowerPointBalances();
    const character = charactersByUser
      .get(this.userId)
      ?.find((item) => item.id === characterId);
    return character ? projectCharacter(character) : null;
  }

  refreshFromStorage(): void {
    if (canUseStorage()) {
      const savedCharacters = readStorage<unknown[]>(
        storageKey(CHARACTERS_STORAGE_PREFIX, this.userId),
      );
      if (savedCharacters) {
        charactersByUser.set(
          this.userId,
          savedCharacters
            .map(reviveCharacter)
            .filter(
              (character): character is LocalStoredCharacter => character !== null,
            ),
        );
      }
      const savedFolders = readStorage<unknown[]>(
        storageKey(FOLDERS_STORAGE_PREFIX, this.userId),
      );
      if (savedFolders) {
        foldersByUser.set(
          this.userId,
          savedFolders
            .map(reviveFolder)
            .filter((folder): folder is Folder => folder !== null),
        );
      }
    }
    this.applyLocalPowerPointBalances();
  }

  private applyLocalPowerPointBalances(): void {
    const grantState = tryReadLocalPowerPointGrantState();
    if (!grantState) return;
    charactersByUser.set(
      this.userId,
      (charactersByUser.get(this.userId) ?? []).map((character) => {
        const balance = getLocalPowerPointBalance(
          grantState,
          this.userId,
          character.id,
        );
        return balance === undefined
          ? character
          : { ...character, awardedPowerPoints: balance };
      }),
    );
  }

  async listCharacters(): Promise<CharacterDocument[]> {
    this.applyLocalPowerPointBalances();
    return sortCharacters(charactersByUser.get(this.userId) ?? []).map(
      projectCharacter,
    );
  }

  getCardAppearanceRevision(characterId: string): LocalAppearanceRevision | undefined {
    this.refreshFromStorage();
    const current = charactersByUser.get(this.userId)?.find((item) => item.id === characterId);
    return current?.userId === this.userId ? localAppearanceRevision(current) : undefined;
  }

  /** Local revision plus an epoch fence retained independently of old full-save version rules. */
  async changeCardAppearance(characterId: string, expected: LocalAppearanceRevision, submission: string | null) {
    return this.runCharacterWrite(() => {
      const characters = charactersByUser.get(this.userId) ?? [];
      const current = characters.find((item) => item.id === characterId);
      if (!current || current.userId !== this.userId) return { kind: "unavailable" as const };
      if (expected.editEpoch !== localAppearanceRevision(current).editEpoch) {
        return { kind: "conflict" as const, version: current.version };
      }
      const decision = decideAppearanceChange(current, this.userId, expected.version, submission);
      if (decision.kind !== "set" && decision.kind !== "reset") return decision;

      const next = { ...current, version: decision.nextVersion, updatedAt: new Date() };
      if (decision.kind === "set") next.cardAppearance = decision.value;
      else delete next.cardAppearance;
      const records = characters.map((item) => item.id === characterId ? next : item);
      writeStorage(storageKey(CHARACTERS_STORAGE_PREFIX, this.userId), records);
      charactersByUser.set(this.userId, records);
      emitCharacters(this.userId);
      return { kind: "saved" as const, ...localAppearanceRevision(next) };
    });
  }

  async updateCharacter(
    characterId: string,
    updates: Partial<CharacterData>,
    options?: { baseVersion?: number },
  ): Promise<UpdateResult> {
    return this.runCharacterWrite(() =>
      this.updateCharacterUnlocked(characterId, updates, options),
    );
  }

  private updateCharacterUnlocked(
    characterId: string,
    updates: Partial<CharacterData>,
    options?: { baseVersion?: number },
  ): UpdateResult {
    const characters = charactersByUser.get(this.userId) ?? [];
    const current = characters.find(
      (character) => character.id === characterId,
    );
    if (!current) throw new Error("Document does not exist");

    if (
      typeof options?.baseVersion === "number" &&
      options.baseVersion !== current.version
    ) {
      return { success: false, conflict: projectCharacter(current) };
    }

    assertLocalAlternateVehicleChanges(current, updates.assets);
    const updated: LocalStoredCharacter = {
      ...mergeCharacter(current, updates),
      updatedAt: new Date(),
      version: current.version + 1,
    };
    const nextCharacters = characters.map((character) =>
      character.id === characterId ? updated : character,
    );
    writeStorage(
      storageKey(CHARACTERS_STORAGE_PREFIX, this.userId),
      nextCharacters,
    );
    charactersByUser.set(this.userId, nextCharacters);
    emitCharacters(this.userId);
    return { success: true, newVersion: updated.version };
  }

  async patchCharacter(
    characterId: string,
    updates: Partial<CharacterData>,
  ): Promise<void> {
    await this.updateCharacter(characterId, updates);
  }

  async deleteCharacter(characterId: string): Promise<void> {
    return this.runCharacterWrite(() =>
      this.deleteCharacterUnlocked(characterId),
    );
  }

  private async deleteCharacterUnlocked(characterId: string): Promise<void> {
    const characters = charactersByUser.get(this.userId) ?? [];
    const nextCharacters = characters.filter(
      (character) => character.id !== characterId,
    );
    writeStorage(
      storageKey(CHARACTERS_STORAGE_PREFIX, this.userId),
      nextCharacters,
    );
    charactersByUser.set(this.userId, nextCharacters);
    if (lastSelectedByUser.get(this.userId) === characterId) {
      await this.setLastSelectedCharacter("");
    }
    emitCharacters(this.userId);
  }

  onCharactersChange(
    callback: (characters: CharacterDocument[]) => void,
    _onError?: (error: Error) => void,
  ): Unsubscribe {
    const listeners = characterListeners.get(this.userId) ?? new Set();
    characterListeners.set(this.userId, listeners);
    listeners.add(callback);
    queueMicrotask(() => {
      if (listeners.has(callback)) void this.listCharacters().then(callback);
    });
    return () => listeners.delete(callback);
  }

  onRecentCharactersChange(
    count: number,
    callback: (characters: CharacterDocument[]) => void,
    _onError?: (error: Error) => void,
  ): Unsubscribe {
    const listeners = recentCharacterListeners.get(this.userId) ?? new Set();
    recentCharacterListeners.set(this.userId, listeners);
    const listener = { count, callback };
    listeners.add(listener);
    queueMicrotask(() => {
      if (listeners.has(listener)) {
        const recent = sortCharacters(charactersByUser.get(this.userId) ?? [])
          .slice(0, Math.max(0, count))
          .map(projectCharacter);
        callback(recent);
      }
    });
    return () => listeners.delete(listener);
  }

  onCharacterChange(
    characterId: string,
    callback: (character: CharacterDocument | null) => void,
  ): Unsubscribe {
    const listener = (characters: CharacterDocument[]) =>
      callback(
        characters.find((character) => character.id === characterId) ?? null,
      );
    const listeners = characterListeners.get(this.userId) ?? new Set();
    characterListeners.set(this.userId, listeners);
    listeners.add(listener);
    queueMicrotask(() => {
      if (listeners.has(listener))
        void this.getCharacter(characterId).then(callback);
    });
    return () => listeners.delete(listener);
  }

  async setLastSelectedCharacter(characterId: string): Promise<void> {
    const value = characterId || null;
    lastSelectedByUser.set(this.userId, value);
    if (canUseStorage()) {
      if (value) {
        localStorage.setItem(
          storageKey(LAST_SELECTED_STORAGE_PREFIX, this.userId),
          value,
        );
      } else {
        localStorage.removeItem(
          storageKey(LAST_SELECTED_STORAGE_PREFIX, this.userId),
        );
      }
    }
  }

  async getLastSelectedCharacterId(): Promise<string | null> {
    return lastSelectedByUser.get(this.userId) ?? null;
  }

  async createFolder(
    name: string,
    parentId: string | null = null,
  ): Promise<string> {
    return this.runCharacterWrite(() => {
      const folders = foldersByUser.get(this.userId) ?? [];
      const id = createId("folder");
      const now = new Date();
      const nextFolders = [
        ...folders,
        { id, name, parentId, createdAt: now, updatedAt: now },
      ];
      writeStorage(
        storageKey(FOLDERS_STORAGE_PREFIX, this.userId),
        nextFolders,
      );
      foldersByUser.set(this.userId, nextFolders);
      emitFolders(this.userId);
      return id;
    });
  }

  async updateFolder(folderId: string, name: string): Promise<void> {
    return this.runCharacterWrite(() => {
      const folders = foldersByUser.get(this.userId) ?? [];
      const nextFolders = folders.map((folder) =>
        folder.id === folderId
          ? { ...folder, name, updatedAt: new Date() }
          : folder,
      );
      writeStorage(
        storageKey(FOLDERS_STORAGE_PREFIX, this.userId),
        nextFolders,
      );
      foldersByUser.set(this.userId, nextFolders);
      emitFolders(this.userId);
    });
  }

  async deleteFolder(folderId: string): Promise<void> {
    return this.runCharacterWrite(() => this.deleteFolderUnlocked(folderId));
  }

  private deleteFolderUnlocked(folderId: string): void {
    const folders = foldersByUser.get(this.userId) ?? [];
    const characters = charactersByUser.get(this.userId) ?? [];
    const nextFolders = folders.filter((folder) => folder.id !== folderId);
    const nextCharacters = characters.map((character) =>
      character.folderId === folderId
        ? { ...character, folderId: undefined }
        : character,
    );
    writeStorageTransaction([
      [storageKey(FOLDERS_STORAGE_PREFIX, this.userId), nextFolders],
      [storageKey(CHARACTERS_STORAGE_PREFIX, this.userId), nextCharacters],
    ]);
    foldersByUser.set(this.userId, nextFolders);
    charactersByUser.set(this.userId, nextCharacters);
    emitFolders(this.userId);
    emitCharacters(this.userId);
  }

  async listFolders(): Promise<Folder[]> {
    return [...(foldersByUser.get(this.userId) ?? [])]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(clone);
  }

  async moveCharacterToFolder(
    characterId: string,
    folderId: string | null,
  ): Promise<void> {
    await this.patchCharacter(characterId, { folderId: folderId ?? undefined });
  }

  onFoldersChange(
    callback: (folders: Folder[]) => void,
    _onError?: (error: Error) => void,
  ): Unsubscribe {
    const listeners = folderListeners.get(this.userId) ?? new Set();
    folderListeners.set(this.userId, listeners);
    listeners.add(callback);
    queueMicrotask(() => {
      if (listeners.has(callback)) void this.listFolders().then(callback);
    });
    return () => listeners.delete(callback);
  }

  async setFolderAdminHidden(folderId: string, hidden: boolean): Promise<void> {
    return this.runCharacterWrite(() => {
      const folders = foldersByUser.get(this.userId) ?? [];
      const nextFolders = folders.map((folder) =>
        folder.id === folderId
          ? { ...folder, adminHidden: hidden, updatedAt: new Date() }
          : folder,
      );
      writeStorage(
        storageKey(FOLDERS_STORAGE_PREFIX, this.userId),
        nextFolders,
      );
      foldersByUser.set(this.userId, nextFolders);
      emitFolders(this.userId);
    });
  }
}

export interface LocalCampaignCharacterChange {
  userId: string;
  characterId: string;
  updates: Partial<CharacterData>;
}

/** Commits campaign state and all affected local character records in one storage transaction. */
export function commitLocalCampaignTransaction(input: {
  storageKey: string;
  campaignState: unknown;
  characterChanges: readonly LocalCampaignCharacterChange[];
}): void {
  const mergedChanges = new Map<string, LocalCampaignCharacterChange>();
  for (const change of input.characterChanges) {
    const key = campaignPowerPointRecipientKey(
      change.userId,
      change.characterId,
    );
    const existing = mergedChanges.get(key);
    mergedChanges.set(key, {
      ...change,
      updates: { ...existing?.updates, ...change.updates },
    });
  }

  const nextByUser = new Map<string, LocalStoredCharacter[]>();
  for (const change of mergedChanges.values()) {
    ensureLoaded(change.userId);
    const existing = nextByUser.get(change.userId) ?? [
      ...(charactersByUser.get(change.userId) ?? []),
    ];
    const current = existing.find(
      (character) => character.id === change.characterId,
    );
    if (!current) {
      throw new Error("Um personagem ligado à campanha não foi encontrado.");
    }
    const updated = mergeCharacter(current, change.updates);
    if (Object.hasOwn(change.updates, "campaignVehicleFunding")) {
      updated.campaignVehicleFunding = clone(
        change.updates.campaignVehicleFunding ?? [],
      );
    }
    updated.version = current.version + 1;
    updated.updatedAt = new Date();
    nextByUser.set(
      change.userId,
      existing.map((character) =>
        character.id === updated.id ? updated : character,
      ),
    );
  }

  const entries: Array<[string, unknown]> = [
    [input.storageKey, input.campaignState],
    ...[...nextByUser].map(
      ([userId, characters]) =>
        [storageKey(CHARACTERS_STORAGE_PREFIX, userId), characters] as [
          string,
          unknown,
        ],
    ),
  ];
  writeStorageTransaction(entries);
  for (const [userId, characters] of nextByUser) {
    charactersByUser.set(userId, characters);
  }
  nextByUser.forEach((_characters, userId) => emitCharacters(userId));
}

export function notifyLocalPowerPointGrantStateChanged(
  userIds: readonly string[],
): void {
  for (const userId of new Set(userIds)) {
    const repository = new LocalCharacterRepository(userId);
    repository.refreshFromStorage();
    emitCharacters(userId);
  }
}
