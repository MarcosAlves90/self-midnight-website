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
  // Snapshot recebido externamente enquanto o rascunho está ativo; é aplicado
  // apenas no blur quando não houver compromisso local mais recente.
  const pendingSnapshotRef = useRef<number | null>(null);
  // Blur triggers caused by Escape cancellation must be suppressed from
  // calling validateAndEmit / onChange / autosave.
  const escapeCancelRef = useRef(false);

  // Sincroniza com valor externo apenas se não houver edição local ativa.
  // A condição estrita com `&&` evita falsa positividade quando o pai ainda não
  // re-renderizou com o novo initialValue após aceitação local.
  // Durante um rascunho, guarda o snapshot externo mais recente para resolver no blur.
  useEffect(() => {
    if (!isDirtyRef.current) {
      if (initialValue !== lastEmittedValueRef.current) {
        const id = setTimeout(() => {
          setValue(initialValue);
          setInputValue(initialValue.toString());
          lastEmittedValueRef.current = initialValue;
        }, 0);
        return () => clearTimeout(id);
      }
    } else {
      pendingSnapshotRef.current = initialValue;
    }
  }, [initialValue]);

  // Restaura estado interno para o valoraceito externamente. Usado quando o
  // contexto rejeita uma mudança (último valor emitido ≠ initialValue atual).
  const resetToAccepted = useCallback(() => {
    setValue(initialValue);
    setInputValue(initialValue.toString());
    isDirtyRef.current = false;
    rejectedCandidateRef.current = false;
    pendingSnapshotRef.current = null;
    lastEmittedValueRef.current = initialValue;
  }, [initialValue]);

  const restoreAcceptedValue = useCallback(() => {
    const pendingSnapshot = pendingSnapshotRef.current;
    pendingSnapshotRef.current = null;

    if (pendingSnapshot !== null) {
      setValue(pendingSnapshot);
      setInputValue(pendingSnapshot.toString());
      lastEmittedValueRef.current = pendingSnapshot;
    } else {
      setInputValue(value.toString());
    }

    isDirtyRef.current = false;
    rejectedCandidateRef.current = false;
  }, [value]);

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
        return false;
      }

      const newValue = parseInt(inputVal, 10);
      if (isNaN(newValue)) {
        // Sinal isolado ou entrada inválida: restaura valor anterior sem emitir
        if (isForce) {
          setInputValue(value.toString());
          isDirtyRef.current = false;
        }
        return false;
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
        return false;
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
          return false;
        }
      }

      setValue(clampedValue);
      setInputValue(inputVal); // Mantém o que o usuário digitou (ex: "05") até o blur

      if (clampedValue !== lastEmittedValueRef.current || isForce) {
        lastEmittedValueRef.current = clampedValue;
        onChange?.(clampedValue);
      }
      pendingSnapshotRef.current = null;

      if (isForce) {
        setInputValue(clampedValue.toString());
        isDirtyRef.current = false;
      }
      return true;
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
    // Blur caused by Escape cancellation — suppress normal validation/emit.
    if (escapeCancelRef.current) {
      escapeCancelRef.current = false;
      return;
    }
    if (rejectedCandidateRef.current) {
      restoreAcceptedValue();
      return;
    }
    if (!validateAndEmit(inputValue, true)) {
      restoreAcceptedValue();
    }
  }, [inputValue, disabled, restoreAcceptedValue, validateAndEmit]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (disabled) return;
      if (e.key === "Enter") {
        if (!rejectedCandidateRef.current) {
          validateAndEmit(inputValue, true);
        }
        (e.target as HTMLInputElement).blur();
      } else if (e.key === "Escape") {
        restoreAcceptedValue();
        isDirtyRef.current = false;
        if (timeoutRef.current) {
          clearTimeout(timeoutRef.current);
          timeoutRef.current = null;
        }
        const target = e.target as HTMLInputElement;
        escapeCancelRef.current = true;
        try {
          target.blur();
        } finally {
          escapeCancelRef.current = false;
        }
      }
    },
    [inputValue, disabled, validateAndEmit, restoreAcceptedValue],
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
