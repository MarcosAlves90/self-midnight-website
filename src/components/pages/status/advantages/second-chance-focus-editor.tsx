"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import type { Skill } from "@/lib/types/character";
import type { AdvantageInstance } from "@/modules/advantages";
import {
  getSecondChanceFocuses, secondChanceFocusKey, SECOND_CHANCE_HAZARDS, SECOND_CHANCE_MANEUVERS, SECOND_CHANCE_EFFECTS,
  type SecondChanceFocus, type SecondChanceHazard,
  isSecondChanceFocus,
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
  const [effectId, setEffectId] = useState("");
  const [descriptor, setDescriptor] = useState("");
  const values = getSecondChanceFocuses(advantage);
  const names = (focus: SecondChanceFocus) => {
    switch (focus.kind) {
      case "hazard": return SECOND_CHANCE_HAZARDS[focus.hazard];
      case "maneuver": return SECOND_CHANCE_MANEUVERS[focus.maneuver];
      case "effect": return `${SECOND_CHANCE_EFFECTS[focus.effectId]} (${focus.descriptor})`;
      case "skill": return skills.find((skill) => skill.id === focus.skillId)?.name ?? "Perícia indisponível";
    }
  };
  const options: SecondChanceFocus[] = [
    ...((Object.keys(SECOND_CHANCE_HAZARDS) as SecondChanceHazard[]).map((hazard) => ({ kind: "hazard" as const, hazard }))),
    ...((Object.keys(SECOND_CHANCE_MANEUVERS) as (keyof typeof SECOND_CHANCE_MANEUVERS)[])
      .map((maneuver) => ({ kind: "maneuver" as const, maneuver }))),
    ...skills.filter((skill) => !skill.isTemplate).map((skill) => ({ kind: "skill" as const, skillId: skill.id })),
  ].filter((candidate) => !values.some((value) => secondChanceFocusKey(value) === secondChanceFocusKey(candidate)));
  const candidate = { kind: "effect", effectId, descriptor: descriptor.trim() };
  const canAdd = editing && values.length < advantage.ranks;
  const canAddEffect = isSecondChanceFocus(candidate) &&
    !values.some((value) => secondChanceFocusKey(value) === secondChanceFocusKey(candidate));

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
        <div className="grid gap-2">
          {options.length > 0 && <label htmlFor={id}>Adicionar foco</label>}
          {options.length > 0 && <NativeSelect id={id} className="border-input bg-background min-h-11 w-full min-w-0 rounded-md border px-2 text-sm" value=""
            onChange={(event) => {
              const next = options.find((candidate) => secondChanceFocusKey(candidate) === event.target.value);
              if (next) update?.([...values, next]);
            }}>
            <option value="">Selecione</option>
            {options.map((focus) => <option key={secondChanceFocusKey(focus)} value={secondChanceFocusKey(focus)}>{names(focus)}</option>)}
          </NativeSelect>}
          <details className="grid gap-2 rounded-md border p-2">
            <summary className="cursor-pointer">Adicionar efeito e descritor</summary>
            <div className="mt-2 grid gap-2">
              <p className="text-muted-foreground">Focos de combate precisam de aprovação na mesa.</p>
              <label className="grid gap-1">Efeito
                <NativeSelect value={effectId} onChange={({ target }) => setEffectId(target.value)}>
                  <option value="">Selecionar efeito</option>
                  {Object.entries(SECOND_CHANCE_EFFECTS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                </NativeSelect>
              </label>
              <label className="grid gap-1">Descritor específico
                <Input value={descriptor} maxLength={120} placeholder="Ex.: fogo" onChange={({ target }) => setDescriptor(target.value)} />
              </label>
              <Button type="button" size="sm" disabled={!canAddEffect} onClick={() => {
                if (canAddEffect) { update?.([...values, candidate]); setDescriptor(""); }
              }}>Adicionar efeito</Button>
            </div>
          </details>
        </div>
      )}
    </fieldset>
  );
}
