"use client";

import Image from "next/image";
import { useState, useEffect, useRef, memo } from "react";
import { buildImageUrl } from "@/lib/cloudinary";

// Global mouse position state with RAF-based update
let globalMousePosition = { x: 0, y: 0 };
let nextMousePosition = { x: 0, y: 0 };
let listeners: Array<(pos: { x: number; y: number }) => void> = [];
let hasGlobalListener = false;
let rafId: number | null = null;
let globalHandleMouseMove: ((e: MouseEvent) => void) | null = null;

const updateListeners = () => {
  if (
    nextMousePosition.x !== globalMousePosition.x ||
    nextMousePosition.y !== globalMousePosition.y
  ) {
    globalMousePosition = { ...nextMousePosition };
    listeners.forEach((listener) => listener(globalMousePosition));
  }
  rafId = null;
};

const scheduleUpdate = () => {
  if (rafId === null) {
    rafId = requestAnimationFrame(updateListeners);
  }
};

const addMouseListener = (
  callback: (pos: { x: number; y: number }) => void,
) => {
  listeners.push(callback);

  if (!hasGlobalListener) {
    globalHandleMouseMove = (e: MouseEvent) => {
      const { clientX, clientY } = e;
      const { innerWidth, innerHeight } = window;

      nextMousePosition = {
        x: (clientX / innerWidth - 0.5) * 2,
        y: (clientY / innerHeight - 0.5) * 2,
      };
      scheduleUpdate();
    };

    window.addEventListener("mousemove", globalHandleMouseMove, {
      passive: true,
    });
    hasGlobalListener = true;
  }

  return () => {
    listeners = listeners.filter((l) => l !== callback);
    if (listeners.length === 0 && hasGlobalListener && globalHandleMouseMove) {
      window.removeEventListener("mousemove", globalHandleMouseMove);
      hasGlobalListener = false;
      globalHandleMouseMove = null;
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    }
  };
};

interface ParallaxBackgroundProps {
  src: string;
  alt: string;
  intensity?: number;
  overlayType?: "blue" | "black";
  priority?: boolean;
  deferUntilVisible?: boolean;
}

export function getParallaxImageLoading(src: string, priority: boolean) {
  const isAnimatedImage = /\.gif(?:$|\?)/i.test(src);

  return {
    isAnimatedImage,
    // A responsive <picture> source must win on mobile. Next's priority
    // preload only knows the fallback src and would download the full GIF too.
    priority: priority && !isAnimatedImage,
    loading: priority ? ("eager" as const) : ("lazy" as const),
    fetchPriority: priority ? ("high" as const) : ("auto" as const),
  };
}

function ParallaxBackground({
  src,
  alt,
  intensity = 10,
  overlayType = "blue",
  priority = false,
  deferUntilVisible = false,
}: ParallaxBackgroundProps) {
  const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });
  const [isVisible, setIsVisible] = useState(!deferUntilVisible);
  const layerRef = useRef<HTMLDivElement>(null);
  const imageLoading = getParallaxImageLoading(src, priority);

  useEffect(() => {
    if (!deferUntilVisible || isVisible) return;

    const layer = layerRef.current;
    if (!layer) return;

    if (typeof IntersectionObserver === "undefined") {
      const timeout = setTimeout(() => setIsVisible(true), 0);
      return () => clearTimeout(timeout);
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "0px" },
    );

    observer.observe(layer);
    return () => observer.disconnect();
  }, [deferUntilVisible, isVisible]);

  useEffect(() => {
    const canUseParallax = window.matchMedia(
      "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)",
    ).matches;

    if (!canUseParallax) return;

    const cleanup = addMouseListener(setMousePosition);
    return cleanup;
  }, []);

  const overlayClasses =
    overlayType === "blue"
      ? "absolute inset-0 bg-gradient-to-br from-slate-900/40 via-blue-900/30 to-indigo-900/40"
      : "absolute inset-0 bg-gradient-to-br from-black/40 via-black/10 to-indigo-900/40";

  const finalSrc = /^https?:\/\//.test(src) ? src : buildImageUrl(src);
  const { isAnimatedImage } = imageLoading;
  const staticSrc =
    isAnimatedImage && finalSrc.includes("/image/upload/")
      ? finalSrc.replace(
          "/image/upload/",
          "/image/upload/f_jpg,q_auto,w_768,pg_1/",
        )
      : finalSrc;

  return (
    <div
      ref={layerRef}
      className="parallax-layer absolute inset-0 transition-transform duration-700 ease-out"
      style={{
        transform: `translate(${-mousePosition.x * intensity}px, ${-mousePosition.y * intensity}px) scale(1.05)`,
        willChange: "transform",
      }}
    >
      {(!deferUntilVisible || isVisible) && (
        <picture className="absolute inset-0">
          {isAnimatedImage && staticSrc !== finalSrc && (
            <source
              media="(max-width: 768px), (prefers-reduced-motion: reduce)"
              srcSet={staticSrc}
            />
          )}
          <Image
            src={finalSrc}
            alt={alt}
            fill
            className="object-cover"
            style={{ imageRendering: "pixelated" }}
            priority={imageLoading.priority}
            loading={imageLoading.loading}
            fetchPriority={imageLoading.fetchPriority}
            sizes="100vw"
            quality={75}
            unoptimized={isAnimatedImage}
          />
        </picture>
      )}

      <div className="absolute inset-0 bg-slate-900/60"></div>
      <div className={overlayClasses}></div>
    </div>
  );
}

export default memo(ParallaxBackground);
