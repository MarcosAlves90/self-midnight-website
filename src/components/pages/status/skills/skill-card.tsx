"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { FormInput } from "@/components/ui/form-input";
import { Tip } from "@/components/ui/tip";
import { getColorClasses } from "@/lib/colors";
import { useAttributesContext } from "@/contexts/AttributesContext";
import { useStatusContext } from "@/contexts/StatusContext";
import { useSkillsContext } from "@/contexts/SkillsContext";
import { DiceIcon } from "@/components/ui/icons/dice-icon";
import { useEditableValue } from "@/hooks/use-editable-value";
import { RollMode } from "@/hooks/use-skill-roll-mode";
import { rollDice } from "@/lib/dice-system";
import SkillWarning from "@/components/ui/custom/warning-icon";
import { Trash2, AlertTriangle } from "lucide-react";
import { getCharacterSkillCheckModifiers } from "@/modules/skill-resolution";
import { checkedAdd, PrecisionOverflowError } from "@/lib/checked-arithmetic";
import type { Skill } from "./types";

interface SkillCardProps extends Skill {
  value?: number;
  // onChange reports which field changed: 'value' or 'others' and its new numeric value
  onChange?: (id: string, field: "value" | "others", value: number) => void;
  onRoll?: (skill: Skill) => void;
  onRemove?: () => void;
  disabled?: boolean;
  rollMode?: RollMode;
}

