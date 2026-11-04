import { Skeleton } from "@/components/ui/skeleton";

export function InventorySkeleton() {
  return (
    <div
      role="status"
      aria-label="Carregando inventário"
      className="space-y-6 animate-pulse"
    >
      <div className="space-y-2">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="rounded-xl border p-6 space-y-4">
          <Skeleton className="h-6 w-40" />
          {[0, 1, 2].map((item) => (
            <Skeleton key={item} className="h-24 w-full rounded-lg" />
          ))}
        </div>
        <div className="rounded-xl border p-6 space-y-4">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      </div>
    </div>
  );
}
