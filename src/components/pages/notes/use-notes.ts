import { useState, useCallback } from "react";
import type { Note, NoteFolder } from "@/lib/note-service";
import { isLocalMode } from "@/lib/runtime-mode";

type NoteService = typeof import("@/lib/note-service").noteService;
type Unsubscribe = () => void;
type NoteMutation =
  | "createNote"
  | "updateNote"
  | "deleteNote"
  | "createFolder"
  | "updateFolder"
  | "deleteFolder"
  | "moveNote";
type MutationError = {
  operation: NoteMutation;
  targetId: string | null;
  message: string;
};

let noteServicePromise: Promise<NoteService> | null = null;

function getNoteService(): Promise<NoteService> {
  if (!noteServicePromise) {
    noteServicePromise = isLocalMode
      ? import("@/lib/local-note-service").then(
          ({ noteService }) => noteService as NoteService,
        )
      : import("@/lib/note-service").then(({ noteService }) => noteService);
  }

  return noteServicePromise;
}

function subscribeToNotes(
  setup: (service: NoteService) => Unsubscribe,
  onError: (error: unknown) => void,
): Unsubscribe {
  let active = true;
  let unsubscribe: Unsubscribe = () => {};

  void getNoteService()
    .then((service) => {
      if (active) unsubscribe = setup(service);
    })
    .catch((error: unknown) => {
      if (active) onError(error);
    });

  return () => {
    active = false;
    unsubscribe();
  };
}

export function useNotesState() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [folders, setFolders] = useState<NoteFolder[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [mutationErrors, setMutationErrors] = useState<MutationError[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);

  const [noteDialogOpen, setNoteDialogOpen] = useState(false);
  const [folderDialogOpen, setFolderDialogOpen] = useState(false);
  const [deleteFolderDialogOpen, setDeleteFolderDialogOpen] = useState(false);
  const [folderToDelete, setFolderToDelete] = useState<NoteFolder | null>(null);
  const [folderToEdit, setFolderToEdit] = useState<NoteFolder | null>(null);
  const [selectedNote, setSelectedNote] = useState<Note | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);

  return {
    notes,
    setNotes,
    folders,
    setFolders,
    isLoading,
    setIsLoading,
    loadError,
    setLoadError,
    mutationErrors,
    setMutationErrors,
    searchQuery,
    setSearchQuery,
    currentFolderId,
    setCurrentFolderId,
    noteDialogOpen,
    setNoteDialogOpen,
    folderDialogOpen,
    setFolderDialogOpen,
    deleteFolderDialogOpen,
    setDeleteFolderDialogOpen,
    folderToDelete,
    setFolderToDelete,
    folderToEdit,
    setFolderToEdit,
    selectedNote,
    setSelectedNote,
    editorOpen,
    setEditorOpen,
  };
}

export function useNotesActions(
  userId: string | null,
  characterId: string | null,
  state: ReturnType<typeof useNotesState>,
) {
  const { setMutationErrors, setEditorOpen, setSelectedNote } = state;

  const mutate = async (
    operation: NoteMutation,
    targetId: string | null,
    message: string,
    apply: (service: NoteService) => Promise<unknown>,
  ): Promise<boolean> => {
    const retainOtherErrors = (current: MutationError[]) =>
      current.filter(
        (error) => error.operation !== operation || error.targetId !== targetId,
      );
    try {
      await apply(await getNoteService());
      setMutationErrors(retainOtherErrors);
      return true;
    } catch (error) {
      console.error(message, error);
      setMutationErrors((current) => [
        ...retainOtherErrors(current),
        { operation, targetId, message },
      ]);
      return false;
    }
  };

  const listenToNotes = useCallback(
    (callback: (notes: Note[]) => void, onError: (error: unknown) => void) => {
      if (!userId || !characterId) return () => {};
      return subscribeToNotes(
        (service) =>
          service.listenToNotes(userId, characterId, callback, onError),
        onError,
      );
    },
    [userId, characterId],
  );

  const listenToFolders = useCallback(
    (
      callback: (folders: NoteFolder[]) => void,
      onError: (error: unknown) => void,
    ) => {
      if (!userId || !characterId) return () => {};
      return subscribeToNotes(
        (service) =>
          service.listenToFolders(userId, characterId, callback, onError),
        onError,
      );
    },
    [userId, characterId],
  );

  const handleCreateNote = async (
    title: string,
    content: string,
    folderId: string | null,
  ) => {
    if (!userId || !characterId) return false;
    return mutate("createNote", folderId, "Erro ao criar nota", (service) =>
      service.createNote(userId, characterId, { title, content, folderId }),
    );
  };

  const handleUpdateNote = async (noteId: string, updates: Partial<Note>) => {
    if (!userId) return false;
    return mutate("updateNote", noteId, "Erro ao atualizar nota", (service) =>
      service.updateNote(userId, noteId, updates),
    );
  };

  const handleDeleteNote = async (noteId: string) => {
    if (!userId) return false;
    return mutate("deleteNote", noteId, "Erro ao deletar nota", (service) =>
      service.deleteNote(userId, noteId),
    );
  };

  const handleCreateFolder = async (name: string, parentId: string | null) => {
    if (!userId || !characterId) return false;
    return mutate("createFolder", parentId, "Erro ao criar pasta", (service) =>
      service.createFolder(userId, characterId, name, parentId),
    );
  };

  const handleUpdateFolder = async (folderId: string, name: string) => {
    if (!userId) return false;
    return mutate("updateFolder", folderId, "Erro ao atualizar pasta", (service) =>
      service.updateFolder(userId, folderId, name),
    );
  };

  const handleDeleteFolder = async (folderId: string) => {
    if (!userId) return false;
    return mutate("deleteFolder", folderId, "Erro ao deletar pasta", (service) =>
      service.deleteFolder(userId, folderId),
    );
  };

  const handleMoveNote = async (noteId: string, folderId: string | null) => {
    if (!userId) return false;
    return mutate("moveNote", noteId, "Erro ao mover nota", (service) =>
      service.moveNoteToFolder(userId, noteId, folderId),
    );
  };

  const openEditor = (note: Note) => {
    setSelectedNote(note);
    setEditorOpen(true);
  };

  return {
    listenToNotes,
    listenToFolders,
    handleCreateNote,
    handleUpdateNote,
    handleDeleteNote,
    handleCreateFolder,
    handleUpdateFolder,
    handleDeleteFolder,
    handleMoveNote,
    openEditor,
  };
}
