"use client";

import React, { useMemo } from "react";
import { FormInput } from "@/components/ui/form-input";
import { Tip } from "@/components/ui/tip";
import { getColorClasses } from "@/lib/colors";
import { useAttributesContext } from "@/contexts/AttributesContext";
import { useStatusContext } from "@/contexts/StatusContext";
import { useSkillsContext } from "@/contexts/SkillsContext";
import { DiceIcon } from "@/components/ui/icons/dice-icon";
import { useEditableValue } from "@/hooks/use-editable-value";
import SkillWarning from "@/components/ui/custom/warning-icon";
import { Trash2, AlertTriangle } from "lucide-react";
import { getCharacterSkillCheckModifiers } from "@/modules/skill-resolution";
import type { Skill } from "./types";

interface SkillCardProps extends Skill {
  value?: number;
  // onChange reports which field changed: 'value' or 'others' and its new numeric value
  onChange?: (id: string, field: "value" | "others", value: number) => void;
  onRoll?: (skill: Skill) => void;
  onRemove?: () => void;
  disabled?: boolean;
}

function SkillCard({
  id,
  name,
  attribute,
  value = 0,
  others = 0,
  description,
  onlyTrained,
  action,
  onChange,
  onRoll,
  onRemove,
  disabled = false,
}: SkillCardProps) {
  const { markFieldDirty } = useSkillsContext();

  const valueState = useEditableValue(
    value,
    (v) => onChange?.(id, "value", v),
    disabled,
    { MIN_VALUE: Number.MIN_SAFE_INTEGER, MAX_VALUE: Number.MAX_SAFE_INTEGER },
    () => markFieldDirty("skills"),
  );
  const othersState = useEditableValue(
    others ?? 0,
    (v) => onChange?.(id, "others", v),
    disabled,
    { MIN_VALUE: Number.MIN_SAFE_INTEGER, MAX_VALUE: Number.MAX_SAFE_INTEGER },
    () => markFieldDirty("skills"),
  );

  const { attributes } = useAttributesContext();
  const { powerLevel } = useStatusContext();

  const attributeColor =
    attributes.find((a) => a.id === attribute)?.color ?? "gray";
  const colorClasses = useMemo(
    () => getColorClasses(attributeColor),
    [attributeColor],
  );

  const skillSnapshot = useMemo<Skill>(
    () => ({
      id,
      name,
      attribute,
      value: valueState.value,
      others: othersState.value,
      onlyTrained,
    }),
    [id, name, attribute, valueState.value, othersState.value, onlyTrained],
  );
  const skillModifiers = useMemo(() => {
    try {
      return getCharacterSkillCheckModifiers({
        skill: skillSnapshot,
        attributes,
      });
    } catch {
      return [];
    }
  }, [attributes, skillSnapshot]);
  const totalBonus = skillModifiers.reduce(
    (total, modifier) => total + modifier.value,
    0,
  );
  const skillLimit = powerLevel + 10;
  const isCombatSkill =
    id === "COMBATE_CORPO_A_CORPO" || id === "COMBATE_DISTANCIA";

  const exceedsLimit = totalBonus > skillLimit;
  const combatLimitExceeded = isCombatSkill && totalBonus > 2 * powerLevel;

  const handleRollSkill = () => {
    onRoll?.(skillSnapshot);
  };

  return (
    <tr
      className={`group hover:bg-muted/50 transition-colors border-b border-muted/20 last:border-0`}
    >
      <td
        className={`px-2 py-1 align-middle border-l-2 ${colorClasses.border}`}
      >
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1">
            <button
              onClick={handleRollSkill}
              aria-label={`Rolar perícia ${name}`}
              className="p-0.5 hover:bg-muted/80 rounded transition-colors cursor-pointer"
            >
              <DiceIcon className="w-3.5 h-3.5 text-muted-foreground hover:text-foreground" />
            </button>
            {onRemove && !disabled && (
              <button
                onClick={onRemove}
                aria-label={`Remover perícia ${name}`}
                className="p-0.5 hover:bg-destructive/20 rounded transition-colors cursor-pointer text-destructive/60 hover:text-destructive"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            )}
          </div>
          <div className="flex items-center gap-1">
            {exceedsLimit && (
              <SkillWarning
                type="skill-limit"
                label={name}
                total={totalBonus}
                limit={skillLimit}
                excess={totalBonus - skillLimit}
              />
            )}
            {combatLimitExceeded && (
              <SkillWarning
                type="skill-combat"
                label={name}
                total={totalBonus}
                limit={2 * powerLevel}
                excess={totalBonus - 2 * powerLevel}
              />
            )}
            <div className="flex flex-col items-start">
              {description ? (
                <Tip
                  content={
                    <div className="max-w-xs text-xs space-y-1.5">
                      <p>{description}</p>
                      <div className="pt-1 border-t border-muted/20 flex flex-col gap-0.5">
                        <span className="text-[10px] opacity-80">
                          <strong className="text-primary">Ação:</strong>{" "}
                          {action || "—"}
                        </span>
                        <span className="text-[10px] opacity-80">
                          <strong className="text-primary">
                            Apenas Treinado:
                          </strong>{" "}
                          {onlyTrained
                            ? id === "ESPECIALIDADE"
                              ? "Sim*"
                              : "Sim"
                            : "Não"}
                        </span>
                      </div>
                    </div>
                  }
                  side="top"
                  align="start"
                >
                  <span className="text-xs font-medium leading-none cursor-help decoration-dotted underline underline-offset-2">
                    {name}
                  </span>
                </Tip>
              ) : (
                <span className="text-xs font-medium leading-none">{name}</span>
              )}
              <span className="text-[9px] text-muted-foreground sm:hidden mt-0.5 font-mono">
                {attribute}
              </span>
            </div>
          </div>
        </div>
      </td>

      <td className="hidden sm:table-cell px-2 py-1 align-middle text-[10px] text-muted-foreground font-mono">
        {attribute}
      </td>

      <td className="px-1 py-1 align-middle text-center">
        <div className="flex items-center justify-center gap-1">
          {valueState.value < 0 && (
            <Tip
              content={
                <div className="max-w-xs text-xs space-y-1">
                  <div className="font-medium text-yellow-300">
                    regra da casa
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Valor negativo de perícia está fora das regras oficiais e
                    não concede crédito de PP.
                  </div>
                </div>
              }
              side="top"
            >
              <span
                role="img"
                aria-label="regra da casa: valor negativo de perícia fora das regras oficiais, sem crédito de PP"
                className="inline-flex items-center cursor-help text-yellow-500"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
              </span>
            </Tip>
          )}
          {valueState.value < 0 && (
            <span
              id={`${id}-value-negative-warning`}
              className="sr-only"
            >
              regra da casa: valor negativo de perícia fora das regras oficiais, sem crédito de PP
            </span>
          )}
          <FormInput
            id={`${id}-value`}
            name={`${id}-value`}
            value={valueState.inputValue}
            onChange={(e) => valueState.handleChange(e.target.value)}
            onBlur={valueState.handleBlur}
            onKeyDown={valueState.handleKeyDown}
            aria-label={`${name} valor`}
            aria-describedby={valueState.value < 0 ? `${id}-value-negative-warning` : undefined}
            disabled={disabled}
            className="w-8 h-5 mx-auto text-center text-[10px] font-medium px-0 bg-primary/10 rounded focus:bg-primary/15 border-0 outline-none p-0"
          />
        </div>
      </td>

      <td className="px-1 py-1 align-middle text-center">
        <FormInput
          id={`${id}-others`}
          name={`${id}-others`}
          value={othersState.inputValue}
          onChange={(e) => othersState.handleChange(e.target.value)}
          onBlur={othersState.handleBlur}
          onKeyDown={othersState.handleKeyDown}
          aria-label={`${name} outros`}
          disabled={disabled}
          className={`w-8 h-5 mx-auto text-center text-[10px] font-medium px-0 ${colorClasses.bg} rounded ${colorClasses.focusBg} border-0 outline-none p-0`}
        />
      </td>
    </tr>
  );
}

export default SkillCard;
