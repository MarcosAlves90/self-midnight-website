import { cn } from "@/lib/utils";
import { STATUS_ATTRIBUTE_GRID, STATUS_COLUMNS, STATUS_PANEL } from "./status-layout";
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
    <div className={cn(STATUS_PANEL, "space-y-2")}>
      <Skeleton className="h-6 w-28" />
      <div
        className={
          cards
            ? STATUS_ATTRIBUTE_GRID
            : "grid gap-2"
        }
      >
        {Array.from({ length: rows }, (_, index) => (
          <Skeleton className={cards ? "h-[54px]" : "h-10"} key={index} />
        ))}
      </div>
    </div>
  );
}

export function StatusSkeleton() {
  return (
    <div className="@container min-w-0 space-y-3">
      <PageHeading
        id="status-heading"
        title="Status"
        description="Acompanhe os atributos, as defesas e as capacidades do personagem."
        actions={
          <Skeleton
            className="h-11 w-36 @min-[54rem]:hidden"
            aria-hidden="true"
          />
        }
      />
      <div role="status" aria-label="Carregando status">
        <div className="space-y-3" aria-hidden="true">
          <div className={STATUS_COLUMNS}>
            <div className="min-w-0 space-y-3">
              <PanelSkeleton rows={8} cards />
              <PanelSkeleton rows={6} />
            </div>
            <div className="min-w-0 space-y-3">
              <PanelSkeleton rows={7} />
              <PanelSkeleton rows={1} />
              <PanelSkeleton rows={1} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
