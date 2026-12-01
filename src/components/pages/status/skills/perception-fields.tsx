"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { NativeSelect } from "@/components/ui/native-select";
import { useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type {
  PerceptionContext,
  PerceptionOptions,
  SoundBarrier,
} from "@/modules/skill-resolution/domain/perception-context";

export function PerceptionFields({
  context,
  value,
  onChange,
}: {
  context: PerceptionContext;
  value: PerceptionOptions;
  onChange: (value: PerceptionOptions) => void;
}) {
  const [distanceText, setDistanceText] = useState(String(value.distanceFeet));
  const [dcText, setDcText] = useState(String(value.visualDifficulty ?? 5));
  const stimulusId = useId(),
    distanceId = useId(),
    barrierId = useId(),
    dcId = useId();
  const distance = Number(distanceText);
  const customDc = Number(dcText);
  const invalidDistance =
    !Number.isFinite(distance) ||
    distance < 0 ||
    distance > Number.MAX_SAFE_INTEGER;
  const invalidDc = !Number.isSafeInteger(customDc) || customDc < 5;
  const select =
    "border-input bg-transparent min-h-11 w-full min-w-0 rounded-md border px-2 text-sm";
  return (
    <div className="grid min-w-0 gap-2">
      <div className="grid min-w-0 gap-1">
        <Label htmlFor={stimulusId}>Estímulo</Label>
        <NativeSelect
          id={stimulusId}
          value={value.subtle ? "subtle" : "obvious"}
          className={select}
          onChange={(event) =>
            onChange({
              ...value,
              subtle: event.target.value === "subtle",
              visualDifficulty: undefined,
            })
          }
        >
          <option value="obvious">
            {context === "hearing" ? "Conversa normal" : "Em plena vista"} · CD
            0
          </option>
          <option value="subtle">
            {context === "hearing"
              ? "Ruído baixo · CD 10"
              : "Detalhe sutil · CD 5 ou mais"}
          </option>
        </NativeSelect>
      </div>
      {context === "sight" && value.subtle && (
        <div className="grid min-w-0 gap-1">
          <Label htmlFor={dcId}>CD visual definida pelo mestre</Label>
          <Input
            id={dcId}
            type="number"
            min={5}
            step={1}
            className="min-h-11"
            value={dcText}
            aria-invalid={invalidDc}
            onChange={(event) => {
              const text = event.target.value;
              const n = Number(text);
              setDcText(text);
              onChange({
                ...value,
                visualDifficulty:
                  Number.isSafeInteger(n) && n >= 5 ? n : undefined,
              });
            }}
          />
          {invalidDc && (
            <small role="status">
              Informe uma CD inteira a partir de 5. Até corrigir, vale CD 5.
            </small>
          )}
        </div>
      )}
      <div className="grid min-w-0 gap-1">
        <Label htmlFor={distanceId}>Distância (pés)</Label>
        <Input
          id={distanceId}
          type="number"
          min={0}
          step="any"
          className="min-h-11"
          value={distanceText}
          aria-invalid={invalidDistance}
          onChange={(event) => {
            const text = event.target.value;
            const n = Number(text);
            setDistanceText(text);
            onChange({
              ...value,
              distanceFeet:
                Number.isFinite(n) && n >= 0 && n <= Number.MAX_SAFE_INTEGER
                  ? n
                  : 0,
            });
          }}
        />
        {invalidDistance ? (
          <small role="status">Informe uma distância não negativa.</small>
        ) : (
          <p className="text-xs text-muted-foreground">
            Penalidade por distância:{" "}
            {Math.floor(value.distanceFeet / 10)
              ? `−${Math.floor(value.distanceFeet / 10)}`
              : "0"}
            .
          </p>
        )}
      </div>
      {context === "hearing" && (
        <>
          <div className="grid min-w-0 gap-1">
            <Label htmlFor={barrierId}>Entre você e o som</Label>
            <NativeSelect
              id={barrierId}
              value={value.barrier}
              className={select}
              onChange={(event) =>
                onChange({
                  ...value,
                  barrier: event.target.value as SoundBarrier,
                })
              }
            >
              <option value="none">Nada</option>
              <option value="door">Porta (+5 CD)</option>
              <option value="wall">Parede sólida (+15 CD)</option>
            </NativeSelect>
          </div>
          <label className="flex items-center gap-2 text-xs">
            <Checkbox
              checked={value.awakening}
              onCheckedChange={(state) => onChange({ ...value, awakening: (state === true) })
              }
            />
            Ouvir enquanto dorme, para acordar (+10 CD)
          </label>
        </>
      )}
    </div>
  );
}
