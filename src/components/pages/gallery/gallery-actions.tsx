"use client";

import React from "react";
import { Download, FileJson, FolderPlus, PlusCircle, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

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
    "h-9 transition-all",
    isDisabled && "opacity-40 grayscale-[0.5] pointer-events-none",
  );

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        variant="outline"
        size="sm"
        onClick={onImport}
        className={disabledClassName}
        disabled={isDisabled}
      >
        <Upload className="w-4 h-4 mr-2" />
        Importar fichas
      </Button>
      <Button
        variant="outline"
        size="sm"
        onClick={onExport}
        className={disabledClassName}
        disabled={isDisabled}
      >
        <FileJson className="w-4 h-4 mr-2" />
        Exportar galeria
      </Button>
      <Button
        variant="outline"
        size="sm"
        onClick={onDownloadTemplate}
        className={disabledClassName}
        disabled={isDisabled}
      >
        <Download className="w-4 h-4 mr-2" />
        Baixar modelo para IA
      </Button>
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