function SkillCard({
  id,
  name,
  attribute,
  value = 0,
  others = 0,
  description,
  onlyTrained,
  parentId,
  specialization,
  action,
  onChange,
  onRoll,
  onRemove,
  disabled = false,
  rollMode = "dialog",
}: SkillCardProps) {
  const { markFieldDirty, lastPrecisionViolation } = useSkillsContext();
  const { attributes } = useAttributesContext();
  const { powerLevel } = useStatusContext();

  // Refs hold current accepted values for cross-validation (avoids circular hook deps).
  const valueRef = useRef(value);
  const othersRef = useRef(others ?? 0);
  const attributeValueRef = useRef(
    attributes.find((a) => a.id === attribute)?.value ?? 0,
  );
  const [hasCandidateError, setHasCandidateError] = useState(false);

  useEffect(() => {
    attributeValueRef.current =
      attributes.find((a) => a.id === attribute)?.value ?? 0;
  }, [attributes, attribute]);

  const valueState = useEditableValue(
    value,
    (v) => {
      valueRef.current = v;
      setHasCandidateError(false);
      onChange?.(id, "value", v);
    },
    disabled,
    { MIN_VALUE: Number.MIN_SAFE_INTEGER, MAX_VALUE: Number.MAX_SAFE_INTEGER },
    () => markFieldDirty("skills"),
    undefined,
    (candidate, _current) => {
      try {
        checkedAdd(attributeValueRef.current, candidate, othersRef.current);
        return { valid: true };
      } catch (e) {
        if (e instanceof PrecisionOverflowError) {
          setHasCandidateError(true);
          return { valid: false };
        }
        throw e;
      }
    },
  );
  const othersState = useEditableValue(
    others ?? 0,
    (v) => {
      othersRef.current = v;
      setHasCandidateError(false);
      onChange?.(id, "others", v);
    },
    disabled,
    { MIN_VALUE: Number.MIN_SAFE_INTEGER, MAX_VALUE: Number.MAX_SAFE_INTEGER },
    () => markFieldDirty("skills"),
    undefined,
    (candidate, _current) => {
      try {
        checkedAdd(attributeValueRef.current, valueRef.current, candidate);
        return { valid: true };
      } catch (e) {
        if (e instanceof PrecisionOverflowError) {
          setHasCandidateError(true);
          return { valid: false };
        }
        throw e;
      }
    },
  );

  // Quando o contexto rejeita por overflow de precisão agregado, restaura o input
  // para o último valor aceito e exibe aviso acessível. O reset só dispara na
  // primeira detecção da violação para evitar repetição em re-renders.
  const handledViolationRef = useRef(false);
  useEffect(() => {
    if (lastPrecisionViolation != null && !handledViolationRef.current) {
      handledViolationRef.current = true;
      valueState.resetToAccepted();
    } else if (lastPrecisionViolation == null) {
      handledViolationRef.current = false;
    }
  }, [lastPrecisionViolation, valueState]);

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
      parentId,
      specialization,
    }),
    [
      id,
      name,
      attribute,
      valueState.value,
      othersState.value,
      onlyTrained,
      parentId,
      specialization,
    ],
  );
  const [skillModifiers, hasPrecisionOverflow] = useMemo(() => {
    try {
      return [
        getCharacterSkillCheckModifiers({
          skill: skillSnapshot,
          attributes,
        }),
        false,
      ] as const;
    } catch (error) {
      if (error instanceof PrecisionOverflowError) {
        return [[], true];
      }
      return [[], false];
    }
  }, [attributes, skillSnapshot]);
  const totalBonus = useMemo(() => {
    if (hasPrecisionOverflow) return null;
    try {
      return skillModifiers.reduce((acc, m) => checkedAdd(acc, m.value), 0);
    } catch {
      return null;
    }
  }, [skillModifiers, hasPrecisionOverflow]);
  const skillLimit = powerLevel + 10;
  const isCombatSkill =
    id === "COMBATE_CORPO_A_CORPO" || id === "COMBATE_DISTANCIA";

  const totalAvailable = totalBonus !== null && !hasCandidateError;
  const totalValue = totalBonus ?? 0;
  const exceedsLimit = totalAvailable && totalValue > skillLimit;
  const combatLimitExceeded =
    isCombatSkill && totalAvailable && totalValue > 2 * powerLevel;

  // Erro de precisão: candidato rejeitado localmente OU violação de overflow no
  // contexto (ex: custo PP extrapola MAX_SAFE_INTEGER).
  // Usa != para tratar tanto null quanto undefined como "sem violação".
  const hasPrecisionError = hasCandidateError || lastPrecisionViolation != null;

  const handleRollSkill = () => {
    if (rollMode === "direct") {
      // shortcut: only eligible when skill has training, prevents untrained precision rolls from bypassing dialog
      const isEligible = !onlyTrained || valueState.value > 0;
      if (isEligible && totalAvailable) {
        rollDice({
          count: 1,
          faces: 20,
          modifiers: skillModifiers.map((m) => m.value),
          notify: true,
          color: attributeColor,
        });
        return;
      }
    }

    onRoll?.(skillSnapshot);
  };

  return (
    <tr
      className={`group hover:bg-muted/50 transition-colors border-b border-muted/20 last:border-0`}
    >
      <td
        className={`px-1 py-1.5 align-middle border-l-2 sm:px-2 ${colorClasses.border}`}
      >
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <div className="flex min-w-0 flex-wrap items-center gap-1">
            <button
              onClick={handleRollSkill}
              aria-label={`Rolar perícia ${name}`}
              type="button"
              className="grid size-11 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring cursor-pointer"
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
          <div className="flex min-w-0 flex-wrap items-center gap-1">
            {exceedsLimit && (
              <SkillWarning
                type="skill-limit"
                label={name}
                total={totalValue}
                limit={skillLimit}
                excess={totalValue - skillLimit}
              />
            )}
            {combatLimitExceeded && (
              <SkillWarning
                type="skill-combat"
                label={name}
                total={totalValue}
                limit={2 * powerLevel}
                excess={totalValue - 2 * powerLevel}
              />
            )}
            {!totalAvailable && (
              <span
                role="status"
                className="text-xs text-muted-foreground font-medium"
              >
                — Total indisponível por limite de precisão
              </span>
            )}
            {hasPrecisionError && (
              <div
                role="status"
                aria-live="polite"
                className="bg-muted border border-border rounded px-2 py-1 text-[10px] whitespace-normal text-center"
              >
                <span>Total indisponível por limite de precisão.</span>
              </div>
            )}
            <div className="flex min-w-0 flex-col items-start">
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
                  <span className="wrap-anywhere text-xs font-medium leading-snug sm:text-sm cursor-help decoration-dotted underline underline-offset-2">
                    {name}
                  </span>
                </Tip>
              ) : (
                <span className="wrap-anywhere text-xs font-medium leading-snug sm:text-sm">
                  {name}
                </span>
              )}
              <span className="text-[9px] text-muted-foreground sm:hidden mt-0.5 font-mono">
                {attribute}
              </span>
            </div>
          </div>
        </div>
      </td>

      <td className="hidden px-2 py-1 align-middle text-xs text-muted-foreground sm:table-cell">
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
            <span id={`${id}-value-negative-warning`} className="sr-only">
              regra da casa: valor negativo de perícia fora das regras oficiais,
              sem crédito de PP
            </span>
          )}
          {disabled ? (
            <span className="wrap-anywhere text-sm font-medium tabular-nums text-foreground">
              {valueState.value}
            </span>
          ) : (
            <FormInput
              id={`${id}-value`}
              name={`${id}-value`}
              value={valueState.inputValue}
              onChange={(e) => valueState.handleChange(e.target.value)}
              onBlur={valueState.handleBlur}
              onKeyDown={valueState.handleKeyDown}
              aria-label={`${name} valor`}
              aria-describedby={
                valueState.value < 0
                  ? `${id}-value-negative-warning`
                  : undefined
              }
              className="h-10 min-w-0 w-full max-w-20 px-1 text-center tabular-nums"
            />
          )}
        </div>
      </td>

      <td className="px-1 py-1 align-middle text-center">
        {disabled ? (
          <span className="wrap-anywhere text-sm font-medium tabular-nums text-foreground">
            {othersState.value}
          </span>
        ) : (
          <FormInput
            id={`${id}-others`}
            name={`${id}-others`}
            value={othersState.inputValue}
            onChange={(e) => othersState.handleChange(e.target.value)}
            onBlur={othersState.handleBlur}
            onKeyDown={othersState.handleKeyDown}
            aria-label={`${name} outros`}
            className="h-10 min-w-0 w-full max-w-20 px-1 text-center tabular-nums"
          />
        )}
      </td>
    </tr>
  );
}

export default SkillCard;
