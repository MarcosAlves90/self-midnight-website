import {
  applyEncounterEvent,
  assertEncounterEventAuthorized,
  type EncounterEvent,
} from "@/modules/encounter-state";
import {
  createEncounterDocument,
  type CreateEncounterInput,
  type EncounterDocument,
  type EncounterRepository,
  type EncounterUnsubscribe,
} from "./encounter-repo";

const STORAGE_KEY = "midnight-local-encounters";

interface EncounterListener {
  userId: string;
  isAdministrator: boolean;
  callback: (encounters: EncounterDocument[]) => void;
}

const encountersById = new Map<string, EncounterDocument>();
const listeners = new Set<EncounterListener>();
let storageLoaded = false;
let storageListenerAttached = false;

function canUseStorage(): boolean {
  return typeof window !== "undefined" && typeof localStorage !== "undefined";
}

function clone<T>(value: T): T {
  if (typeof structuredClone === "function") return structuredClone(value);
  return JSON.parse(JSON.stringify(value)) as T;
}

function createId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `encounter-${crypto.randomUUID()}`;
  }
  return `encounter-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function readStorage(): EncounterDocument[] {
  if (!canUseStorage()) return [];

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Array<
      EncounterDocument & {
        createdAt: string;
        updatedAt: string;
      }
    >;
    return parsed.map((document) => ({
      ...document,
      createdAt: new Date(document.createdAt),
      updatedAt: new Date(document.updatedAt),
    }));
  } catch {
    return [];
  }
}

function persist(): void {
  if (!canUseStorage()) return;
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([...encountersById.values()]),
    );
  } catch {
    // A memória continua sendo a fonte local quando o storage está indisponível.
  }
}

function emit(): void {
  const documents = [...encountersById.values()].sort(
    (left, right) => right.updatedAt.getTime() - left.updatedAt.getTime(),
  );

  for (const listener of listeners) {
    listener.callback(
      documents
        .filter(
          (document) =>
            listener.isAdministrator ||
            document.adminId === listener.userId ||
            document.participantUserIds.includes(listener.userId),
        )
        .map(clone),
    );
  }
}

function ensureStorageLoaded(): void {
  if (!storageLoaded) {
    storageLoaded = true;
    for (const document of readStorage()) {
      encountersById.set(document.id, document);
    }
  }

  if (canUseStorage() && !storageListenerAttached) {
    storageListenerAttached = true;
    window.addEventListener("storage", (event) => {
      if (event.key !== STORAGE_KEY) return;
      storageLoaded = false;
      encountersById.clear();
      ensureStorageLoaded();
      emit();
    });
  }
}

export class LocalEncounterRepository implements EncounterRepository {
  constructor(
    public readonly userId: string,
    public readonly isAdministrator: boolean,
  ) {
    if (!userId.trim()) throw new Error("usuário do encontro é obrigatório");
    ensureStorageLoaded();
  }

  async createEncounter(
    input: CreateEncounterInput,
  ): Promise<EncounterDocument> {
    if (!this.isAdministrator) {
      throw new Error("somente um administrador pode criar um encontro");
    }

    const document = createEncounterDocument(input, createId(), this.userId);
    encountersById.set(document.id, document);
    persist();
    emit();
    return clone(document);
  }

  onAvailableEncounters(
    callback: (encounters: EncounterDocument[]) => void,
    _onError?: (error: Error) => void,
  ): EncounterUnsubscribe {
    const listener: EncounterListener = {
      userId: this.userId,
      isAdministrator: this.isAdministrator,
      callback,
    };
    listeners.add(listener);
    queueMicrotask(() => {
      if (listeners.has(listener)) emit();
    });
    return () => listeners.delete(listener);
  }

  async applyEvent(
    encounterId: string,
    event: EncounterEvent,
  ): Promise<EncounterDocument> {
    const current = encountersById.get(encounterId);
    if (!current) throw new Error("encontro não encontrado");

    assertEncounterEventAuthorized({
      actorId: this.userId,
      isAdministrator: this.isAdministrator,
      adminId: current.adminId,
      participantUserIds: current.participantUserIds,
      state: current.state,
      event,
    });

    const nextState = applyEncounterEvent(current.state, event).state;
    const updated: EncounterDocument = {
      ...current,
      state: nextState,
      version: current.version + 1,
      updatedAt: new Date(),
    };
    encountersById.set(encounterId, updated);
    persist();
    emit();
    return clone(updated);
  }
}

export function resetLocalEncounterRepositoryForTests(): void {
  encountersById.clear();
  listeners.clear();
  storageLoaded = false;
  if (canUseStorage()) localStorage.removeItem(STORAGE_KEY);
}
