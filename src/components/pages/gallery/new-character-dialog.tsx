"use client";

import { useRef } from "react";
import { useRouter } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { NewCharacterForm } from "@/components/pages/gallery/new-character-form";

interface NewCharacterDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCharacterCreated?: () => void;
}

export function NewCharacterDialog({
  open,
  onOpenChange,
  onCharacterCreated,
}: NewCharacterDialogProps) {
  const router = useRouter();
  const opener = useRef<HTMLElement | null>(null);
  const created = useRef(false);

  const handleSuccess = (characterId: string) => {
    created.current = true;
    onOpenChange(false);
    onCharacterCreated?.();
    router.push(`/dashboard/personagem/individual/${characterId}`);
  };

  const handleCancel = () => {
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[calc(100dvh-1.5rem)] gap-5 overflow-y-auto overscroll-contain bg-card p-4 sm:max-w-md sm:p-6"
        onOpenAutoFocus={() => {
          created.current = false;
          opener.current =
            document.activeElement instanceof HTMLElement
              ? document.activeElement
              : null;
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (!created.current && opener.current?.isConnected)
            opener.current.focus();
        }}
      >
        <DialogHeader className="pr-8 text-left">
          <DialogTitle>Nova ficha</DialogTitle>
          <DialogDescription>
            Informe o nome e o codinome. Você pode completar a ficha depois.
          </DialogDescription>
        </DialogHeader>
        <NewCharacterForm onSuccess={handleSuccess} onCancel={handleCancel} />
      </DialogContent>
    </Dialog>
  );
}
