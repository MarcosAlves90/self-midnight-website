"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { NativeSelect } from "@/components/ui/native-select";
import { useId } from "react";
import { Label } from "@/components/ui/label";
import {
  balanceSurfaces,
  buildBalanceDifficulty,
  type BalanceDifficultyModifier,
  type BalanceOptions,
  type BalanceSurface,
} from "@/modules/skill-resolution/domain/balance-context";

export function BalanceFields({
  value,
  onChange,
}: {
  value: BalanceOptions;
  onChange: (value: BalanceOptions) => void;
}) {
  const surfaceId = useId();
  const slipperyId = useId();
  const unevenId = useId();
  const classes =
    "border-input bg-transparent min-h-11 w-full min-w-0 rounded-md border px-2 text-sm";
  const result = buildBalanceDifficulty(value);
  const simpleOptions = (
    <>
      <option value="none">Não</option>
      <option value="slight">Leve (+2)</option>
      <option value="severe">Forte (+5)</option>
    </>
  );
  return (
    <div className="grid min-w-0 gap-2">
      <div className="grid min-w-0 gap-1">
        <Label htmlFor={surfaceId}>Superfície</Label>
        <NativeSelect
          id={surfaceId}
          value={value.surface}
          className={classes}
          onChange={(event) =>
            onChange({
              ...value,
              surface: event.target.value as BalanceSurface,
            })
          }
        >
          {balanceSurfaces.map(({ id, label, dc }) => (
            <option key={id} value={id}>
              {label} · CD {dc}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="grid min-w-0 gap-2 sm:grid-cols-2">
        <div className="grid min-w-0 gap-1">
          <Label htmlFor={slipperyId}>Escorregadia</Label>
          <NativeSelect
            id={slipperyId}
            value={value.slippery}
            className={classes}
            onChange={(event) =>
              onChange({
                ...value,
                slippery: event.target.value as BalanceDifficultyModifier,
              })
            }
          >
            {simpleOptions}
          </NativeSelect>
        </div>
        <div className="grid min-w-0 gap-1">
          <Label htmlFor={unevenId}>Irregular</Label>
          <NativeSelect
            id={unevenId}
            value={value.uneven}
            className={classes}
            onChange={(event) =>
              onChange({
                ...value,
                uneven: event.target.value as BalanceDifficultyModifier,
              })
            }
          >
            {simpleOptions}
          </NativeSelect>
        </div>
      </div>
      <label className="flex items-center gap-2 text-xs">
        <Checkbox
          checked={value.avoidVulnerability}
          onCheckedChange={(state) => onChange({ ...value, avoidVulnerability: (state === true) })
          }
        />
        Evitar ficar Vulnerável (+5 na CD)
      </label>
      <p className="text-xs text-muted-foreground">
        CD {result.originalDc} se precisar testar de novo após falhar em uma
        resistência enquanto se equilibra.
      </p>
    </div>
  );
}
