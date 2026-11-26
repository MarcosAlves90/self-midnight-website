"use client";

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

export function ExportMediaDialog({
  omitted,
  onConfirm,
  onCancel,
}: {
  omitted: readonly string[];
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Exportar sem imagens de poderes?</AlertDialogTitle>
          <AlertDialogDescription>
            O pacote portátil inclui os dados da ficha, mas não leva imagens de
            poderes nem links para elas. As imagens ficam na ficha original.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <ul
          className="max-h-48 list-disc space-y-1 overflow-y-auto pl-5 text-sm"
          aria-label="Imagens omitidas"
        >
          {omitted.map((label, i) => (
            <li key={i}>{label}</li>
          ))}
        </ul>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>
            Exportar sem imagens de poderes
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
