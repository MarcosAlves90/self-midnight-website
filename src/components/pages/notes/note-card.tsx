"use client";

import { useRef } from "react";
import { Note } from "@/lib/note-service";
import {
  StickyNote,
  MoreVertical,
  Trash2,
  ExternalLink,
  Clock,
  FileText,
  ChevronRight,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface NoteCardProps {
  note: Note;
  onClick: () => void;
  onDelete: () => void;
}

export function NoteCard({ note, onClick, onDelete }: NoteCardProps) {
  const suppressNextCardClickRef = useRef(false);
  const noteTitle = note.title?.trim() || "Sem título";

  const formattedDate = new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(
    note.updatedAt instanceof Date ? note.updatedAt : new Date(note.updatedAt),
  );

  const stopCardNavigation = (e: {
    preventDefault?: () => void;
    stopPropagation: () => void;
  }) => {
    suppressNextCardClickRef.current = true;
    e.preventDefault?.();
    e.stopPropagation();
  };

  const handleMenuAction = (action: () => void) => {
    return (e: {
      preventDefault?: () => void;
      stopPropagation: () => void;
    }) => {
      stopCardNavigation(e);
      action();
    };
  };

  const menuItemBaseClass =
    "cursor-pointer rounded-md text-sm gap-2 py-2 focus:bg-muted/70";

  const handleCardClick = () => {
    if (suppressNextCardClickRef.current) {
      suppressNextCardClickRef.current = false;
      return;
    }

    onClick();
  };

  return (
    <div
      onClick={handleCardClick}
      className={cn(
        "mobile-deferred-card group relative rounded-xl border bg-card/50 backdrop-blur-sm p-5",
        "hover:border-primary/50 hover:shadow-[0_0_30px_rgba(var(--primary),0.15)]",
        "transition-all duration-500 ease-out",
        "flex flex-col gap-4 cursor-pointer overflow-hidden min-h-[140px] sm:min-h-[160px]",
      )}
    >
      {/* Decorative background icon */}
      <StickyNote className="absolute -right-6 -bottom-6 w-32 h-32 text-primary/[0.03] -rotate-12 group-hover:text-primary/[0.08] group-hover:scale-110 transition-all duration-700 pointer-events-none" />

      <div className="flex justify-between items-start relative z-10 gap-3">
        <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
          <div className="p-2.5 sm:p-3 rounded-xl bg-primary/10 text-primary group-hover:bg-primary group-hover:text-primary-foreground transition-colors duration-500 shrink-0">
            <FileText className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>

          <div className="flex flex-col min-w-0 flex-1">
            <span className="text-[9px] sm:text-[10px] font-medium uppercase tracking-wider text-muted-foreground/70 truncate">
              Anotação
            </span>
            <Tooltip>
              <TooltipTrigger asChild>
                <h3 className="font-semibold text-sm sm:text-base leading-tight truncate group-hover:text-primary transition-colors">
                  {noteTitle}
                </h3>
              </TooltipTrigger>
              <TooltipContent
                side="top"
                align="start"
                className="max-w-[280px] break-words"
              >
                {noteTitle}
              </TooltipContent>
            </Tooltip>
          </div>
        </div>

        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 rounded-full opacity-100 sm:opacity-0 sm:group-hover:opacity-100 data-[state=open]:opacity-100 transition-all hover:bg-muted/80 data-[state=open]:bg-muted/70 shrink-0"
              aria-label={`Abrir ações da anotação ${noteTitle}`}
              onClick={stopCardNavigation}
            >
              <MoreVertical className="w-4 h-4 text-muted-foreground" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56 p-1.5">
            <DropdownMenuLabel className="px-2 pb-1.5 text-[11px] font-semibold text-muted-foreground">
              Ações da anotação
            </DropdownMenuLabel>
            <DropdownMenuItem
              onPointerDown={stopCardNavigation}
              onSelect={handleMenuAction(onClick)}
              className={menuItemBaseClass}
            >
              <ExternalLink className="w-4 h-4 text-primary" />
              Abrir Registro
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className={cn(
                menuItemBaseClass,
                "text-destructive focus:text-destructive focus:bg-destructive/10",
              )}
              onPointerDown={stopCardNavigation}
              onSelect={handleMenuAction(onDelete)}
            >
              <Trash2 className="w-4 h-4" />
              Excluir Anotação
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="space-y-1 relative z-10 flex-1">
        <p className="text-xs sm:text-sm text-muted-foreground/80 line-clamp-2 leading-relaxed group-hover:text-muted-foreground transition-colors">
          {note.content || "Nenhum conteúdo registrado..."}
        </p>
      </div>

      <div className="flex items-center justify-between mt-auto pt-3 border-t border-border/40 relative z-10 gap-2">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 text-muted-foreground">
          <Clock className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
          <span className="text-[9px] sm:text-[11px] font-medium truncate">
            {formattedDate}
          </span>
        </div>
        <div className="flex items-center gap-1 text-muted-foreground group-hover:text-primary transition-colors shrink-0">
          <span className="text-[9px] sm:text-[11px] font-medium uppercase tracking-wider hidden sm:inline-block">
            Acessar
          </span>
          <ChevronRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 group-hover:translate-x-1 transition-transform" />
        </div>
      </div>
    </div>
  );
}
