"use client";

import { useRef, useState } from "react";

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

interface DeleteFolderDialogProps {
  open: boolean;
  error?: string;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => Promise<boolean>;
  folderName: string;
}

export function DeleteFolderDialog({
  open,
  error,
  onOpenChange,
  onConfirm,
  folderName,
}: DeleteFolderDialogProps) {
  const [isDeleting, setIsDeleting] = useState(false);
  const pending = useRef(false);

  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (nextOpen || !pending.current) onOpenChange(nextOpen);
      }}
    >
      <AlertDialogContent
        aria-busy={isDeleting}
        onEscapeKeyDown={(event) => {
          if (pending.current) event.preventDefault();
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle className="uppercase font-bold tracking-tighter">
            Excluir Pasta?
          </AlertDialogTitle>
          <AlertDialogDescription>
            Você está prestes a excluir a pasta{" "}
            <span className="font-bold text-foreground">
              &quot;{folderName}&quot;
            </span>
            . As notas dentro desta pasta não serão excluídas, mas ficarão sem
            pasta. Esta ação não pode ser desfeita.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isDeleting}>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            disabled={isDeleting}
            onClick={async (event) => {
              event.preventDefault();
              if (pending.current) return;
              pending.current = true;
              setIsDeleting(true);
              try {
                if (await onConfirm()) onOpenChange(false);
              } finally {
                pending.current = false;
                setIsDeleting(false);
              }
            }}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {isDeleting ? "Excluindo..." : "Excluir Pasta"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
