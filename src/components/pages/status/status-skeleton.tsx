import { cn } from "@/lib/utils";
import { INITIAL_ATTRIBUTES } from "@/lib/character/attributes";
import { LoadingContent } from "@/components/ui/loading-content";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusHeader } from "@/components/ui/status-controls";
import {
  STATUS_ATTRIBUTE_GRID,
  STATUS_COLUMNS,
  STATUS_PANEL,
} from "./status-layout";
import { StatusPageHeading } from "./status-page-heading";

function Labels({
  labels,
  cards = false,
}: {
  labels: readonly string[];
  cards?: boolean;
}) {
  return (
    <div className={cards ? STATUS_ATTRIBUTE_GRID : "grid gap-2"}>
      {labels.map((name) => (
        <div
          key={name}
          className="flex min-h-11 min-w-0 items-center justify-between gap-2 rounded-md border bg-background/50 p-2"
        >
          <span className="text-sm font-semibold">{name}</span>
          <Skeleton className="h-4 w-10 shrink-0" />
        </div>
      ))}
    </div>
  );
}

function Panel({
  title,
  children,
}: {
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div className={cn(STATUS_PANEL, "space-y-2")}>
      <StatusHeader title={title} actions={null} />
      {children ?? <Skeleton className="h-12 w-full" />}
    </div>
  );
}

export function StatusSkeleton() {
  return (
    <div className="@container min-w-0 space-y-3 pb-8">
      <StatusPageHeading />
      <LoadingContent label="Carregando status">
        <div className={STATUS_COLUMNS}>
          <div className="min-w-0 space-y-3">
            <Panel title="Atributos">
              <Labels
                cards
                labels={INITIAL_ATTRIBUTES.map(({ name }) => name)}
              />
            </Panel>
            <Panel title="Perícias">
              <div className="grid gap-2">
                {Array.from({ length: 6 }, (_, i) => (
                  <Skeleton key={i} className="h-10" />
                ))}
              </div>
            </Panel>
          </div>
          <div className="min-w-0 space-y-3">
            <div
              id="status-progression"
              tabIndex={-1}
              className="scroll-mt-4 rounded-xl"
            >
              <Panel title="Progressão">
                <Labels labels={["Nível de Poder", "Pontos de Poder"]} />
                <h3 className="text-sm font-semibold">Defesas</h3>
                <Labels
                  labels={[
                    "Aparar",
                    "Esquiva",
                    "Fortitude",
                    "Resistência",
                    "Vontade",
                  ]}
                />
              </Panel>
            </div>
            <Panel title="Poderes" />
            <Panel title="Vantagens" />
          </div>
        </div>
      </LoadingContent>
    </div>
  );
}
