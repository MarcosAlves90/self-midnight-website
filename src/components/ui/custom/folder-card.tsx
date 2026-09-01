"use client";

import {
  Folder as FolderIcon,
  MoreVertical,
  Trash2,
  ChevronRight,
  Pencil,
  EyeOff,
  Eye,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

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
  label = "Acessar Arquivos",
  adminHidden = false,
  adminHiddenByAncestor = false,
  canToggleAdminHidden = false,
  onToggleAdminHidden,
}: FolderCardProps) {
  const isHiddenEffective = adminHidden || adminHiddenByAncestor;
  const hiddenLabel = adminHidden
    ? "Oculta p/ admins"
    : adminHiddenByAncestor
      ? "Oculta pela pasta pai"
      : null;
  const menuItemBaseClass =
    "cursor-pointer rounded-md text-sm gap-2 py-2 focus:bg-muted/70";

  const stopCardNavigation = (e: {
    preventDefault: () => void;
    stopPropagation: () => void;
  }) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleMenuAction =
    (action?: () => void) =>
    (e: { preventDefault: () => void; stopPropagation: () => void }) => {
      stopCardNavigation(e);
      action?.();
    };

  return (
    <div
      onClick={onClick}
      className={cn(
        "mobile-deferred-card group relative rounded-xl border bg-card/50 backdrop-blur-sm p-5 transition-all duration-300 flex flex-col gap-4 shadow-sm hover:shadow-md cursor-pointer overflow-hidden",
        isHiddenEffective
          ? "border-destructive/30 hover:border-destructive/50"
          : "border-border/50 hover:border-primary/40"
      )}
    >
      {/* Decorative background gradient */}
      <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
      
      {/* Decorative background icon */}
      <FolderIcon className="absolute -right-6 -bottom-6 w-32 h-32 text-primary/[0.03] -rotate-12 group-hover:text-primary/[0.08] group-hover:scale-110 transition-all duration-500" />

      <div className="flex justify-between items-start relative z-10 gap-2">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className={cn(
            "p-2.5 rounded-lg transition-colors duration-300 shrink-0",
            isHiddenEffective 
              ? "bg-destructive/10 text-destructive group-hover:bg-destructive/20" 
              : "bg-primary/10 text-primary group-hover:bg-primary/20"
          )}>
            <FolderIcon className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
          
          <div className="flex flex-col min-w-0 flex-1">
            <span className="text-[9px] sm:text-[10px] font-medium uppercase tracking-wider text-muted-foreground/70 truncate">
              Diretório
            </span>
            <Tooltip>
              <TooltipTrigger asChild>
                <h3 className="font-semibold text-sm sm:text-base leading-tight truncate group-hover:text-primary transition-colors">
                  {folder.name}
                </h3>
              </TooltipTrigger>
              <TooltipContent side="top" align="start" className="max-w-[280px] break-words">
                {folder.name}
              </TooltipContent>
            </Tooltip>
          </div>
        </div>

        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 rounded-full opacity-100 sm:opacity-0 sm:group-hover:opacity-100 data-[state=open]:opacity-100 transition-opacity hover:bg-muted/80 shrink-0"
              aria-label={`Abrir ações da pasta ${folder.name}`}
              onClick={(e) => e.stopPropagation()}
            >
              <MoreVertical className="w-4 h-4 text-muted-foreground" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56 p-1.5">
            <DropdownMenuLabel className="px-2 pb-1.5 text-[11px] font-semibold text-muted-foreground">
              Ações da pasta
            </DropdownMenuLabel>
            {canToggleAdminHidden && onToggleAdminHidden && (
              <DropdownMenuItem
                onPointerDown={(e) => e.stopPropagation()}
                onSelect={handleMenuAction(onToggleAdminHidden)}
                className={menuItemBaseClass}
              >
                {adminHidden ? (
                  <Eye className="w-4 h-4 mr-2 text-emerald-500" />
                ) : (
                  <EyeOff className="w-4 h-4 mr-2 text-destructive" />
                )}
                {adminHidden ? "Mostrar para admins" : "Ocultar de admins"}
              </DropdownMenuItem>
            )}
            {onEdit && (
              <DropdownMenuItem
                onPointerDown={(e) => e.stopPropagation()}
                onSelect={handleMenuAction(onEdit)}
                className={menuItemBaseClass}
              >
                <Pencil className="w-4 h-4 mr-2" />
                Editar Nome
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className={cn(
                menuItemBaseClass,
                "text-destructive focus:text-destructive focus:bg-destructive/10",
              )}
              onPointerDown={(e) => e.stopPropagation()}
              onSelect={handleMenuAction(onDelete)}
            >
              <Trash2 className="w-4 h-4 mr-2" />
              Excluir Pasta
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="flex items-center justify-between mt-auto pt-3 border-t border-border/40 relative z-10 gap-2">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <div
            className={cn(
              "w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full shrink-0",
              isHiddenEffective ? "bg-destructive" : "bg-emerald-500"
            )}
          />
          <span className="text-[9px] sm:text-[11px] font-medium text-muted-foreground truncate">
            {isHiddenEffective ? hiddenLabel : "Visível p/ admins"}
          </span>
        </div>
        <div className="flex items-center gap-1 text-muted-foreground group-hover:text-primary transition-colors shrink-0">
          <span className="text-[9px] sm:text-[11px] font-medium uppercase tracking-wider hidden sm:inline-block">
            {label}
          </span>
          <ChevronRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 group-hover:translate-x-1 transition-transform" />
        </div>
      </div>
    </div>
  );
}
