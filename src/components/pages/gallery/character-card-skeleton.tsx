import { Skeleton } from "@/components/ui/skeleton";

export function CharacterCardSkeleton() {
  return (
    <div aria-hidden="true" className="min-w-0 rounded-none border border-primary/25 bg-card p-2">
      <div className="overflow-hidden rounded-none border border-primary/20">
        <div className="flex items-start justify-between gap-2 bg-primary/7 p-2.5">
          <div className="min-w-0 flex-1 space-y-1.5">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
          </div>
          <Skeleton className="h-8 w-8" />
        </div>
        <Skeleton className="aspect-square w-full rounded-none border-y border-primary/25" />
        <div className="flex h-11 items-center justify-between px-2.5">
          <Skeleton className="h-3.5 w-16" />
          <Skeleton className="size-6 rounded-full" />
        </div>
      </div>
    </div>
  );
}
