import React from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { IdentityNameField } from "./identity-card-content";

export const IdentityCardHeader = React.memo(function IdentityCardHeader({
  onSave,
}: {
  onSave: () => void;
}) {
  return (
    <div className="flex min-w-0 items-center justify-between gap-2 border-b border-white/10 bg-black/20 px-3 py-2">
      <div className="min-w-0 flex-1">
        <IdentityNameField
          field="heroName"
          label="Codinome"
          example="Ex.: Sentinela"
        />
      </div>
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
