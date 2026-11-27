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
    <div className="min-w-0 border-b border-white/10 bg-black/20 px-3 py-2">
      <IdentityNameField
        field="heroName"
        label="Codinome"
        example="Ex.: Sentinela"
        action={
          <Button
            variant="ghost"
            size="toolbar-icon"
            className="hide-on-capture"
            onClick={onSave}
            type="button"
            aria-label="Baixar cartão em PNG"
            title="Baixar cartão em PNG"
          >
            <Download className="size-4" aria-hidden="true" />
          </Button>
        }
      />
    </div>
  );
});
