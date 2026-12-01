"use client";

import cardStyles from "./character-card.module.css";
import React from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FolderCard } from "@/components/ui/custom/folder-card";
import { CharacterCard } from "./character-card";
import type {
  CharacterDocument,
  Folder as FolderType,
} from "@/lib/types/character";

interface GalleryGridProps {
  folders: FolderType[];
  allFolders: FolderType[];
  characters: CharacterDocument[];
  onFolderClick: (id: string) => void;
  onFolderDelete: (folder: FolderType) => void;
  onFolderEdit: (folder: FolderType) => void;
  onCharacterSelect: (char: CharacterDocument) => void;
  onCharacterDelete: (id: string) => void;
  onCharacterExport: (character: CharacterDocument) => void;
  onMoveToFolder: (charId: string, folderId: string | null) => void;
  onSetAdminHidden: (charId: string, hidden: boolean) => void;
  onSetFolderAdminHidden: (folderId: string, hidden: boolean) => void;
  deletingId: string | null;
  isAdmin: boolean;
  isAdminMode: boolean;
  targetUserId: string | null;
  ownUserId: string | null;
  onResetFilters: () => void;
  folderVisibility: {
    isHidden: (id: string | null | undefined) => boolean;
    isHiddenByAncestor: (id: string | null | undefined) => boolean;
  };
}

export const GalleryGrid = React.memo(function GalleryGrid({
  folders,
  allFolders,
  characters,
  onFolderClick,
  onFolderDelete,
  onFolderEdit,
  onCharacterSelect,
  onCharacterDelete,
  onCharacterExport,
  onMoveToFolder,
  onSetAdminHidden,
  onSetFolderAdminHidden,
  deletingId,
  isAdmin,
  isAdminMode,
  targetUserId,
  ownUserId,
  onResetFilters,
  folderVisibility,
}: GalleryGridProps) {
  const hasItems = folders.length > 0 || characters.length > 0;
  const canToggleFolderVisibility = Boolean(
    isAdmin && ownUserId && (!isAdminMode || targetUserId === ownUserId),
  );

  if (!hasItems) {
    return (
      <div className="text-center py-12 border-2 border-dashed rounded-lg">
        <Search className="w-12 h-12 mx-auto text-muted-foreground opacity-20 mb-4" />
        <h3 className="text-lg font-medium">Nenhum item encontrado</h3>
        <p className="text-muted-foreground">
          Tente ajustar sua pesquisa ou filtro.
        </p>
        <Button variant="link" onClick={onResetFilters}>
          Limpar filtros
        </Button>
      </div>
    );
  }

  return (
    <div className={cardStyles.galleryGrid}>
      {/* Folders */}
      {folders.map((folder) => (
        <FolderCard
          key={`folder-${folder.id}`}
          className={cardStyles.folderTile}
          folder={folder}
          onClick={() => onFolderClick(folder.id)}
          onDelete={() => onFolderDelete(folder)}
          onEdit={() => onFolderEdit(folder)}
          adminHidden={Boolean(folder.adminHidden)}
          adminHiddenByAncestor={folderVisibility.isHiddenByAncestor(folder.id)}
          canToggleAdminHidden={canToggleFolderVisibility}
          onToggleAdminHidden={() =>
            onSetFolderAdminHidden(folder.id, !folder.adminHidden)
          }
        />
      ))}

      {/* Characters */}
      {characters.map((character) => {
        const folderHidden = folderVisibility.isHidden(
          character.folderId ?? null,
        );
        const isHiddenEffective = Boolean(
          character.adminHidden || folderHidden,
        );
        const hiddenLabel = character.adminHidden
          ? "Oculta p/ admins"
          : folderHidden
            ? "Oculta pela pasta"
            : null;

        return (
          <div key={`char-${character.id}`} className="relative group">
            <CharacterCard
              character={character}
              onSelect={() => onCharacterSelect(character)}
              onDelete={() => onCharacterDelete(character.id)}
              onExport={() => onCharacterExport(character)}
              isDeleting={deletingId === character.id}
              canToggleAdminHidden={Boolean(
                isAdmin && ownUserId && character.userId === ownUserId,
              )}
              onToggleAdminHidden={() =>
                onSetAdminHidden(character.id, !character.adminHidden)
              }
              allFolders={allFolders}
              canMoveToFolder={!isAdminMode || targetUserId === ownUserId}
              onMoveToFolder={(folderId) =>
                onMoveToFolder(character.id, folderId)
              }
              hiddenLabel={hiddenLabel}
              isHiddenEffective={isHiddenEffective}
            />
          </div>
        );
      })}
    </div>
  );
});
