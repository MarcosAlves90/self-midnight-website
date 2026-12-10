import { ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";

export function EncounterGmBadge({ role = "Mestre", className }: { role?: "Mestre" | "Admin"; className?: string }) {
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs font-medium text-muted-foreground", className)}>
      <ShieldCheck aria-hidden="true" className="size-3" />
      {role}
    </span>
  );
}
