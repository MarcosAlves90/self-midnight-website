import { Skeleton } from "@/components/ui/skeleton";

export const NOTES_GRID_CLASS =
  "grid min-w-0 grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))] gap-4";

export function NotesSkeleton() {
  return (
    <div className="space-y-6">
      <div role="status" aria-label="Carregando anotações">
        <div aria-hidden="true" className="space-y-6">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Skeleton className="h-11 w-full sm:flex-1" />
            <div className="flex flex-wrap gap-2">
              <Skeleton className="h-11 w-[123px]" />
              <Skeleton className="h-11 w-[116px]" />
            </div>
          </div>
          <div className="flex h-10 items-center">
            <Skeleton className="h-5 w-28" />
          </div>
          <div className={NOTES_GRID_CLASS}>
            {Array.from({ length: 4 }, (_, index) => (
              <div
                key={index}
                className="min-w-0 space-y-3 rounded-xl border bg-card p-3"
              >
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-2/3" />
                <Skeleton className="mt-6 h-3 w-1/3" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
