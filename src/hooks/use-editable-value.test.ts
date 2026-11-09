import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useEditableValue } from "./use-editable-value";

// @vitest-environment jsdom

function setupHook(options: {
  initialValue?: number;
  customLimits?: { MIN_VALUE?: number; MAX_VALUE?: number };
  onChange?: (value: number) => void;
  disabled?: boolean;
} = {}) {
  const onChange = options.onChange ?? vi.fn();
  const { result } = renderHook(() =>
    useEditableValue(
      options.initialValue ?? 0,
      onChange,
      options.disabled ?? false,
      options.customLimits,
    ),
  );
  return { result, onChange };
}

describe("useEditableValue hook behavior", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("input validation", () => {
    it("allows positive integers", () => {
      const { result } = setupHook({ initialValue: 5 });
      act(() => {
        result.current.handleChange("10");
      });
      expect(result.current.inputValue).toBe("10");
    });

    it("allows negative integers", () => {
      const { result } = setupHook({ initialValue: 0 });
      act(() => {
        result.current.handleChange("-2");
      });
      expect(result.current.inputValue).toBe("-2");
    });

    it("allows empty string", () => {
      const { result } = setupHook({ initialValue: 5 });
      act(() => {
        result.current.handleChange("");
      });
      expect(result.current.inputValue).toBe("");
    });

    it("rejects non-numeric input", () => {
      const { result } = setupHook({ initialValue: 5 });
      act(() => {
        result.current.handleChange("abc");
      });
      expect(result.current.inputValue).toBe("5");
    });

    it("rejects decimal input", () => {
      const { result } = setupHook({ initialValue: 5 });
      act(() => {
        result.current.handleChange("3.14");
      });
      expect(result.current.inputValue).toBe("5");
    });

    it("rejects mixed input", () => {
      const { result } = setupHook({ initialValue: 5 });
      act(() => {
        result.current.handleChange("12a3");
      });
      expect(result.current.inputValue).toBe("5");
    });
  });

  describe("boundary validation (default limits -5..20)", () => {
    it("clamps value below -5 to -5 on blur", () => {
      const onChange = vi.fn();
      const { result } = setupHook({ initialValue: 0, onChange });
      act(() => {
        result.current.handleChange("-10");
        result.current.handleBlur();
      });
      expect(onChange).toHaveBeenCalledWith(-5);
      expect(result.current.value).toBe(-5);
    });

    it("clamps value above 20 to 20 on blur", () => {
      const onChange = vi.fn();
      const { result } = setupHook({ initialValue: 10, onChange });
      act(() => {
        result.current.handleChange("25");
        result.current.handleBlur();
      });
      expect(onChange).toHaveBeenCalledWith(20);
      expect(result.current.value).toBe(20);
    });

    it("accepts -5 as valid minimum", () => {
      const onChange = vi.fn();
      const { result } = setupHook({ initialValue: 0, onChange });
      act(() => {
        result.current.handleChange("-5");
        result.current.handleBlur();
      });
      expect(onChange).toHaveBeenCalledWith(-5);
      expect(result.current.value).toBe(-5);
    });

    it("accepts 20 as valid maximum", () => {
      const onChange = vi.fn();
      const { result } = setupHook({ initialValue: 10, onChange });
      act(() => {
        result.current.handleChange("20");
        result.current.handleBlur();
      });
      expect(onChange).toHaveBeenCalledWith(20);
      expect(result.current.value).toBe(20);
    });
  });

  describe("custom limits for attributes (-5..20)", () => {
    it("accepts negative values for attributes", () => {
      const onChange = vi.fn();
      const { result } = setupHook({
        initialValue: 0,
        onChange,
        customLimits: { MIN_VALUE: -5, MAX_VALUE: 20 },
      });
      act(() => {
        result.current.handleChange("-3");
        result.current.handleBlur();
      });
      expect(onChange).toHaveBeenCalledWith(-3);
      expect(result.current.value).toBe(-3);
    });

    it("clamps below -5 for attributes", () => {
      const onChange = vi.fn();
      const { result } = setupHook({
        initialValue: 0,
        onChange,
        customLimits: { MIN_VALUE: -5, MAX_VALUE: 20 },
      });
      act(() => {
        result.current.handleChange("-10");
        result.current.handleBlur();
      });
      expect(onChange).toHaveBeenCalledWith(-5);
      expect(result.current.value).toBe(-5);
    });

    it("clamps above 20 for attributes", () => {
      const onChange = vi.fn();
      const { result } = setupHook({
        initialValue: 10,
        onChange,
        customLimits: { MIN_VALUE: -5, MAX_VALUE: 20 },
      });
      act(() => {
        result.current.handleChange("25");
        result.current.handleBlur();
      });
      expect(onChange).toHaveBeenCalledWith(20);
      expect(result.current.value).toBe(20);
    });
  });

  describe("custom limits for skill value (0..9999)", () => {
    it("clamps negative to 0 for skill value", () => {
      const onChange = vi.fn();
      const { result } = setupHook({
        initialValue: 5,
        onChange,
        customLimits: { MIN_VALUE: 0, MAX_VALUE: 9999 },
      });
      act(() => {
        result.current.handleChange("-1");
        result.current.handleBlur();
      });
      expect(onChange).toHaveBeenCalledWith(0);
      expect(result.current.value).toBe(0);
    });

    it("clamps above 9999 for skill value", () => {
      const onChange = vi.fn();
      const { result } = setupHook({
        initialValue: 5000,
        onChange,
        customLimits: { MIN_VALUE: 0, MAX_VALUE: 9999 },
      });
      act(() => {
        result.current.handleChange("15000");
        result.current.handleBlur();
      });
      expect(onChange).toHaveBeenCalledWith(9999);
      expect(result.current.value).toBe(9999);
    });
  });

  describe("custom limits for skill others (-9999..9999)", () => {
    it("accepts negative values for skill others", () => {
      const onChange = vi.fn();
      const { result } = setupHook({
        initialValue: 0,
        onChange,
        customLimits: { MIN_VALUE: -9999, MAX_VALUE: 9999 },
      });
      act(() => {
        result.current.handleChange("-5000");
        result.current.handleBlur();
      });
      expect(onChange).toHaveBeenCalledWith(-5000);
      expect(result.current.value).toBe(-5000);
    });

    it("clamps below -9999 for skill others", () => {
      const onChange = vi.fn();
      const { result } = setupHook({
        initialValue: 0,
        onChange,
        customLimits: { MIN_VALUE: -9999, MAX_VALUE: 9999 },
      });
      act(() => {
        result.current.handleChange("-15000");
        result.current.handleBlur();
      });
      expect(onChange).toHaveBeenCalledWith(-9999);
      expect(result.current.value).toBe(-9999);
    });

    it("clamps above 9999 for skill others", () => {
      const onChange = vi.fn();
      const { result } = setupHook({
        initialValue: 0,
        onChange,
        customLimits: { MIN_VALUE: -9999, MAX_VALUE: 9999 },
      });
      act(() => {
        result.current.handleChange("15000");
        result.current.handleBlur();
      });
      expect(onChange).toHaveBeenCalledWith(9999);
      expect(result.current.value).toBe(9999);
    });
  });

  describe("debounced emission", () => {
    it("emits after debounce timeout", () => {
      const onChange = vi.fn();
      const { result } = setupHook({ initialValue: 0, onChange, debounceMs: 500 });
      act(() => {
        result.current.handleChange("10");
      });
      expect(onChange).not.toHaveBeenCalled();

      act(() => {
        vi.advanceTimersByTime(500);
      });
      expect(onChange).toHaveBeenCalledWith(10);
    });

    it("does not emit if disabled", () => {
      const onChange = vi.fn();
      const { result } = renderHook(() =>
        useEditableValue(0, onChange, true),
      );
      act(() => {
        result.current.handleChange("10");
      });
      act(() => {
        vi.advanceTimersByTime(500);
      });
      expect(onChange).not.toHaveBeenCalled();
    });

    it("force emits on blur", () => {
      const onChange = vi.fn();
      const { result } = setupHook({ initialValue: 5, onChange });
      act(() => {
        result.current.handleChange("10");
        result.current.handleBlur();
      });
      expect(onChange).toHaveBeenCalledWith(10);
    });
  });

  describe("external value sync", () => {
    it("syncs to external initialValue when not dirty", () => {
      const { result, rerender } = renderHook(
        ({ initialValue }) => useEditableValue(initialValue),
        { initialProps: { initialValue: 5 } },
      );
      expect(result.current.value).toBe(5);

      rerender({ initialValue: 10 });
      expect(result.current.value).toBe(10);
    });

    it("does not sync when dirty", () => {
      const { result, rerender } = renderHook(
        ({ initialValue }) => useEditableValue(initialValue),
        { initialProps: { initialValue: 5 } },
      );
      act(() => {
        result.current.handleChange("7");
      });
      expect(result.current.value).toBe(7);

      rerender({ initialValue: 10 });
      expect(result.current.value).toBe(7);
    });
  });

  describe("onDirty callback", () => {
    it("calls onDirty when input changes", () => {
      const onDirty = vi.fn();
      const { result } = renderHook(() =>
        useEditableValue(5, vi.fn(), false, undefined, onDirty),
      );
      act(() => {
        result.current.handleChange("10");
      });
      expect(onDirty).toHaveBeenCalled();
    });
  });
});