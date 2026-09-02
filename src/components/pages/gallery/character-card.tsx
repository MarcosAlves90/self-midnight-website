"use client";

import dynamic from "next/dynamic";
import { useCallback, useState } from "react";
import {
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  Folder,
  Loader2,
  MoreVertical,
  Move,
  Shield,
  Trash2,
} from "lucide-react";
import type { CharacterDocument, Folder as FolderType } from "@/lib/types/character";
import { CharacterImage } from "@/components/ui/custom/character-image";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import { cn } from "@/lib/utils";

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
  const [contextMenuPosition, setContextMenuPosition] = useState<{
    x: number;
    y: number;
  } | null>(null);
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

  const handleContextMenu = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      event.preventDefault();
      event.stopPropagation();
      setContextMenuPosition({ x: event.clientX, y: event.clientY });
    },
    [],
  );

  return (
    <>
      <div
        onClick={onSelect}
        onContextMenu={handleContextMenu}
        className={cn(
          "mobile-deferred-card group relative rounded-xl border bg-card/50 backdrop-blur-sm overflow-hidden transition-all duration-300 flex flex-col shadow-sm hover:shadow-md cursor-pointer",
          isHiddenEffective
            ? "border-destructive/30 hover:border-destructive/50"
            : "border-border/50 hover:border-primary/40",
        )}
      >
        {/* Decorative background gradient */}
        <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />

        <div className="absolute top-2 right-2 z-20 flex flex-col gap-1.5 items-end max-w-[70%]">
          <div
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[9px] font-bold uppercase tracking-wider shadow-sm backdrop-blur-md max-w-full",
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
        </div>

        <MugshotArea character={character} heroName={heroName} />

        <div className="p-3 sm:p-4 flex flex-col flex-1 gap-3 sm:gap-4 relative z-10">
          <CharacterInfo
            heroName={heroName}
            fileId={fileId}
            civilName={civilName}
            powerLevel={powerLevel}
            updatedAt={updatedAt}
          />

          <CharacterActions
            isDeleting={isDeleting}
            onDelete={() => setIsDeleteDialogOpen(true)}
            onExport={onExport}
            canToggleAdminHidden={canToggleAdminHidden}
            adminHidden={Boolean(character.adminHidden)}
            onToggleAdminHidden={onToggleAdminHidden}
            allFolders={allFolders}
            canMoveToFolder={canMoveToFolder}
            onMoveToFolder={onMoveToFolder}
            contextMenuPosition={contextMenuPosition}
            onContextMenuOpenChange={(open) => {
              if (!open) setContextMenuPosition(null);
            }}
            characterName={heroName}
          />
        </div>

        {/* Invisible link for accessibility and SEO */}
        <a
          href={`/dashboard/personagem/individual/${character.id}`}
          onClick={(e) => {
            e.preventDefault();
            onSelect();
          }}
          className="absolute inset-0 z-0"
          aria-label={`Acessar ficha de ${heroName}`}
        />
      </div>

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
    <div className="h-48 w-full bg-muted/20 overflow-hidden relative border-b border-border/50">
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
      <div className="absolute inset-0 bg-gradient-to-t from-background/90 via-background/20 to-transparent z-10" />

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
}: {
  heroName: string;
  fileId: string;
  civilName: string;
  powerLevel: number;
  updatedAt: string;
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

function CharacterActions({
  isDeleting,
  onDelete,
  onExport,
  canToggleAdminHidden,
  adminHidden,
  onToggleAdminHidden,
  allFolders,
  canMoveToFolder,
  onMoveToFolder,
  contextMenuPosition,
  onContextMenuOpenChange,
  characterName,
}: {
  isDeleting: boolean;
  onDelete: () => void;
  onExport?: () => void;
  canToggleAdminHidden: boolean;
  adminHidden: boolean;
  onToggleAdminHidden?: () => void;
  allFolders: FolderType[];
  canMoveToFolder: boolean;
  onMoveToFolder?: (folderId: string | null) => void;
  contextMenuPosition: { x: number; y: number } | null;
  onContextMenuOpenChange: (open: boolean) => void;
  characterName: string;
}) {
  return (
    <div className="flex items-center justify-between gap-2 mt-auto pt-3 border-t border-border/40 relative z-10">
      <span className="hidden text-[9px] font-bold uppercase tracking-widest text-muted-foreground/70 sm:inline">
        Ações da ficha
      </span>
      <CharacterActionMenu
        characterName={characterName}
        isDeleting={isDeleting}
        onDelete={onDelete}
        onExport={onExport}
        canToggleAdminHidden={canToggleAdminHidden}
        adminHidden={adminHidden}
        onToggleAdminHidden={onToggleAdminHidden}
        allFolders={allFolders}
        canMoveToFolder={canMoveToFolder}
        onMoveToFolder={onMoveToFolder}
        contextMenuPosition={contextMenuPosition}
        onContextMenuOpenChange={onContextMenuOpenChange}
      />
    </div>
  );
}

interface CharacterActionMenuProps {
  characterName: string;
  isDeleting: boolean;
  onDelete: () => void;
  onExport?: () => void;
  canToggleAdminHidden: boolean;
  adminHidden: boolean;
  onToggleAdminHidden?: () => void;
  allFolders: FolderType[];
  canMoveToFolder: boolean;
  onMoveToFolder?: (folderId: string | null) => void;
  contextMenuPosition: { x: number; y: number } | null;
  onContextMenuOpenChange: (open: boolean) => void;
}

function CharacterActionMenu({
  characterName,
  isDeleting,
  onDelete,
  onExport,
  canToggleAdminHidden,
  adminHidden,
  onToggleAdminHidden,
  allFolders,
  canMoveToFolder,
  onMoveToFolder,
  contextMenuPosition,
  onContextMenuOpenChange,
}: CharacterActionMenuProps) {
  const stopPropagation = (event: { stopPropagation: () => void }) =>
    event.stopPropagation();
  const runAction = (action: () => void) => (
    event: { stopPropagation: () => void },
  ) => {
    stopPropagation(event);
    action();
  };

  const menuItems = (
    <>
      <DropdownMenuLabel className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        Ações da ficha
      </DropdownMenuLabel>
      {onExport ? (
        <DropdownMenuItem
          onPointerDown={stopPropagation}
          onSelect={runAction(onExport)}
        >
          <Download className="text-primary" />
          Exportar ficha
        </DropdownMenuItem>
      ) : null}
      {canMoveToFolder && onMoveToFolder ? (
        <DropdownMenuSub>
          <DropdownMenuSubTrigger onPointerDown={stopPropagation}>
            <Move className="text-primary" />
            Mover para...
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-52">
            <DropdownMenuItem
              onPointerDown={stopPropagation}
              onSelect={runAction(() => onMoveToFolder(null))}
            >
              <ChevronRight className="text-muted-foreground" />
              Sem pasta
            </DropdownMenuItem>
            {allFolders.length > 0 ? <DropdownMenuSeparator /> : null}
            {allFolders.map((folder) => (
              <DropdownMenuItem
                key={folder.id}
                onPointerDown={stopPropagation}
                onSelect={runAction(() => onMoveToFolder(folder.id))}
              >
                <Folder className="text-muted-foreground" />
                <span className="truncate">{folder.name}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
      ) : null}
      {canToggleAdminHidden && onToggleAdminHidden ? (
        <DropdownMenuItem
          onPointerDown={stopPropagation}
          onSelect={runAction(onToggleAdminHidden)}
        >
          {adminHidden ? (
            <Eye className="text-emerald-500" />
          ) : (
            <EyeOff className="text-destructive" />
          )}
          {adminHidden ? "Mostrar para admins" : "Ocultar de outros admins"}
        </DropdownMenuItem>
      ) : null}
      <DropdownMenuSeparator />
      <DropdownMenuItem
        disabled={isDeleting}
        variant="destructive"
        onPointerDown={stopPropagation}
        onSelect={runAction(onDelete)}
      >
        {isDeleting ? (
          <Loader2 className="animate-spin" />
        ) : (
          <Trash2 />
        )}
        Eliminar ficha
      </DropdownMenuItem>
    </>
  );

  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-9 touch-manipulation gap-1.5 px-2.5 text-xs sm:px-3"
            aria-label={`Abrir ações da ficha ${characterName}`}
            onClick={stopPropagation}
          >
            {isDeleting ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <MoreVertical className="size-3.5" />
            )}
            <span>Mais ações</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="w-60"
          data-character-action-menu="button"
        >
          {menuItems}
        </DropdownMenuContent>
      </DropdownMenu>

      <DropdownMenu
        modal={false}
        open={Boolean(contextMenuPosition)}
        onOpenChange={onContextMenuOpenChange}
      >
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            data-character-context-trigger="true"
            className="pointer-events-none fixed z-[-1] size-px opacity-0"
            style={{
              left: contextMenuPosition?.x ?? 0,
              top: contextMenuPosition?.y ?? 0,
            }}
          />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          sideOffset={0}
          className="w-60"
          data-character-action-menu="context"
        >
          {menuItems}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
