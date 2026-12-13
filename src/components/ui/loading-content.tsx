import type { ReactNode } from "react";

/** Announce loading once, outside the busy subregion. Static headings stay readable. */
export function LoadingContent({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <span role="status" aria-label={label} className="sr-only">
        {label}
      </span>
      <div aria-busy="true">{children}</div>
    </div>
  );
}
