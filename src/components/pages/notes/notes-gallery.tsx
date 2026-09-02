"use client";

import dynamic from "next/dynamic";
import { useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Search, FolderPlus, Plus, StickyNote } from "lucide-react";
import { useNotesState, useNotesActions } from "./use-notes";
import { useSelectedCharacter } from "@/hooks/use-selected-character";
import { NoteCard } from "./note-card";
import { FolderCard } from "@/components/ui/custom/folder-card";
import { GalleryLayout } from "@/components/ui/custom/gallery-layout";
import { NotesGridSkeleton } from "./notes-skeleton";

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
  const { user } = useAuth();
  const { character, isLoading: isCharLoading } = useSelectedCharacter();
  const state = useNotesState();

  // Determinamos o dono dos dados (dono da ficha ou usuário logado como fallback)
  const characterId = character?.id || null;
  const characterUserId = character?.userId || null;
  const hasSelectedCharacter = Boolean(character);
  const effectiveUserId = characterUserId || user?.uid || null;

  const {
    setNotes,
    setFolders,
    setIsLoading,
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
  } = useNotesActions(effectiveUserId, characterId, state);

  const { folderToEdit, setFolderToEdit } = state;

  // Escuta mudanças em tempo real
  useEffect(() => {
    if (!effectiveUserId || !characterId) {
      if (!isCharLoading && !hasSelectedCharacter) {
        setIsLoading(false);
      }
      return;
    }

    let unsubscribeNotes: (() => void) | undefined;
    let unsubscribeFolders: (() => void) | undefined;

    try {
      setIsLoading(true);
      unsubscribeNotes = listenToNotes((notes) => {
        setNotes(notes);
        setError(null);
        setIsLoading(false);
      });

      unsubscribeFolders = listenToFolders((folders) => {
        setFolders(folders);
      });
    } catch (err) {
      console.error("Erro ao escutar mudanças:", err);
      setError("Erro ao carregar anotações");
      setIsLoading(false);
    }

    return () => {
      if (unsubscribeNotes) unsubscribeNotes();
      if (unsubscribeFolders) unsubscribeFolders();
    };
  }, [
    effectiveUserId,
    characterId,
    hasSelectedCharacter,
    isCharLoading,
    listenToNotes,
    listenToFolders,
    setNotes,
    setFolders,
    setError,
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

  if (!user) return null;

  if (!character && !isCharLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-96 text-center space-y-4">
        <StickyNote className="w-12 h-12 text-muted-foreground opacity-20" />
        <h2 className="text-xl font-bold uppercase tracking-tighter">
          Nenhum Personagem Selecionado
        </h2>
        <p className="text-muted-foreground max-w-xs">
          Selecione um personagem no menu lateral para visualizar ou criar
          anotações específicas para ele.
        </p>
      </div>
    );
  }

  return (
    <GalleryLayout
      title="Anotações"
      description={
        character ? (
          <p>
            Notas de{" "}
            <span className="text-primary font-bold">
              {character.identity.name}
            </span>
          </p>
        ) : (
          <div className="flex items-center gap-2">
            Notas de <Skeleton className="h-4 w-32" />
          </div>
        )
      }
      searchPlaceholder="Pesquisar em notas..."
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      currentFolderId={currentFolderId}
      folderPath={folderPath}
      onFolderClick={setCurrentFolderId}
      actions={
        character ? (
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setFolderDialogOpen(true)}
              className="h-9"
            >
              <FolderPlus className="w-4 h-4 mr-2" />
              Nova Pasta
            </Button>
            <Button
              size="sm"
              onClick={() => setNoteDialogOpen(true)}
              className="h-9"
            >
              <Plus className="w-4 h-4 mr-2" />
              Nova Nota
            </Button>
          </>
        ) : (
          <div className="flex items-center gap-2">
            <Skeleton className="h-9 w-28" />
            <Skeleton className="h-9 w-24" />
          </div>
        )
      }
    >
      {noteDialogOpen && (
        <NewNoteDialog
          open
          onOpenChange={setNoteDialogOpen}
          onCreate={handleCreateNote}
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
        />
      )}

      {deleteFolderDialogOpen && folderToDelete && (
        <DeleteFolderDialog
          open
          folderName={folderToDelete.name}
          onOpenChange={setDeleteFolderDialogOpen}
          onConfirm={async () => {
            await handleDeleteFolder(folderToDelete.id);
            if (currentFolderId === folderToDelete.id) {
              setCurrentFolderId(folderToDelete.parentId || null);
            }
          }}
        />
      )}

      {editorOpen && selectedNote && (
        <NoteEditorDialog
          note={selectedNote}
          open
          onOpenChange={setEditorOpen}
          onSave={handleUpdateNote}
          onDelete={handleDeleteNote}
        />
      )}

      {state.isLoading || isCharLoading ? (
        <NotesGridSkeleton />
      ) : (
        <>
          {state.error && (
            <div className="p-4 border border-destructive/50 bg-destructive/10 text-destructive rounded-lg text-sm font-mono">
              {state.error}
            </div>
          )}

          {state.notes.length === 0 && state.folders.length === 0 ? (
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
            <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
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
                  onDelete={() => handleDeleteNote(note.id)}
                />
              ))}
            </div>
          )}
        </>
      )}
    </GalleryLayout>
  );
}
