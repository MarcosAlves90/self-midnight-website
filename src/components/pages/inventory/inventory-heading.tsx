import type { ReactNode } from "react";
import { PageHeading } from "@/components/ui/page-heading";

export function InventoryHeading({
  description,
  busy,
  action,
}: {
  description: ReactNode;
  busy?: boolean;
  action: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <PageHeading
        id="inventory-heading"
        title="Inventário"
        description={description}
        busy={busy}
      />
      {action}
    </div>
  );
}
