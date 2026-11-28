"use client";

import { useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  climbSurfaces,
  jumpKinds,
  type TraversalMode,
  type TraversalOptions,
} from "@/modules/skill-resolution/domain/athletics-context";

function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { id: T; label: string }[];
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <div className="grid min-w-0 gap-1">
      <Label htmlFor={id}>{label}</Label>
      <select
        id={id}
        className="border-input bg-transparent min-h-11 w-full min-w-0 rounded-md border px-2 text-sm"
        value={value}
        onChange={(event) => {
          const next = options.find(({ id }) => id === event.target.value);
          if (next) onChange(next.id);
        }}
      >
        {options.map(({ id, label }) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </select>
    </div>
  );
}

function Flag({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex items-start gap-2 text-xs">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      {label}
    </label>
  );
}

export function AthleticTraversalFields({
  mode,
  value,
  onChange,
}: {
  mode: TraversalMode;
  value: TraversalOptions;
  onChange: (value: TraversalOptions) => void;
}) {
  const jumpId = useId();
  const [jumpText, setJumpText] = useState(String(value.jumpFeet));
  if (mode === "jump")
    return (
      <div className="grid min-w-0 gap-2">
        <Choice
          label="Tipo de salto"
          value={value.jumpKind}
          options={jumpKinds}
          onChange={(jumpKind) => onChange({ ...value, jumpKind })}
        />
        <div className="grid min-w-0 gap-1">
          <Label htmlFor={jumpId}>Distância necessária (pés)</Label>
          <Input
            id={jumpId}
            type="number"
            min={0.01}
            step="any"
            value={jumpText}
            aria-invalid={
              !Number.isFinite(Number(jumpText)) || Number(jumpText) <= 0
            }
            onChange={(event) => {
              const text = event.target.value;
              const amount = Number(text);
              setJumpText(text);
              onChange({
                ...value,
                jumpFeet:
                  Number.isFinite(amount) &&
                  amount > 0 &&
                  amount <= Number.MAX_SAFE_INTEGER / 10
                    ? amount
                    : 10,
              });
            }}
          />
        </div>
      </div>
    );
  return (
    <div className="grid min-w-0 gap-2">
      {mode === "climb" ? (
        <>
          <Choice
            label="Superfície"
            value={value.surface}
            options={climbSurfaces.map(({ id, label, dc }) => ({
              id,
              label: `${label} · CD ${dc}`,
            }))}
            onChange={(surface) => onChange({ ...value, surface })}
          />
          <div className="grid min-w-0 gap-2 sm:grid-cols-2">
            <Choice
              label="Apoio"
              value={value.bracing}
              options={[
                { id: "none", label: "Sem apoio extra" },
                { id: "corner", label: "Em um canto (−5 CD)" },
                { id: "opposite", label: "Entre paredes opostas (−10 CD)" },
              ]}
              onChange={(bracing) => onChange({ ...value, bracing })}
            />
            <Choice
              label="Superfície escorregadia"
              value={value.slippery}
              options={[
                { id: "none", label: "Não" },
                { id: "slight", label: "Leve (+2 CD)" },
                { id: "severe", label: "Forte (+5 CD)" },
              ]}
              onChange={(slippery) => onChange({ ...value, slippery })}
            />
          </div>
          <Flag
            label="Menos de 10 pés no total (−5 CD)"
            checked={value.shortClimb}
            onChange={(shortClimb) => onChange({ ...value, shortClimb })}
          />
          <Flag
            label="Evitar ficar Vulnerável (+5 CD)"
            checked={value.avoidVulnerability}
            onChange={(avoidVulnerability) =>
              onChange({ ...value, avoidVulnerability })
            }
          />
          <Flag
            label="Sem as ferramentas exigidas pelo mestre (−5 no teste)"
            checked={value.withoutTools}
            onChange={(withoutTools) => onChange({ ...value, withoutTools })}
          />
        </>
      ) : (
        <>
          <Choice
            label="Condição da água"
            value={value.water}
            options={[
              { id: "calm", label: "Calma" },
              { id: "rough", label: "Agitada (+5 CD)" },
              { id: "storm", label: "Turbulenta (+10 CD)" },
            ]}
            onChange={(water) => onChange({ ...value, water })}
          />
          <Flag
            label="Socorrer alguém que não sabe nadar (+5 CD)"
            checked={value.rescue}
            onChange={(rescue) => onChange({ ...value, rescue })}
          />
        </>
      )}
      <Choice
        label="Velocidade relativa à terrestre"
        value={String(value.extraSpeed)}
        options={[
          { id: "0", label: "Duas graduações a menos" },
          { id: "1", label: "Uma graduação a menos (+5 CD)" },
          { id: "2", label: "Mesma velocidade (+10 CD)" },
        ]}
        onChange={(speed) =>
          onChange({
            ...value,
            extraSpeed: speed === "2" ? 2 : speed === "1" ? 1 : 0,
          })
        }
      />
    </div>
  );
}
