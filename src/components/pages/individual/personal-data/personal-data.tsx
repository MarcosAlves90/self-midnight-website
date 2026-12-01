import React from "react";
import { FileText, MapPin, Briefcase } from "lucide-react";
import { useIdentityActions } from "@/contexts/IdentityContext";
import { useIdentityField } from "@/hooks/use-identity-field";
import { ColorPickerDropdown } from "./color-picker-dropdown";
import { IdentityField } from "../identity-field";

function PersonalDataInner({ cardControls }: { cardControls?: React.ReactNode }) {
  const titleId = React.useId();
  const { updateIdentity } = useIdentityActions();

  return (
    <section aria-labelledby={titleId} className="min-w-0 rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex items-center gap-2 mb-4 pb-3 border-b border-border/40">
        <FileText className="w-4 h-4 text-primary" aria-hidden="true" />
        <h2 id={titleId} className="text-base font-semibold">Dados pessoais</h2>
      </div>

      {cardControls && <div className="mb-4 space-y-4">{cardControls}</div>}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <IdentityField
          field="placeOfBirth"
          label="Local de Nascimento"
          icon={<MapPin className="w-3 h-3" />}
          placeholder="Ex: São Paulo"
          description="O local onde o personagem nasceu (cidade, país, planeta, etc)."
        />
        <IdentityField
          field="occupation"
          label="Ocupação"
          icon={<Briefcase className="w-3 h-3" />}
          placeholder="Ex: Professor"
          description="A profissão ou ocupação principal do personagem quando não está atuando como herói."
        />
        <div className="md:col-span-2">
          <ColorPickerDropdown
            favoriteColor={useIdentityField("favoriteColor") || "#1e3a8a"}
            onColorChange={(color) => updateIdentity("favoriteColor", color)}
          />
        </div>
      </div>
    </section>
  );
}

export const PersonalData = React.memo(PersonalDataInner);
