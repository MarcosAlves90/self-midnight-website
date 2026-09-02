"use client";

import React from "react";
import { Folder, Move, ChevronRight, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FolderCard } from "@/components/ui/custom/folder-card";
import { CharacterCard } from "./character-card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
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
    <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
      {/* Folders */}
      {folders.map((folder) => (
        <FolderCard
          key={`folder-${folder.id}`}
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
              hiddenLabel={hiddenLabel}
              isHiddenEffective={isHiddenEffective}
            />

          {/* Move to Folder Action */}
          {(!isAdminMode || targetUserId === ownUserId) && (
            <div className="absolute top-2 left-2 z-30 opacity-100 sm:left-auto sm:right-2 sm:opacity-0 sm:group-hover:opacity-100 has-[[data-state=open]]:opacity-100 transition-opacity">
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="secondary"
                    size="icon"
                    aria-label={`Mover ficha ${character.identity.heroName || character.identity.name || "sem nome"} de pasta`}
                    className="h-9 w-9 touch-manipulation rounded-full shadow-md bg-background/80 backdrop-blur-sm border border-border sm:h-8 sm:w-8"
                  >
                    <Move className="w-4 h-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Mover para...
                  </div>
                  <DropdownMenuItem
                    onClick={() => onMoveToFolder(character.id, null)}
                  >
                    <ChevronRight
                      className={cn(
                        "w-4 h-4 mr-2",
                        !character.folderId && "text-primary",
                      )}
                    />
                    Sem Pasta
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  {allFolders.map((f) => (
                    <DropdownMenuItem
                      key={`move-${character.id}-${f.id}`}
                      onClick={() => onMoveToFolder(character.id, f.id)}
                    >
                      <Folder
                        className={cn(
                          "w-4 h-4 mr-2",
                          character.folderId === f.id && "text-primary",
                        )}
                      />
                      {f.name}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          )}
          </div>
        );
      })}
    </div>
  );
});
