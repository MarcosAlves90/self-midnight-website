"use client";

import { useEffect, useRef } from "react";
import { d20Frame, isD20Face } from "@/modules/tabletop-dice/d20-mesh";
import { DICE_MOTION_MS, type TabletopDiceStageProps } from "./tabletop-dice-timing";

const TILE = 56;
const MAX_ANIMATED_DICE = 6;

function drawDice(ctx: CanvasRenderingContext2D, faces: readonly number[], progress: number, columns: number) {
  const rows = Math.ceil(faces.length / columns);
  ctx.clearRect(0, 0, columns * TILE, rows * TILE);
  for (const [index, face] of faces.entries()) {
    const x = (index % columns) * TILE + TILE / 2;
    const y = Math.floor(index / columns) * TILE + TILE / 2;
    const radius = 23;
    const hop = Math.sin(Math.PI * progress) * (3 + index % 3);
    ctx.beginPath();
    ctx.ellipse(x, y + 20, 21, 5, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(0, 0, 0, .34)";
    ctx.fill();
    const polygons = d20Frame(face, progress, index);
    for (const polygon of polygons) {
      ctx.beginPath();
      for (const [pointIndex, [px, py]] of polygon.points.entries()) {
        if (pointIndex === 0) ctx.moveTo(x + px * radius, y - py * radius - hop);
        else ctx.lineTo(x + px * radius, y - py * radius - hop);
      }
      ctx.closePath();
      ctx.fillStyle = `hsl(${221 - polygon.facing * 8} 39% ${18 + polygon.facing * 24}%)`;
      ctx.strokeStyle = "rgba(255, 217, 149, .77)";
      ctx.lineWidth = 0.75;
      ctx.fill();
      ctx.stroke();
      if (progress < 0.88 && polygon.facing > 0.68) {
        ctx.fillStyle = "#fff2d0";
        ctx.font = `700 ${8 + polygon.facing * 5}px system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(polygon.face), x + polygon.center[0] * radius, y - polygon.center[1] * radius - hop);
      }
    }
    // Once the die is facing the viewer, keep the final value legible instead
    // of squeezing labels for neighboring faces into the same small tile.
    if (progress >= 0.88) {
      ctx.fillStyle = "#fff2d0";
      ctx.font = "800 18px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(face), x, y - hop);
    }
  }
}

/** The presentation owns no game state and allocates no WebGL context, media
 * assets, network calls, or randomness. Failure leaves the regular result alone. */
export default function TabletopDiceStage({ faces, onSettled }: TabletopDiceStageProps) {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const first = faces.slice(0, MAX_ANIMATED_DICE);
  const key = first.join(",");
  const valid = faces.length > 0 && faces.every(isD20Face);
  const columns = Math.min(3, first.length || 1);
  const rows = Math.ceil(first.length / columns);
  const dense = faces.length > 48;
  const displayTile = dense ? 33 : TILE;
  useEffect(() => {
    const element = canvas.current;
    if (!element || !valid) return;
    let ctx: CanvasRenderingContext2D | null;
    try { ctx = element.getContext("2d"); } catch { return; }
    if (!ctx) return;
    const values = key.split(",").map(Number);
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    element.width = columns * TILE * scale;
    element.height = rows * TILE * scale;
    ctx.scale(scale, scale);

    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    if (media.matches) return;
    const panel = element.parentElement;
    panel?.setAttribute("data-dice-live", "true");
    const start = performance.now();
    const draw = (now: number) => {
      if (media.matches) {
        ctx.clearRect(0, 0, columns * TILE, rows * TILE);
        panel?.removeAttribute("data-dice-live");
        return;
      }
      const progress = Math.min(1, Math.max(0, (now - start) / DICE_MOTION_MS));
      drawDice(ctx, values, progress, columns);
      if (progress < 1) frame = window.requestAnimationFrame(draw);
      else onSettled?.();
    };
    frame = window.requestAnimationFrame(draw);
    return () => { window.cancelAnimationFrame(frame); panel?.removeAttribute("data-dice-live"); };
  }, [columns, key, rows, valid, onSettled]);
  if (!valid) return null;

  return (
    <div aria-hidden="true" className={"pointer-events-none invisible flex max-w-full items-center justify-center rounded-lg border border-border/80 bg-card/95 p-1 text-card-foreground shadow-md data-[dice-live=true]:visible motion-reduce:hidden " +
      (dense ? "flex-row flex-wrap" : "flex-col")}>
      <canvas ref={canvas} className="shrink-0" width={columns * TILE} height={rows * TILE}
        style={{ width: columns * displayTile, height: rows * displayTile, maxWidth: "100%", objectFit: "contain" }} />
      {faces.length > MAX_ANIMATED_DICE ? (
        <div data-static-dice className={"flex flex-wrap justify-center px-1 pt-1 " + (dense ? "max-w-[17rem] gap-px" : "max-w-64 gap-0.5")}>
          {faces.slice(MAX_ANIMATED_DICE).map((face, index) => (
            <span key={index} data-die-face={face}
              className={"grid shrink-0 place-items-center rounded-sm border border-border bg-muted font-semibold leading-none tabular-nums text-foreground " +
                (dense ? "size-3 text-[9px]" : "size-4 text-[10px]")}>
              {face}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
