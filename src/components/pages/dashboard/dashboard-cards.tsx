"use client";

import React from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";

interface QuickActionLinkProps {
  href: string;
  icon: React.ReactNode;
  title: string;
  description: string;
}

export const QuickActionLink = React.memo(function QuickActionLink({
  href,
  icon,
  title,
  description,
}: QuickActionLinkProps) {
  return (
    <Link
      href={href}
      className="group flex min-h-16 min-w-0 items-center gap-3 rounded-lg border bg-card px-3 py-3 transition-colors hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-ring"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-md bg-muted text-foreground [&>svg]:size-4">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block break-words text-sm font-medium text-foreground">
          {title}
        </span>
        <span className="block break-words text-xs leading-relaxed text-muted-foreground">
          {description}
        </span>
      </span>
      <ChevronRight
        className="size-4 shrink-0 text-muted-foreground"
        aria-hidden="true"
      />
    </Link>
  );
});
