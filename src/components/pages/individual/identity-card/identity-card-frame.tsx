import type { ComponentProps } from "react";
import { getOptimalCardBackground } from "@/lib/colors";

export function IdentityCardFrame({
  favoriteColor,
  children,
  ...props
}: ComponentProps<"div"> & {
  favoriteColor?: string;
}) {
  const color = favoriteColor || "#1e3a8a";
  const clipPath =
    "polygon(0 0, 100% 0, 100% calc(100% - 16px), calc(100% - 16px) 100%, 0 100%)";
  return (
    <div
      className="relative mx-auto w-full max-w-[320px] overflow-hidden p-0.5"
      style={{ backgroundColor: color, clipPath }}
      {...props}
    >
      <div
        className="relative overflow-hidden"
        style={{ clipPath, backgroundColor: getOptimalCardBackground(color) }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 right-0 z-10 size-4"
          style={{
            backgroundColor: color,
            clipPath: "polygon(100% 0, 100% 100%, 0 100%)",
          }}
        />
        {children}
      </div>
    </div>
  );
}

export function IdentityCardLegend() {
  return (
    <div
      aria-hidden="true"
      className="flex items-center justify-between gap-1 border-y border-white/10 bg-black/15 px-3 py-1 text-[8px] tracking-wider text-muted-foreground"
    >
      <span className="font-mono">MIDNIGHT</span>
      <span className="font-mono">FICHA DE PERSONAGEM</span>
    </div>
  );
}

export function IdentityPortraitFrame({
  children,
}: Pick<ComponentProps<"div">, "children">) {
  return (
    <div
      data-character-portrait
      className="relative aspect-square w-full overflow-hidden bg-muted/40 after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:border-b after:border-white/10"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-2 z-10"
      >
        <div className="absolute left-0 top-0 size-4 border-l border-t border-foreground/30" />
        <div className="absolute right-0 top-0 size-4 border-r border-t border-foreground/30" />
        <div className="absolute bottom-0 left-0 size-4 border-b border-l border-foreground/30" />
        <div className="absolute bottom-0 right-0 size-4 border-b border-r border-foreground/30" />
      </div>
      {children}
    </div>
  );
}
