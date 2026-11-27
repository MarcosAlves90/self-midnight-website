import { PageHeading } from "@/components/ui/page-heading";
import { Skeleton } from "@/components/ui/skeleton";

export function NotesSkeleton() {
  return (
    <div className="space-y-6">
      <PageHeading
        id="gallery-heading"
        title="Anotações"
        description="Consulte as notas do personagem."
      />
      <div role="status" aria-label="Carregando anotações">
        <div aria-hidden="true" className="space-y-4">
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-8 w-28" />
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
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
