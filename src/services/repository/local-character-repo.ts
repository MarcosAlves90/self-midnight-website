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

const charactersByUser = new Map<string, CharacterDocument[]>();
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

  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Persistência em memória continua disponível quando o storage está cheio
    // ou bloqueado pelo navegador.
  }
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

function reviveCharacter(value: unknown): CharacterDocument | null {
  if (!value || typeof value !== "object") return null;

  const character = hydrateCharacterEconomy(clone(value as CharacterDocument));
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
          (character): character is CharacterDocument => character !== null,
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

function sortCharacters(characters: CharacterDocument[]) {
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

function projectCharacter(character: CharacterDocument): CharacterDocument {
  return projectCampaignVehicleFunding(
    clone(character),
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

function mergeCharacter(
  current: CharacterDocument,
  updates: Partial<CharacterData>,
): CharacterDocument {
  const updateRecord = updates as Record<string, unknown>;
  const {
    campaignVehicleFunding: _clientFunding,
    awardedPowerPoints: _clientAwardedPowerPoints,
    ...safeUpdates
  } = updates as Partial<CharacterData> & {
    campaignVehicleFunding?: unknown;
    awardedPowerPoints?: unknown;
  };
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

  return {
    ...clone(current),
    ...clone(safeUpdates),
    assets:
      safeUpdates.assets === undefined
        ? clone(current.assets)
        : stripProjectedCampaignAssets(safeUpdates.assets),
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

  async saveCharacter(
    data: CharacterData,
    characterId?: string,
  ): Promise<string> {
    const characters = charactersByUser.get(this.userId) ?? [];
    const id = characterId ?? createId("character");
    const current = characters.find((character) => character.id === id);
    const now = new Date();
    const character: CharacterDocument = {
      ...hydrateCharacterEconomy(clone(data)),
      id,
      userId: this.userId,
      createdAt: current?.createdAt ?? data.createdAt ?? now,
      updatedAt: now,
      version: current?.version ?? data.version ?? 1,
      adminHidden: data.adminHidden ?? false,
      assets: stripProjectedCampaignAssets(data.assets),
      campaignVehicleFunding: clone(current?.campaignVehicleFunding ?? []),
      awardedPowerPoints: current?.awardedPowerPoints ?? 0,
    };

    const nextCharacters = characters.filter((item) => item.id !== id);
    nextCharacters.push(character);
    charactersByUser.set(this.userId, nextCharacters);
    writeStorage(
      storageKey(CHARACTERS_STORAGE_PREFIX, this.userId),
      nextCharacters,
    );
    emitCharacters(this.userId);
    return id;
  }

  async importCharacterPack(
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
      const powerIdMap = new Map<string, string>();
      const powers = remapImportedPowers(
        character.data.powers ?? [],
        createId,
        powerIdMap,
      );
      const assets = remapImportedAssets(character.data.assets, powerIdMap);
      const { campaignVehicleFunding: _campaignFunding, ...importedData } =
        character.data;
      void _campaignFunding;
      return {
        ...hydrateCharacterEconomy(clone(importedData)),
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
        ...(assets === undefined
          ? {}
          : { assets: stripProjectedCampaignAssets(assets) }),
        campaignVehicleFunding: [],
        folderId,
      } as CharacterDocument;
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
    const character = charactersByUser
      .get(this.userId)
      ?.find((item) => item.id === characterId);
    return character ? projectCharacter(character) : null;
  }

  refreshFromStorage(): void {
    if (!canUseStorage()) return;
    const savedCharacters = readStorage<unknown[]>(
      storageKey(CHARACTERS_STORAGE_PREFIX, this.userId),
    );
    if (!savedCharacters) return;
    charactersByUser.set(
      this.userId,
      savedCharacters
        .map(reviveCharacter)
        .filter(
          (character): character is CharacterDocument => character !== null,
        ),
    );
  }

  async listCharacters(): Promise<CharacterDocument[]> {
    return sortCharacters(charactersByUser.get(this.userId) ?? []).map(
      projectCharacter,
    );
  }

  async updateCharacter(
    characterId: string,
    updates: Partial<CharacterData>,
    options?: { baseVersion?: number },
  ): Promise<UpdateResult> {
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

    const updated: CharacterDocument = {
      ...mergeCharacter(current, updates),
      updatedAt: new Date(),
      version: current.version + 1,
    };
    charactersByUser.set(
      this.userId,
      characters.map((character) =>
        character.id === characterId ? updated : character,
      ),
    );
    writeStorage(
      storageKey(CHARACTERS_STORAGE_PREFIX, this.userId),
      charactersByUser.get(this.userId),
    );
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
    const characters = charactersByUser.get(this.userId) ?? [];
    charactersByUser.set(
      this.userId,
      characters.filter((character) => character.id !== characterId),
    );
    writeStorage(
      storageKey(CHARACTERS_STORAGE_PREFIX, this.userId),
      charactersByUser.get(this.userId),
    );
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
    const folders = foldersByUser.get(this.userId) ?? [];
    const id = createId("folder");
    const now = new Date();
    folders.push({ id, name, parentId, createdAt: now, updatedAt: now });
    foldersByUser.set(this.userId, folders);
    writeStorage(storageKey(FOLDERS_STORAGE_PREFIX, this.userId), folders);
    emitFolders(this.userId);
    return id;
  }

  async updateFolder(folderId: string, name: string): Promise<void> {
    const folders = foldersByUser.get(this.userId) ?? [];
    foldersByUser.set(
      this.userId,
      folders.map((folder) =>
        folder.id === folderId
          ? { ...folder, name, updatedAt: new Date() }
          : folder,
      ),
    );
    writeStorage(
      storageKey(FOLDERS_STORAGE_PREFIX, this.userId),
      foldersByUser.get(this.userId),
    );
    emitFolders(this.userId);
  }

  async deleteFolder(folderId: string): Promise<void> {
    const folders = foldersByUser.get(this.userId) ?? [];
    foldersByUser.set(
      this.userId,
      folders.filter((folder) => folder.id !== folderId),
    );
    writeStorage(
      storageKey(FOLDERS_STORAGE_PREFIX, this.userId),
      foldersByUser.get(this.userId),
    );

    const characters = charactersByUser.get(this.userId) ?? [];
    charactersByUser.set(
      this.userId,
      characters.map((character) =>
        character.folderId === folderId
          ? { ...character, folderId: undefined }
          : character,
      ),
    );
    writeStorage(
      storageKey(CHARACTERS_STORAGE_PREFIX, this.userId),
      charactersByUser.get(this.userId),
    );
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
    const folders = foldersByUser.get(this.userId) ?? [];
    foldersByUser.set(
      this.userId,
      folders.map((folder) =>
        folder.id === folderId
          ? { ...folder, adminHidden: hidden, updatedAt: new Date() }
          : folder,
      ),
    );
    writeStorage(
      storageKey(FOLDERS_STORAGE_PREFIX, this.userId),
      foldersByUser.get(this.userId),
    );
    emitFolders(this.userId);
  }
}

export interface LocalCampaignCharacterChange {
  userId: string;
  characterId: string;
  updates: Partial<CharacterData>;
  awardedPowerPointsDelta?: number;
  awardedPowerPointsSnapshot?: {
    balanceBefore: number;
    balanceAfter: number;
  };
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

  const nextByUser = new Map<string, CharacterDocument[]>();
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
    if (change.awardedPowerPointsDelta !== undefined) {
      if (
        !Number.isSafeInteger(change.awardedPowerPointsDelta) ||
        change.awardedPowerPointsDelta <= 0
      ) {
        throw new Error("A concessão precisa ser um inteiro positivo.");
      }
      const balanceBefore = current.awardedPowerPoints ?? 0;
      const balanceAfter = balanceBefore + change.awardedPowerPointsDelta;
      if (
        !Number.isSafeInteger(balanceBefore) ||
        balanceBefore < 0 ||
        !Number.isSafeInteger(balanceAfter)
      ) {
        throw new Error(
          "O saldo do personagem não pode ser atualizado com segurança.",
        );
      }
      updated.awardedPowerPoints = balanceAfter;
      if (change.awardedPowerPointsSnapshot) {
        change.awardedPowerPointsSnapshot.balanceBefore = balanceBefore;
        change.awardedPowerPointsSnapshot.balanceAfter = balanceAfter;
      }
    }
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
