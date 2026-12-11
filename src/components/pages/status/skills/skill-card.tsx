"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { FormInput } from "@/components/ui/form-input";
import { Tip } from "@/components/ui/tip";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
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
import {
  getCharacterSkillCheckModifiers,
  getSkillAbilityContribution,
} from "@/modules/skill-resolution/domain/resolve-character-skill";
import { getConstructAbilitySemantics } from "@/modules/constructs";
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
  const { attributes, constructProfile } = useAttributesContext();
  const { powerLevel } = useStatusContext();

  // Refs hold current accepted values for cross-validation (avoids circular hook deps).
  const valueRef = useRef(value);
  const othersRef = useRef(others ?? 0);
  const linkedAbility = attributes.find((a) => a.id === attribute);
  const abilityAbsent = getConstructAbilitySemantics(constructProfile)
    ?.absentAbilityIds.some((id) => id === attribute);
  const [abilityContribution, abilityOverflow] = useMemo(() => {
    if (!linkedAbility || abilityAbsent) return [null, false] as const;
    try {
      return [getSkillAbilityContribution(linkedAbility), false] as const;
    } catch (error) {
      if (error instanceof PrecisionOverflowError) return [null, true] as const;
      throw error;
    }
  }, [abilityAbsent, linkedAbility]);
  const [hasCandidateError, setHasCandidateError] = useState(false);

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
        checkedAdd(abilityContribution ?? 0, candidate, othersRef.current);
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
        checkedAdd(abilityContribution ?? 0, valueRef.current, candidate);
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

  const attributeColor = linkedAbility?.color ?? "gray";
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
    if (!linkedAbility || abilityAbsent || abilityOverflow) return [null, abilityOverflow] as const;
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
        return [null, true] as const;
      }
      return [null, false] as const;
    }
  }, [abilityAbsent, abilityOverflow, attributes, linkedAbility, skillSnapshot]);
  const totalBonus = useMemo(() => {
    if (skillModifiers === null) return null;
    try {
      return skillModifiers.reduce((acc, m) => checkedAdd(acc, m.value), 0);
    } catch {
      return null;
    }
  }, [skillModifiers]);
  const skillLimit = powerLevel + 10;
  const isCombatSkill =
    id === "COMBATE_CORPO_A_CORPO" || id === "COMBATE_DISTANCIA";

  const totalAvailable = totalBonus !== null && !hasCandidateError;
  // Keep the existing construction warning policy separate from the roll modifier.
  const limitValue = (totalBonus ?? 0) - (linkedAbility?.bonus ?? 0);
  const exceedsLimit = totalAvailable && limitValue > skillLimit;
  const combatLimitExceeded =
    isCombatSkill && totalAvailable && limitValue > 2 * powerLevel;

  // Erro de precisão: candidato rejeitado localmente OU violação de overflow no
  // contexto (ex: custo PP extrapola MAX_SAFE_INTEGER).
  // Usa != para tratar tanto null quanto undefined como "sem violação".
  const hasPrecisionError = hasCandidateError || hasPrecisionOverflow ||
    (skillModifiers !== null && totalBonus === null) || lastPrecisionViolation != null;

  const handleRollSkill = () => {
    if (rollMode === "direct") {
      // shortcut: only eligible when skill has training, prevents untrained precision rolls from bypassing dialog
      const isEligible = !onlyTrained || valueState.value > 0;
      if (isEligible && totalAvailable && skillModifiers !== null) {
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

  const trainingLabel = onlyTrained
    ? id === "ESPECIALIDADE"
      ? "Sim*"
      : "Sim"
    : "Não";
  const nameTrigger = (
    <DialogTrigger asChild>
      <button
        type="button"
        className="block min-h-6 w-full truncate rounded-sm text-left text-xs font-medium leading-snug underline decoration-dotted underline-offset-2 hover:text-primary focus-visible:outline-2 focus-visible:outline-ring sm:text-sm"
      >
        {name}
      </button>
    </DialogTrigger>
  );

  const abilityLabel = abilityContribution === null
    ? `${linkedAbility?.name ?? "Atributo"} indisponível`
    : `${linkedAbility?.name}: ${abilityContribution}`;
  const abilityDisplay = (
    <>
      <span aria-hidden="true">
        {abilityContribution === null
          ? "—"
          : `${abilityContribution} ${linkedAbility?.abbreviation || attribute}`}
      </span>
      <span className="sr-only">{abilityLabel}</span>
    </>
  );
  const totalLabel = totalAvailable
    ? `Total de ${name}: ${totalBonus}`
    : `Total de ${name} indisponível${hasPrecisionError
        ? " por limite de precisão"
        : abilityAbsent
          ? ": atributo ausente"
          : onlyTrained && valueState.value <= 0
            ? ": requer treinamento"
            : ""}`;

  return (
    <tr
      className={`group hover:bg-muted/50 transition-colors border-b border-muted/20 last:border-0`}
    >
      <td
        className={`px-1 py-0.5 align-middle border-l-2 sm:px-2 ${colorClasses.border}`}
      >
        <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-1 sm:gap-x-2">
          <div className="flex min-w-0 items-center">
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
                type="button"
                aria-label={`Remover perícia ${name}`}
                className="p-0.5 hover:bg-destructive/20 rounded transition-colors cursor-pointer text-destructive/60 hover:text-destructive"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            )}
          </div>
          <div className="min-w-0">
            {exceedsLimit && (
              <SkillWarning
                type="skill-limit"
                label={name}
                total={limitValue}
                limit={skillLimit}
                excess={limitValue - skillLimit}
              />
            )}
            {combatLimitExceeded && (
              <SkillWarning
                type="skill-combat"
                label={name}
                total={limitValue}
                limit={2 * powerLevel}
                excess={limitValue - 2 * powerLevel}
              />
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
            <Dialog>
              {description ? (
                <Tip
                  content={
                    <div className="max-w-xs space-y-1.5 text-xs">
                      <p>{description}</p>
                      <div className="border-t border-muted/20 pt-1 text-[10px]">
                        <p>
                          <strong>Ação:</strong> {action || "-"}
                        </p>
                        <p>
                          <strong>Apenas treinado:</strong> {trainingLabel}
                        </p>
                      </div>
                    </div>
                  }
                  align="start"
                >
                  {nameTrigger}
                </Tip>
              ) : (
                nameTrigger
              )}
              <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
                <DialogTitle className="wrap-anywhere pr-6 leading-snug">
                  {name}
                </DialogTitle>
                <DialogDescription className="wrap-anywhere">
                  {description || "Detalhes da perícia."}
                </DialogDescription>
                {description && (
                  <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                    <dt className="font-medium">Ação</dt>
                    <dd>{action || "—"}</dd>
                    <dt className="font-medium">Apenas treinado</dt>
                    <dd>{trainingLabel}</dd>
                  </dl>
                )}
              </DialogContent>
            </Dialog>
            <span className="block wrap-anywhere font-mono text-[10px] leading-tight text-muted-foreground sm:hidden">
              {abilityDisplay}
            </span>
          </div>
        </div>
      </td>

      <td className="hidden wrap-anywhere px-2 py-1 align-middle text-xs tabular-nums text-muted-foreground sm:table-cell">
        {abilityDisplay}
      </td>

      <td className="px-1 py-0 align-middle text-center">
        <div className="flex flex-wrap items-center justify-center gap-0.5">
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

      <td className="px-1 py-0 align-middle text-center">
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
      <td
        aria-label={totalLabel}
        className="wrap-anywhere px-1 py-0 text-center text-sm font-semibold tabular-nums"
      >
        {totalAvailable ? totalBonus : "—"}
      </td>
    </tr>
  );
}

export default SkillCard;
