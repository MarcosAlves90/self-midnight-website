"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { EncounterEventCommand } from "@/modules/encounter-state";

export function EncounterExtraAction({
  participantId,
  round,
  expectedVersion,
  disabled,
  apply,
}: {
  participantId: string;
  round: number;
  expectedVersion?: number;
  disabled?: boolean;
  apply: (event: EncounterEventCommand) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <Button
        type="button"
        variant="outline"
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        Esforço Extra: ação adicional
      </Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Usar Esforço Extra?</AlertDialogTitle>
            <AlertDialogDescription>
              Você ganha uma ação padrão neste turno. No início do seu próximo
              turno, o Esforço Extra aplica a consequência de fadiga.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={disabled}
              onClick={() => {
                void apply({
                  type: "use-extra-effort-action",
                  participantId,
                  round,
                  ...(expectedVersion === undefined ? {} : { expectedVersion }),
                });
              }}
            >
              Ganhar ação padrão
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
