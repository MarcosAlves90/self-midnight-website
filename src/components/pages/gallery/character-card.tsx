"use client";

import dynamic from "next/dynamic";
import { useMemo, useState, type ReactNode } from "react";
import {
  ArrowUpRight,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  Folder,
  Move,
  VenetianMask,
  Trash2,
} from "lucide-react";
import type {
  CharacterDocument,
  Folder as FolderType,
} from "@/lib/types/character";
import { CharacterImage } from "@/components/ui/custom/character-image";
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
          className={cn(
            styles.card,
            "mobile-deferred-card group/card @container/card relative flex h-full min-w-0 flex-col rounded-none focus-within:ring-2 focus-within:ring-ring",
          )}
        >
          <div
            data-character-card-surface
            className={cn(styles.surface, "relative isolate flex min-w-0 flex-1 flex-col")}
          >
            <div className={styles.frame} aria-hidden="true" />
            <div className={styles.face}>
              <div className={styles.rail} aria-hidden="true">
                <VenetianMask className="size-3.5 shrink-0 @min-[12rem]/card:size-5" />
                <div className={styles.railLabel}>
                  <strong className="text-xs font-semibold">{heroName}</strong>
                  {civilName && civilName !== heroName && (
                    <span className="text-[10px]">{civilName}</span>
                  )}
                </div>
              </div>
              <div className={styles.artPanel}>
                <MugshotArea character={character} heroName={heroName}>
                  <div data-character-portrait-heading
                    className={cn(styles.portraitHeading, "flex min-w-0 items-start justify-between gap-1.5 px-2 py-2 sm:gap-2 sm:px-2.5")}>
                    <div className="min-w-0">
                      <h3 className="line-clamp-2 wrap-anywhere text-sm leading-tight font-semibold tracking-tight text-foreground sm:text-base">
                        {heroName}
                      </h3>
                      {civilName && civilName !== heroName && (
                        <p className="mt-0.5 truncate text-xs text-foreground/85">
                          {civilName}
                        </p>
                      )}
                    </div>
                    <div
                      className="flex min-w-8 shrink-0 flex-col items-center rounded-md border border-primary/35 bg-background/70 px-1.5 py-0.5 text-foreground"
                    >
                      <span className="sr-only">Nível de poder {powerLevel}</span>
                      <span aria-hidden="true" className="text-[9px] font-semibold text-muted-foreground">
                        NP
                      </span>
                      <strong aria-hidden="true" className="text-xs leading-tight tabular-nums sm:text-sm">
                        {powerLevel}
                      </strong>
                    </div>
                  </div>
                </MugshotArea>
              </div>
            </div>

            <div className="mx-1 mb-1 flex min-w-0 flex-col border-t border-primary/20 bg-linear-to-r from-card via-card to-transparent px-2 sm:px-3">
              <div className={styles.foilCorner} aria-hidden="true" />
              {isHiddenEffective && (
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
            </div>
          </div>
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

function MugshotArea({
  character,
  heroName,
  children,
}: {
  character: CharacterDocument;
  heroName: string;
  children: ReactNode;
}) {
  const hasPortrait = Boolean(character.identity.profileImage);
  return (
    <div
      data-character-portrait
      data-portrait-kind={hasPortrait ? "photo" : "fallback"}
      className={cn(
        "relative w-full min-h-0 overflow-hidden",
        hasPortrait ? "aspect-square shrink-0" : "flex-1",
      )}
    >
      <CharacterImage
        src={character.identity.profileImage}
        alt={heroName}
        imagePosition={character.identity.imagePosition}
        className={styles.portraitPhoto}
        fill
        sizes="(max-width: 360px) 90vw, (max-width: 640px) 50vw, (max-width: 1024px) 33vw, (max-width: 1280px) 25vw, (max-width: 1536px) 20vw, 16vw"
        fallback={
          <div
            aria-hidden="true"
            className="absolute inset-0 grid place-items-center"
          >
            <VenetianMask className={styles.placeholderMask} strokeWidth={1} />
          </div>
        }
      />
      {children}
    </div>
  );
}
