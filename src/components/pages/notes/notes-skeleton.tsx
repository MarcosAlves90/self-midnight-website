import { Skeleton } from "@/components/ui/skeleton";

export function NotesGridSkeleton() {
  return (
    <div
      role="status"
      aria-label="Carregando anotações"
      className="grid gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6"
    >
      {/* Folders Placeholders */}
      {[...Array(2)].map((_, i) => (
        <div
          key={`folder-${i}`}
          className="rounded-xl border border-border bg-card/50 p-4 flex flex-col gap-3"
        >
          <div className="flex justify-between items-start">
            <Skeleton className="h-10 w-10 rounded-lg" />
            <Skeleton className="h-6 w-6 rounded-full" />
          </div>
          <div className="space-y-1.5">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-3 w-16 opacity-50" />
          </div>
        </div>
      ))}

      {/* Notes Placeholders */}
      {[...Array(8)].map((_, i) => (
        <div
          key={`note-${i}`}
          className="rounded-xl border border-border bg-card p-3 flex flex-col h-40 gap-3"
        >
          <div className="flex justify-between items-start">
            <div className="flex items-center gap-2 flex-1">
              <Skeleton className="h-4 w-4 rounded" />
              <Skeleton className="h-4 w-24" />
            </div>
            <Skeleton className="h-6 w-6 rounded" />
          </div>
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-[90%]" />
            <Skeleton className="h-3 w-[40%]" />
          </div>
          <Skeleton className="h-2 w-16 opacity-30" />
        </div>
      ))}
    </div>
  );
}
