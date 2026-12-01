"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { useId } from "react";
import type {
  AttackTradeoffCaps,
  AttackTradeoffChoice,
  AttackTradeoffManeuver,
} from "@/modules/advantages/domain/attack-tradeoff";

const labels: Record<AttackTradeoffManeuver, string> = {
  accurate: "Ataque Acurado",
  "all-out": "Ataque Tudo ou Nada",
  defensive: "Ataque Defensivo",
};
const descriptions: Record<AttackTradeoffManeuver, string> = {
  accurate: "Aumenta o ataque e reduz a graduação do efeito.",
  "all-out": "Aumenta o ataque e reduz Esquiva e Aparar.",
  defensive: "Reduz o ataque e aumenta Esquiva e Aparar.",
};
const selectClass =
  "min-h-10 min-w-0 w-full rounded-md border border-input bg-background px-2 text-sm";

export function AttackTradeoffStatus({
  stance,
}: {
  stance: AttackTradeoffChoice;
}) {
  const { maneuver, amount } = stance;
  const summary =
    maneuver === "accurate"
      ? `+${amount} ataque, −${amount} efeito`
      : maneuver === "all-out"
        ? `+${amount} ataque, −${amount} Esquiva e Aparar`
        : `−${amount} ataque, +${amount} Esquiva e Aparar`;
  return (
    <p className="text-sm text-muted-foreground">
      <strong className="font-medium text-foreground">
        {labels[maneuver]}
      </strong>{" "}
      · {summary}. Expira no início do próximo turno do combatente.
    </p>
  );
}

export function EncounterAttackTradeoffControls({
  value,
  onChange,
  active,
  disabled,
  caps,
}: {
  value?: AttackTradeoffChoice;
  onChange: (value?: AttackTradeoffChoice) => void;
  active?: AttackTradeoffChoice;
  disabled?: boolean;
  caps?: AttackTradeoffCaps;
}) {
  const id = useId();
  if (active) return <AttackTradeoffStatus stance={active} />;
  return (
    <fieldset disabled={disabled} className="space-y-2">
      <legend className="text-sm font-medium">Outra manobra de ataque</legend>
      <label htmlFor={id} className="sr-only">
        Manobra
      </label>
      <NativeSelect
        id={id}
        className={selectClass}
        value={value?.maneuver ?? ""}
        onChange={(event) => {
          const maneuver = event.target.value as AttackTradeoffManeuver;
          onChange(maneuver ? { maneuver, amount: 1 } : undefined);
        }}
      >
        <option value="">Sem outra manobra</option>
        {Object.entries(labels).map(([mode, label]) => (
          <option key={mode} value={mode}>
            {label}
          </option>
        ))}
      </NativeSelect>
      {value && (
        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_8rem] sm:items-end">
          <p className="text-xs text-muted-foreground">
            {descriptions[value.maneuver]} O ajuste básico é até 2; valores
            maiores exigem a vantagem e bônus suficientes.
          </p>
          <label className="space-y-1 text-xs text-muted-foreground">
            <span>Ajuste</span>
            <NativeSelect
              className={selectClass}
              value={value.amount}
              onChange={(event) =>
                onChange({ ...value, amount: Number(event.target.value) })
              }
            >
              {Array.from(
                { length: caps?.[value.maneuver] ?? 2 },
                (_, i) => i + 1,
              ).map((amount) => (
                <option key={amount}>{amount}</option>
              ))}
            </NativeSelect>
          </label>
        </div>
      )}
    </fieldset>
  );
}
