"use client";

import { lazy, useCallback, useMemo, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useAdmin } from "@/contexts/AdminContext";

import { GalleryLayout } from "@/components/ui/custom/gallery-layout";
import { GalleryDialogBoundary } from "./gallery-dialog-boundary";
import { ExportMediaDialog } from "./export-media-dialog";
import { listOmittedPowerImages } from "@/lib/character-exchange/export-media";
import type {
  CharacterPack,
  CharacterPackExportSelection,
} from "@/lib/character-exchange";
// Keep secondary dialogs out of the gallery's initial bundle.
const NewFolderDialog = lazy(() =>
  import("./new-folder-dialog").then((m) => ({ default: m.NewFolderDialog })),
);
const DeleteFolderDialog = lazy(() =>
  import("./delete-folder-dialog").then((m) => ({
    default: m.DeleteFolderDialog,
  })),
);
const CharacterExchangeDialog = lazy(() =>
  import("./character-exchange-dialog").then((m) => ({
    default: m.CharacterExchangeDialog,
  })),
);

import {
  LoadingState,
  UnauthenticatedState,
  ErrorState,
  EmptyState,
} from "./gallery-states";
import { AdminUserList } from "./admin-user-list";
import { GalleryGrid } from "./gallery-grid";
import { GalleryActions } from "./gallery-actions";
import { useGallery } from "./use-gallery";

import type { Folder } from "@/lib/types/character";
import { buildFolderVisibility } from "@/lib/folder-visibility";
import {
  createCharacterPackTemplate,
  downloadCharacterPack,
  exportCharacterPack,
} from "@/lib/character-exchange";
import { toast } from "@/lib/toast";
import type { CharacterImportPlan } from "@/lib/character-exchange";
import type { CharacterDocument } from "@/lib/types/character";
import React from "react";

function runGalleryExport(exportSelection: () => void) {
  try {
    exportSelection();
  } catch (error) {
    toast.error(
      error instanceof Error
        ? error.message
        : "Não foi possível exportar as fichas.",
    );
  }
}

export function getVisibleGalleryExportSelection(
  characters: CharacterDocument[],
  folders: Folder[],
  isViewingOtherUser: boolean,
  isFolderHidden: (id: string | null | undefined) => boolean,
): { characters: CharacterDocument[]; folders: Folder[] } {
  if (!isViewingOtherUser) return { characters, folders };

  return {
    characters: characters.filter(
      (character) =>
        !character.adminHidden && !isFolderHidden(character.folderId ?? null),
    ),
    folders: folders.filter((folder) => !isFolderHidden(folder.id)),
  };
}

const CharacterGallery = React.memo(function CharacterGallery() {
  const { user, loading, isAdmin } = useAuth();
  const { activeContextId, isAdminRestored, isAdminMode, targetUserId } = useAdmin();
  const scope = JSON.stringify([user?.uid, isAdmin, activeContextId, isAdminMode, targetUserId]);
  return <ScopedGallery key={scope} scopePending={loading || !isAdminRestored} />;
});

