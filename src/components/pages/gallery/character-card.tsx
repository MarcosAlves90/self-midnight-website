"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  BadgeCheck,
  Clock3,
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
import {
  evaluateCharacterApproval,
  type CharacterApprovalReport,
} from "@/modules/character-approval";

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
  const approval = evaluateCharacterApproval(character.identity.complications);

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
            "mobile-deferred-card group/card @container/card relative isolate flex h-full min-w-0 flex-col rounded-2xl border bg-linear-to-br from-primary/14 via-card to-card p-2 shadow-sm transition-colors hover:border-primary/50 focus-within:ring-2 focus-within:ring-ring",
            isHiddenEffective ? "border-destructive/45" : "border-primary/25",
          )}
        >
          <div className="flex flex-1 flex-col overflow-hidden rounded-xl border border-primary/20 bg-card/80">
            <div className="flex min-w-0 items-start justify-between gap-2 bg-primary/7 px-2.5 py-2.5 @max-[11rem]/card:min-h-[4.625rem] sm:px-3">
              <div className="min-w-0">
                <h3 className="wrap-anywhere text-sm leading-tight font-semibold tracking-tight text-foreground sm:text-base">
                  {heroName}
                </h3>
                {civilName && civilName !== heroName && (
                  <p className="mt-0.5 wrap-anywhere text-xs text-muted-foreground">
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

            <MugshotArea character={character} heroName={heroName} />

            <div className="flex flex-1 flex-col gap-2.5 px-2.5 pt-2.5 sm:px-3">
              {isHiddenEffective && (
                <p className="flex min-w-0 items-start gap-1.5 text-xs text-destructive">
                  <EyeOff className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                  <span className="wrap-anywhere">
                    {hiddenLabel || "Oculta de outros admins"}
                  </span>
                </p>
              )}
              <ApprovalStatus approval={approval} />
              <div className="mt-auto flex min-w-0 items-center justify-between gap-1 border-t border-primary/15">
                <a
                  href={`/dashboard/individual/${character.id}`}
                  onClick={(event) => {
                    if (
                      event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
                    ) return;
                    event.preventDefault();
                    onSelect();
                  }}
                  className="inline-flex min-h-11 min-w-0 items-center gap-1 text-xs font-medium whitespace-nowrap text-foreground outline-none after:absolute after:inset-0 after:z-10 after:rounded-2xl group-hover/card:text-primary motion-safe:transition-colors"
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
}: {
  character: CharacterDocument;
  heroName: string;
}) {
  return (
    <div
      data-character-portrait
      className="relative aspect-square w-full shrink-0 overflow-hidden border-y border-primary/25 bg-muted/35"
    >
      <CharacterImage
        src={character.identity.profileImage}
        alt={heroName}
        imagePosition={character.identity.imagePosition}
        fill
        sizes="(max-width: 360px) 90vw, (max-width: 640px) 50vw, (max-width: 1024px) 33vw, (max-width: 1280px) 25vw, (max-width: 1536px) 20vw, 16vw"
        fallback={
          <div
            aria-hidden="true"
            className="grid h-full place-items-center bg-radial from-primary/16 to-transparent"
          >
            <div className="grid size-2/5 rotate-45 place-items-center rounded-lg border border-primary/20 bg-primary/6 shadow-[0_0_0_0.375rem_var(--color-card)]">
              <VenetianMask className="size-1/2 -rotate-45 text-primary/65" />
            </div>
          </div>
        }
      />
    </div>
  );
}

function ApprovalStatus({ approval }: { approval: CharacterApprovalReport }) {
  const label = approval.isApproved
    ? "Complicações: requisitos atendidos"
    : "Complicações: requisitos pendentes";
  return (
    <p
      className={cn(
        "flex min-w-0 items-start gap-1.5 text-xs",
        approval.isApproved ? "text-emerald-400" : "text-amber-400",
      )}
      data-approval-status={approval.status}
    >
      {approval.isApproved ? (
        <BadgeCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
      ) : (
        <Clock3 className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
      )}
      <span className="sr-only">{label}</span>
      <span aria-hidden="true" className="wrap-anywhere">
        <span className="@max-[11rem]/card:hidden">Complicações: </span>
        <span className="@max-[11rem]/card:capitalize">
          {approval.isApproved ? "requisitos atendidos" : "requisitos pendentes"}
        </span>
      </span>
    </p>
  );
}
