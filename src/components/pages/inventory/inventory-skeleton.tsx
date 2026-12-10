import { Skeleton } from "@/components/ui/skeleton";

export function InventorySkeleton() {
  return (
    <div role="status" aria-label="Carregando inventário" className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-4 w-56 max-w-full" />
        </div>
        <Skeleton className="h-9 w-32" />
      </div>
      <div className="flex flex-wrap justify-between gap-2">
        <Skeleton className="h-9 w-full sm:w-64" />
        <Skeleton className="h-9 w-36" />
      </div>
      <Skeleton className="h-4 w-32" />
      <div className="divide-y rounded-md border">
        {[0, 1, 2].map((item) => (
          <div key={item} className="flex items-center gap-3 p-3">
            <Skeleton className="size-9 shrink-0" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-3 w-36 max-w-full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
