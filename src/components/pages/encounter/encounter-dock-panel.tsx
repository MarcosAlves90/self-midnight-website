"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type EncounterDockPlacement = {
  slot: HTMLElement | null;
  open: boolean;
  close: () => void;
};

export function EncounterDockPanel({
  placement, title, closeLabel, role = "region", className, children,
}: {
  placement: EncounterDockPlacement;
  title: string;
  closeLabel: string;
  role?: "dialog" | "region";
  className?: string;
  children: ReactNode;
}) {
  const { slot, open, close } = placement;
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (slot && open) closeButton.current?.focus();
  }, [slot, open]);

  if (!slot || !open) return null;
  return createPortal(
    <section role={role} aria-label={title}
      className={cn("pointer-events-auto min-w-0 overflow-hidden rounded-lg border bg-background text-foreground shadow-xl", className)}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        // Another popup can still cancel the native key while handing off focus.
        // On this panel's own close button Escape has no competing action.
        if (event.defaultPrevented && event.target !== closeButton.current) return;
        event.preventDefault();
        event.stopPropagation();
        close();
      }}>
      <div className="flex items-center justify-between gap-2 px-3 py-1.5">
        <h2 className="min-w-0 text-sm font-semibold">{title}</h2>
        <Button ref={closeButton} type="button" variant="ghost" size="icon" className="size-11 shrink-0"
          aria-label={closeLabel} onClick={close}>
          <X aria-hidden="true" />
        </Button>
      </div>
      <div className="max-h-[min(40svh,28rem)] min-w-0 overflow-y-auto border-t">
        {children}
      </div>
    </section>,
    slot,
  );
}
