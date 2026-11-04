import { Skeleton } from "@/components/ui/skeleton";

export function EncounterSkeleton() {
  return (
    <div
      role="status"
      aria-label="Carregando encontro"
      className="space-y-6 animate-pulse"
    >
      <div className="space-y-2">
        <Skeleton className="h-4 w-36" />
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-full max-w-2xl" />
      </div>
      <div className="rounded-xl border p-6 space-y-4">
        <Skeleton className="h-6 w-32" />
        <div className="grid gap-3 sm:grid-cols-2">
          {[0, 1, 2, 3].map((item) => (
            <Skeleton key={item} className="h-28 w-full rounded-lg" />
          ))}
        </div>
      </div>
    </div>
  );
}
