"use client";

import { Input } from "@/components/ui/input";
import { memo, useMemo, useState, useRef, useId, useEffect, type CSSProperties } from "react";
import { useEditableValue } from "@/hooks/use-editable-value";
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

// Match the sheet's canonical named attribute colors. Keep the names and totals
// high-contrast; the accent is a secondary cue, not the only identifier.
const ATTRIBUTE_ACCENTS = new Map([
  ["red", "#ef6476"],
  ["green", "#45bb83"],
  ["amber", "#e9954d"],
  ["yellow", "#e4c759"],
  ["maroon", "#af526c"],
  ["blue", "#5caafb"],
  ["indigo", "#8792ff"],
  ["purple", "#be83ef"],
]);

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

  const rollDetailsId = useId();
  const rollModifier = baseValueState.value;
  const showRollDetails =
    type === "attribute" && !editable && bonusValueState.value !== 0;
  const signed = (amount: number) =>
    amount >= 0 ? "+" + amount : String(amount);

  const handleRollDice = () => {
    if (type !== "attribute") return;
    // Rola d20 + modificador da habilidade
    rollDice({
      count: 1,
      faces: 20,
      modifiers: [rollModifier],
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
          <Input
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
      data-attribute-card={abbreviation}
      style={{ "--attribute-accent": ATTRIBUTE_ACCENTS.get(color) ?? "var(--muted-foreground)" } as CSSProperties}
      className={`min-w-0 space-y-2 rounded-md border border-s-[3px] border-border border-s-(--attribute-accent) bg-[color-mix(in_oklab,var(--attribute-accent)_8%,var(--background))] px-2 py-1 ${disabled ? "opacity-60" : ""}`}
    >
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-1.5 sm:gap-2">
        <div className="min-w-0">
          {description ? (
            <Tip
              content={<div className="max-w-xs text-xs">{description}</div>}
              side="top"
              align="start"
            >
              <h3 className="wrap-anywhere w-fit text-sm font-semibold leading-snug cursor-help decoration-dotted underline underline-offset-2">
                {name}
              </h3>
            </Tip>
          ) : (
            <h3 className="wrap-anywhere text-sm font-semibold leading-snug">
              {name}
            </h3>
          )}
          <p className="wrap-anywhere text-xs text-muted-foreground">
            {abbreviation} <span aria-hidden="true">·</span>{" "}
            <span className="sr-only">Total: </span>
            <strong
              className="font-semibold tabular-nums text-foreground"
              data-attribute-total
            >
              {Number.isNaN(total) ? "—" : total}
            </strong>
          </p>
        </div>
        {type === "attribute" && !disabled && (
          <button
            type="button"
            onClick={handleRollDice}
            aria-describedby={showRollDetails ? rollDetailsId : undefined}
            className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-md text-[color-mix(in_oklab,var(--attribute-accent)_62%,var(--foreground))] hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            aria-label={`Rolar dado para ${name}`}
          >
            <DiceIcon className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>
      {showRollDetails && (
        <p
          id={rollDetailsId}
          className="flex min-w-0 flex-wrap gap-x-2 text-xs text-muted-foreground"
        >
          <span className="wrap-anywhere">
            Base da rolagem{" "}
            <strong className="text-foreground">{signed(rollModifier)}</strong>
          </span>
          <span className="wrap-anywhere">
            Bônus {signed(bonusValueState.value)}
          </span>
        </p>
      )}
      {editable &&
        (fields ? (
          <div className="min-w-0">{renderFields()}</div>
        ) : (
          <div className="grid min-w-0 grid-cols-2 gap-2">
            <label className="grid min-w-0 gap-1 text-xs text-muted-foreground">
              Base
              <Input
                id={`${abbreviation}-base`}
                name={`${abbreviation}-base`}
                value={baseValueState.inputValue}
                onChange={(e) => baseValueState.handleChange(e.target.value)}
                onBlur={baseValueState.handleBlur}
                onKeyDown={baseValueState.handleKeyDown}
                aria-label={`${name} valor base`}
                disabled={disabled}
                className="min-h-10 min-w-0 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              />
            </label>
            <label className="grid min-w-0 gap-1 text-xs text-muted-foreground">
              Bônus
              <Input
                id={`${abbreviation}-bonus`}
                name={`${abbreviation}-bonus`}
                value={bonusValueState.inputValue}
                onChange={(e) => bonusValueState.handleChange(e.target.value)}
                onBlur={bonusValueState.handleBlur}
                onKeyDown={bonusValueState.handleKeyDown}
                aria-label={`${name} valor bônus`}
                disabled={disabled}
                className="min-h-10 min-w-0 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              />
            </label>
          </div>
        ))}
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
