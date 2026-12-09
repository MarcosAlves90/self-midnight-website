"use client";

import { useId } from "react";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { useOptionalCharacterSheet } from "@/contexts/CharacterSheetContext";
import { getAttackProfileSkills } from "../../domain/sheet-attack-profile";
import { evaluatePowerEffectLimit } from "../../domain/power-validation";
import type { Effect, EffectOptions, ModifierInstance } from "../types";

interface AttackProfilePickerProps {
  effect: Effect;
  options: EffectOptions;
  modifiers: ModifierInstance[];
  rank: number;
  onChange: (options: EffectOptions) => void;
}

export function AttackProfilePicker({
  effect,
  options,
  modifiers,
  rank,
  onChange,
}: AttackProfilePickerProps) {
  const id = useId();
  const sheet = useOptionalCharacterSheet()?.state;
  const range = options.range ?? effect.range;
  const limit = evaluatePowerEffectLimit(
    { modifiers },
    effect.id,
    range,
    options.rank ?? rank,
    1,
  );
  if (
    !sheet ||
    (range !== "perto" && range !== "distancia") ||
    limit.status !== "not-evaluable" ||
    limit.reason !== "attack-profile"
  )
    return null;

  const skills = getAttackProfileSkills(sheet.skills, range);
  const selection = options.attackProfileSkillId;
  const stale =
    typeof selection === "string" &&
    !skills.some((skill) => skill.id === selection);
  const selected =
    selection === undefined || stale
      ? ""
      : selection === null
        ? "base"
        : "skill:" + selection;

  return (
    <div className="space-y-1.5 rounded-md border bg-muted/30 p-3">
      <label className="text-sm font-medium" htmlFor={id}>
        Perfil de ataque para o NP
      </label>
      <NativeSelect
        id={id}
        value={selected}
        aria-describedby={id + "-description"}
        onChange={(event) => {
          const value = event.currentTarget.value;
          const { attackProfileSkillId: _previous, ...rest } = options;
          onChange(
            value === ""
              ? rest
              : {
                  ...rest,
                  attackProfileSkillId:
                    value === "base" ? null : value.slice("skill:".length),
                },
          );
        }}
      >
        <NativeSelectOption value="">Não definido</NativeSelectOption>
        <NativeSelectOption value="base">Sem especialização</NativeSelectOption>
        {skills.map((skill) => (
          <NativeSelectOption key={skill.id} value={"skill:" + skill.id}>
            {skill.specialization}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <p id={id + "-description"} className="text-xs text-muted-foreground">
        {stale ? "A especialização vinculada não está mais disponível. " : ""}
        A especialização entra no limite de NP da ficha e na rolagem deste ataque.
      </p>
    </div>
  );
}
