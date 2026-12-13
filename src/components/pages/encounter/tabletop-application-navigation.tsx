"use client";

import { useEffect, useRef, useState, type Ref, type RefObject } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SidebarTrigger, useOptionalSidebar } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import styles from "./encounter-tabletop.module.css";

const returnLabel = "Voltar à lista de mesas";

export function TabletopApplicationNavigation({ workspace, onReturn, busy, mapsButtonRef }: {
  workspace: RefObject<HTMLElement | null>;
  onReturn: () => void;
  busy: boolean;
  mapsButtonRef?: Ref<HTMLButtonElement>;
}) {
  const sidebar = useOptionalSidebar();
  const [dialog, setDialog] = useState<"draft" | "busy">();
  const returnFocus = useRef<HTMLElement | null>(null);
  const invokingButton = useRef<HTMLButtonElement | null>(null);
  const mobileOpener = useRef<HTMLButtonElement | null>(null);
  const isMobile = sidebar?.isMobile;
  const mobileOpen = sidebar?.openMobile;
  useEffect(() => {
    const opener = mobileOpener.current;
    if (!isMobile || mobileOpen || !opener) return;
    // The global mobile drawer is force-mounted and has no Radix Trigger.
    // Let its close/focus updates finish, then restore the invoking control
    // only when focus is otherwise lost, never after navigation or another hit.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        mobileOpener.current = null;
        if (!opener.isConnected) return;
        const { activeElement, body } = opener.ownerDocument;
        if (activeElement === body ||
          activeElement?.closest('[data-sidebar="sidebar"][data-mobile="true"][data-state="closed"]')) {
          opener.focus({ preventScroll: true });
        }
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [isMobile, mobileOpen]);
  const leaving = useRef(false);
  const pending = () => busy || !!workspace.current?.querySelector("[data-tabletop-write-pending]");

  function requestReturn(trigger: HTMLButtonElement) {
    invokingButton.current = trigger;
    returnFocus.current = workspace.current?.querySelector<HTMLElement>(
      '[data-map-text-active][data-tabletop-draft-dirty] textarea',
    ) ?? trigger;
    if (pending()) setDialog("busy");
    else if (workspace.current?.querySelector("[data-tabletop-draft-dirty]")) setDialog("draft");
    else onReturn();
  }

  return <>
    <div className={styles.applicationNavigation} data-tabletop-zone="application" role="group" aria-label="Navegação do aplicativo">
      {sidebar && <>
        <SidebarTrigger className="size-11" aria-label="Mostrar ou ocultar menu" title="Mostrar ou ocultar menu"
          aria-expanded={sidebar.isMobile ? sidebar.openMobile : sidebar.open}
          onClick={(event) => {
            if (sidebar.isMobile && !sidebar.openMobile) mobileOpener.current = event.currentTarget;
          }} />
        <Separator orientation="vertical" className="mx-0.5 self-center data-[orientation=vertical]:h-5" />
      </>}
      <Button ref={mapsButtonRef} data-tabletop-exit="" type="button" variant="ghost" size="icon" className="size-11"
        onClick={(event) => requestReturn(event.currentTarget)} aria-label={returnLabel} title={returnLabel}>
        <X aria-hidden="true" />
      </Button>
    </div>
    <AlertDialog open={!!dialog} onOpenChange={(open) => { if (!open) setDialog(undefined); }}>
      <AlertDialogContent data-tabletop-exit="" onCloseAutoFocus={(event) => {
        event.preventDefault();
        if (leaving.current) return;
        const board = workspace.current?.querySelector<HTMLElement>("[data-map-viewport]");
        for (const target of [returnFocus.current, invokingButton.current, board]) {
          if (!target?.isConnected || target.matches(":disabled") ||
            target.closest("[hidden],[inert],[data-map-text-editor]:not([data-map-text-active])")) continue;
          target.focus({ preventScroll: true });
          if (target.ownerDocument.activeElement === target) break;
        }
      }}>
        <AlertDialogHeader>
          <AlertDialogTitle>{dialog === "busy" ? "Ainda há uma ação em andamento" : "Voltar sem salvar o rascunho?"}</AlertDialogTitle>
          <AlertDialogDescription>{dialog === "busy"
            ? "Aguarde a confirmação da mesa antes de voltar à lista."
            : "Você tem alterações de texto que ainda não foram salvas. Voltar não encerra a sessão, mas descarta esse rascunho."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="min-h-11">Continuar na mesa</AlertDialogCancel>
          {dialog === "draft" && <Button className="min-h-11" onClick={() => {
            if (pending()) { setDialog("busy"); return; }
            leaving.current = true;
            setDialog(undefined);
            onReturn();
          }}>Voltar sem salvar</Button>}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </>;
}
