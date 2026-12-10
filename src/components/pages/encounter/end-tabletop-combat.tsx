"use client";

import { useRef, useState } from "react";
import { FlagOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EncounterGmBadge } from "./encounter-gm-badge";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export function EndTabletopCombat({ started, version, disabled, onEnd, onFocusScene }: Readonly<{
  started: boolean;
  version: number;
  disabled: boolean;
  onEnd: (expectedVersion: number) => Promise<void>;
  onFocusScene: () => void;
}>) {
  const [shownVersion, setShownVersion] = useState<number>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const saving = useRef(false);
  const committed = useRef(false);
  const mayConfirm = started && version === shownVersion && !disabled && !pending;

  return (
    <AlertDialog open={shownVersion !== undefined} onOpenChange={(open) => {
      if (saving.current) return;
      committed.current = false;
      setError("");
      setShownVersion(open ? version : undefined);
    }}>
      {started && <AlertDialogTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="min-h-11 min-w-11 px-2" disabled={disabled}
          title="Encerrar combate" aria-label="Encerrar combate">
          <FlagOff aria-hidden="true" /> <span>Encerrar<span className="hidden lg:inline"> combate</span></span> <EncounterGmBadge />
        </Button>
      </AlertDialogTrigger>}
      <AlertDialogContent onCloseAutoFocus={(event) => {
        if (committed.current || !started) {
          event.preventDefault();
          onFocusScene();
        }
      }}>
        <AlertDialogHeader>
          <AlertDialogTitle>Encerrar combate?</AlertDialogTitle>
          <AlertDialogDescription>
            A mesa volta para a cena livre. O mapa, as peças, o dano e as condições permanecem.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {shownVersion !== undefined && shownVersion !== version && !pending && !error &&
          <p role="status" className="text-sm">A mesa mudou. Feche e confira o turno antes de tentar novamente.</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Voltar</AlertDialogCancel>
          <Button type="button" disabled={!mayConfirm} onClick={async () => {
            if (!mayConfirm || shownVersion === undefined || saving.current) return;
            saving.current = true;
            setPending(true);
            setError("");
            try {
              await onEnd(shownVersion);
              committed.current = true;
              setShownVersion(undefined);
            } catch (cause) {
              setError(cause instanceof Error ? cause.message : "Não foi possível encerrar o combate.");
            } finally {
              saving.current = false;
              setPending(false);
            }
          }}>{pending ? "Encerrando…" : "Encerrar combate"}</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
