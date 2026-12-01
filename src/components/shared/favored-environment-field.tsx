"use client";

import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { useId, useState } from "react";
import { FAVORED_ENVIRONMENTS, parseFavoredEnvironmentFocus, type FavoredEnvironmentFocus } from "@/modules/advantages/domain/favored-environment";

export function FavoredEnvironmentField({ value, onChange, label, disabled }: {
  value?: FavoredEnvironmentFocus;
  onChange: (value: FavoredEnvironmentFocus | undefined) => void;
  label: string;
  disabled?: boolean;
}) {
  const id = useId();
  const [kind, setKind] = useState(value?.environment ?? "");
  const [draft, setDraft] = useState(value?.environment === "custom" ? value.label : "");
  const input = "border-input bg-background min-h-11 w-full min-w-0 rounded-md border px-2 text-sm";
  return (
    <div className="grid gap-1 text-xs">
      <label htmlFor={id}>{label}</label>
      <NativeSelect id={id} className={input} value={kind} disabled={disabled} onChange={(event) => {
        const environment = event.target.value as FavoredEnvironmentFocus["environment"] | "";
        setKind(environment); setDraft("");
        onChange(parseFavoredEnvironmentFocus({ environment }));
      }}>
        <option value="">Selecione</option>
        {Object.entries(FAVORED_ENVIRONMENTS).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
        <option value="custom">Outro ambiente específico</option>
      </NativeSelect>
      {kind === "custom" && (
        <label className="grid gap-1">Ambiente aprovado pelo mestre
          <Input className={input} maxLength={72} value={draft} disabled={disabled}
            aria-invalid={!!draft && !value} onChange={(event) => {
              setDraft(event.target.value);
              onChange(parseFavoredEnvironmentFocus({ environment: "custom", label: event.target.value }));
            }} />
        </label>
      )}
    </div>
  );
}
