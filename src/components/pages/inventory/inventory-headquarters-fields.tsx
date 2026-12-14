"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import type {
  EquipmentHeadquartersSize, HeadquartersFacility, HeadquartersStandardFacility,
} from "@/modules/character-assets";
import { getHeadquartersSizeEquipmentCost } from "@/modules/character-assets/domain/headquarters-size";
import {
  HQ_CONSTRUCTION_ISSUES, HQ_STANDARD_FACILITIES,
  previewLegacyHeadquarters, quoteHeadquartersConstruction,
} from "@/modules/character-assets/domain/headquarters-construction";
import {
  buildHeadquartersProfile, createStructuredHeadquartersDraft,
  headquartersProfileToDraft, type HeadquartersProfileDraft,
} from "./inventory-form";

const HEADQUARTERS_SIZE_OPTIONS: readonly {
  value: EquipmentHeadquartersSize;
  label: string;
}[] = [
  { value: "miniscule", label: "Miniscule" },
  { value: "fine", label: "Fine" },
  { value: "diminutive", label: "Diminutive" },
  { value: "tiny", label: "Tiny" },
  { value: "small", label: "Small" },
  { value: "medium", label: "Medium" },
  { value: "large", label: "Large" },
  { value: "huge", label: "Huge" },
  { value: "gargantuan", label: "Gargantuan" },
  { value: "colossal", label: "Colossal" },
  { value: "awesome", label: "Awesome" },
];

