"use client";

import { useId, useMemo } from "react";
import {
  Folder as FolderIcon,
  Trash2,
  ChevronRight,
  Pencil,
  EyeOff,
  Eye,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  CardActionsButton,
  CardActionsMenu,
  type CardAction,
} from "./card-actions-menu";

interface FolderCardProps {
  folder: {
    id: string;
    name: string;
    adminHidden?: boolean;
  };
  onClick: () => void;
  onDelete: () => void;
  onEdit?: () => void;
  label?: string;
  className?: string;
  adminHidden?: boolean;
  adminHiddenByAncestor?: boolean;
  canToggleAdminHidden?: boolean;
  onToggleAdminHidden?: () => void;
}

export function FolderCard({
  folder,
  onClick,
  onDelete,
  onEdit,
  label = "Ver fichas",
  className,
  adminHidden = false,
  adminHiddenByAncestor = false,
  canToggleAdminHidden = false,
  onToggleAdminHidden,
}: FolderCardProps) {
  const visibilityId = useId();
  const isHiddenEffective = adminHidden || adminHiddenByAncestor;
  const hiddenLabel = adminHidden
    ? "Oculta p/ admins"
    : adminHiddenByAncestor
      ? "Oculta pela pasta pai"
      : null;

  const actions = useMemo<CardAction[]>(
    () => [
      ...(canToggleAdminHidden && onToggleAdminHidden
        ? [
            {
              id: "visibility",
              label: adminHidden ? "Mostrar para admins" : "Ocultar de admins",
              icon: adminHidden ? Eye : EyeOff,
              onSelect: onToggleAdminHidden,
            },
          ]
        : []),
      ...(onEdit
        ? [
            {
              id: "edit",
              label: "Editar nome",
              icon: Pencil,
              onSelect: onEdit,
            },
          ]
        : []),
      {
        id: "delete",
        label: "Excluir pasta",
        icon: Trash2,
        onSelect: onDelete,
        destructive: true,
        separatorBefore: true,
      },
    ],
    [adminHidden, canToggleAdminHidden, onDelete, onEdit, onToggleAdminHidden],
  );

  return (
    <CardActionsMenu title="Ações da pasta" actions={actions}>
      <Card
        className={cn(
          "flex min-w-0 flex-row items-center gap-0 overflow-hidden p-0 shadow-none transition-colors hover:border-ring/50",
          isHiddenEffective && "border-destructive/35",
          className,
        )}
      >
        <Button
          type="button"
          variant="ghost"
          onClick={onClick}
          aria-label={`Abrir pasta ${folder.name}`}
          aria-describedby={isHiddenEffective ? visibilityId : undefined}
          className="h-auto min-h-16 min-w-0 flex-1 justify-start gap-2.5 whitespace-normal rounded-none px-3 py-2.5 text-left focus-visible:ring-inset"
        >
          <span
            className={cn(
              "grid size-9 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground",
              isHiddenEffective && "bg-destructive/10 text-destructive",
            )}
          >
            <FolderIcon className="size-4" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block wrap-anywhere text-sm leading-snug font-medium">
              {folder.name}
            </span>
            <span className="mt-0.5 flex items-center gap-1 text-xs leading-snug text-muted-foreground">
              {isHiddenEffective && <EyeOff className="size-3 shrink-0" aria-hidden="true" />}
              <span id={visibilityId}>{hiddenLabel ?? label}</span>
            </span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </Button>
        <div className="mr-1 shrink-0 border-l border-border/70 pl-1">
          <CardActionsButton
            menuTitle="Ações da pasta"
            ariaLabel={`Abrir ações da pasta ${folder.name}`}
            actions={actions}
            className="size-11 rounded-md sm:opacity-100"
          />
        </div>
      </Card>
    </CardActionsMenu>
  );
}
