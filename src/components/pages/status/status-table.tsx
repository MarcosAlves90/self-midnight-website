import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ATTRIBUTE_TINT, attributeAccentStyle } from "./attribute-presentation";

export const STATUS_TABLE_MUTED_SURFACE = "bg-muted/50";
export const STATUS_TABLE_IDENTITY = "px-1 py-0.5 align-middle text-left sm:px-2";
export const STATUS_ROLL_BUTTON = "grid size-11 shrink-0 cursor-pointer place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring";
export const STATUS_TABLE_NUMBER_FIELD = "h-10 min-w-0 w-full max-w-20 px-1 text-center tabular-nums";
export const STATUS_TABLE_VALUE = "whitespace-normal wrap-anywhere px-1 py-0 align-middle text-center text-sm tabular-nums";

export function StatusTable({ className, ...props }: ComponentProps<typeof Table>) {
  return <Table className={cn("w-full table-fixed", className)} {...props} />;
}

export function StatusTableHeader({ sticky, children }: {
  sticky?: boolean;
  children: React.ReactNode;
}) {
  return (
    <TableHeader className={sticky ? "sticky top-0 z-10 bg-background" : undefined}>
      <TableRow className={cn(
        "border-b border-muted/20 text-xs text-muted-foreground hover:bg-transparent",
        "[&>th:first-child]:rounded-tl-md [&>th:last-child]:rounded-tr-md",
      )}>
        {children}
      </TableRow>
    </TableHeader>
  );
}

export function StatusTableHeading({ numeric, className, ...props }: ComponentProps<typeof TableHead> & {
  numeric?: boolean;
}) {
  return <TableHead scope="col" className={cn(STATUS_TABLE_MUTED_SURFACE,
    "whitespace-normal py-1 font-medium text-muted-foreground",
    numeric ? "px-1 text-center" : "px-2 text-left", className)} {...props} />;
}

export function StatusTableBody({ className, ...props }: ComponentProps<typeof TableBody>) {
  return <TableBody className={cn("divide-y divide-muted/10", className)} {...props} />;
}

export function StatusTableRow({ accent, className, style, ...props }: ComponentProps<typeof TableRow> & {
  accent?: { color?: string; line?: boolean; tint?: boolean };
}) {
  return <TableRow
    data-status-accent={accent ? accent.color ?? "neutral" : undefined}
    style={accent ? { ...style, ...attributeAccentStyle(accent.color) } : style}
    className={cn("border-b border-muted/20 transition-colors last:border-0",
      accent?.line && "[&>:first-child]:border-l-2 [&>:first-child]:border-l-(--attribute-accent)",
      accent?.tint && cn(ATTRIBUTE_TINT, "hover:bg-(--attribute-tint)"),
      className)}
    {...props}
  />;
}

export function StatusTableNumber({ className, ...props }: ComponentProps<typeof TableCell>) {
  return <TableCell className={cn(STATUS_TABLE_VALUE, className)} {...props} />;
}

export function StatusTableFooter({ sticky, className, ...props }: ComponentProps<typeof TableFooter> & {
  sticky?: boolean;
}) {
  return <TableFooter className={cn(sticky ? "sticky bottom-0 z-10 bg-background" : "bg-transparent", className)} {...props} />;
}
