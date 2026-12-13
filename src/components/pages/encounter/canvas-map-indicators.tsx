import { ClipboardCheck, Ellipsis, LockKeyhole, UserRound } from "lucide-react";
import {
  layoutCanvasIndicators,
  type CanvasIndicator,
  type CanvasIndicatorBounds,
} from "./canvas-indicator-layout";
import { cn } from "@/lib/utils";

const INDICATORS = {
  ownership: {
    id: "ownership",
    anchor: "bottom-left",
    priority: 0,
    label: "Seu personagem",
    icon: UserRound,
    className: "rounded-full border-primary bg-primary text-primary-foreground",
  },
  perspective: {
    id: "perspective",
    anchor: "bottom-right",
    priority: 0,
    label: "Ficha em uso",
    icon: ClipboardCheck,
    className: "rounded-full border-primary bg-background text-primary",
  },
  positionLock: {
    id: "positionLock",
    anchor: "top-right",
    priority: 0,
    label: "Posição travada",
    icon: LockKeyhole,
    className: "rounded-sm border-border bg-background text-foreground",
  },
} as const satisfies Record<
  string,
  CanvasIndicator & {
    label: string;
    icon: typeof UserRound;
    className: string;
  }
>;

export type CanvasMapIndicator = keyof typeof INDICATORS;

export function CanvasMapIndicators({
  width,
  height,
  cues,
  obstacles,
  topInset,
  ownerNamesCues = false,
}: {
  width: number;
  height: number;
  cues: readonly CanvasMapIndicator[];
  obstacles?: readonly CanvasIndicatorBounds[];
  topInset?: number;
  /** Interactive tokens already include these statuses in their own name. */
  ownerNamesCues?: boolean;
}) {
  if (cues.length === 0) return null;
  const indicators = cues.map((cue) => INDICATORS[cue]);
  const layout = layoutCanvasIndicators({
    width,
    height,
    cues: indicators,
    obstacles,
    topInset,
  });
  const label = indicators.map(({ label }) => label).join(", ");

  return (
    <span
      data-canvas-indicators=""
      // Center the explicit painted frame: a positioned, bordered button
      // exposes its padding box as the containing block, not its border box.
      className="pointer-events-none absolute top-1/2 left-1/2 z-20 -translate-x-1/2 -translate-y-1/2"
      style={{ width, height }}
      aria-hidden={ownerNamesCues || undefined}
      role={ownerNamesCues ? undefined : "img"}
      aria-label={ownerNamesCues ? undefined : label}
    >
      {layout.map(({ ids, anchor, form, left, top, diameter, overflow }) => {
        const id = ids[0] as CanvasMapIndicator;
        const indicator = INDICATORS[id];
        // Never replace the last primary cue in a one-slot corner. All
        // omitted cues still appear in the owning accessible name.
        const showOverflow =
          overflow &&
          layout.some(
            (other) => other.anchor === anchor && other.ids[0] !== id,
          );
        const Icon = showOverflow ? Ellipsis : indicator.icon;
        const glyph = diameter * (form === "compact" ? 0.77 : 0.6);
        return (
          <span
            key={id}
            aria-hidden="true"
            data-canvas-indicator={id}
            title={indicator.label}
            data-indicator-anchor={anchor}
            data-indicator-form={form}
            data-indicator-overflow={
              overflow ? ids.length - (showOverflow ? 0 : 1) : undefined
            }
            data-token-ownership-cue={id === "ownership" ? "" : undefined}
            data-token-perspective-cue={id === "perspective" ? "" : undefined}
            className={cn(
              "pointer-events-none absolute inline-grid place-items-center border",
              indicator.className,
            )}
            style={{
              left,
              top,
              width: diameter,
              height: diameter,
              borderWidth: diameter >= 14 ? 1 : diameter >= 7 ? 0.5 : 0,
            }}
          >
            <Icon
              className="pointer-events-none"
              width={glyph}
              height={glyph}
              aria-hidden="true"
            />
          </span>
        );
      })}
    </span>
  );
}
