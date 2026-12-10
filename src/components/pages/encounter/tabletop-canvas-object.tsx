"use client";

import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Move, Shield, Trash2 } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { ActionMenuItems, CardActionsButton, CardActionsMenu, type CardAction } from "@/components/ui/custom/card-actions-menu";

export type CanvasObjectPosition = { x: number; y: number };
export type CanvasMoveAdapter = {
  position: CanvasObjectPosition;
  step: number;
  version: number;
  commit: (position: CanvasObjectPosition, version: number) => Promise<void>;
};
export type CanvasObjectActions = {
  move?: () => void;
  remove?: () => void;
  busy?: boolean;
};

/** Use the token menu's presentation for all canvas management actions. */
export function canvasObjectActions(specific: CardAction[], { move, remove, busy }: CanvasObjectActions = {}): CardAction[] {
  if (!move && !remove) return specific;
  const master = specific.find(({ id }) => id === "gm-tools");
  const management = [
    ...(move ? [{ id: "move-piece", label: "Mover", badge: "Só GM", icon: Move, disabled: busy, onSelect: move }] : []),
    ...(remove ? [{ id: "remove-piece", label: "Remover da mesa", badge: "Só GM", icon: Trash2,
      destructive: true, separatorBefore: true, disabled: busy, onSelect: remove }] : []),
  ];
  return [
    ...specific.filter(({ id }) => id !== "gm-tools"),
    {
      id: "gm-tools", label: "Mestre", badge: "Só GM", icon: Shield, separatorBefore: true,
      ...master,
      submenu: [...management.filter(({ id }) => id !== "remove-piece"),
        ...(master?.submenu ?? []), ...management.filter(({ id }) => id === "remove-piece")],
    },
  ];
}

export function CanvasObjectMenu({ children, title, actions }: {
  children: ReactNode; title: string; actions: CardAction[];
}) {
  return <CardActionsMenu title={title} actions={actions} disabled={!actions.length} modal={false}>{children}</CardActionsMenu>;
}

export function CanvasObjectMenuButton({ title, actions }: { title: string; actions: CardAction[] }) {
  return actions.length ? <CardActionsButton menuTitle={title} ariaLabel={"Ações de " + title} actions={actions}
    className="size-11 opacity-100 sm:opacity-100" /> : null;
}

export function CanvasObjectMenuContents({ title, actions }: { title: string; actions: CardAction[] }) {
  return <ActionMenuItems title={title} actions={actions} kind="dropdown" />;
}

const moves = [
  { label: "Cima", icon: ArrowUp, dx: 0, dy: -1 },
  { label: "Esquerda", icon: ArrowLeft, dx: -1, dy: 0 },
  { label: "Baixo", icon: ArrowDown, dx: 0, dy: 1 },
  { label: "Direita", icon: ArrowRight, dx: 1, dy: 0 },
] as const;

export function CanvasObjectMoveDialog({ name, move, currentVersion, close }: {
  name: string; move: CanvasMoveAdapter; currentVersion: number; close: () => void;
}) {
  const [offset, setOffset] = useState<CanvasObjectPosition>({ x: 0, y: 0 });
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [error, setError] = useState<string>();
  const stale = move.version !== currentVersion;
  function nudge(dx: number, dy: number) {
    setOffset((old) => ({ x: old.x + dx, y: old.y + dy }));
  }
  async function save() {
    if (pending.current || stale || (!offset.x && !offset.y)) return;
    pending.current = true;
    setBusy(true);
    setError(undefined);
    try {
      await move.commit({ x: move.position.x + offset.x * move.step, y: move.position.y + offset.y * move.step }, move.version);
      close();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível mover a peça.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return <Dialog open onOpenChange={(open) => { if (!open && !busy) close(); }}>
    <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-auto" showCloseButton={!busy}
      onKeyDown={(event) => event.stopPropagation()}>
      <DialogTitle>Mover {name}</DialogTitle>
      <DialogDescription>Escolha a direção. A posição só muda ao confirmar.</DialogDescription>
      <div className="grid grid-cols-4 gap-1" role="group" aria-label="Direção">
        {moves.map(({ label, icon: Icon, dx, dy }) => <Button key={label} type="button"
          variant="outline" size="icon" className="size-11" aria-label={label} disabled={busy || stale}
          onClick={() => nudge(dx, dy)}><Icon aria-hidden="true" /></Button>)}
      </div>
      <p role="status" className="text-sm text-muted-foreground">
        {stale ? "A cena mudou. Abra o menu da peça novamente." : `Deslocamento proposto: ${offset.x} na horizontal, ${offset.y} na vertical.`}
      </p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <DialogFooter>
        <Button type="button" variant="outline" disabled={busy} onClick={close}>Cancelar</Button>
        <Button type="button" disabled={busy || stale || (!offset.x && !offset.y)} onClick={() => void save()}>
          {busy ? "Movendo" : "Confirmar movimento"}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
