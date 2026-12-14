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
import { isLocalMode } from "@/lib/runtime-mode";
import { LocalCharacterRepository } from "./local-character-repo";

type Unsubscribe = () => void;

/**
 * Mantém o Firestore fora do bundle inicial do dashboard.
 * O repositório real só é importado quando uma operação de dados é solicitada.
 */
export class LazyCharacterRepository implements CharacterRepository {
  public readonly userId: string;
  private repositoryPromise: Promise<CharacterRepository> | null = null;

  constructor(userId: string) {
    this.userId = userId;
  }

  private getRepository(): Promise<CharacterRepository> {
    if (!this.repositoryPromise) {
      this.repositoryPromise = isLocalMode
        ? Promise.resolve(new LocalCharacterRepository(this.userId))
        : import("./character-repo").then(
            ({ FirebaseCharacterRepository }) =>
              new FirebaseCharacterRepository(this.userId),
          );
    }

    return this.repositoryPromise;
  }

  private subscribe(
    setup: (repository: CharacterRepository) => Unsubscribe,
    onError?: (error: Error) => void,
  ): Unsubscribe {
    let active = true;
    let unsubscribe: Unsubscribe = () => {};

    void this.getRepository()
      .then((repository) => {
        if (active) unsubscribe = setup(repository);
      })
      .catch((error: unknown) => {
        if (active) {
          onError?.(error instanceof Error ? error : new Error(String(error)));
        }
      });

    return () => {
      active = false;
      unsubscribe();
    };
  }

  saveCharacter(data: CharacterData, characterId?: string): Promise<string> {
    return this.getRepository().then((repository) =>
      repository.saveCharacter(data, characterId),
    );
  }

  getCharacter(characterId: string): Promise<CharacterDocument | null> {
    return this.getRepository().then((repository) =>
      repository.getCharacter(characterId),
    );
  }

  listCharacters(): Promise<CharacterDocument[]> {
    return this.getRepository().then((repository) =>
      repository.listCharacters(),
    );
  }

  updateCharacter(
    characterId: string,
    updates: Partial<CharacterData>,
    options?: { baseVersion?: number },
  ): Promise<UpdateResult> {
    return this.getRepository().then((repository) =>
      repository.updateCharacter(characterId, updates, options),
    );
  }

  patchCharacter(
    characterId: string,
    updates: Partial<CharacterData>,
  ): Promise<void> {
    return this.getRepository().then((repository) =>
      repository.patchCharacter(characterId, updates),
    );
  }

  deleteCharacter(characterId: string): Promise<void> {
    return this.getRepository().then((repository) =>
      repository.deleteCharacter(characterId),
    );
  }

  onCharactersChange(
    callback: (characters: CharacterDocument[]) => void,
    onError?: (error: Error) => void,
  ): Unsubscribe {
    return this.subscribe(
      (repository) => repository.onCharactersChange(callback, onError),
      onError,
    );
  }

  onRecentCharactersChange(
    count: number,
    callback: (characters: CharacterDocument[]) => void,
    onError?: (error: Error) => void,
  ): Unsubscribe {
    return this.subscribe(
      (repository) =>
        repository.onRecentCharactersChange(count, callback, onError),
      onError,
    );
  }

  onCharacterChange(
    characterId: string,
    callback: (character: CharacterDocument | null) => void,
    onError?: (error: Error) => void,
  ): Unsubscribe {
    return this.subscribe((repository) =>
      repository.onCharacterChange(characterId, callback, onError),
      onError,
    );
  }

  setLastSelectedCharacter(characterId: string): Promise<void> {
    return this.getRepository().then((repository) =>
      repository.setLastSelectedCharacter(characterId),
    );
  }

  getLastSelectedCharacterId(): Promise<string | null> {
    return this.getRepository().then((repository) =>
      repository.getLastSelectedCharacterId(),
    );
  }

  createFolder(name: string, parentId?: string | null): Promise<string> {
    return this.getRepository().then((repository) =>
      repository.createFolder(name, parentId),
    );
  }

  updateFolder(folderId: string, name: string): Promise<void> {
    return this.getRepository().then((repository) =>
      repository.updateFolder(folderId, name),
    );
  }

  deleteFolder(folderId: string): Promise<void> {
    return this.getRepository().then((repository) =>
      repository.deleteFolder(folderId),
    );
  }

  listFolders(): Promise<Folder[]> {
    return this.getRepository().then((repository) => repository.listFolders());
  }

  moveCharacterToFolder(
    characterId: string,
    folderId: string | null,
  ): Promise<void> {
    return this.getRepository().then((repository) =>
      repository.moveCharacterToFolder(characterId, folderId),
    );
  }

  onFoldersChange(
    callback: (folders: Folder[]) => void,
    onError?: (error: Error) => void,
  ): Unsubscribe {
    return this.subscribe(
      (repository) => repository.onFoldersChange(callback, onError),
      onError,
    );
  }

  setFolderAdminHidden(folderId: string, hidden: boolean): Promise<void> {
    return this.getRepository().then((repository) =>
      repository.setFolderAdminHidden(folderId, hidden),
    );
  }

  importCharacterPack(
    plan: CharacterImportPlan,
  ): Promise<CharacterImportResult> {
    return this.getRepository().then((repository) =>
      repository.importCharacterPack(plan),
    );
  }
}
