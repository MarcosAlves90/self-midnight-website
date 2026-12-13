import type { ReactNode } from "react";
import { Grid3X3 } from "lucide-react";
import { PageHeading } from "@/components/ui/page-heading";
import { LoadingContent } from "@/components/ui/loading-content";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent } from "@/components/ui/card";

export const TABLE_LIST_WORKSPACE =
  "flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden";
export const TABLE_LIST_CONTENT =
  "flex min-h-0 flex-1 justify-center overflow-auto bg-slate-950 bg-[linear-gradient(to_right,#24314b_1px,transparent_1px),linear-gradient(to_bottom,#24314b_1px,transparent_1px)] bg-[size:3rem_3rem] p-4";

export function TableListHeader({ actions }: { actions?: ReactNode }) {
  return (
    <div className="shrink-0 border-b bg-background px-3 py-2 sm:px-4">
      <PageHeading
        compact
        id="encounters-empty-title"
        title="Mesas"
        description="Mesa de Mutantes & Malfeitores"
        actions={actions}
      />
    </div>
  );
}

export function EncounterSkeleton() {
  return (
    <section
      data-encounter-workspace="true"
      className={TABLE_LIST_WORKSPACE}
      aria-labelledby="encounters-empty-title"
    >
      <TableListHeader />
      <div className={TABLE_LIST_CONTENT}>
        <Card className="my-auto w-full max-w-xl shadow-xl">
          <CardContent className="space-y-3 pt-0">
            <Grid3X3 className="size-6 text-primary" aria-hidden="true" />
            <h2 className="text-lg font-semibold">Mesas disponíveis</h2>
            <LoadingContent label="Carregando mesas">
              <div className="grid gap-2">
                {[0, 1, 2].map((item) => (
                  <Skeleton key={item} className="h-11 w-full" />
                ))}
              </div>
            </LoadingContent>
          </CardContent>
        </Card>
      </div>
    </section>
  );
}
