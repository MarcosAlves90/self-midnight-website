import { ShieldCheck } from "lucide-react";

export function EncounterGmBadge({ role = "Mestre" }: { role?: "Mestre" | "Admin" }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs font-medium text-muted-foreground">
      <ShieldCheck aria-hidden="true" className="size-3" />
      {role}
    </span>
  );
}
