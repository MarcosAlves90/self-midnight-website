"use client";

import { useId } from "react";
import { Button } from "@/components/ui/button";
import type { useTabletopPersonalPreferences } from "./use-tabletop-personal-preferences";

export function TabletopPersonalPreferencesPanel({ model }: { model: ReturnType<typeof useTabletopPersonalPreferences> }) {
  const details = useId();
  const field = useId();
  const title = useId();
  return <div className="grid gap-3 px-4 pb-6" aria-busy={model.loading || model.saving}>
    <label htmlFor={field} className="flex min-h-14 items-center justify-between gap-4 rounded-md border p-3">
      <div className="min-w-0">
        <span id={title} className="font-medium">Mostrar botões de ações nos objetos</span>
        <p id={details} className="mt-1 text-sm text-muted-foreground">
          Se estiver desativado, selecione um objeto para encontrar suas ações na barra do mapa ou use o botão direito.
          No teclado, use Tab para chegar ao objeto e Enter para selecioná-lo.
        </p>
      </div>
      <input id={field} type="checkbox" role="switch" aria-labelledby={title} aria-describedby={details}
        className="size-5 shrink-0 accent-primary"
        disabled={model.saving || !model.value} checked={model.value ? model.showObjectActionButtons : false}
        onChange={(event) => void model.change(event.target.checked)} />
    </label>
    {model.loading && <p role="status" className="text-sm text-muted-foreground">Carregando suas preferências…</p>}
    {model.saving && <p role="status" className="text-sm text-muted-foreground">Salvando sua preferência…</p>}
    {model.error && <div className="grid justify-items-start gap-2">
      <p role="alert" className="text-sm text-destructive">{model.error}</p>
      <Button type="button" variant="outline" className="min-h-11" onClick={model.retry}>Buscar preferências novamente</Button>
    </div>}
  </div>;
}
