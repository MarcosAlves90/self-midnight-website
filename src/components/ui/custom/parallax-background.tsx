"use client";

import Image from "next/image";
import { useState, useEffect, useRef, useCallback, memo } from "react";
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

const blurredBackgrounds = {
  "midnight-main-menu_bafpwg.gif": "c_scale,w_960/e_blur:150",
  "landing-page_vgw7yx.gif": "c_limit,w_1440/e_blur:180",
  "login-page_tkiymv.gif": "c_limit,w_1440/e_blur:180",
  "gifprivacypolicy_ncr1rl.gif": "c_limit,w_1440/e_blur:180",
} as const;
const publicAssetPrefix = "https://res.cloudinary.com/dflvo098t/image/upload/";

export function getParallaxImageSources(src: string) {
  const original = /^https?:\/\//.test(src) ? src : buildImageUrl(src);
  const name = original.startsWith(publicAssetPrefix) ? original.slice(publicAssetPrefix.length) : "";
  const transform = Object.hasOwn(blurredBackgrounds, name)
    ? blurredBackgrounds[name as keyof typeof blurredBackgrounds]
    : undefined;
  // Only verified originals get the blurred variants. The large hero is
  // resized before processing frames to stay under the provider's 50 MP cap.
  const animation = transform ? publicAssetPrefix + transform + "/f_webp,fl_awebp,q_75/" + name : undefined;
  const still = /\.gif(?:$|\?)/i.test(src) && original.includes("/image/upload/")
    ? original.replace("/image/upload/", "/image/upload/f_jpg,q_auto,w_768,pg_1/" + (transform ? "e_blur:180/" : ""))
    : undefined;
  return { original, animation, still };
}

function ParallaxBackground({
  src,
  intensity = 10,
  overlayType = "blue",
  priority = false,
  deferUntilVisible = false,
}: ParallaxBackgroundProps) {
  const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });
  const [isVisible, setIsVisible] = useState(!deferUntilVisible);
  const layerRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState<string | null>(null);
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

  const { original, animation, still } = getParallaxImageSources(src);
  const detectEarlyFailure = useCallback((img: HTMLImageElement | null) => {
    if (img?.complete && img.currentSrc && img.naturalWidth === 0) setFailed(original);
  }, [original]);
  // A 1.05 scale has at most 2.5% overscan per edge; keep translations
  // inside it even for a short landscape viewport or privacy banner.
  const x = "clamp(-2.4%, " + -mousePosition.x * intensity + "px, 2.4%)";
  const y = "clamp(-2.4%, " + -mousePosition.y * intensity + "px, 2.4%)";

  return (
    <div
      ref={layerRef}
      aria-hidden="true"
      data-parallax-background=""
      data-parallax-failed={failed === original || undefined}
      className="parallax-layer pointer-events-none bg-slate-950 absolute inset-0 transition-transform duration-700 ease-out"
      style={{
        transform: `translate(${x}, ${y}) scale(1.05)`,
        willChange: "transform",
      }}
    >
      {(!deferUntilVisible || isVisible) && failed !== original && (
        <picture className="absolute inset-0">
          {still && (
            <source
              media="(max-width: 768px), (prefers-reduced-motion: reduce)"
              srcSet={still}
            />
          )}
          {animation && <source type="image/webp" srcSet={animation} />}
          {imageLoading.isAnimatedImage ? (
            // The CDN already optimizes these sources. Next's Image onError
            // reassigns src on hydration, causing a repeat request in Gecko.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              alt=""
              ref={detectEarlyFailure}
              className="absolute inset-0 size-full object-cover"
              style={animation ? undefined : { imageRendering: "pixelated" }}
              loading={imageLoading.loading}
              fetchPriority={imageLoading.fetchPriority}
              decoding="async"
              onError={() => setFailed(original)}
              src={original}
            />
          ) : (
            <Image
              src={original}
              alt=""
              fill
              className="object-cover"
              style={{ imageRendering: "pixelated" }}
              priority={imageLoading.priority}
              loading={imageLoading.loading}
              fetchPriority={imageLoading.fetchPriority}
              sizes="100vw"
              quality={75}
            />
          )}
        </picture>
      )}

      <div className="absolute inset-0 bg-slate-900/60"></div>
      <div className={overlayClasses}></div>
    </div>
  );
}

export default memo(ParallaxBackground);
