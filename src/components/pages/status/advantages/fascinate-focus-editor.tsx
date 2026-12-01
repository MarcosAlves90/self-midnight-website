"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import { INITIAL_SKILLS } from "@/lib/character/skills";
import type { Skill } from "@/lib/types/character";
import type { AdvantageInstance } from "@/modules/advantages";
import { getFascinateSkillIds, isFascinateSkillOnSheet } from "@/modules/advantages/domain/fascinate-focus";

export function FascinateFocusEditor({ advantage, skills, editing, update }: {
  advantage: AdvantageInstance; skills: readonly Skill[]; editing: boolean; update?: (ids: string[]) => void;
}) {
  const id = useId();
  const values = getFascinateSkillIds(advantage, skills);
  const choices = [...INITIAL_SKILLS, ...skills].reduce((map, entry) => {
    if (isFascinateSkillOnSheet(entry)) map.set(entry.id, entry.name);
    return map;
  }, new Map<string, string>());
  const available = [...choices].filter(([id]) => !values.includes(id));
  return (
    <fieldset className="min-w-0 space-y-2 text-xs">
      <legend className="font-semibold">Perícias de Fascinar</legend>
      {values.length > 0 ? (
        <ul className="space-y-1">
          {values.map((value) => <li key={value} className="flex min-w-0 items-center justify-between gap-2">
            <span className="break-words">{choices.get(value)}</span>
            {editing && <Button type="button" variant="ghost" size="sm"
              onClick={() => update?.(values.filter((item) => item !== value))}>Remover</Button>}
          </li>)}
        </ul>
      ) : <p className="text-muted-foreground">Nenhuma perícia configurada.</p>}
      {editing && values.length < advantage.ranks && available.length > 0 && (
        <label htmlFor={id} className="grid gap-1">Adicionar uma perícia por grau
          <NativeSelect id={id} className="border-input bg-background min-h-11 min-w-0 w-full rounded-md border px-2 text-sm" value=""
            onChange={(event) => {
              if (available.some(([key]) => key === event.target.value)) update?.([...values, event.target.value]);
            }}>
            <option value="">Selecione</option>
            {available.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
          </NativeSelect>
          <span className="text-muted-foreground">Use Especialidade apenas para uma apresentação aprovada pelo mestre.</span>
        </label>
      )}
    </fieldset>
  );
}
