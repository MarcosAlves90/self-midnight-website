"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import type { Skill } from "@/lib/types/character";
import type { AdvantageInstance } from "@/modules/advantages";
import {
  getSecondChanceFocuses, secondChanceFocusKey, SECOND_CHANCE_HAZARDS,
  type SecondChanceFocus, type SecondChanceHazard,
} from "@/modules/advantages/domain/second-chance";

export function SecondChanceFocusEditor({
  advantage, skills, editing, update,
}: {
  advantage: AdvantageInstance;
  skills: readonly Skill[];
  editing: boolean;
  update?: (value: SecondChanceFocus[]) => void;
}) {
  const id = useId();
  const values = getSecondChanceFocuses(advantage);
  const names = (focus: SecondChanceFocus) => focus.kind === "hazard" ? SECOND_CHANCE_HAZARDS[focus.hazard]
    : skills.find((skill) => skill.id === focus.skillId)?.name ?? "Perícia indisponível";
  const options: SecondChanceFocus[] = [
    ...((Object.keys(SECOND_CHANCE_HAZARDS) as SecondChanceHazard[]).map((hazard) => ({ kind: "hazard" as const, hazard }))),
    ...skills.filter((skill) => !skill.isTemplate).map((skill) => ({ kind: "skill" as const, skillId: skill.id })),
  ].filter((candidate) => !values.some((value) => secondChanceFocusKey(value) === secondChanceFocusKey(candidate)));
  const canAdd = editing && values.length < advantage.ranks && options.length > 0;

  return (
    <fieldset className="min-w-0 space-y-2 text-xs">
      <legend className="font-semibold">Focos de Segunda Chance</legend>
      {editing && <p className="text-muted-foreground">Defina com o mestre um perigo ou uma perícia diferente por grau.</p>}
      {values.length > 0 ? (
        <ul className="space-y-1">
          {values.map((focus, index) => (
            <li key={secondChanceFocusKey(focus)} className="flex min-w-0 items-center justify-between gap-2">
              <span className="break-words">{names(focus)}</span>
              {editing && <Button type="button" size="sm" variant="ghost" aria-label={`Remover ${names(focus)}`}
                onClick={() => update?.(values.filter((_, i) => i !== index))}>Remover</Button>}
            </li>
          ))}
        </ul>
      ) : <p className="text-muted-foreground">Nenhum foco definido.</p>}
      {canAdd && (
        <div className="grid gap-1">
          <label htmlFor={id}>Adicionar foco</label>
          <NativeSelect id={id} className="border-input bg-background min-h-11 w-full min-w-0 rounded-md border px-2 text-sm" value=""
            onChange={(event) => {
              const next = options.find((candidate) => secondChanceFocusKey(candidate) === event.target.value);
              if (next) update?.([...values, next]);
            }}>
            <option value="">Selecione</option>
            {options.map((focus) => <option key={secondChanceFocusKey(focus)} value={secondChanceFocusKey(focus)}>{names(focus)}</option>)}
          </NativeSelect>
        </div>
      )}
    </fieldset>
  );
}
