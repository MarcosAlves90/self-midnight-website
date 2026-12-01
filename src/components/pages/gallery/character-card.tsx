"use client";

import dynamic from "next/dynamic";
import { useId, useMemo, useState } from "react";
import {
  ArrowUpRight,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  Folder,
  Move,
  Trash2,
} from "lucide-react";
import type {
  CharacterDocument,
  Folder as FolderType,
} from "@/lib/types/character";
import { CharacterCardSurface } from "./character-card-surface";
import {
  CardActionsButton,
  CardActionsMenu,
  type CardAction,
} from "@/components/ui/custom/card-actions-menu";

import { cn } from "@/lib/utils";
import styles from "./character-card.module.css";

const DeleteCharacterDialog = dynamic(
  () =>
    import("./delete-character-dialog").then(
      (module) => module.DeleteCharacterDialog,
    ),
  { ssr: false, loading: () => null },
);

interface CharacterCardProps {
  character: CharacterDocument;
  onSelect: () => void;
  onDelete: () => void;
  onExport?: () => void;
  isDeleting: boolean;
  canToggleAdminHidden: boolean;
  onToggleAdminHidden?: () => void;
  allFolders?: FolderType[];
  canMoveToFolder?: boolean;
  onMoveToFolder?: (folderId: string | null) => void;
  hiddenLabel?: string | null;
  isHiddenEffective?: boolean;
}

export function CharacterCard({
  character,
  onSelect,
  onDelete,
  onExport,
  isDeleting,
  canToggleAdminHidden,
  onToggleAdminHidden,
  allFolders = [],
  canMoveToFolder = false,
  onMoveToFolder,
  hiddenLabel,
  isHiddenEffective = false,
}: CharacterCardProps) {
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const folderVisibilityId = useId();
  const hiddenByFolder = isHiddenEffective && !character.adminHidden;
  const heroName =
    character.identity?.heroName?.trim() ||
    character.identity?.name?.trim() ||
    "Ficha sem nome";
  const civilName = character.identity?.name?.trim();
  const powerLevel =
    (character.status as { powerLevel?: number }).powerLevel ?? 0;

  const actions = useMemo<CardAction[]>(() => {
    const nextActions: CardAction[] = [];

    if (onExport) {
      nextActions.push({
        id: "export",
        label: "Exportar ficha",
        icon: Download,
        onSelect: onExport,
      });
    }

    if (canMoveToFolder && onMoveToFolder) {
      nextActions.push({
        id: "move",
        label: "Mover para...",
        icon: Move,
        submenu: [
          {
            id: "root",
            label: "Sem pasta",
            icon: ChevronRight,
            onSelect: () => onMoveToFolder(null),
          },
          ...allFolders.map((folder) => ({
            id: folder.id,
            label: folder.name,
            icon: Folder,
            onSelect: () => onMoveToFolder(folder.id),
          })),
        ],
      });
    }

    if (canToggleAdminHidden && onToggleAdminHidden) {
      nextActions.push({
        id: "visibility",
        label: character.adminHidden
          ? "Mostrar para admins"
          : "Ocultar de outros admins",
        icon: character.adminHidden ? Eye : EyeOff,
        onSelect: onToggleAdminHidden,
      });
    }

    nextActions.push({
      id: "delete",
      label: "Eliminar ficha",
      icon: Trash2,
      onSelect: () => setIsDeleteDialogOpen(true),
      destructive: true,
      disabled: isDeleting,
      separatorBefore: true,
    });

    return nextActions;
  }, [
    allFolders,
    canMoveToFolder,
    canToggleAdminHidden,
    character.adminHidden,
    isDeleting,
    onExport,
    onMoveToFolder,
    onToggleAdminHidden,
  ]);

  return (
    <>
      <CardActionsMenu title="Ações da ficha" actions={actions}>
        <article
          data-character-card
          data-interactive-card
          className={cn(
            styles.card,
            "group/card @container/card relative rounded-none focus-within:ring-2 focus-within:ring-ring",
          )}
        >
          <CharacterCardSurface
            heroName={heroName}
            civilName={civilName}
            powerLevel={powerLevel}
            favoriteColor={character.identity.favoriteColor}
            profileImage={character.identity.profileImage}
            imagePosition={character.identity.imagePosition}
            hiddenByFolder={hiddenByFolder}
          >
            {hiddenByFolder && (
              <span id={folderVisibilityId} className="sr-only">Oculta pela pasta</span>
            )}
            {isHiddenEffective && !hiddenByFolder && (
              <p className="flex min-w-0 items-start gap-1.5 pt-2.5 text-xs text-destructive">
                <EyeOff className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                <span className="wrap-anywhere">
                  {hiddenLabel || "Oculta de outros admins"}
                </span>
              </p>
            )}
            <div className="mt-auto flex min-w-0 items-center justify-between gap-1">
              <a
                href={`/dashboard/individual/${character.id}`}
                onClick={(event) => {
                  if (
                    event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
                  ) return;
                  event.preventDefault();
                  onSelect();
                }}
                className="inline-flex min-h-11 min-w-0 items-center gap-1 text-xs font-medium whitespace-nowrap text-foreground outline-none after:absolute after:inset-0 after:z-10 after:rounded-none group-hover/card:text-primary motion-safe:transition-colors"
                aria-label={`Acessar ficha de ${heroName}`}
                aria-describedby={hiddenByFolder ? folderVisibilityId : undefined}
              >
                Abrir ficha
                <ArrowUpRight className="size-3 shrink-0" aria-hidden="true" />
              </a>
              <div className="relative z-20">
                <CardActionsButton
                  menuTitle="Ações da ficha"
                  ariaLabel={`Abrir ações da ficha ${heroName}`}
                  actions={actions}
                  isBusy={isDeleting}
                  className="size-11 opacity-100 sm:opacity-100"
                />
              </div>
            </div>
          </CharacterCardSurface>
        </article>
      </CardActionsMenu>

      {isDeleteDialogOpen && (
        <DeleteCharacterDialog
          open
          onOpenChange={setIsDeleteDialogOpen}
          onConfirm={onDelete}
          heroName={heroName}
          isDeleting={isDeleting}
        />
      )}
    </>
  );
}
