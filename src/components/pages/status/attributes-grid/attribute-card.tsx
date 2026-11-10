"use client";

import { memo, useMemo, useState, useRef, useEffect } from "react";
import { useEditableValue } from "@/hooks/use-editable-value";
import { getColorClasses } from "../../../../lib/colors";
import { DiceIcon } from "../../../ui/icons/dice-icon";
import { rollDice } from "../../../../lib/dice-system";
import { Tip } from "@/components/ui/tip";
import { useAttributesContext } from "@/contexts/AttributesContext";
import { checkedAdd } from "@/lib/checked-arithmetic";

export interface AttributeFieldConfig {
  key: string;
  label: string;
  type: "number" | "text";
  editable?: boolean;
  placeholder?: string;
  className?: string;
}

export interface AttributeCardProps {
  id: string;
  name: string;
  abbreviation: string;
  color: string;
  value: number;
  bonus?: number;
  type: "attribute";
  description?: string;
  onValueChange?: (value: number) => void;
  onBonusChange?: (bonus: number) => void;
  disabled?: boolean;
  editable?: boolean;
  fields?: AttributeFieldConfig[];
  inputLimits?: { MIN_VALUE?: number; MAX_VALUE?: number };
}

export const AttributeCard = memo(function AttributeCard({
  name,
  abbreviation,
  color,
  value = 0,
  bonus = 0,
  type,
  description,
  onValueChange,
  onBonusChange,
  disabled = false,
  editable = true,
  fields,
  inputLimits,
}: AttributeCardProps) {
  const { markFieldDirty, lastPrecisionViolation } = useAttributesContext();

  // Refs hold current accepted values for cross-validation (avoids circular hook deps).
  const baseValueRef = useRef(value);
  const bonusValueRef = useRef(bonus ?? 0);
  const [hasCandidateError, setHasCandidateError] = useState(false);

  // Usar limites seguros para permitir edição fora da faixa oficial (-5..20).
  // Preserva inputLimits explícito quando passado pelo caller.
  const effectiveLimits = useMemo(
    () =>
      inputLimits ?? {
        MIN_VALUE: Number.MIN_SAFE_INTEGER,
        MAX_VALUE: Number.MAX_SAFE_INTEGER,
      },
    [inputLimits],
  );

  const baseValueState = useEditableValue(
    value,
    (v) => {
      baseValueRef.current = v;
      setHasCandidateError(false);
      onValueChange?.(v);
    },
    disabled || !editable,
    effectiveLimits,
    () => markFieldDirty("attributes"),
    undefined,
    (candidate) => {
      // Validação simétrica: verifica se base + bonus corrente é segura
      try {
        checkedAdd(candidate, bonusValueRef.current);
        return { valid: true };
      } catch {
        setHasCandidateError(true);
        return { valid: false };
      }
    },
  );

  const bonusValueState = useEditableValue(
    bonus ?? 0,
    (v) => {
      bonusValueRef.current = v;
      setHasCandidateError(false);
      onBonusChange?.(v);
    },
    disabled || !editable,
    effectiveLimits,
    () => markFieldDirty("attributes"),
    undefined,
    (candidate) => {
      // Verifica se base corrente + bonus candidato é segura
      try {
        checkedAdd(baseValueRef.current, candidate);
        return { valid: true };
      } catch {
        setHasCandidateError(true);
        return { valid: false };
      }
    },
  );

  // Quando o contexto rejeita por overflow de precisão, restaura os inputs
  // para o último valor aceito e exibe aviso acessível. O reset só dispara
  // na primeira detecção da violação para evitar repetição em re-renders.
  const handledViolationRef = useRef(false);
  useEffect(() => {
    if (lastPrecisionViolation != null && !handledViolationRef.current) {
      handledViolationRef.current = true;
      baseValueState.resetToAccepted();
      bonusValueState.resetToAccepted();
    } else if (lastPrecisionViolation == null) {
      handledViolationRef.current = false;
    }
  }, [lastPrecisionViolation, baseValueState, bonusValueState]);

  const colorClasses = useMemo(() => getColorClasses(color), [color]);

  const total = useMemo(() => {
    if (type !== "attribute") return baseValueState.value;
    try {
      return checkedAdd(baseValueState.value, bonusValueState.value);
    } catch {
      return NaN;
    }
  }, [baseValueState.value, bonusValueState.value, type]);

  // Erro de precisão: soma legada insegura (NaN) OU candidato recém-rejeitado
  // OU violação de overflow no contexto (ex: custo PP extrapola MAX_SAFE_INTEGER).
  // Usa != para tratar tanto null quanto undefined como "sem violação".
  const hasPrecisionError =
    type === "attribute" &&
    (Number.isNaN(total) ||
      hasCandidateError ||
      lastPrecisionViolation != null);

  const handleRollDice = () => {
    if (type !== "attribute") return;
    // Rola d20 + modificador da habilidade
    rollDice({
      count: 1,
      faces: 20,
      modifiers: [baseValueState.value],
      notify: true,
      color,
    });
  };

  // Aviso acessível não bloqueante para valores fora da faixa oficial -5..20.
  // Não afirma ser regra oficial; comunica desvio como house rule.
  // Verifica base E total, pois bônus pode mascarar base fora da faixa.
  // Ignora quando total é NaN (coberto pelo aviso de precisão).
  // Quando há lastPrecisionViolation, mostra apenas o aviso de precisão.
  // Usa != para tratar tanto null quanto undefined como "sem violação".
  const showWarning =
    type === "attribute" &&
    !Number.isNaN(total) &&
    lastPrecisionViolation == null &&
    (baseValueState.value < -5 ||
      baseValueState.value > 20 ||
      total < -5 ||
      total > 20);

  // Renderização dinâmica dos campos, se fornecidos
  const renderFields = () => {
    if (!fields) return null;
    return fields.map((field: AttributeFieldConfig) => {
      if (field.type === "number") {
        const valueState =
          field.key === "bonus" ? bonusValueState : baseValueState;
        return (
          <input
            key={field.key}
            id={field.key}
            name={field.key}
            value={valueState.inputValue}
            onChange={(e) => valueState.handleChange(e.target.value)}
            onBlur={valueState.handleBlur}
            onKeyDown={valueState.handleKeyDown}
            placeholder={field.placeholder || valueState.value.toString()}
            aria-label={field.label}
            disabled={disabled || !editable || field.editable === false}
            className={
              field.className ||
              "w-full text-center text-sm font-medium px-1 py-0.5 bg-primary/10 rounded transition-colors duration-200 focus:bg-primary/15 border-0 outline-none disabled:opacity-50 disabled:cursor-not-allowed"
            }
          />
        );
      }
      // Outros tipos podem ser adicionados aqui
      return null;
    });
  };

  return (
    <div
      className={`bg-muted/50 p-2 border-l-2 ${colorClasses.border} ${disabled ? "opacity-50 cursor-not-allowed" : ""} flex flex-col items-stretch gap-2`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex flex-col min-w-12">
            {description ? (
              <Tip
                content={<div className="max-w-xs text-xs">{description}</div>}
                side="top"
                align="start"
              >
                <h3 className="text-sm font-bold leading-none cursor-help decoration-dotted underline underline-offset-2 w-fit">
                  {name}
                </h3>
              </Tip>
            ) : (
              <h3 className="text-sm font-bold leading-none">{name}</h3>
            )}
            <p className="text-[10px] text-muted-foreground leading-none mt-0.5">
              {abbreviation}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-xl font-bold min-w-6 text-center">
            {Number.isNaN(total) ? "—" : total}
          </div>

          {/* Renderização dinâmica dos campos, se fornecidos */}
          {fields ? (
            <div>{renderFields()}</div>
          ) : (
            <div className="flex flex-col gap-1">
              <input
                id={`${abbreviation}-base`}
                name={`${abbreviation}-base`}
                value={baseValueState.inputValue}
                onChange={(e) => baseValueState.handleChange(e.target.value)}
                onBlur={baseValueState.handleBlur}
                onKeyDown={baseValueState.handleKeyDown}
                placeholder={baseValueState.value.toString()}
                aria-label={`${name} valor base`}
                disabled={disabled || !editable}
                className="w-8 text-center text-[10px] font-medium h-4 bg-primary/10 rounded transition-colors duration-200 focus:bg-primary/15 border-0 outline-none disabled:opacity-50 disabled:cursor-not-allowed p-0"
              />
              {type === "attribute" && (
                <input
                  id={`${abbreviation}-bonus`}
                  name={`${abbreviation}-bonus`}
                  value={bonusValueState.inputValue}
                  onChange={(e) => bonusValueState.handleChange(e.target.value)}
                  onBlur={bonusValueState.handleBlur}
                  onKeyDown={bonusValueState.handleKeyDown}
                  placeholder={bonusValueState.value.toString()}
                  aria-label={`${name} valor bônus`}
                  disabled={disabled || !editable}
                  className={`w-8 text-center text-[10px] font-medium h-4 ${colorClasses.bg} rounded transition-colors duration-200 ${colorClasses.focusBg} border-0 outline-none disabled:opacity-50 disabled:cursor-not-allowed p-0`}
                />
              )}
            </div>
          )}

          {/* Botão de rolagem de dados só para atributos */}
          {type === "attribute" && !disabled && (
            <button
              onClick={handleRollDice}
              className="cursor-pointer p-1.5 hover:bg-muted/80 rounded transition-colors"
              disabled={disabled}
              aria-label={`Rolar dado para ${name}`}
            >
              <DiceIcon className="w-4 h-4 text-muted-foreground hover:text-foreground" />
            </button>
          )}
        </div>
      </div>
      {/* Aviso acessível de precisão para combinações inseguras ou candidato rejeitado */}
      {hasPrecisionError && (
        <div
          role="status"
          aria-live="polite"
          className="bg-muted border border-border rounded px-2 py-1 text-[10px] whitespace-normal text-center"
        >
          <span>Total indisponível por limite de precisão.</span>
        </div>
      )}
      {showWarning && (
        <div
          role="status"
          aria-live="polite"
          className="bg-muted border border-border rounded px-2 py-1 text-[10px] whitespace-normal text-center"
        >
          {baseValueState.value < -5 ? (
            <span>
              Valor base fora da faixa (-5 a 20). Base abaixo de -5: debilitado.
            </span>
          ) : total < -5 ? (
            <span>
              Valor fora da faixa (-5 a 20). Abaixo de -5: debilitado.
            </span>
          ) : (
            <span>Valor fora da faixa de referência (-5 a 20).</span>
          )}
        </div>
      )}
    </div>
  );
});
