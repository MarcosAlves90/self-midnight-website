"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { isValidEncounterPosition, isWithinDistance } from "@/modules/encounter-state/domain/area-geometry";
import type { EncounterPosition } from "@/modules/encounter-state/domain/types";

const STEP = 5;
const SIDE = 7;
const HALF = Math.floor(SIDE / 2);
const snapAxis = (value: number) => {
  const nearest = Math.round(value / STEP) * STEP;
  return Number.isSafeInteger(nearest) ? nearest : Math.trunc(value / STEP) * STEP;
};
const snap = ({ x, y }: EncounterPosition) => ({ x: snapAxis(x), y: snapAxis(y) });
const keyOf = ({x, y}: EncounterPosition) => x + ":" + y;
const arrows = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
} as const;

export function EncounterAreaOriginBoard({
  center, origin, radiusFeet, pieces, disabled, isSelectable, onSelect, purpose = "origin",
}: {
  center: EncounterPosition;
  origin?: EncounterPosition;
  radiusFeet: number;
  pieces: readonly { id: string; label: string; position: EncounterPosition }[];
  disabled?: boolean;
  purpose?: "origin" | "destination";
  isSelectable?: (point: EncounterPosition) => boolean;
  onSelect: (point: EncounterPosition) => void;
}) {
  const hint = useId();
  const [view, setView] = useState(() => snap(center));
  const [active, setActive] = useState(() => keyOf(snap(center)));
  const board = useRef<HTMLDivElement>(null);
  const move = (next: EncounterPosition, centerOnNext = false) => {
    if (!isValidEncounterPosition(next)) return;
    const outside = Math.abs(next.x - view.x) > STEP * HALF || Math.abs(next.y - view.y) > STEP * HALF;
    if (outside || centerOnNext) setView(next);
    setActive(keyOf(next));
  };
  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, point: EncounterPosition) => {
    if (!(event.key in arrows)) return;
    const [dx, dy] = arrows[event.key as keyof typeof arrows];
    const next = { x: point.x + dx * STEP, y: point.y + dy * STEP };
    event.preventDefault();
    if (!isValidEncounterPosition(next)) return;
    move(next);
    requestAnimationFrame(() => board.current?.querySelector<HTMLButtonElement>('[data-area-cell="' + keyOf(next) + '"]')?.focus());
  };
  const counted = pieces.filter(({position}) => isValidEncounterPosition(position));
  const inRange = purpose === "origin" && origin ? counted.filter(({position}) => isWithinDistance(origin, position, radiusFeet)) : [];

  return <div className="grid gap-2">
    <p className="text-sm font-medium">{purpose === "destination" ? "Destino no mapa" : "Origem no mapa"}</p>
    <p id={hint} className="text-xs text-muted-foreground">
      Selecione uma casa. Use as setas do teclado ou os botões para percorrer o mapa.
      Cada casa mede 5 pés. {purpose === "origin" ? "Na prévia, ● está no raio e ○ está fora." : "● indica uma peça. Casas indisponíveis não podem ser selecionadas."}
    </p>
    <div className="flex flex-wrap gap-1" role="group" aria-label="Navegação da área do mapa">
      {Object.entries(arrows).map(([direction, [dx, dy]], index) => (
        <Button key={direction} type="button" variant="outline" size="icon" className="size-10"
          aria-label={["Mapa para cima", "Mapa para baixo", "Mapa para a esquerda", "Mapa para a direita"][index]}
          disabled={disabled} onClick={() => move({ x: view.x + dx * STEP * HALF, y: view.y + dy * STEP * HALF }, true)}>
          {["↑", "↓", "←", "→"][index]}
        </Button>
      ))}
      <Button type="button" variant="outline" disabled={disabled} onClick={() => move(snap(center), true)}>
        Voltar à ficha
      </Button>
    </div>
    <div ref={board} role="group" aria-label={purpose === "destination" ? "Casas do mapa para o destino" : "Casas do mapa para a origem"} aria-describedby={hint}
      className="grid w-full max-w-sm grid-cols-7 gap-px overflow-hidden rounded-md border bg-border">
      {Array.from({length: SIDE * SIDE}, (_, index) => {
        const point = { x: view.x + (index % SIDE - HALF) * STEP, y: view.y + (Math.floor(index / SIDE) - HALF) * STEP };
        const key = keyOf(point);
        const selected = origin && keyOf(origin) === key;
        const markers = counted.filter(({position}) => keyOf(snap(position)) === key);
        const labels = markers.map(({label, position}) => !origin || purpose === "destination" ? label : label +
          (isWithinDistance(origin, position, radiusFeet) ? " no raio" : " fora do raio"));
        const available = isValidEncounterPosition(point);
        const selectable = available && (isSelectable?.(point) ?? true);
        const inside = purpose === "origin" && available && origin && isWithinDistance(origin, point, radiusFeet);
        return <button type="button" key={available ? key : "outside:" + index} data-area-cell={key} aria-pressed={!!selected}
          aria-label={`Casa ${point.x}, ${point.y}${labels.length ? ": " + labels.join(", ") : ""}`}
          disabled={disabled || !available} tabIndex={key === active ? 0 : -1}
          onFocus={() => setActive(key)} onKeyDown={(event) => handleKeyDown(event, point)}
          aria-disabled={!selectable || undefined}
          onClick={() => { if (selectable) onSelect(point); }}
          className={"aria-disabled:opacity-50 relative grid aspect-square min-w-0 place-items-center text-xs outline-none focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring " +
            (selected ? "bg-primary font-bold text-primary-foreground" : inside ? "bg-primary/25 text-foreground" : "bg-background text-foreground")}>
          {markers.length ? <span aria-hidden="true" className="flex flex-wrap justify-center leading-none">
            {markers.slice(0, 3).map(({id, position}) => (
              <span key={id}>{!origin || purpose === "destination" || isWithinDistance(origin, position, radiusFeet) ? "●" : "○"}</span>
            ))}
            {markers.length > 3 && <span>+</span>}
          </span> : selected ? "✦" : "·"}
        </button>;
      })}
    </div>
    <div role="status" className="text-xs text-muted-foreground">
      {purpose === "destination" ? (origin ? `Destino selecionado: ${origin.x}, ${origin.y}.` : "Nenhum destino selecionado.")
        : origin ? `Raio de ${radiusFeet} pés. ${inRange.length ? "No raio: " + inRange.map(({label}) => label).join(", ") + "." : "Nenhuma peça posicionada no raio."} A mesa ainda verifica percepção e barreiras.`
        : "Nenhuma origem selecionada."}
    </div>
  </div>;
}
