"use client";
import { Boxes, ListChecks, Move, Unlink2 } from "lucide-react";
import { type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { CanvasObjectMenu, CanvasSelectionToolbar, CanvasSelectedActionButton, useShowCanvasObjectActionButtons } from "./tabletop-canvas-object";
import { Button } from "@/components/ui/button";
import styles from "./encounter-tabletop.module.css";
import type { GroupOffset, TabletopGroup } from "@/lib/tabletop-groups";

export type CanvasGroupFrame = { x: number; y: number; width: number; height: number };
const frameStyle = (frame: CanvasGroupFrame): CSSProperties => ({ left: frame.x, top: frame.y, width: frame.width, height: frame.height });

export function TabletopGroupOverlay({ groups, selected, choiceFrames, canEdit, touchToggle, multi, count, busy, locked,
  toggleMulti, create, remove, select, start, track, finish, cancel, nudge, width, mobile }: {
  groups: readonly { group: TabletopGroup; frame: CanvasGroupFrame }[]; selected?: string;
  choiceFrames: readonly CanvasGroupFrame[]; canEdit: boolean; touchToggle: boolean; multi: boolean; count: number; busy: boolean; locked: boolean;
  toggleMulti: () => void; create: () => void; remove: () => void; select: (id: string) => void;
  start: (id: string, event: PointerEvent<HTMLButtonElement>) => void;
  track: (event: PointerEvent<HTMLButtonElement>) => void;
  finish: (event: PointerEvent<HTMLButtonElement>) => void;
  cancel: (event: PointerEvent<HTMLButtonElement>) => void;
  nudge: (id: string, offset: GroupOffset) => void;
  width: number;
  mobile?: { cursorDock?: HTMLElement | null; onArm: () => void };
}) {
  const showEmbedded = useShowCanvasObjectActionButtons();
  function keyMove(id: string, event: KeyboardEvent<HTMLButtonElement>) {
    if (!canEdit || busy || locked || selected !== id) return;
    const columns = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
    const rows = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
    if (!columns && !rows) return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) nudge(id, { columns, rows });
  }
  const toggle = (inTools = false) => <Button type="button" size="sm" className="min-h-11" variant={multi ? "default" : "ghost"}
    aria-pressed={multi} onClick={() => {
      toggleMulti();
      if (inTools && !multi) mobile?.onArm();
    }} disabled={busy}>
    <ListChecks aria-hidden="true" />{multi && mobile ? "Sair da seleção múltipla" : "Selecionar várias"}
  </Button>;
  return <>
    {canEdit && touchToggle && mobile?.cursorDock && createPortal(toggle(true), mobile.cursorDock)}
    {choiceFrames.map((frame, index) => <span key={index} aria-hidden="true" data-group-member-selected="true" style={frameStyle(frame)}
      className="pointer-events-none absolute z-[25] rounded-md border-2 border-primary bg-primary/10" />)}
    {groups.map(({ group, frame }, index) => {
      const active = selected === group.id;
      const label = "Grupo " + (index + 1);
      const left = Math.max(62, Math.min(width - 175, frame.x));
      const top = Math.max(4, frame.y - 52);
      return <CanvasObjectMenu key={group.id} title={label}
        actions={canEdit ? [{ id: "ungroup", label: "Desagrupar", icon: Unlink2, disabled: busy, onSelect: remove }] : []}
        prepare={() => { select(group.id); return true; }}><div data-canvas-group={group.id} className="pointer-events-none absolute inset-0 z-[26]">
        {active && <div aria-hidden="true" className="absolute rounded-md border-2 border-dashed border-primary bg-primary/5" style={frameStyle(frame)} />}
        <Button type="button" variant={active ? "default" : "secondary"} size="sm" data-map-control="true"
          className="pointer-events-auto absolute min-h-11 touch-none shadow-md transition-colors"
          style={{ left, top }}
          aria-keyshortcuts={canEdit ? "Shift+F10 ContextMenu" : undefined}
          aria-label={`Grupo ${index + 1}: ${group.members.length} peças${active && canEdit && !locked ? ". Arraste ou use as setas para mover" : ""}`}
          aria-pressed={active} aria-disabled={busy ? true : undefined} onClick={() => select(group.id)}
          onKeyDown={(event) => keyMove(group.id, event)}
          onPointerDown={(event) => { if (active && canEdit && !busy && !locked) start(group.id, event); }}
          onPointerMove={track} onPointerUp={finish} onPointerCancel={cancel} onLostPointerCapture={cancel}>
          {active && canEdit && !locked ? <Move aria-hidden="true" /> : <Boxes aria-hidden="true" />}
          {group.members.length} peças
        </Button>
        {active && canEdit && <CanvasSelectionToolbar name={label + " · " + group.members.length + " peças"}>
          <CanvasSelectedActionButton label={"Abrir ações: " + label} />
        </CanvasSelectionToolbar>}
        {active && showEmbedded && <CanvasSelectedActionButton embedded label={"Mais ações: " + label}
          className="absolute" style={{ left: left + 112, top }} />}
      </div></CanvasObjectMenu>;
    })}
    {canEdit && ((touchToggle && (!mobile || multi)) || count > 0 || !!selected) && <div data-map-control="true" data-tabletop-group-controls=""
      role="group" aria-label="Seleção de peças"
      className={styles.groupDock + " pointer-events-auto absolute z-[29] flex w-max max-w-[calc(100%-9.5rem)] flex-wrap items-center justify-center gap-1 rounded-lg border bg-background/95 p-1 shadow-md"}>
      {touchToggle && (!mobile || multi) && toggle()}
      {count > 0 && <span role="status" className="px-1 text-xs">{count} {count === 1 ? "peça selecionada" : "peças selecionadas"}</span>}
      {count >= 2 && <Button type="button" size="sm" className="min-h-11" onClick={create} disabled={busy}>Agrupar</Button>}
      {selected && <Button type="button" size="sm" variant="secondary" className="min-h-11"
        onClick={remove} disabled={busy}><Unlink2 aria-hidden="true" />Desagrupar</Button>}
      {selected && locked && <span role="status" className="px-1 text-xs">O grupo tem uma peça travada.</span>}
    </div>}
  </>;
}
