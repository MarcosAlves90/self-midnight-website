import React from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";

export const IdentityCardHeader = React.memo(function IdentityCardHeader({
  onSave,
}: {
  onSave: () => void;
}) {
  return (
    <div className="flex min-w-0 items-center justify-between gap-2 px-4 py-2">
      <h2 className="text-base font-semibold">Cartão do personagem</h2>
      <Button
        variant="ghost"
        size="icon"
        className="hide-on-capture size-11 shrink-0"
        onClick={onSave}
        type="button"
        aria-label="Baixar cartão em PNG"
        title="Baixar cartão em PNG"
      >
        <Download aria-hidden="true" />
      </Button>
    </div>
  );
});
