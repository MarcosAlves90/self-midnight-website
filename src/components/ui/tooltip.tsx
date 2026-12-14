"use client";

import * as React from "react";
import * as TooltipPrimitive from "@radix-ui/react-tooltip";

import { cn } from "@/lib/utils";

/**
 * Contexto para compartilhar o estado de abertura do Tooltip entre o Root e o Trigger.
 * Isso é necessário para suportar o comportamento de "long press" em dispositivos touch.
 */
const TooltipContext = React.createContext<{
  open: boolean;
  setOpen: (open: boolean) => void;
} | null>(null);

function TooltipProvider({
  delayDuration = 0,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Provider>) {
  return (
    <TooltipPrimitive.Provider
      data-slot="tooltip-provider"
      delayDuration={delayDuration}
      disableHoverableContent={true}
      {...props}
    />
  );
}

function Tooltip({
  children,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Root>) {
  const [open, setOpen] = React.useState(false);

  return (
    <TooltipProvider>
      <TooltipContext.Provider value={{ open, setOpen }}>
        <TooltipPrimitive.Root
          data-slot="tooltip"
          {...props}
          open={props.open ?? open}
          onOpenChange={(val) => {
            setOpen(val);
            props.onOpenChange?.(val);
          }}
        >
          {children}
        </TooltipPrimitive.Root>
      </TooltipContext.Provider>
    </TooltipProvider>
  );
}

function TooltipTrigger({
  className,
  onPointerDown,
  onPointerUp,
  onPointerCancel,
  onPointerDownCapture,
  onPointerUpCapture,
  onPointerMoveCapture,
  onPointerCancelCapture,
  onContextMenuCapture,
  onContextMenu,
  onClickCapture,
  onClick,
  guardedTouch = false,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Trigger> & { guardedTouch?: boolean }) {
  const context = React.useContext(TooltipContext);
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const isLongPressRef = React.useRef(false);
  const touchOrigin = React.useRef<{ id: number; x: number; y: number } | undefined>(undefined);
  const suppressTouchClick = React.useRef(false);

  React.useEffect(() => {
    return () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
      if (closeTimerRef.current !== null) clearTimeout(closeTimerRef.current);
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent) => {
    // Apenas para dispositivos touch
    if (e.pointerType !== "touch") return;
    if (timerRef.current !== null) clearTimeout(timerRef.current);

    if (closeTimerRef.current !== null) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    isLongPressRef.current = false;
    timerRef.current = setTimeout(() => {
      isLongPressRef.current = true;
      context?.setOpen(true);

      // Feedback tátil (vibração) se disponível
      if (typeof window !== "undefined" && window.navigator.vibrate) {
        window.navigator.vibrate(40);
      }
    }, 500); // 500ms para considerar um "long press"
  };

  const handlePointerUp = () => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    if (isLongPressRef.current) {
      // Se foi um long press, fechamos após um tempo para permitir a leitura
      closeTimerRef.current = setTimeout(() => {
        context?.setOpen(false);
        isLongPressRef.current = false;
        closeTimerRef.current = null;
      }, 1500);
    }
  };

  const handlePointerCancel = () => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (isLongPressRef.current) {
      context?.setOpen(false);
      isLongPressRef.current = false;
    }
  };

  return (
    <TooltipPrimitive.Trigger
      data-slot="tooltip-trigger"
      onPointerDownCapture={(e) => {
        if (guardedTouch && e.isPrimary !== false) {
          suppressTouchClick.current = false;
          if (e.pointerType === "touch" && !e.currentTarget.matches(":disabled")) {
            if (isLongPressRef.current || closeTimerRef.current !== null) context?.setOpen(false);
            touchOrigin.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
            handlePointerDown(e);
          } else {
            touchOrigin.current = undefined;
            handlePointerCancel();
          }
        }
        onPointerDownCapture?.(e);
      }}
      onPointerMoveCapture={(e) => {
        const origin = touchOrigin.current;
        if (guardedTouch && origin?.id === e.pointerId &&
            Math.hypot(e.clientX - origin.x, e.clientY - origin.y) > 8) {
          suppressTouchClick.current = true;
          touchOrigin.current = undefined;
          handlePointerCancel();
        }
        onPointerMoveCapture?.(e);
      }}
      onPointerUpCapture={(e) => {
        if (guardedTouch && touchOrigin.current?.id === e.pointerId) {
          touchOrigin.current = undefined;
          suppressTouchClick.current = isLongPressRef.current;
          handlePointerUp();
        }
        onPointerUpCapture?.(e);
      }}
      onPointerCancelCapture={(e) => {
        if (guardedTouch && touchOrigin.current?.id === e.pointerId) {
          touchOrigin.current = undefined;
          suppressTouchClick.current = true;
          handlePointerCancel();
        }
        onPointerCancelCapture?.(e);
      }}
      onContextMenuCapture={(e) => {
        // Touch context menus can arrive before pointerup or the hold threshold.
        if (guardedTouch && (touchOrigin.current || suppressTouchClick.current)) e.preventDefault();
        onContextMenuCapture?.(e);
      }}
      onClickCapture={(e) => {
        // Capture precedes the wrapped control's click (Radix Slot composes child-first).
        const touchClick = "pointerType" in e.nativeEvent && e.nativeEvent.pointerType === "touch";
        if (guardedTouch && (e.detail !== 0 || touchClick) && suppressTouchClick.current) {
          // Keep the whole contact suppressed; the next pointerdown clears it.
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        onClickCapture?.(e);
      }}
      onPointerDown={(e) => {
        if (!guardedTouch) handlePointerDown(e);
        onPointerDown?.(e);
      }}
      onPointerUp={(e) => {
        if (!guardedTouch) handlePointerUp();
        onPointerUp?.(e);
      }}
      onPointerCancel={(e) => {
        if (!guardedTouch) handlePointerCancel();
        onPointerCancel?.(e);
      }}
      onContextMenu={(e) => {
        // Previne o menu de contexto se estivermos em um long press
        if (isLongPressRef.current) e.preventDefault();
        onContextMenu?.(e);
      }}
      onClick={(e) => {
        // Se foi um long press, cancelamos o clique para não disparar ações acidentais
        if (!guardedTouch && isLongPressRef.current) {
          e.preventDefault();
          e.stopPropagation();
        } else {
          onClick?.(e);
        }
      }}
      className={cn("select-none", className)}
      {...props}
    />
  );
}

function TooltipContent({
  className,
  sideOffset = 4,
  children,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Content>) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        data-slot="tooltip-content"
        sideOffset={sideOffset}
        className={cn(
          "z-50 overflow-hidden rounded-md border border-border/50 bg-background/80 backdrop-blur-md px-3 py-1.5 text-xs text-foreground shadow-md animate-in fade-in-0 zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 pointer-events-none",
          className,
        )}
        {...props}
      >
        {children}
      </TooltipPrimitive.Content>
    </TooltipPrimitive.Portal>
  );
}

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider };
