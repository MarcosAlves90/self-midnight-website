import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const STATUS_FIELD =
  "h-11 w-full min-w-0 max-w-full rounded-md border border-input bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring";

export function StatusHeader({
  title,
  id,
  actions,
  className,
}: {
  title: ReactNode;
  id?: string;
  actions: ReactNode;
  className?: string;
}) {
  return (
    <header
      data-status-header
      className={cn(
        "flex min-w-0 flex-wrap items-center justify-between gap-2",
        className,
      )}
    >
      <h2 id={id} className="min-w-0 text-lg font-semibold">
        {title}
      </h2>
      <div className="flex min-w-0 flex-wrap items-center gap-2">{actions}</div>
    </header>
  );
}
