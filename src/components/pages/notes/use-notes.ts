import { useState, useCallback } from "react";
import type { Note, NoteFolder } from "@/lib/note-service";
import { isLocalMode } from "@/lib/runtime-mode";

type NoteService = typeof import("@/lib/note-service").noteService;
type Unsubscribe = () => void;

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
  const [error, setError] = useState<string | null>(null);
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
    error,
    setError,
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
  const {
    setError,
    setNoteDialogOpen,
    setFolderDialogOpen,
    setEditorOpen,
    setSelectedNote,
  } = state;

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
    if (!userId || !characterId) return;
    try {
      const service = await getNoteService();
      await service.createNote(userId, characterId, {
        title,
        content,
        folderId,
      });
      setNoteDialogOpen(false);
    } catch (err) {
      console.error("Erro ao criar nota:", err);
      setError("Erro ao criar nota");
    }
  };

  const handleUpdateNote = async (noteId: string, updates: Partial<Note>) => {
    if (!userId) return;
    try {
      const service = await getNoteService();
      await service.updateNote(userId, noteId, updates);
    } catch (err) {
      console.error("Erro ao atualizar nota:", err);
      setError("Erro ao atualizar nota");
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    if (!userId) return;
    try {
      const service = await getNoteService();
      await service.deleteNote(userId, noteId);
    } catch (err) {
      console.error("Erro ao deletar nota:", err);
      setError("Erro ao deletar nota");
    }
  };

  const handleCreateFolder = async (name: string, parentId: string | null) => {
    if (!userId || !characterId) return;
    try {
      const service = await getNoteService();
      await service.createFolder(userId, characterId, name, parentId);
      setFolderDialogOpen(false);
    } catch (err) {
      console.error("Erro ao criar pasta:", err);
      setError("Erro ao criar pasta");
    }
  };

  const handleUpdateFolder = async (folderId: string, name: string) => {
    if (!userId) return;
    try {
      const service = await getNoteService();
      await service.updateFolder(userId, folderId, name);
      state.setFolderToEdit(null);
      setFolderDialogOpen(false);
    } catch (err) {
      console.error("Erro ao atualizar pasta:", err);
      setError("Erro ao atualizar pasta");
    }
  };

  const handleDeleteFolder = async (folderId: string) => {
    if (!userId) return;
    try {
      const service = await getNoteService();
      await service.deleteFolder(userId, folderId);
    } catch (err) {
      console.error("Erro ao deletar pasta:", err);
      setError("Erro ao deletar pasta");
    }
  };

  const handleMoveNote = async (noteId: string, folderId: string | null) => {
    if (!userId) return;
    try {
      const service = await getNoteService();
      await service.moveNoteToFolder(userId, noteId, folderId);
    } catch (err) {
      console.error("Erro ao mover nota:", err);
      setError("Erro ao mover nota");
    }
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
