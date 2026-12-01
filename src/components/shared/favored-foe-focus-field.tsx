"use client";

import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { useId, useState } from "react";
import { FAVORED_FOE_CATEGORIES, parseFavoredFoeFocus, type FavoredFoeFocus } from "@/modules/advantages/domain/favored-foe";

export function FavoredFoeFocusField({ value, onChange, disabled, legend }: {
  value?: FavoredFoeFocus;
  onChange: (next: FavoredFoeFocus | undefined) => void;
  disabled?: boolean;
  legend: string;
}) {
  const id = useId();
  const [category, setCategory] = useState(value?.category ?? "");
  const [draft, setDraft] = useState(value?.category === "custom" ? value.label : "");
  const input = "border-input bg-background min-h-11 w-full min-w-0 rounded-md border px-2 text-sm";
  return (
    <fieldset className="grid gap-1 text-xs" disabled={disabled}>
      <legend className="font-medium">{legend}</legend>
      <NativeSelect aria-label={legend} className={input} value={category} onChange={(event) => {
        const next = event.target.value as FavoredFoeFocus["category"] | "";
        setCategory(next); setDraft("");
        onChange(parseFavoredFoeFocus({ category: next }));
      }}>
        <option value="">Nenhuma</option>
        {Object.entries(FAVORED_FOE_CATEGORIES).map(([key, value]) => <option key={key} value={key}>{value}</option>)}
        <option value="custom">Outra categoria específica</option>
      </NativeSelect>
      {category === "custom" && <label htmlFor={id} className="grid gap-1">Categoria aprovada pelo mestre
        <Input id={id} maxLength={72} className={input} value={draft} placeholder="Ex.: cultistas do Eclipse"
          aria-invalid={draft !== "" && value === undefined} onChange={(event) => {
            const label = event.target.value;
            setDraft(label);
            onChange(parseFavoredFoeFocus({ category: "custom", label }));
          }} />
        {draft !== "" && value === undefined && <span className="text-muted-foreground">
          Escolha um grupo específico, não categorias amplas como “humanos” ou “vilões”.
        </span>}
      </label>}
    </fieldset>
  );
}
