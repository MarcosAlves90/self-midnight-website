"use client";

import { useRef, useState } from "react";
import { Copy, Ellipsis, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

export function TableListActions({ table, onClone, onRemove }: Readonly<{
  table: Pick<EncounterDocument, "id" | "title" | "version">;
  onClone: (id: string, title: string) => Promise<void>;
  onRemove: (id: string, version: number) => Promise<void>;
}>) {
  const [action, setAction] = useState<{ kind: "clone" | "remove"; version: number }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const saving = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const open = (kind: "clone" | "remove") => {
    setError("");
    setAction({ kind, version: table.version });
  };
  const removing = action?.kind === "remove";
  const stale = removing && table.version !== action.version;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button ref={trigger} type="button" variant="outline" className="min-h-11 min-w-11 px-2"
            aria-label={"Opções da mesa " + table.title}>
            <Ellipsis aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => open("clone")}><Copy aria-hidden="true" /> Clonar mesa</DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onSelect={() => open("remove")}><Trash2 aria-hidden="true" /> Excluir mesa</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <AlertDialog open={action !== undefined} onOpenChange={(shown) => {
        if (!shown && !saving.current) setAction(undefined);
      }}>
        <AlertDialogContent onCloseAutoFocus={(event) => { event.preventDefault(); trigger.current?.focus(); }}>
          <AlertDialogHeader>
            <AlertDialogTitle>{removing ? "Excluir esta mesa?" : "Clonar esta mesa?"}</AlertDialogTitle>
            <AlertDialogDescription className="break-words">{removing
              ? "A mesa " + table.title + " deixará de aparecer para todos os participantes."
              : "Uma cópia de " + table.title + " será aberta com as peças, os acessos e o estado atuais."}</AlertDialogDescription>
          </AlertDialogHeader>
          {stale && <p role="status" className="text-sm">A mesa mudou. Confira o mapa antes de tentar novamente.</p>}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancelar</AlertDialogCancel>
            <Button type="button" variant={removing ? "destructive" : "default"} disabled={busy || stale} onClick={async () => {
              if (!action || stale || saving.current) return;
              saving.current = true;
              setBusy(true);
              setError("");
              try {
                if (removing) await onRemove(table.id, action.version);
                else await onClone(table.id, table.title.slice(0, 112) + " (cópia)");
                setAction(undefined);
              } catch (cause) {
                setError(cause instanceof Error ? cause.message : "Não foi possível atualizar a mesa.");
              } finally {
                saving.current = false;
                setBusy(false);
              }
            }}>{busy ? "Salvando…" : removing ? "Excluir mesa" : "Clonar mesa"}</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
