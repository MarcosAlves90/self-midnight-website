import type { Note, NoteFolder } from "./note-service";

type Unsubscribe = () => void;
type NoteListener = (notes: Note[]) => void;
type FolderListener = (folders: NoteFolder[]) => void;

const NOTES_STORAGE_PREFIX = "midnight-local-notes:";
const FOLDERS_STORAGE_PREFIX = "midnight-local-note-folders:";

const notesByUser = new Map<string, Note[]>();
const foldersByUser = new Map<string, NoteFolder[]>();
const noteListeners = new Map<string, Set<NoteListener>>();
const folderListeners = new Map<string, Set<FolderListener>>();

function canUseStorage() {
  return typeof window !== "undefined" && typeof localStorage !== "undefined";
}

function clone<T>(value: T): T {
  if (typeof structuredClone === "function") return structuredClone(value);
  return JSON.parse(JSON.stringify(value)) as T;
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
    // O cache em memória continua funcionando se o storage estiver indisponível.
  }
}

function createId(prefix: string) {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}-${crypto.randomUUID()}`;
  }

  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function ensureLoaded(userId: string) {
  if (!notesByUser.has(userId)) {
    const savedNotes = readStorage<Note[]>(
      storageKey(NOTES_STORAGE_PREFIX, userId),
    );
    notesByUser.set(
      userId,
      (savedNotes ?? []).map((note) => ({
        ...note,
        createdAt: new Date(note.createdAt),
        updatedAt: new Date(note.updatedAt),
      })),
    );
  }

  if (!foldersByUser.has(userId)) {
    const savedFolders = readStorage<NoteFolder[]>(
      storageKey(FOLDERS_STORAGE_PREFIX, userId),
    );
    foldersByUser.set(
      userId,
      (savedFolders ?? []).map((folder) => ({
        ...folder,
        createdAt: new Date(folder.createdAt),
        updatedAt: new Date(folder.updatedAt),
      })),
    );
  }
}

function listenerKey(userId: string, characterId: string) {
  return `${userId}:${characterId}`;
}

function notesFor(userId: string, characterId: string) {
  return [...(notesByUser.get(userId) ?? [])]
    .filter((note) => note.characterId === characterId)
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
    .map(clone);
}

function foldersFor(userId: string, characterId: string) {
  return [...(foldersByUser.get(userId) ?? [])]
    .filter((folder) => folder.characterId === characterId)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(clone);
}

function emitNotes(userId: string, characterId: string) {
  noteListeners
    .get(listenerKey(userId, characterId))
    ?.forEach((listener) => listener(notesFor(userId, characterId)));
}

function emitFolders(userId: string, characterId: string) {
  folderListeners
    .get(listenerKey(userId, characterId))
    ?.forEach((listener) => listener(foldersFor(userId, characterId)));
}

export const noteService = {
  listenToNotes: (
    userId: string,
    characterId: string,
    callback: (notes: Note[]) => void,
  ): Unsubscribe => {
    ensureLoaded(userId);
    const key = listenerKey(userId, characterId);
    const listeners = noteListeners.get(key) ?? new Set<NoteListener>();
    noteListeners.set(key, listeners);
    listeners.add(callback);
    queueMicrotask(() => {
      if (listeners.has(callback)) callback(notesFor(userId, characterId));
    });
    return () => listeners.delete(callback);
  },

  listenToFolders: (
    userId: string,
    characterId: string,
    callback: (folders: NoteFolder[]) => void,
  ): Unsubscribe => {
    ensureLoaded(userId);
    const key = listenerKey(userId, characterId);
    const listeners = folderListeners.get(key) ?? new Set<FolderListener>();
    folderListeners.set(key, listeners);
    listeners.add(callback);
    queueMicrotask(() => {
      if (listeners.has(callback)) callback(foldersFor(userId, characterId));
    });
    return () => listeners.delete(callback);
  },

  createNote: async (
    userId: string,
    characterId: string,
    note: Partial<Note>,
  ) => {
    ensureLoaded(userId);
    const id = createId("note");
    const now = new Date();
    const createdNote: Note = {
      id,
      userId,
      characterId,
      title: note.title ?? "",
      content: note.content ?? "",
      folderId: note.folderId ?? null,
      createdAt: now,
      updatedAt: now,
    };
    const notes = notesByUser.get(userId) ?? [];
    notes.push(createdNote);
    notesByUser.set(userId, notes);
    writeStorage(storageKey(NOTES_STORAGE_PREFIX, userId), notes);
    emitNotes(userId, characterId);
    return id;
  },

  updateNote: async (
    userId: string,
    noteId: string,
    updates: Partial<Note>,
  ) => {
    ensureLoaded(userId);
    const notes = notesByUser.get(userId) ?? [];
    const note = notes.find((item) => item.id === noteId);
    if (!note) throw new Error("Nota não encontrada");
    Object.assign(note, clone(updates), { updatedAt: new Date() });
    writeStorage(storageKey(NOTES_STORAGE_PREFIX, userId), notes);
    emitNotes(userId, note.characterId);
  },

  deleteNote: async (userId: string, noteId: string) => {
    ensureLoaded(userId);
    const notes = notesByUser.get(userId) ?? [];
    const note = notes.find((item) => item.id === noteId);
    notesByUser.set(
      userId,
      notes.filter((item) => item.id !== noteId),
    );
    writeStorage(
      storageKey(NOTES_STORAGE_PREFIX, userId),
      notesByUser.get(userId),
    );
    if (note) emitNotes(userId, note.characterId);
  },

  createFolder: async (
    userId: string,
    characterId: string,
    name: string,
    parentId: string | null = null,
  ) => {
    ensureLoaded(userId);
    const id = createId("folder");
    const now = new Date();
    const folder: NoteFolder = {
      id,
      userId,
      characterId,
      name,
      parentId,
      createdAt: now,
      updatedAt: now,
    };
    const folders = foldersByUser.get(userId) ?? [];
    folders.push(folder);
    foldersByUser.set(userId, folders);
    writeStorage(storageKey(FOLDERS_STORAGE_PREFIX, userId), folders);
    emitFolders(userId, characterId);
    return id;
  },

  deleteFolder: async (userId: string, folderId: string) => {
    ensureLoaded(userId);
    const folders = foldersByUser.get(userId) ?? [];
    const folder = folders.find((item) => item.id === folderId);
    foldersByUser.set(
      userId,
      folders.filter((item) => item.id !== folderId),
    );
    writeStorage(
      storageKey(FOLDERS_STORAGE_PREFIX, userId),
      foldersByUser.get(userId),
    );
    if (folder) emitFolders(userId, folder.characterId);
  },

  updateFolder: async (userId: string, folderId: string, name: string) => {
    ensureLoaded(userId);
    const folders = foldersByUser.get(userId) ?? [];
    const folder = folders.find((item) => item.id === folderId);
    if (!folder) throw new Error("Pasta não encontrada");
    folder.name = name;
    folder.updatedAt = new Date();
    writeStorage(storageKey(FOLDERS_STORAGE_PREFIX, userId), folders);
    emitFolders(userId, folder.characterId);
  },

  moveNoteToFolder: async (
    userId: string,
    noteId: string,
    folderId: string | null,
  ) => {
    ensureLoaded(userId);
    const notes = notesByUser.get(userId) ?? [];
    const note = notes.find((item) => item.id === noteId);
    if (!note) throw new Error("Nota não encontrada");
    note.folderId = folderId;
    note.updatedAt = new Date();
    writeStorage(storageKey(NOTES_STORAGE_PREFIX, userId), notes);
    emitNotes(userId, note.characterId);
  },
};