export function HeadquartersProfileFields({
  profile,
  onChange,
  onSizeChange,
  canStartSample,
  previousCost,
  onAdopt,
}: {
  profile: HeadquartersProfileDraft;
  onChange: (
    updater: (profile: HeadquartersProfileDraft) => HeadquartersProfileDraft,
  ) => void;
  onSizeChange: (size: EquipmentHeadquartersSize) => void;
  canStartSample: boolean;
  previousCost: number;
  onAdopt: (draft: HeadquartersProfileDraft) => void;
}) {
  const current = buildHeadquartersProfile(profile);
  const structured = profile.construction;
  const price = quoteHeadquartersConstruction(current);
  const preview = !structured ? previewLegacyHeadquarters(current) : undefined;
  const updateFacility = (id: HeadquartersFacility["id"], item?: HeadquartersFacility) =>
    onChange((previous) => previous.construction ? {
      ...previous, construction: { version: 1, facilities: [
        ...previous.construction.facilities.filter((facility) => facility.id !== id),
        ...(item ? [item] : []),
      ] },
    } : previous);
  const security = structured?.facilities.find((row) => row.id === "security-system");
  const dual = structured?.facilities.find((row) => row.id === "dual-size");
  const workshop = structured?.facilities.find((row) => row.id === "workshop");
  const exteriors = HEADQUARTERS_SIZE_OPTIONS.slice(0,
    HEADQUARTERS_SIZE_OPTIONS.findIndex(({ value }) => value === profile.size));
  const sizeCost = getHeadquartersSizeEquipmentCost(profile.size);

  return (
    <div className="space-y-3">
      {structured && canStartSample && <label className="grid gap-1 text-sm">
        Modelo de sede
        <NativeSelect value="" onChange={(event) => {
          if (event.target.value === "compact" || event.target.value === "team")
            onAdopt(createStructuredHeadquartersDraft(event.target.value));
        }}>
          <option value="">Escolher modelo</option>
          <option value="compact">Sede compacta</option>
          <option value="team">Base de equipe</option>
        </NativeSelect>
      </label>}
      {preview && <details className="space-y-2 rounded-md border p-3 text-sm">
        <summary>Simular migração da sede sem salvar</summary>
        {preview.quote.status === "priced" && preview.profile ? <>
          <p>PE atual: {previousCost}. Prévia: {preview.quote.points} PE. O rascunho não altera vínculos, imagem ou campanha.</p>
          <Button type="button" variant="outline" onClick={() => {
            if (preview.profile) onAdopt(headquartersProfileToDraft(preview.profile));
          }}>Usar no rascunho</Button>
        </> : preview.quote.status === "unsupported"
          ? <p>{HQ_CONSTRUCTION_ISSUES[preview.quote.reason]}</p> : null}
      </details>}
      <div className="space-y-2">
        <Label htmlFor="headquarters-size">Size da estrutura</Label>
        <NativeSelect
          id="headquarters-size"
          value={profile.size}
          onChange={(event) =>
            onSizeChange(event.target.value as EquipmentHeadquartersSize)
          }
          className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm"
        >
          {HEADQUARTERS_SIZE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </NativeSelect>
        <p className="text-xs text-muted-foreground">
          Referência canônica: {sizeCost > 0 ? "+" + sizeCost : sizeCost} ponto
          {Math.abs(sizeCost) === 1 ? "" : "s"} relativo a Small. O custo do
          ativo continua explícito.
        </p>
      </div>

      <HeadquartersNumberField
        id="headquarters-toughness"
        label="Toughness"
        value={profile.toughness}
        onChange={(value) =>
          onChange((previous) => ({ ...previous, toughness: value }))
        }
      />

      {structured && <fieldset className="space-y-2 rounded-md border p-3 text-sm">
        <legend className="px-1 font-medium">Instalações (Handbook pp. 226–230)</legend>
        <p className="text-muted-foreground">Só Comunicações usa um serviço da campanha. As demais instalações são resolvidas pelo GM.</p>
        <div className="grid gap-1 sm:grid-cols-2">
          {Object.entries(HQ_STANDARD_FACILITIES).map(([value, info]) => {
            const id = value as HeadquartersStandardFacility;
            return <label className="flex min-h-11 items-center gap-2" key={id}>
              <Checkbox checked={structured.facilities.some((item) => item.id === id)}
                onCheckedChange={(enabled) => updateFacility(id, enabled ? { id } : undefined)} />
              {info.label}
            </label>;
          })}
        </div>
        <label className="flex min-h-11 items-center gap-2">
          <Checkbox checked={!!workshop} onCheckedChange={(checked) =>
            updateFacility("workshop", checked ? { id: "workshop", discipline: "general" } : undefined)} />
          Oficina
        </label>
        {workshop && <label className="grid gap-1">Especialidade da oficina
          <NativeSelect value={workshop.discipline} onChange={(event) => {
            const value = event.target.value;
            if (value === "general" || value === "technology" || value === "artifice")
              updateFacility("workshop", { id: "workshop", discipline: value });
          }}><option value="general">Geral</option><option value="technology">Tecnologia</option>
            <option value="artifice">Artífice</option></NativeSelect>
        </label>}
        <label className="flex min-h-11 items-center gap-2">
          <Checkbox checked={!!security} onCheckedChange={(checked) =>
            updateFacility("security-system", checked ? { id: "security-system", ranks: 1 } : undefined)} />
          Sistema de segurança
        </label>
        {security && <HeadquartersNumberField id="headquarters-security-ranks" label="Graduações de segurança (1–5)"
          value={String(security.ranks)} onChange={(value) => updateFacility("security-system", {
            id: "security-system", ranks: value === "" ? 0 : Number(value),
          })} />}
        <label className="flex min-h-11 items-center gap-2">
          <Checkbox checked={!!dual} disabled={!dual && !exteriors.length} onCheckedChange={(checked) =>
            updateFacility("dual-size", checked && exteriors.length
              ? { id: "dual-size", exterior: exteriors[exteriors.length - 1].value } : undefined)} />
          Tamanho duplo
        </label>
        {dual && <label className="grid gap-1">Tamanho do exterior
          <NativeSelect value={dual.exterior} onChange={(event) =>
            updateFacility("dual-size", { id: "dual-size", exterior: event.target.value as EquipmentHeadquartersSize })}>
            {!exteriors.some(({ value }) => value === dual.exterior) && <option value={dual.exterior}>Escolher tamanho menor</option>}
            {exteriors.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
          </NativeSelect>
        </label>}
        {price.status === "priced" ? <div role="status">
          <p className="font-medium">Total: {price.points} PE</p>
          <p>Tamanho {price.sizePoints} + Resistência {price.toughnessPoints} + instalações {price.facilities.reduce((sum, item) => sum + item.points, 0)} PE</p>
          {price.facilities.map((item) => <p key={item.id}>{item.label}: {item.points} PE{item.reference ? `, ${item.reference}` : ""}</p>)}
        </div> : price.status === "unsupported" ? <p role="status">{HQ_CONSTRUCTION_ISSUES[price.reason]}</p> : null}
      </fieldset>}
      <div className="space-y-2">
        <Label htmlFor="headquarters-features">{structured ? "Instalações descritivas sem automação" : "Features"}</Label>
        <Input
          id="headquarters-features"
          value={profile.features}
          onChange={(event) =>
            onChange((previous) => ({
              ...previous,
              features: event.target.value,
            }))
          }
          placeholder="Separe por vírgulas"
        />
      </div>
    </div>
  );
}

function HeadquartersNumberField({ id, label, value, onChange }: {
  id: string; label: string; value: string; onChange: (value: string) => void;
}) {
  return <div className="space-y-2">
    <Label htmlFor={id}>{label}</Label>
    <Input id={id} type="number" inputMode="numeric" value={value}
      onChange={(event) => onChange(event.target.value)} />
  </div>;
}
