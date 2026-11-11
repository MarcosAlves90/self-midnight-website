"use client";

import { cn } from "@/lib/utils";
import type { ComponentType, SVGProps } from "react";

interface IconActionButtonProps extends Omit<
  React.ButtonHTMLAttributes<HTMLButtonElement>,
  "title"
> {
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  label: string;
  className?: string;
}

export function IconActionButton({
  icon: Icon,
  label,
  className,
  ...props
}: IconActionButtonProps) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      className={cn(
        "inline-flex items-center justify-center p-2 border transition-all duration-300 active:scale-90",
        "bg-zinc-900/50 text-zinc-500 border-white/5 hover:border-white/10 hover:text-zinc-300",
        className,
      )}
      {...props}
    >
      <Icon className="w-4 h-4" />
    </button>
  );
}
