import { PageHeading } from "@/components/ui/page-heading";
import { Skeleton } from "@/components/ui/skeleton";

function PanelSkeleton({
  rows,
  cards = false,
}: {
  rows: number;
  cards?: boolean;
}) {
  return (
    <div className="min-w-0 space-y-3 rounded-xl border bg-card p-3 sm:p-5">
      <Skeleton className="h-6 w-28" />
      <div
        className={
          cards
            ? "grid gap-2 @min-[18rem]:grid-cols-2 @min-[54rem]:grid-cols-4"
            : "grid gap-2"
        }
      >
        {Array.from({ length: rows }, (_, index) => (
          <Skeleton className={cards ? "h-[66px]" : "h-9"} key={index} />
        ))}
      </div>
    </div>
  );
}

export function StatusSkeleton() {
  return (
    <div className="@container min-w-0 space-y-4">
      <PageHeading
        id="status-heading"
        title="Status"
        description="Acompanhe os atributos, as defesas e as capacidades do personagem."
        actions={
          <Skeleton
            className="h-11 w-36 @min-[55rem]:hidden"
            aria-hidden="true"
          />
        }
      />
      <div role="status" aria-label="Carregando status">
        <div className="space-y-4" aria-hidden="true">
          <PanelSkeleton rows={8} cards />
          <div className="grid items-start gap-4 @min-[55rem]:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
            <PanelSkeleton rows={6} />
            <PanelSkeleton rows={5} />
          </div>
        </div>
      </div>
    </div>
  );
}
