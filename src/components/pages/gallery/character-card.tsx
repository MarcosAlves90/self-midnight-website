"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import {
  BadgeCheck,
  Clock3,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  Folder,
  Move,
  UserRound,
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
    character.identity?.heroName ||
    character.identity?.name ||
    "Ficha sem nome";
  const civilName = character.identity?.name;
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
        <div
          onClick={onSelect}
          className={cn(
            "mobile-deferred-card group relative rounded-xl border bg-card overflow-hidden flex flex-col shadow-sm transition-colors cursor-pointer focus-within:ring-2 focus-within:ring-ring",
            isHiddenEffective
              ? "border-destructive/30 hover:border-destructive/50"
              : "border-border/50 hover:border-primary/40",
          )}
        >
          <div className="absolute top-2 left-2 right-2 z-20 flex items-start justify-end gap-2">
            {isHiddenEffective && (
              <div className="mr-auto inline-flex min-w-0 items-start gap-1.5 rounded-md border border-destructive/30 bg-card px-2 py-1 text-xs text-destructive pointer-events-none">
                <EyeOff
                  className="mt-0.5 size-3.5 shrink-0"
                  aria-hidden="true"
                />
                <span className="wrap-anywhere">
                  {hiddenLabel || "Oculta de outros admins"}
                </span>
              </div>
            )}
            <CardActionsButton
              menuTitle="Ações da ficha"
              ariaLabel={`Abrir ações da ficha ${heroName}`}
              actions={actions}
              isBusy={isDeleting}
            />
          </div>

          <MugshotArea character={character} heroName={heroName} />

          <div className="p-3 sm:p-4 flex flex-col flex-1 gap-3 sm:gap-4 relative z-10 pointer-events-none">
            <CharacterInfo
              heroName={heroName}
              civilName={civilName}
              powerLevel={powerLevel}
              approval={approval}
            />
          </div>

          {/* Invisible link for accessibility and SEO */}
          <a
            href={`/dashboard/personagem/individual/${character.id}`}
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
              onSelect();
            }}
            className="absolute inset-0 z-10"
            aria-label={`Acessar ficha de ${heroName}`}
          />
        </div>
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
      className="pointer-events-none relative aspect-square w-full overflow-hidden bg-muted/30 after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:border-b"
    >
      <CharacterImage
        src={character.identity.profileImage}
        alt={heroName}
        imagePosition={character.identity.imagePosition}
        fill
        sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, (max-width: 1280px) 25vw, (max-width: 1536px) 20vw, 16vw"
        fallback={
          <div className="grid h-full w-full place-items-center text-muted-foreground">
            <UserRound aria-hidden="true" className="size-8 opacity-50" />
          </div>
        }
      />
    </div>
  );
}

function CharacterInfo({
  heroName,
  civilName,
  powerLevel,
  approval,
}: {
  heroName: string;
  civilName?: string;
  powerLevel: number;
  approval: CharacterApprovalReport;
}) {
  return (
    <div className="min-w-0 space-y-3">
      <div className="min-w-0">
        <h3 className="wrap-anywhere text-sm font-semibold leading-tight group-hover:text-primary sm:text-base">
          {heroName}
        </h3>
        {civilName && civilName !== heroName && (
          <p className="mt-1 wrap-anywhere text-xs text-muted-foreground sm:text-sm">
            {civilName}
          </p>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        Nível de poder{" "}
        <strong className="font-semibold text-foreground">{powerLevel}</strong>
      </p>
      <div
        className={cn(
          "flex min-w-0 items-start gap-1.5 text-xs",
          approval.isApproved ? "text-emerald-400" : "text-amber-400",
        )}
        data-approval-status={approval.status}
        aria-label={`Requisitos automáticos de complicações: ${approval.isApproved ? "atendidos" : "pendentes"}`}
      >
        {approval.isApproved ? (
          <BadgeCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        ) : (
          <Clock3 className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        )}
        {approval.isApproved
          ? "Complicações: requisitos atendidos"
          : "Complicações: requisitos pendentes"}
      </div>
    </div>
  );
}
