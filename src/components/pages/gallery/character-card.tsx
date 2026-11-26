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
  Shield,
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
    character.identity?.heroName || character.identity?.name || "UNKNOWN";
  const civilName = character.identity?.name || "CLASSIFIED";
  const powerLevel =
    (character.status as { powerLevel?: number }).powerLevel ?? 0;
  const fileId = character.id.slice(-8).toUpperCase();
  const updatedAt = new Date(character.updatedAt).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
  });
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
            "mobile-deferred-card group relative rounded-xl border bg-card/50 backdrop-blur-sm overflow-hidden transition-all duration-300 flex flex-col shadow-sm hover:shadow-md cursor-pointer",
            isHiddenEffective
              ? "border-destructive/30 hover:border-destructive/50"
              : "border-border/50 hover:border-primary/40",
          )}
        >
          {/* Decorative background gradient */}
          <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />

          <div className="absolute top-2 left-2 right-2 z-20 flex items-start justify-between gap-2">
            <div
              className={cn(
                "inline-flex max-w-[calc(100%-2.75rem)] items-center gap-1.5 rounded-full border px-2.5 py-1 text-[9px] font-bold uppercase tracking-wider shadow-sm backdrop-blur-md pointer-events-none",
                isHiddenEffective
                  ? "border-destructive/30 bg-destructive/20 text-destructive"
                  : "border-emerald-500/30 bg-emerald-500/20 text-emerald-500",
              )}
            >
              {isHiddenEffective ? (
                <EyeOff className="w-3 h-3 shrink-0" />
              ) : (
                <Eye className="w-3 h-3 shrink-0" />
              )}
              <span className="truncate">
                {isHiddenEffective ? hiddenLabel : "Visível p/ admins"}
              </span>
            </div>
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
              fileId={fileId}
              civilName={civilName}
              powerLevel={powerLevel}
              updatedAt={updatedAt}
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
    <div className="h-48 w-full bg-muted/20 overflow-hidden relative border-b border-border/50 pointer-events-none">
      {/* Height Scale Visual Effect */}
      <div className="absolute inset-0 opacity-10 pointer-events-none flex flex-col justify-between py-2 px-1 font-mono z-10">
        {[...Array(8)].map((_, i) => (
          <div
            key={i}
            className="w-full border-t border-foreground/50 flex justify-end"
          >
            <span className="text-[6px] leading-none pr-0.5">
              {180 - i * 10}
            </span>
          </div>
        ))}
      </div>

      <CharacterImage
        src={character.identity.profileImage}
        alt={heroName}
        imagePosition={character.identity.imagePosition}
        fill
        sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, (max-width: 1280px) 25vw, (max-width: 1536px) 20vw, 16vw"
        className="grayscale contrast-110 brightness-90 group-hover:grayscale-0 group-hover:scale-105 transition-all duration-700 ease-out"
        fallback={
          <div className="h-full w-full flex items-center justify-center bg-muted/30">
            <span className="text-2xl font-bold text-muted-foreground/20 font-mono">
              SEM FOTO
            </span>
          </div>
        }
      />

      {/* Gradient Overlay */}
      <div className="absolute inset-0 bg-gradient-to-t from-background/90 via-background/20 to-transparent z-10 pointer-events-none" />

      <div className="absolute bottom-0 left-0 right-0 py-2 px-3 z-20">
        <p className="text-[8px] text-center tracking-[0.3em] text-muted-foreground/80 font-bold uppercase">
          SEVASTOPOL / UNIDADE-44 BASILISC
        </p>
      </div>
    </div>
  );
}

function CharacterInfo({
  heroName,
  fileId,
  civilName,
  powerLevel,
  updatedAt,
  approval,
}: {
  heroName: string;
  fileId: string;
  civilName: string;
  powerLevel: number;
  updatedAt: string;
  approval: CharacterApprovalReport;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-between items-start gap-2 sm:gap-3">
        <div className="flex-1 min-w-0">
          <p className="text-[8px] sm:text-[9px] text-primary font-bold uppercase tracking-widest opacity-80 mb-0.5 truncate">
            Codinome / Alias
          </p>
          <h3 className="font-bold text-xs sm:text-sm leading-tight truncate group-hover:text-primary transition-colors">
            {heroName}
          </h3>
        </div>
        <div className="text-right font-mono shrink-0">
          <p className="text-[8px] sm:text-[9px] text-muted-foreground font-bold uppercase tracking-widest mb-0.5">
            ID Arquivo
          </p>
          <p className="text-[9px] sm:text-[10px] font-bold opacity-80">
            #{fileId}
          </p>
        </div>
      </div>

      <div
        className={cn(
          "inline-flex w-fit items-center gap-1.5 rounded-full border px-2 py-1 text-[9px] font-bold uppercase tracking-wider",
          approval.isApproved
            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-500"
            : "border-amber-500/30 bg-amber-500/10 text-amber-500",
        )}
        data-approval-status={approval.status}
        aria-label={`Requisitos automáticos de complicações: ${approval.isApproved ? "atendidos" : "pendentes"}`}
      >
        {approval.isApproved ? (
          <BadgeCheck className="h-3 w-3" aria-hidden="true" />
        ) : (
          <Clock3 className="h-3 w-3" aria-hidden="true" />
        )}
        {approval.isApproved
          ? "Complicações: requisitos atendidos"
          : "Complicações: requisitos pendentes"}
      </div>
      <div className="grid grid-cols-1 gap-2 sm:gap-3 border-t border-border/40 pt-2 sm:pt-3">
        <div>
          <p className="text-[8px] sm:text-[9px] text-muted-foreground uppercase font-bold tracking-wider mb-0.5 truncate">
            Nome do Indivíduo:
          </p>
          <p className="text-[10px] sm:text-[11px] font-medium truncate">
            {civilName}
          </p>
        </div>

        <div>
          <p className="text-[8px] sm:text-[9px] text-muted-foreground uppercase font-bold tracking-wider mb-0.5 sm:mb-1 truncate">
            Nível de Ameaça:
          </p>
          <div className="flex items-center gap-1.5">
            <Shield
              className={cn(
                "w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0",
                powerLevel > 10 ? "text-destructive" : "text-primary",
              )}
            />
            <p
              className={cn(
                "text-[9px] sm:text-[10px] font-bold tracking-wider truncate",
                powerLevel > 10 ? "text-destructive" : "text-primary",
              )}
            >
              CLASSE-{powerLevel}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
