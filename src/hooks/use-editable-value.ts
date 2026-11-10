import { useState, useCallback, useEffect, useRef } from "react";
import { getInputLimits } from "@/lib/character/attributes";

export function useEditableValue(
  initialValue: number,
  onChange?: (value: number) => void,
  disabled = false,
  customLimits?: { MIN_VALUE?: number; MAX_VALUE?: number },
  // Retained for positional compatibility; model updates own persistent dirty state.
  _onDirty?: () => void,
  debounceMs = 500,
  validateCandidate?: (
    candidate: number,
    current: number,
  ) => { valid: boolean; error?: string },
) {
  const [value, setValue] = useState(initialValue);
  const [inputValue, setInputValue] = useState(initialValue.toString());
  const limits = getInputLimits(customLimits);

  const isDirtyRef = useRef(false);
  const rejectedCandidateRef = useRef(false);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lastEmittedValueRef = useRef(initialValue);

  // Sincroniza com valor externo apenas se não houver edição local ativa.
  // A condição estrita com `&&` evita falsa positividade quando o pai ainda não
  // re-renderizou com o novo initialValue após aceitação local.
  useEffect(() => {
    if (!isDirtyRef.current && initialValue !== lastEmittedValueRef.current) {
      const id = setTimeout(() => {
        setValue(initialValue);
        setInputValue(initialValue.toString());
        lastEmittedValueRef.current = initialValue;
      }, 0);
      return () => clearTimeout(id);
    }
  }, [initialValue]);

  // Restaura estado interno para o valoraceito externamente. Usado quando o
  // contexto rejeita uma mudança (último valor emitido ≠ initialValue atual).
  const resetToAccepted = useCallback(() => {
    setValue(initialValue);
    setInputValue(initialValue.toString());
    isDirtyRef.current = false;
    rejectedCandidateRef.current = false;
    lastEmittedValueRef.current = initialValue;
  }, [initialValue]);

  const validateAndEmit = useCallback(
    (inputVal: string, isForce = false) => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }

      if (inputVal === "") {
        if (isForce) {
          setInputValue(value.toString());
          isDirtyRef.current = false;
        }
        return;
      }

      const newValue = parseInt(inputVal, 10);
      if (isNaN(newValue)) {
        // Sinal isolado ou entrada inválida: restaura valor anterior sem emitir
        if (isForce) {
          setInputValue(value.toString());
          isDirtyRef.current = false;
        }
        return;
      }

      // Para limites extremos de atributos/perícias: rejeita inteiros inseguros
      if (
        limits.MIN_VALUE === Number.MIN_SAFE_INTEGER &&
        limits.MAX_VALUE === Number.MAX_SAFE_INTEGER &&
        !Number.isSafeInteger(newValue)
      ) {
        if (isForce) {
          setInputValue(value.toString());
          isDirtyRef.current = false;
        }
        return;
      }

      const clampedValue = Math.max(
        limits.MIN_VALUE,
        Math.min(limits.MAX_VALUE, newValue),
      );

      // Validação FINAL do candidato (ex: soma base+bonus) antes de emitir
      if (validateCandidate) {
        const result = validateCandidate(clampedValue, value);
        if (!result.valid) {
          // Rejeita: restaura input ao último valor válido em qualquer caminho
          setInputValue(value.toString());
          rejectedCandidateRef.current = !isForce;
          if (isForce) {
            isDirtyRef.current = false;
          }
          return;
        }
      }

      setValue(clampedValue);
      setInputValue(inputVal); // Mantém o que o usuário digitou (ex: "05") até o blur

      if (clampedValue !== lastEmittedValueRef.current || isForce) {
        lastEmittedValueRef.current = clampedValue;
        onChange?.(clampedValue);
      }

      if (isForce) {
        setInputValue(clampedValue.toString());
        isDirtyRef.current = false;
      }
    },
    [value, onChange, limits, validateCandidate],
  );

  const handleChange = useCallback(
    (inputVal: string) => {
      if (disabled) return;

      // Permitir números negativos, positivos, vazio ou sinal isolado
      if (inputVal === "" || inputVal === "-" || /^-?\d+$/.test(inputVal)) {
        setInputValue(inputVal);
        isDirtyRef.current = true;
        rejectedCandidateRef.current = false;

        // Debounce para salvar automaticamente enquanto digita
        if (timeoutRef.current) clearTimeout(timeoutRef.current);
        timeoutRef.current = setTimeout(() => {
          validateAndEmit(inputVal);
        }, debounceMs);
      }
    },
    [disabled, validateAndEmit, debounceMs],
  );

  const handleBlur = useCallback(() => {
    if (disabled) return;
    if (rejectedCandidateRef.current) {
      rejectedCandidateRef.current = false;
      setInputValue(value.toString());
      isDirtyRef.current = false;
      return;
    }
    validateAndEmit(inputValue, true);
  }, [inputValue, value, disabled, validateAndEmit]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (disabled) return;
      if (e.key === "Enter") {
        if (!rejectedCandidateRef.current) {
          validateAndEmit(inputValue, true);
        }
        (e.target as HTMLInputElement).blur();
      } else if (e.key === "Escape") {
        setInputValue(value.toString());
        isDirtyRef.current = false;
        rejectedCandidateRef.current = false;
        if (timeoutRef.current) clearTimeout(timeoutRef.current);
        (e.target as HTMLInputElement).blur();
      }
    },
    [inputValue, value, disabled, validateAndEmit],
  );

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  return {
    value,
    inputValue,
    handleChange,
    handleBlur,
    handleKeyDown,
    resetToAccepted,
  };
}
