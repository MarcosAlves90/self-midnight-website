"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { Button } from "@/components/ui/button";
import {
  type ImprovedCriticalAttack,
  type PreciseAttackFocus,
} from "@/modules/advantages/domain/combat-advantage-profile";
import type { AdvantageInstance } from "@/modules/advantages";
import { getPowerEffectProfile, type Power } from "@/modules/powers";

const focuses: readonly { id: PreciseAttackFocus; label: string }[] = [
  { id: "close-cover", label: "Corpo a corpo · cobertura" },
  { id: "close-concealment", label: "Corpo a corpo · ocultação" },
  { id: "ranged-cover", label: "À distância · cobertura" },
  { id: "ranged-concealment", label: "À distância · ocultação" },
];

function key(attack: ImprovedCriticalAttack): string {
  return JSON.stringify([attack.powerId, attack.effectId]);
}

export function CombatAdvantageFocus({
  advantage,
  powers,
  isEditMode,
  onCriticalAttack,
  onPreciseFocuses,
}: {
  advantage: AdvantageInstance;
  powers: readonly Power[];
  isEditMode: boolean;
  onCriticalAttack?: (attack: ImprovedCriticalAttack | undefined) => void;
  onPreciseFocuses?: (focuses: PreciseAttackFocus[]) => void;
}) {
  if (advantage.advantageId === "critico_aprimorado") {
    const choices = powers.flatMap((power) =>
      power.effects.flatMap((effect) => {
        if (effect.category !== "ataque") return [];
        try {
          const profile = getPowerEffectProfile(power, effect.id);
          if (profile.range !== "perto" && profile.range !== "distancia")
            return [];
          return [{
            powerId: power.id, effectId: effect.id,
            label: `${power.name} · ${effect.name}`,
          }];
        } catch { return []; }
      }),
    );
    const selection = advantage.improvedCriticalAttack;
    const selected = selection && choices.find((choice) => key(choice) === key(selection));
    return (
      <div className="min-w-0 space-y-2 text-xs text-muted-foreground">
        <label htmlFor={`${advantage.id}-critical-attack`} className="block font-semibold text-foreground">
          Ataque com crítico ampliado
        </label>
        {isEditMode ? (
          <NativeSelect
            id={`${advantage.id}-critical-attack`}
            className="min-h-9 w-full rounded border border-input bg-background px-2 text-foreground"
            value={selected ? key(selected) : ""}
            onChange={(event) => {
              const next = choices.find((choice) => key(choice) === event.target.value);
              onCriticalAttack?.(next ? { powerId: next.powerId, effectId: next.effectId } : undefined);
            }}
          >
            <option value="">Selecione um ataque</option>
            {choices.map((choice) => <option key={key(choice)} value={key(choice)}>{choice.label}</option>)}
          </NativeSelect>
        ) : <p className="break-words">{selected?.label ?? "Ataque não configurado ou indisponível."}</p>}
        <p>Um resultado que errou não vira crítico. Somente 20 natural é acerto automático.</p>
      </div>
    );
  }
  if (advantage.advantageId !== "ataque_preciso") return null;
  const selected = new Set(Array.isArray(advantage.preciseAttackFocuses) ? advantage.preciseAttackFocuses : []);
  return (
    <fieldset className="min-w-0 space-y-2 text-xs text-muted-foreground">
      <legend className="font-semibold text-foreground">Onde o ataque ignora a penalidade?</legend>
      <p>Uma combinação por grau. Cobertura total continua bloqueando ataques.</p>
      <div className="flex min-w-0 flex-wrap gap-2">
        {focuses.map(({ id, label }) => {
          const active = selected.has(id);
          if (!isEditMode) return active ? <span key={id} className="rounded border px-2 py-1">{label}</span> : null;
          return (
            <Button
              key={id}
              type="button"
              variant={active ? "secondary" : "outline"}
              size="sm"
              className="h-auto min-h-8 whitespace-normal text-left"
              aria-pressed={active}
              disabled={!active && selected.size >= advantage.ranks}
              onClick={() => {
                const next = new Set(selected);
                if (active) next.delete(id);
                else next.add(id);
                onPreciseFocuses?.([...next]);
              }}
            >{label}</Button>
          );
        })}
        {!isEditMode && selected.size === 0 && <p>Nenhuma combinação configurada.</p>}
      </div>
    </fieldset>
  );
}
