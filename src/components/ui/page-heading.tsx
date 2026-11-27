import type { ReactNode } from "react";

interface PageHeadingProps {
  id: string;
  title: string;
  description: ReactNode;
  status?: string;
  busy?: boolean;
  actions?: ReactNode;
}

export function PageHeading({
  id,
  title,
  description,
  status,
  busy,
  actions,
}: PageHeadingProps) {
  return (
    <header className="flex min-w-0 flex-wrap items-end justify-between gap-x-6 gap-y-4 border-b pb-4 sm:pb-5">
      <div className="min-w-0 flex-1 basis-56 space-y-1">
        {status && (
          <p className="text-sm font-medium text-muted-foreground">{status}</p>
        )}
        <h1
          id={id}
          className="break-words text-2xl font-semibold leading-tight sm:text-3xl"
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
