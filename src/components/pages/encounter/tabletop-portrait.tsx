"use client";

import { ImageOff } from "lucide-react";
import Image, { type ImageProps } from "next/image";
import { useCallback, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

type PortraitProps = Pick<ImageProps, "width" | "height" | "fill" | "sizes" | "loading" | "unoptimized" | "className"> & {
  src?: string;
  fallback: ReactNode;
};

export function TabletopPortrait({ src, fallback, ...props }: PortraitProps) {
  return src ? <LoadingPortrait key={src} src={src} fallback={fallback} {...props} />
    : <span aria-hidden="true" data-tabletop-portrait="empty" className="pointer-events-none absolute inset-0 grid place-items-center">{fallback}</span>;
}

function LoadingPortrait({ src, fallback, className, ...props }: PortraitProps & { src: string }) {
  const [status, setStatus] = useState<"loading" | "loaded" | "error">("loading");
  const checkCachedImage = useCallback((image: HTMLImageElement | null) => {
    if (image?.complete && image.naturalWidth > 0) setStatus("loaded");
  }, []);
  return <span aria-hidden="true" data-tabletop-portrait={status}
    className="pointer-events-none absolute inset-0 grid place-items-center">
    {status === "loading" && <span className="absolute inset-0 rounded bg-muted-foreground/20" />}
    {status === "error" && <>{fallback}
      <ImageOff className="absolute bottom-0 right-0 size-3 rounded-sm bg-background text-muted-foreground" />
    </>}
    <Image {...props} ref={checkCachedImage} src={src} alt="" draggable={false}
      className={cn("object-cover", status !== "loaded" && "invisible", className)}
      onLoad={() => setStatus("loaded")} onError={() => setStatus("error")} />
  </span>;
}