function ScopedGallery({ scopePending }: { scopePending: boolean }) {
  const { user } = useAuth();
  const { isLoadingUsers } = useAdmin();
  const gallery = useGallery();
  const [isExchangeDialogOpen, setExchangeDialogOpen] = useState(false);
  const [pendingExport, setPendingExport] = useState<{
    pack: CharacterPack;
    omitted: string[];
    filename: string;
    scope: string;
    selection: readonly CharacterDocument[];
  }>();

  const {
    isAdminMode,
    targetUserId,
    targetUserLabel,
    resetAdmin,
    ownUserId,
    isLoading,
    error,
    searchQuery,
    setSearchQuery,
    currentFolderId,
    setCurrentFolderId,
    folders,
    characters,
    users,
    isAdmin,
    handleSelectUser,
    handleSelectCharacter,
    handleDeleteCharacter,
    handleCreateFolder,
    handleUpdateFolder,
    handleDeleteFolder,
    handleMoveToFolder,
    handleSetAdminHidden,
    handleSetFolderAdminHidden,
    handleImportCharacterPack,
    openNewCharacterDialog,
    setFolderDialogOpen,
    setFolderToDelete,
    setDeleteFolderDialogOpen,
    setFolderToEdit,
    folderDialogOpen,
    deleteFolderDialogOpen,
    folderToDelete,
    folderToEdit,
    deletingId,
  } = gallery;

  // -- Memoized Handlers --
  const onNewFolder = useCallback(
    () => setFolderDialogOpen(true),
    [setFolderDialogOpen],
  );
  const onNewCharacter = openNewCharacterDialog;
  const onResetFilters = useCallback(() => {
    setSearchQuery("");
    setCurrentFolderId(null);
  }, [setSearchQuery, setCurrentFolderId]);
  const downloadTemplate = useCallback(() => {
    downloadCharacterPack(
      createCharacterPackTemplate(),
      "modelo-ficha-midnight-ia.json",
    );
  }, []);
  const handleImport = useCallback(
    async (plan: CharacterImportPlan) => {
      const result = await handleImportCharacterPack(plan);
      toast.success(
        `${result.characterIds.length} ficha(s) e ${Object.keys(result.folderIds).length} pasta(s) importada(s).`,
      );
      return result;
    },
    [handleImportCharacterPack],
  );

  const handleFolderClick = useCallback(
    (id: string | null) => {
      if (isAdminMode && id === null) {
        // Clicou em "CONTAS" - Volta para a listagem de usuários
        resetAdmin();
        setCurrentFolderId(null);
      } else if (id === "admin-root") {
        // Clicou no nome do usuário no Breadcrumb - Volta para a raiz deste usuário
        setCurrentFolderId(null);
      } else {
        // Comportamento normal para pastas
        setCurrentFolderId(id);
      }
    },
    [isAdminMode, resetAdmin, setCurrentFolderId],
  );

  // -- Derived Data --
  const folderPath = useMemo(() => {
    const path: Folder[] = [];

    // Se estiver em modo admin e visualizando um usuário, injetamos ele na trilha
    if (isAdminMode && targetUserId) {
      path.push({
        id: "admin-root",
        name: targetUserLabel || "CONTA",
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    }

    let currentId = currentFolderId;
    while (currentId) {
      const folder = folders.find((f) => f.id === currentId);
      if (folder) {
        path.push(folder); // Adicionando ao final e depois corrigindo se necessário
      }
      currentId = folders.find((f) => f.id === currentId)?.parentId || null;
    }

    // Lógica correta de path:
    const finalPath: Folder[] = [];
    if (isAdminMode && targetUserId) {
      finalPath.push({
        id: "admin-root",
        name: targetUserLabel || "CONTA",
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    }

    const subPath: Folder[] = [];
    let cid = currentFolderId;
    while (cid) {
      const f = folders.find((x) => x.id === cid);
      if (f) {
        subPath.unshift(f);
        cid = f.parentId || null;
      } else break;
    }

    return [...finalPath, ...subPath];
  }, [currentFolderId, folders, isAdminMode, targetUserId, targetUserLabel]);

  const filteredUsers = useMemo(() => {
    if (!isAdminMode) return [];
    const q = searchQuery.toLowerCase();
    return users.filter(
      (u) =>
        !q ||
        (u.displayName || "").toLowerCase().includes(q) ||
        (u.email || "").toLowerCase().includes(q),
    );
  }, [isAdminMode, users, searchQuery]);

  const folderVisibility = useMemo(
    () => buildFolderVisibility(folders),
    [folders],
  );

  const isViewingOtherUser = Boolean(
    isAdminMode && targetUserId && targetUserId !== ownUserId,
  );

  const visibleGalleryData = useMemo(
    () =>
      getVisibleGalleryExportSelection(
        characters,
        folders,
        isViewingOtherUser,
        folderVisibility.isHidden,
      ),
    [characters, folders, isViewingOtherUser, folderVisibility],
  );

  // Se a pasta atual estiver oculta para admins, volta para a raiz
  React.useEffect(() => {
    if (!isViewingOtherUser) return;
    if (folderVisibility.isHidden(currentFolderId)) {
      setCurrentFolderId(null);
    }
  }, [
    isViewingOtherUser,
    folderVisibility,
    currentFolderId,
    setCurrentFolderId,
  ]);

  const filteredFolders = useMemo(() => {
    if (isAdminMode && !targetUserId) return [];
    const q = searchQuery.toLowerCase();
    return visibleGalleryData.folders.filter(
      (f) =>
        f.name.toLowerCase().includes(q) &&
        (f.parentId || null) === currentFolderId,
    );
  }, [
    searchQuery,
    currentFolderId,
    isAdminMode,
    targetUserId,
    visibleGalleryData,
  ]);
  const filteredCharacters = useMemo(() => {
    if (isAdminMode && !targetUserId) return [];
    const q = searchQuery.toLowerCase();
    return visibleGalleryData.characters.filter(
      (char) =>
        (char.identity.name.toLowerCase().includes(q) ||
          char.identity.heroName.toLowerCase().includes(q)) &&
        (char.folderId || null) === currentFolderId,
    );
  }, [
    searchQuery,
    currentFolderId,
    isAdminMode,
    targetUserId,
    visibleGalleryData,
  ]);

  const exportScope = JSON.stringify([user?.uid, isAdminMode, targetUserId]);
  const startExport = useCallback(
    (selection: CharacterPackExportSelection, filename: string) => {
      const omitted = listOmittedPowerImages(selection.characters);
      const pack = exportCharacterPack(selection);
      if (omitted.length === 0) {
        downloadCharacterPack(pack, filename);
        return;
      }
      setPendingExport({
        pack,
        omitted,
        filename,
        scope: exportScope,
        selection: selection.characters,
      });
    },
    [exportScope],
  );

  const handleExportCharacter = useCallback(
    (character: CharacterDocument) =>
      startExport(
        { characters: [character], folders: visibleGalleryData.folders },
        `midnight-ficha-${character.id}.json`,
      ),
    [startExport, visibleGalleryData.folders],
  );
  const handleExportGallery = useCallback(() => {
    if (visibleGalleryData.characters.length === 0) {
      toast.info("Não há fichas para exportar nesta galeria.");
      return;
    }
    startExport(
      { ...visibleGalleryData, includeAllFolders: true },
      `midnight-fichas-${new Date().toISOString().slice(0, 10)}.json`,
    );
  }, [startExport, visibleGalleryData]);

  const visiblePendingExport =
    pendingExport?.scope === exportScope &&
    pendingExport.selection.every((selected) =>
      visibleGalleryData.characters.some(
        (character) =>
          character.id === selected.id &&
          character.userId === selected.userId &&
          character.version === selected.version,
      ),
    )
      ? pendingExport
      : undefined;

  const handleUserClick = useCallback(
    (userId: string) => {
      const u = users.find((x) => x.id === userId);
      if (u) handleSelectUser(u);
    },
    [users, handleSelectUser],
  );

  if (!user && !scopePending) return <UnauthenticatedState />;

  const isShowingUserList = isAdminMode && !targetUserId;
  const pending = scopePending || isLoading || (isShowingUserList && isLoadingUsers && users.length === 0);
  const isGalleryEmpty = characters.length === 0 && folders.length === 0;
  const dialogLoadingLabel = folderDialogOpen
    ? "Carregando pasta"
    : "Carregando diálogo";

  return (
    <GalleryLayout
      title={isShowingUserList ? "Infinity Corp" : "Galeria de fichas"}
      description={
        isShowingUserList
          ? "Gerencie contas ou abra a galeria de um usuário."
          : "Abra uma ficha ou organize seus personagens em pastas."
      }
      searchPlaceholder={
        isShowingUserList
          ? "Pesquisar por nome ou e-mail..."
          : "Pesquisar por nome ou codinome..."
      }
      searchQuery={searchQuery}
      controlsPending={pending || Boolean(error)}
      rootNavigationAvailableWhilePending={Boolean(!scopePending && user && isAdmin && isAdminMode && targetUserId)}
      onSearchChange={setSearchQuery}
      currentFolderId={currentFolderId}
      folderPath={folderPath}
      onFolderClick={handleFolderClick}
      rootLabel={isAdminMode ? "Contas" : "Todas as fichas"}
      actions={
        !isShowingUserList && (
          <GalleryActions
            pending={pending || Boolean(error)}
            isAdminMode={isAdminMode}
            targetUserId={targetUserId}
            onNewFolder={onNewFolder}
            onNewCharacter={onNewCharacter}
            onImport={() => setExchangeDialogOpen(true)}
            onExport={() => runGalleryExport(handleExportGallery)}
            onDownloadTemplate={downloadTemplate}
          />
        )
      }
    >
      {visiblePendingExport && (
        <ExportMediaDialog
          omitted={visiblePendingExport.omitted}
          onCancel={() => setPendingExport(undefined)}
          onConfirm={() => {
            downloadCharacterPack(
              visiblePendingExport.pack,
              visiblePendingExport.filename,
            );
            toast.success("Pacote exportado sem imagens de poderes.");
          }}
        />
      )}
      <GalleryDialogBoundary label={dialogLoadingLabel}>
        <Dialogs
          folderDialogOpen={folderDialogOpen}
          deleteFolderDialogOpen={deleteFolderDialogOpen}
          folderToDelete={folderToDelete}
          folderToEdit={folderToEdit}
          currentFolderId={currentFolderId}
          setFolderDialogOpen={setFolderDialogOpen}
          setDeleteFolderDialogOpen={setDeleteFolderDialogOpen}
          setFolderToDelete={setFolderToDelete}
          setFolderToEdit={setFolderToEdit}
          handleCreateFolder={handleCreateFolder}
          handleUpdateFolder={handleUpdateFolder}
          handleDeleteFolder={handleDeleteFolder}
          setCurrentFolderId={setCurrentFolderId}
        />
        {isExchangeDialogOpen ? (
          <CharacterExchangeDialog
            open
            folders={folders}
            onOpenChange={setExchangeDialogOpen}
            onImport={handleImport}
          />
        ) : null}
      </GalleryDialogBoundary>

      {pending ? (
        <LoadingState label={isShowingUserList ? "Carregando contas" : "Carregando fichas"} />
      ) : error ? (
        <ErrorState error={error} />
      ) : isShowingUserList ? (
        <AdminUserList users={filteredUsers} onUserClick={handleUserClick} />
      ) : isGalleryEmpty ? (
        <div
          className={
            isAdminMode
              ? "text-center py-20 border-2 border-dashed rounded-2xl bg-muted/5"
              : ""
          }
        >
          {isAdminMode ? (
            <div className="flex flex-col items-center gap-2">
              <p className="text-base font-semibold">
                Nenhuma ficha nesta pasta
              </p>
              <p className="text-sm text-muted-foreground">
                Este usuário não possui fichas nesta pasta.
              </p>
            </div>
          ) : (
            <EmptyState onCreate={onNewCharacter} />
          )}
        </div>
      ) : (
        <GalleryGrid
          folders={filteredFolders}
          allFolders={folders}
          characters={filteredCharacters}
          onFolderClick={setCurrentFolderId}
          onFolderDelete={(f) => {
            setFolderToDelete(f);
            setDeleteFolderDialogOpen(true);
          }}
          onFolderEdit={(f) => {
            setFolderToEdit(f);
            setFolderDialogOpen(true);
          }}
          onCharacterSelect={handleSelectCharacter}
          onCharacterDelete={handleDeleteCharacter}
          onCharacterExport={(character) =>
            runGalleryExport(() => handleExportCharacter(character))
          }
          onMoveToFolder={handleMoveToFolder}
          onSetAdminHidden={handleSetAdminHidden}
          onSetFolderAdminHidden={handleSetFolderAdminHidden}
          folderVisibility={folderVisibility}
          deletingId={deletingId}
          isAdmin={isAdmin}
          isAdminMode={isAdminMode}
          targetUserId={targetUserId}
          ownUserId={ownUserId}
          onResetFilters={onResetFilters}
        />
      )}
    </GalleryLayout>
  );
}

export default CharacterGallery;

// Optimized Dialogs Component
const Dialogs = React.memo(function Dialogs({
  folderDialogOpen,
  deleteFolderDialogOpen,
  folderToDelete,
  folderToEdit,
  currentFolderId,
  setFolderDialogOpen,
  setDeleteFolderDialogOpen,
  setFolderToDelete,
  setFolderToEdit,
  handleCreateFolder,
  handleUpdateFolder,
  handleDeleteFolder,
  setCurrentFolderId,
}: {
  folderDialogOpen: boolean;
  deleteFolderDialogOpen: boolean;
  folderToDelete: Folder | null;
  folderToEdit: Folder | null;
  currentFolderId: string | null;
  setFolderDialogOpen: (open: boolean) => void;
  setDeleteFolderDialogOpen: (open: boolean) => void;
  setFolderToDelete: (folder: Folder | null) => void;
  setFolderToEdit: (folder: Folder | null) => void;
  handleCreateFolder: (name: string, parentId?: string | null) => Promise<void>;
  handleUpdateFolder: (folderId: string, name: string) => Promise<void>;
  handleDeleteFolder: (folderId: string) => Promise<void>;
  setCurrentFolderId: (id: string | null) => void;
}) {
  type DialogKey = "folder" | "delete";
  const closeTimersRef = React.useRef<
    Record<DialogKey, ReturnType<typeof setTimeout> | null>
  >({
    folder: null,
    delete: null,
  });

  const clearCloseTimer = useCallback((key: DialogKey) => {
    const timer = closeTimersRef.current[key];
    if (timer !== null) {
      clearTimeout(timer);
      closeTimersRef.current[key] = null;
    }
  }, []);

  const deferClose = useCallback(
    (key: DialogKey, callback: () => void) => {
      clearCloseTimer(key);
      closeTimersRef.current[key] = setTimeout(() => {
        closeTimersRef.current[key] = null;
        callback();
      }, 0);
    },
    [clearCloseTimer],
  );

  React.useEffect(() => {
    const timers = closeTimersRef.current;
    return () => {
      Object.values(timers).forEach((timer) => {
        if (timer !== null) clearTimeout(timer);
      });
    };
  }, []);

  const onNewFolderOpenChange = useCallback(
    (open: boolean) => {
      if (!open) {
        deferClose("folder", () => {
          setFolderDialogOpen(false);
          setFolderToEdit(null);
        });
      } else {
        clearCloseTimer("folder");
        setFolderDialogOpen(true);
      }
    },
    [clearCloseTimer, deferClose, setFolderDialogOpen, setFolderToEdit],
  );

  const onDeleteFolderOpenChange = useCallback(
    (open: boolean) => {
      if (!open) {
        deferClose("delete", () => {
          setDeleteFolderDialogOpen(false);
          setFolderToDelete(null);
        });
      } else {
        clearCloseTimer("delete");
        setDeleteFolderDialogOpen(true);
      }
    },
    [clearCloseTimer, deferClose, setDeleteFolderDialogOpen, setFolderToDelete],
  );

  const onConfirmDelete = useCallback(async () => {
    if (folderToDelete) {
      await handleDeleteFolder(folderToDelete.id);
      if (currentFolderId === folderToDelete.id) {
        setCurrentFolderId(folderToDelete.parentId || null);
      }
    }
  }, [folderToDelete, handleDeleteFolder, currentFolderId, setCurrentFolderId]);

  return (
    <>
      {folderDialogOpen ? (
        <NewFolderDialog
          open
          onOpenChange={onNewFolderOpenChange}
          onCreate={handleCreateFolder}
          onUpdate={handleUpdateFolder}
          parentId={currentFolderId}
          folderToEdit={folderToEdit}
        />
      ) : null}

      {deleteFolderDialogOpen ? (
        <DeleteFolderDialog
          open
          folderName={folderToDelete?.name || ""}
          onOpenChange={onDeleteFolderOpenChange}
          onConfirm={onConfirmDelete}
        />
      ) : null}
    </>
  );
});
