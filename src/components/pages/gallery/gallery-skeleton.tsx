import cardStyles from "./character-card.module.css";
import { Skeleton } from "@/components/ui/skeleton";
import { ChevronRight } from "lucide-react";
import { CharacterCardSkeleton } from "./character-card-skeleton";

export function GridSkeleton() {
  return (
    <div
      role="status"
      aria-label="Carregando fichas"
      className={`${cardStyles.galleryGrid} ${cardStyles.galleryLoadingGrid}`}
    >
      {Array.from({ length: 4 }, (_, i) => <CharacterCardSkeleton key={i} />)}
    </div>
  );
}

function GallerySkeleton() {
  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      {/* Header Skeleton */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-9 w-48" />
          <Skeleton className="h-4 w-64" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-9 w-32" />
          <Skeleton className="h-9 w-32" />
        </div>
      </div>

      {/* Search Bar Skeleton */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Skeleton className="h-10 w-full rounded-md" />
        </div>
      </div>

      {/* Breadcrumb Skeleton */}
      <div className="flex items-center gap-2 text-sm font-mono overflow-x-auto pb-2">
        <div className="flex items-center gap-1.5 px-2 h-8">
          <Skeleton className="h-4 w-4 rounded-full" />
          <Skeleton className="h-4 w-12" />
        </div>
        <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/20" />
        <div className="flex items-center gap-1.5 px-2 h-8">
          <Skeleton className="h-4 w-20" />
        </div>
      </div>

      {/* Grid Skeleton */}
      <GridSkeleton />
    </div>
  );
}
