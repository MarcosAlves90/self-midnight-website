import React from "react";
import { Search, Home, ChevronRight } from "lucide-react";
import { PageHeading } from "@/components/ui/page-heading";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface Folder {
  id: string;
  name: string;
}

interface GalleryLayoutProps {
  title: string;
  description: React.ReactNode;
  searchPlaceholder?: string;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  actions?: React.ReactNode;
  currentFolderId: string | null;
  folderPath: Folder[];
  onFolderClick: (folderId: string | null) => void;
  children: React.ReactNode;
  extraContent?: React.ReactNode;
  rootLabel?: string;
  controlsPending?: boolean;
  rootNavigationAvailableWhilePending?: boolean;
}

export const GalleryLayout = React.memo(function GalleryLayout({
  title,
  description,
  searchPlaceholder = "Pesquisar...",
  searchQuery,
  onSearchChange,
  actions,
  currentFolderId,
  folderPath,
  onFolderClick,
  children,
  extraContent,
  rootLabel = "Todas as pastas",
  controlsPending = false,
  rootNavigationAvailableWhilePending = false,
}: GalleryLayoutProps) {
  return (
    <div className="space-y-6">
      <PageHeading
        id="gallery-heading"
        title={title}
        description={description}
        actions={actions}
      />

      <div className="flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="relative flex-1">
            <Search
              aria-hidden="true"
              className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground"
            />
            <Input
              disabled={controlsPending}
              placeholder={searchPlaceholder}
              aria-label="Buscar nesta galeria"
              className="min-h-11 pl-9"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
            />
          </div>
        </div>
        {extraContent}
      </div>

      {/* Breadcrumb Navigation */}
      <nav
        aria-label="Pastas"
        className="flex min-w-0 flex-wrap items-center gap-1 text-sm"
      >
        <Button
          variant="ghost"
          size="sm"
          disabled={controlsPending && !rootNavigationAvailableWhilePending}
          onClick={() => onFolderClick(null)}
          aria-current={!currentFolderId ? "location" : undefined}
          className={cn(
            "h-auto min-h-10 min-w-0 max-w-full gap-1.5 whitespace-normal px-2",
            !currentFolderId
              ? "text-primary font-bold"
              : "text-muted-foreground",
          )}
        >
          <Home aria-hidden="true" className="size-3.5 shrink-0" />
          <span className="min-w-0 wrap-anywhere">{rootLabel}</span>
        </Button>

        {folderPath.map((folder, index) => (
          <div
            key={`breadcrumb-${folder.id}`}
            className="flex min-w-0 max-w-full items-center gap-1"
          >
            <ChevronRight
              aria-hidden="true"
              className="size-3.5 shrink-0 text-muted-foreground"
            />
            <Button
              variant="ghost"
              size="sm"
              disabled={controlsPending}
              onClick={() => onFolderClick(folder.id)}
              aria-current={
                currentFolderId === folder.id ? "location" : undefined
              }
              className={cn(
                "h-auto min-h-10 min-w-0 max-w-full gap-1.5 whitespace-normal px-2",
                index === folderPath.length - 1
                  ? "text-primary font-bold"
                  : "text-muted-foreground",
              )}
            >
              <span className="min-w-0 wrap-anywhere">{folder.name}</span>
            </Button>
          </div>
        ))}
      </nav>

      <div className="min-w-0 space-y-6">{children}</div>
    </div>
  );
});
