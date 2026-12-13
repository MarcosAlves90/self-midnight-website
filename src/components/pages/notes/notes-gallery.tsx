"use client";

import dynamic from "next/dynamic";
import { useEffect } from "react";
import NoCharacterSelected from "@/components/config/character/no-character-selected";
import type { CharacterDocument } from "@/lib/types/character";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Search, FolderPlus, Plus, StickyNote } from "lucide-react";
import { useNotesState, useNotesActions } from "./use-notes";
import { useSelectedCharacter } from "@/hooks/use-selected-character";
import { NoteCard } from "./note-card";
import { FolderCard } from "@/components/ui/custom/folder-card";
import { GalleryLayout } from "@/components/ui/custom/gallery-layout";
import { NOTES_GRID_CLASS, NotesSkeleton } from "./notes-skeleton";

const NewNoteDialog = dynamic(
  () => import("./new-note-dialog").then((module) => module.NewNoteDialog),
  { ssr: false, loading: () => null },
);
const NewFolderDialog = dynamic(
  () => import("./new-folder-dialog").then((module) => module.NewFolderDialog),
  { ssr: false, loading: () => null },
);
const DeleteFolderDialog = dynamic(
  () =>
    import("./delete-folder-dialog").then(
      (module) => module.DeleteFolderDialog,
    ),
  { ssr: false, loading: () => null },
);
const NoteEditorDialog = dynamic(
  () =>
    import("./note-editor-dialog").then((module) => module.NoteEditorDialog),
  { ssr: false, loading: () => null },
);

export default function NotesGallery() {
  const { user, loading: authLoading } = useAuth();
  const { character, isLoading: isCharLoading } = useSelectedCharacter();
  if (authLoading || isCharLoading) return <NotesSkeleton />;
  if (!user?.uid) return <p role="status">Entre para acessar suas anotações.</p>;
  if (!character) return <NoCharacterSelected />;

  const ownerId = character.userId || user.uid;
  return (
    <CharacterNotes
      key={JSON.stringify([user.uid, ownerId, character.id])}
      character={character}
      ownerId={ownerId}
    />
  );
}

