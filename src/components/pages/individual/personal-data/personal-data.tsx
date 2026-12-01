import React from "react";
import { FileText, MapPin, Briefcase } from "lucide-react";
import { useIdentityActions } from "@/contexts/IdentityContext";
import { useIdentityField } from "@/hooks/use-identity-field";
import { ColorPickerDropdown } from "./color-picker-dropdown";
import { IdentityField } from "../identity-field";

interface PersonalDataProps {
  nameFields: React.ReactNode;
  portraitControls: React.ReactNode;
}

function PersonalDataInner({ nameFields, portraitControls }: PersonalDataProps) {
  const titleId = React.useId();
  const { updateIdentity } = useIdentityActions();

  return (
    <section aria-labelledby={titleId} className="@container flex min-w-0 flex-col rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex items-center gap-2 mb-4 pb-3 border-b border-border/40">
        <FileText className="w-4 h-4 text-primary" aria-hidden="true" />
        <h2 id={titleId} className="text-base font-semibold">Dados pessoais</h2>
      </div>

      <div className="grid gap-4 @min-[23rem]:grid-cols-2 @min-[23rem]:gap-x-5">
        {nameFields}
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
        <div className="col-span-full">
          <ColorPickerDropdown
            favoriteColor={useIdentityField("favoriteColor") || "#1e3a8a"}
            onColorChange={(color) => updateIdentity("favoriteColor", color)}
          />
        </div>
      </div>
      <div className="mt-auto pt-5">
        <div className="border-t border-border/40 pt-4">{portraitControls}</div>
      </div>
    </section>
  );
}

export const PersonalData = React.memo(PersonalDataInner);
