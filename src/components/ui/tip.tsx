"use client";

import * as React from "react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface TipProps {
  children: React.ReactNode;
  content: React.ReactNode;
  side?: "top" | "right" | "bottom" | "left";
  align?: "start" | "center" | "end";
  className?: string;
  delayDuration?: number;
  guardedTouch?: boolean;
}

export function Tip({
  children,
  content,
  side = "top",
  align = "center",
  className,
  delayDuration,
  guardedTouch,
}: TipProps) {
  return (
    <Tooltip delayDuration={delayDuration}>
      <TooltipTrigger asChild guardedTouch={guardedTouch}>{children}</TooltipTrigger>
      <TooltipContent side={side} align={align} className={className}>
        {content}
      </TooltipContent>
    </Tooltip>
  );
}