function CharacterNotes({
  character,
  ownerId,
}: {
  character: CharacterDocument;
  ownerId: string;
}) {
  const state = useNotesState();

  const {
    setNotes,
    setFolders,
    setIsLoading,
    setLoadError,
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
    selectedNote,
    editorOpen,
    setEditorOpen,
  } = state;

  const {
    listenToNotes,
    listenToFolders,
    handleCreateNote,
    handleUpdateNote,
    handleDeleteNote,
    handleCreateFolder,
    handleUpdateFolder,
    handleDeleteFolder,
    openEditor,
  } = useNotesActions(ownerId, character.id, state);

  const { folderToEdit, setFolderToEdit } = state;

  useEffect(() => {
    let loadedNotes = false;
    let loadedFolders = false;
    const finish = () => {
      if (loadedNotes && loadedFolders) setIsLoading(false);
    };
    const fail = (error: unknown) => {
      console.error("Erro ao carregar anotações:", error);
      setLoadError("Não foi possível carregar todas as anotações.");
      setIsLoading(false);
    };
    const stopNotes = listenToNotes((notes) => {
      setNotes(notes);
      loadedNotes = true;
      finish();
    }, fail);
    const stopFolders = listenToFolders((folders) => {
      setFolders(folders);
      loadedFolders = true;
      finish();
    }, fail);
    return () => {
      stopNotes();
      stopFolders();
    };
  }, [
    listenToNotes,
    listenToFolders,
    setNotes,
    setFolders,
    setLoadError,
    setIsLoading,
  ]);

  // Breadcrumb logic
  const getFolderPath = (folderId: string | null) => {
    const path = [];
    let currentId = folderId;
    while (currentId) {
      const folder = state.folders.find((f) => f.id === currentId);
      if (folder) {
        path.unshift(folder);
        currentId = folder.parentId || null;
      } else {
        break;
      }
    }
    return path;
  };

  const folderPath = getFolderPath(currentFolderId);

  const filteredFolders = state.folders.filter((f) => {
    const matchesSearch = f.name
      .toLowerCase()
      .includes(searchQuery.toLowerCase());
    const matchesParent = (f.parentId || null) === currentFolderId;
    return matchesSearch && matchesParent;
  });

  const filteredNotes = state.notes.filter((note) => {
    const matchesSearch =
      note.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      note.content.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesFolder = (note.folderId || null) === currentFolderId;

    return matchesSearch && matchesFolder;
  });

  const hasResults = filteredFolders.length > 0 || filteredNotes.length > 0;

  if (state.isLoading) return <NotesSkeleton characterName={character.identity.name} />;

  const noteCreationError = state.mutationErrors.find(
    (error) =>
      noteDialogOpen &&
      error.operation === "createNote" &&
      error.targetId === currentFolderId,
  );
  const folderEditorError = state.mutationErrors.find(
    (error) =>
      folderDialogOpen &&
      error.operation === (folderToEdit ? "updateFolder" : "createFolder") &&
      error.targetId === (folderToEdit?.id ?? currentFolderId),
  );
  const folderDeletionError = state.mutationErrors.find(
    (error) =>
      deleteFolderDialogOpen &&
      error.operation === "deleteFolder" &&
      error.targetId === folderToDelete?.id,
  );
  const noteEditorErrors = state.mutationErrors.filter(
    (error) =>
      editorOpen &&
      (error.operation === "updateNote" || error.operation === "deleteNote") &&
      error.targetId === selectedNote?.id,
  );
  const dialogErrors = new Set([
    noteCreationError,
    folderEditorError,
    folderDeletionError,
    ...noteEditorErrors,
  ]);
  const pageErrors = state.mutationErrors.filter(
    (error) => !dialogErrors.has(error),
  );

  return (
    <GalleryLayout
      title="Anotações"
      description={`Notas de ${character.identity.name}`}
      searchPlaceholder="Pesquisar em notas..."
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      currentFolderId={currentFolderId}
      folderPath={folderPath}
      onFolderClick={setCurrentFolderId}
      actions={
        <>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setFolderDialogOpen(true)}
            className="min-h-11"
          >
            <FolderPlus className="mr-2 size-4" aria-hidden="true" />
            Nova pasta
          </Button>
          <Button
            size="sm"
            onClick={() => setNoteDialogOpen(true)}
            className="min-h-11"
          >
            <Plus className="mr-2 size-4" aria-hidden="true" />
            Nova nota
          </Button>
        </>
      }
    >
      {noteDialogOpen && (
        <NewNoteDialog
          open
          onOpenChange={setNoteDialogOpen}
          onCreate={handleCreateNote}
          error={noteCreationError?.message}
          currentFolderId={currentFolderId}
        />
      )}

      {folderDialogOpen && (
        <NewFolderDialog
          open
          onOpenChange={(open) => {
            setFolderDialogOpen(open);
            if (!open) setFolderToEdit(null);
          }}
          onCreate={handleCreateFolder}
          onUpdate={handleUpdateFolder}
          parentId={currentFolderId}
          folderToEdit={folderToEdit}
          error={folderEditorError?.message}
        />
      )}

      {deleteFolderDialogOpen && folderToDelete && (
        <DeleteFolderDialog
          open
          folderName={folderToDelete.name}
          onOpenChange={setDeleteFolderDialogOpen}
          error={folderDeletionError?.message}
          onConfirm={async () => {
            if (!(await handleDeleteFolder(folderToDelete.id))) return false;
            if (currentFolderId === folderToDelete.id) {
              setCurrentFolderId(folderToDelete.parentId || null);
            }
            return true;
          }}
        />
      )}

      {editorOpen && selectedNote && (
        <NoteEditorDialog
          note={selectedNote}
          open
          onOpenChange={setEditorOpen}
          error={noteEditorErrors.at(-1)?.message}
          onSave={handleUpdateNote}
          onDelete={handleDeleteNote}
        />
      )}

      {state.loadError && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-sm text-destructive"
        >
          {state.loadError}
        </div>
      )}
      {pageErrors.map((error) => (
        <div
          key={JSON.stringify([error.operation, error.targetId])}
          role="alert"
          className="rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-sm text-destructive"
        >
          {error.message}
        </div>
      ))}

      {state.notes.length === 0 && state.folders.length === 0 ? (
        !state.loadError && (
          <div className="text-center py-20 border-2 border-dashed rounded-lg bg-muted/10">
            <StickyNote className="w-12 h-12 mx-auto text-muted-foreground opacity-20 mb-4" />
            <h3 className="text-lg font-medium uppercase tracking-tighter">
              Nenhuma anotação ainda
            </h3>
            <p className="text-muted-foreground mb-6">
              Comece a organizar suas ideias agora mesmo.
            </p>
            <Button onClick={() => setNoteDialogOpen(true)}>
              Criar minha primeira nota
            </Button>
          </div>
        )
      ) : !hasResults ? (
        <div className="text-center py-12 border-2 border-dashed rounded-lg">
          <Search className="w-12 h-12 mx-auto text-muted-foreground opacity-20 mb-4" />
          <h3 className="text-lg font-medium">Nenhum item encontrado</h3>
          <p className="text-muted-foreground">
            Tente ajustar sua pesquisa ou filtro.
          </p>
          <Button
            variant="link"
            onClick={() => {
              setSearchQuery("");
              setCurrentFolderId(null);
            }}
          >
            Limpar filtros
          </Button>
        </div>
      ) : (
        <div className={NOTES_GRID_CLASS}>
          {/* Render Folders */}
          {filteredFolders.map((folder) => (
            <FolderCard
              key={folder.id}
              folder={folder}
              label="Acessar Notas"
              onClick={() => setCurrentFolderId(folder.id)}
              onDelete={() => {
                setFolderToDelete(folder);
                setDeleteFolderDialogOpen(true);
              }}
              onEdit={() => {
                setFolderToEdit(folder);
                setFolderDialogOpen(true);
              }}
            />
          ))}

          {/* Render Notes */}
          {filteredNotes.map((note) => (
            <NoteCard
              key={note.id}
              note={note}
              onClick={() => openEditor(note)}
              onDelete={() => {
                void handleDeleteNote(note.id);
              }}
            />
          ))}
        </div>
      )}
    </GalleryLayout>
  );
}
