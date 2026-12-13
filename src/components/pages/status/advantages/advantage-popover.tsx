"use client";

import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export function AdvantagePopover({
  label,
  tooltip,
  className,
  trigger,
  children,
}: {
  label: string;
  tooltip: string;
  className: string;
  trigger: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  const anchor = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  useLayoutEffect(() => {
    const button = anchor.current;
    const surface = panel.current;
    if (!open || !button || !surface) return;

    const native = typeof surface.showPopover === "function";
    const dismiss = (restoreFocus = false) => {
      if (restoreFocus) button.focus({ preventScroll: true });
      setOpen(false);
    };
    const viewport = window.visualViewport;
    const scroller = button.closest<HTMLElement>(
      '[data-slot="table-container"]',
    );
    const header = scroller?.querySelector("thead");
    const footer = scroller?.querySelector("tfoot");
    const dismissHiddenAnchor = () => {
      if (scroller && surface.contains(document.activeElement)) {
        scroller.focus({ preventScroll: true });
      }
      dismiss();
    };
    const reposition = () => {
      const rect = button.getBoundingClientRect();
      if (scroller && scroller.clientHeight > 0) {
        const listTop =
          scroller.getBoundingClientRect().top + scroller.clientTop;
        const listBottom = listTop + scroller.clientHeight;
        const bodyTop = Math.max(
          listTop,
          header?.getBoundingClientRect().bottom ?? listTop,
        );
        const bodyBottom = Math.min(
          listBottom,
          footer?.getBoundingClientRect().top ?? listBottom,
        );
        // IntersectionObserver sees the overflow clip but not coverage by
        // the sticky table header or footer inside that clip.
        if (rect.bottom <= bodyTop || rect.top >= bodyBottom) {
          dismissHiddenAnchor();
          return false;
        }
      }
      const gutter = 8;
      const width = viewport?.width ?? window.innerWidth;
      const leftEdge = viewport?.offsetLeft ?? 0;
      const topEdge = viewport?.offsetTop ?? 0;
      const bottomEdge = topEdge + (viewport?.height ?? window.innerHeight);
      const panelWidth = Math.min(352, width - 2 * gutter);
      const below = bottomEdge - rect.bottom - 2 * gutter;
      const above = rect.top - topEdge - 2 * gutter;
      const dropDown = below >= 200 || below >= above;

      Object.assign(surface.style, {
        width: `${panelWidth}px`,
        left: `${Math.max(leftEdge + gutter, Math.min(rect.left, leftEdge + width - panelWidth - gutter))}px`,
        maxHeight: `${Math.min(384, Math.max(0, dropDown ? below : above))}px`,
        top: dropDown ? `${rect.bottom + gutter}px` : "auto",
        bottom: dropDown
          ? "auto"
          : `${window.innerHeight - rect.top + gutter}px`,
      });
      return true;
    };
    const handleToggle = (event: Event) => {
      if ((event as ToggleEvent).newState === "closed") dismiss();
    };
    const handlePointer = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !surface.contains(event.target) &&
        !button.contains(event.target)
      )
        dismiss();
    };
    const handleKeys = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        // A tooltip elsewhere can consume Escape in document capture. When
        // focus is inside this surface, one Escape must still dismiss it.
        event.preventDefault();
        dismiss(true);
        return;
      }
      if (event.defaultPrevented) return;
      // A focused non-modal top-layer panel does not consistently own the
      // browser's keyboard scroll target. Leave nested editors in control.
      if (
        event.target !== surface ||
        surface.scrollHeight <= surface.clientHeight
      )
        return;
      const page = Math.max(1, surface.clientHeight - 24);
      const positions: Record<string, number> = {
        Home: 0,
        End: surface.scrollHeight,
        PageUp: surface.scrollTop - page,
        PageDown: surface.scrollTop + page,
        ArrowUp: surface.scrollTop - 40,
        ArrowDown: surface.scrollTop + 40,
      };
      if (!Object.hasOwn(positions, event.key)) return;
      event.preventDefault();
      surface.scrollTop = positions[event.key];
    };

    if (!reposition()) return;
    surface.addEventListener("keydown", handleKeys);
    if (native) {
      surface.addEventListener("toggle", handleToggle);
      surface.showPopover();
    } else {
      document.addEventListener("pointerdown", handlePointer);
    }
    (
      surface.querySelector<HTMLElement>("[data-advantage-initial-focus]") ??
      surface
    ).focus({ preventScroll: true });
    const observer =
      typeof IntersectionObserver === "function"
        ? new IntersectionObserver(([entry]) => {
            if (entry && !entry.isIntersecting) dismissHiddenAnchor();
          })
        : undefined;
    observer?.observe(button);

    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    viewport?.addEventListener("resize", reposition);
    viewport?.addEventListener("scroll", reposition);
    return () => {
      observer?.disconnect();
      surface.removeEventListener("toggle", handleToggle);
      if (native && surface.matches(":popover-open")) surface.hidePopover();
      document.removeEventListener("pointerdown", handlePointer);
      surface.removeEventListener("keydown", handleKeys);
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
      viewport?.removeEventListener("resize", reposition);
      viewport?.removeEventListener("scroll", reposition);
    };
  }, [open]);

  return (
    <>
      <Tooltip open={open ? false : undefined}>
        <TooltipTrigger asChild onClick={() => setOpen(!open)}>
          <button
            type="button"
            ref={anchor}
            className={className}
            aria-label={label}
            aria-expanded={open}
            aria-haspopup="dialog"
            aria-controls={open ? id : undefined}
          >
            {trigger}
          </button>
        </TooltipTrigger>
        <TooltipContent className="max-w-[min(18rem,calc(100vw-1rem))] whitespace-pre-wrap wrap-anywhere">
          {tooltip}
        </TooltipContent>
      </Tooltip>
      {open && (
        <div
          role="dialog"
          aria-labelledby={`${id}-label`}
          id={id}
          ref={panel}
          tabIndex={-1}
          popover="auto"
          className="fixed inset-auto z-50 m-0 min-w-0 overflow-auto overscroll-contain font-normal whitespace-normal rounded-md border border-border bg-popover p-3 text-popover-foreground shadow-md"
        >
          <div className="mb-2 flex items-start justify-between gap-2">
            <h3
              id={`${id}-label`}
              className="min-w-0 self-center text-sm font-semibold wrap-anywhere"
            >
              {label}
            </h3>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-9 shrink-0"
              aria-label="Fechar"
              onClick={() => {
                anchor.current?.focus({ preventScroll: true });
                setOpen(false);
              }}
            >
              <X aria-hidden="true" className="size-4" />
            </Button>
          </div>
          {children}
        </div>
      )}
    </>
  );
}
