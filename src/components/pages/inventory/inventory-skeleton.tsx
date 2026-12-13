import { LayoutGrid, List, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LoadingContent } from "@/components/ui/loading-content";
import { Skeleton } from "@/components/ui/skeleton";
import { InventoryHeading } from "./inventory-heading";

export function InventorySkeleton() {
  return (
    <div className="space-y-6">
      <InventoryHeading
        description={<Skeleton className="my-0.5 h-4 w-56 max-w-full" />}
        action={
          <Button disabled className="min-h-11 md:min-h-9">
            <Plus aria-hidden="true" /> Adicionar item
          </Button>
        }
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Input
          disabled
          aria-label="Buscar itens"
          placeholder="Buscar itens"
          className="w-full sm:max-w-xs"
        />
        <div
          role="group"
          aria-label="Visualização do inventário"
          className="flex gap-1 rounded-md border p-1"
        >
          <Button
            disabled
            variant="ghost"
            size="sm"
            className="min-h-11 md:min-h-8"
          >
            <List aria-hidden="true" /> Tabela
          </Button>
          <Button
            disabled
            variant="ghost"
            size="sm"
            className="min-h-11 md:min-h-8"
          >
            <LayoutGrid aria-hidden="true" /> Cards
          </Button>
        </div>
      </div>
      <LoadingContent label="Carregando inventário">
        <div className="divide-y rounded-md border">
          {[0, 1, 2].map((item) => (
            <div key={item} className="flex min-h-14 items-center gap-3 p-3">
              <Skeleton className="size-9 shrink-0" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-3 w-36 max-w-full" />
              </div>
            </div>
          ))}
        </div>
      </LoadingContent>
    </div>
  );
}
