"use client";

import React from "react";
import {
  Download,
  FileJson,
  FolderPlus,
  MoreHorizontal,
  PlusCircle,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface GalleryActionsProps {
  isAdminMode: boolean;
  targetUserId: string | null;
  onNewFolder: () => void;
  onNewCharacter: () => void;
  onImport: () => void;
  onExport: () => void;
  onDownloadTemplate: () => void;
}

export const GalleryActions = React.memo(function GalleryActions({
  onNewFolder,
  onNewCharacter,
  onImport,
  onExport,
  onDownloadTemplate,
  isAdminMode,
  targetUserId,
}: GalleryActionsProps) {
  const isDisabled = isAdminMode && !targetUserId;
  const disabledClassName = cn(
    "min-h-11 transition-colors",
    isDisabled && "opacity-40 grayscale-[0.5] pointer-events-none",
  );

  return (
    <div className="flex flex-wrap items-center gap-2">
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            className={cn(disabledClassName, "touch-manipulation")}
            disabled={isDisabled}
            aria-label="Abrir ferramentas da galeria"
          >
            <MoreHorizontal className="size-4" />
            <span>Ferramentas</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="w-64"
          data-gallery-tools-menu="true"
        >
          <DropdownMenuLabel className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Intercâmbio de fichas
          </DropdownMenuLabel>
          <DropdownMenuItem onSelect={onImport}>
            <Upload className="text-primary" />
            Importar fichas
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onExport}>
            <FileJson className="text-primary" />
            Exportar galeria
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={onDownloadTemplate}>
            <Download className="text-primary" />
            Baixar modelo para IA
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Button
        variant="outline"
        size="sm"
        onClick={onNewFolder}
        className={disabledClassName}
        disabled={isDisabled}
      >
        <FolderPlus className="w-4 h-4 mr-2" />
        Nova Pasta
      </Button>
      <Button
        size="sm"
        onClick={onNewCharacter}
        className={disabledClassName}
        disabled={isDisabled}
      >
        <PlusCircle className="w-4 h-4 mr-2" />
        Nova Ficha
      </Button>
    </div>
  );
});
