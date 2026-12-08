import type { ReactNode } from "react";

interface PageHeadingProps {
  id: string;
  title: string;
  description: ReactNode;
  status?: string;
  busy?: boolean;
  compact?: boolean;
  actions?: ReactNode;
}

export function PageHeading({
  id,
  title,
  description,
  status,
  busy,
  compact = false,
  actions,
}: PageHeadingProps) {
  return (
    <header className={compact
      ? "flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2"
      : "flex min-w-0 flex-wrap items-end justify-between gap-x-6 gap-y-4"}>
      <div className={compact ? "min-w-0 flex-1 basis-44" : "min-w-0 flex-1 basis-56 space-y-1"}>
        {status && (
          <p className="text-sm font-medium text-muted-foreground">{status}</p>
        )}
        <h1
          id={id}
          className={compact
            ? "truncate text-lg font-semibold leading-tight sm:text-xl"
            : "break-words text-2xl font-semibold leading-tight sm:text-3xl"}
          title={compact ? title : undefined}
        >
          {title}
        </h1>
        {typeof description === "string" ? (
          <p className="break-words text-sm text-muted-foreground">
            {description}
          </p>
        ) : (
          <div className="break-words text-sm text-muted-foreground">
            {description}
          </div>
        )}
        <span role="status" className="sr-only">
          {busy ? "Salvando alterações…" : ""}
        </span>
      </div>
      {actions && <div className="flex min-w-0 flex-wrap gap-2">{actions}</div>}
    </header>
  );
}
