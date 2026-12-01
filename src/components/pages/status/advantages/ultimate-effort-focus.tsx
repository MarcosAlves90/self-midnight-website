"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { Button } from "@/components/ui/button";
import type { Skill } from "@/lib/types/character";
import type { AdvantageInstance } from "@/modules/advantages";
import {
  getPurchasedUltimateEffortFocuses, ultimateEffortFocusKey, ULTIMATE_RESISTANCE_DEFENSES,
  type UltimateEffortFocus,
} from "@/modules/advantages/domain/fortune-advantage-profile";

const defenseNames = { esquiva: "Esquiva", aparar: "Aparar", fortitude: "Fortitude", resistencia: "Resistência", vontade: "Vontade" };

export function UltimateEffortFocusEditor({
  advantage, skills, editing, update,
}: {
  advantage: AdvantageInstance;
  skills: readonly Skill[];
  editing: boolean;
  update?: (focuses: UltimateEffortFocus[]) => void;
}) {
  const selected = getPurchasedUltimateEffortFocuses([advantage]);
  const items: { focus: UltimateEffortFocus; label: string }[] = [
    { focus: { kind: "aim" }, label: "Ataque após Mirar" },
    ...ULTIMATE_RESISTANCE_DEFENSES.map((defense) => ({ focus: { kind: "resistance" as const, defense }, label: `Resistir com ${defenseNames[defense]}` })),
    ...skills.filter((item) => !item.isTemplate).map((item) => ({
      focus: { kind: "skill" as const, skillId: item.id }, label: item.name,
    })),
  ];
  const labels = new Map(items.map((item) => [ultimateEffortFocusKey(item.focus), item.label]));
  const keys = new Set(selected.map(ultimateEffortFocusKey));
  return (
    <fieldset className="min-w-0 space-y-2 text-xs">
      <legend className="font-semibold">Testes de Esforço Supremo</legend>
      <p className="text-muted-foreground">{selected.length} de {advantage.ranks} selecionados. Escolha um teste distinto por grau e confirme com o mestre.</p>
      {selected.length > 0 && (
        <ul className="space-y-1">
          {selected.map((focus) => {
            const key = ultimateEffortFocusKey(focus);
            const label = labels.get(key) ?? "Teste não encontrado na ficha";
            return (
              <li className="flex min-w-0 items-center gap-2" key={key}>
                <span className="min-w-0 break-words">{label}</span>
                {editing && <Button type="button" variant="ghost" size="sm"
                  aria-label={`Remover ${label}`} onClick={() => update?.(selected.filter((item) => ultimateEffortFocusKey(item) !== key))}>
                  Remover
                </Button>}
              </li>
            );
          })}
        </ul>
      )}
      {editing && selected.length < advantage.ranks && (
        <label className="block min-w-0 space-y-1">
          Acrescentar teste
          <NativeSelect className="block w-full min-w-0 rounded-md border bg-background px-2 py-2" value=""
            onChange={(event) => {
              const option = items.find((item) => ultimateEffortFocusKey(item.focus) === event.target.value);
              if (option && !keys.has(event.target.value)) update?.([...selected, option.focus]);
            }}>
            <option value="">Escolha o teste</option>
            {items.filter((item) => !keys.has(ultimateEffortFocusKey(item.focus))).map((item) => (
              <option value={ultimateEffortFocusKey(item.focus)} key={ultimateEffortFocusKey(item.focus)}>{item.label}</option>
            ))}
          </NativeSelect>
        </label>
      )}
    </fieldset>
  );
}
