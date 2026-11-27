"use client";

import type { ComponentType, ComponentProps, SVGProps } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface IconActionButtonProps extends Omit<
  ComponentProps<"button">,
  "title"
> {
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  label: string;
}

export function IconActionButton({
  icon: Icon,
  label,
  className,
  ...props
}: IconActionButtonProps) {
  return (
    <Button
      type="button"
      variant="outline"
      size="toolbar-icon"
      title={label}
      aria-label={label}
      className={cn(
        "text-muted-foreground aria-pressed:border-primary/60 aria-pressed:bg-primary/10 aria-pressed:text-primary",
        className,
      )}
      {...props}
    >
      <Icon className="size-4" aria-hidden="true" />
    </Button>
  );
}
