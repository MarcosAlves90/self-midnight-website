"use client";

import { useState } from "react";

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
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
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
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            disabled={isDeleting}
            onClick={async (event) => {
              event.preventDefault();
              if (isDeleting) return;
              setIsDeleting(true);
              try {
                if (await onConfirm()) onOpenChange(false);
              } finally {
                setIsDeleting(false);
              }
            }}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            Excluir Pasta
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
