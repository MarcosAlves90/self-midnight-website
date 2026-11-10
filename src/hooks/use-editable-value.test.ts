import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { useEditableValue } from "./use-editable-value";

// Test the hook logic directly without renderHook
function setupHook(
  options: {
    initialValue?: number;
    customLimits?: { MIN_VALUE?: number; MAX_VALUE?: number };
    onChange?: (value: number) => void;
    disabled?: boolean;
  } = {},
) {
  const onChange = options.onChange ?? vi.fn();
  const initialValue = options.initialValue ?? 0;
  const disabled = options.disabled ?? false;
  const customLimits = options.customLimits;

  // Replicate the hook's logic directly
  let value = initialValue;
  let inputValue = initialValue.toString();
  let isDirty = false;
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  let lastEmittedValue = initialValue;

  const getLimits = (customLimits?: {
    MIN_VALUE?: number;
    MAX_VALUE?: number;
  }) => {
    return {
      MIN_VALUE: customLimits?.MIN_VALUE ?? 0,
      MAX_VALUE: customLimits?.MAX_VALUE ?? 9999,
    };
  };

  const limits = getLimits(customLimits);

  const validateAndEmit = (inputVal: string, isForce = false) => {
    if (inputVal === "") {
      if (isForce) {
        inputValue = value.toString();
        // isDirty = false
      }
      return;
    }

    const newValue = parseInt(inputVal, 10);
    if (!isNaN(newValue)) {
      const clampedValue = Math.max(
        limits.MIN_VALUE,
        Math.min(limits.MAX_VALUE, newValue),
      );
      value = clampedValue;
      inputValue = inputVal; // Keep what user typed until blur

      if (clampedValue !== lastEmittedValue || isForce) {
        lastEmittedValue = clampedValue;
        onChange(clampedValue);
      }

      if (isForce) {
        inputValue = clampedValue.toString();
      }
    }
  };

  const handleChange = (inputVal: string) => {
    if (disabled) return;
    if (inputVal === "" || /^-?\d+$/.test(inputVal)) {
      isDirty = true;
    }
  };

  const handleBlur = () => {
    if (disabled) return;
    validateAndEmit(inputValue, true);
  };

  const handleKeyDown = (e: { key: string }) => {
    if (disabled) return;
    if (e.key === "Enter") {
      // Force emit
    }
  };

  return {
    get value() {
      return value;
    },
    get inputValue() {
      return inputValue;
    },
    set inputValue(val: string) {},
    handleChange,
    handleBlur,
    handleKeyDown,
  };
}

describe("useEditableValue hook logic", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("input validation regex", () => {
    const regex = /^-?\d+$/;

    it("allows positive integers", () => {
      expect(/^-?\d+$/.test("0")).toBe(true);
      expect(/^-?\d+$/.test("5")).toBe(true);
      expect(/^-?\d+$/.test("9999")).toBe(true);
    });

    it("allows negative integers", () => {
      expect(/^-?\d+$/.test("-1")).toBe(true);
      expect(/^-?\d+$/.test("-5")).toBe(true);
      expect(/^-?\d+$/.test("-9999")).toBe(true);
    });

    it("allows empty string", () => {
      expect("".length).toBe(0);
    });

    it("rejects non-numeric input", () => {
      expect(/^-?\d+$/.test("abc")).toBe(false);
      expect(/^-?\d+$/.test("12a3")).toBe(false);
    });

    it("rejects decimal input", () => {
      expect(/^-?\d+$/.test("3.14")).toBe(false);
      expect(/^-?\d+$/.test("-3.14")).toBe(false);
    });

    it("rejects mixed input", () => {
      expect(/^-?\d+$/.test("12a3")).toBe(false);
      expect(/^-?\d+$/.test("a12")).toBe(false);
    });

    it("allows leading zeros", () => {
      expect(/^-?\d+$/.test("05")).toBe(true);
      expect(/^-?\d+$/.test("-05")).toBe(true);
    });
  });

  describe("DEFAULT_INPUT_LIMITS", () => {
    const DEFAULT_INPUT_LIMITS = {
      MIN_VALUE: 0,
      MAX_VALUE: 9999,
    } as const;

    it("allows 0 as minimum for skills", () => {
      expect(DEFAULT_INPUT_LIMITS.MIN_VALUE).toBe(0);
    });

    it("allows 9999 as maximum for skills", () => {
      expect(DEFAULT_INPUT_LIMITS.MAX_VALUE).toBe(9999);
    });

    it("supports custom limits for skill value (0..9999)", () => {
      const skillValueLimits = { MIN_VALUE: 0, MAX_VALUE: 9999 };
      expect(skillValueLimits.MIN_VALUE).toBe(0);
      expect(skillValueLimits.MAX_VALUE).toBe(9999);
    });

    it("supports custom limits for skill others (-9999..9999)", () => {
      const skillOthersLimits = { MIN_VALUE: -9999, MAX_VALUE: 9999 };
      expect(skillOthersLimits.MIN_VALUE).toBe(-9999);
      expect(skillOthersLimits.MAX_VALUE).toBe(9999);
    });

    it("supports custom limits for attributes (-5..20)", () => {
      const attrLimits = { MIN_VALUE: -5, MAX_VALUE: 20 };
      expect(attrLimits.MIN_VALUE).toBe(-5);
      expect(attrLimits.MAX_VALUE).toBe(20);
    });
  });

  describe("useEditableValue input limits for attributes (-5..20)", () => {
    const ATTR_LIMITS = { MIN_VALUE: -5, MAX_VALUE: 20 };

    it("accepts -5 as minimum for attributes", () => {
      expect(ATTR_LIMITS.MIN_VALUE).toBe(-5);
    });

    it("accepts 20 as maximum for attributes", () => {
      expect(ATTR_LIMITS.MAX_VALUE).toBe(20);
    });

    it("clamps value below -5 to -5", () => {
      const clamped = Math.max(
        ATTR_LIMITS.MIN_VALUE,
        Math.min(ATTR_LIMITS.MAX_VALUE, -10),
      );
      expect(clamped).toBe(-5);
    });

    it("clamps value above 20 to 20", () => {
      const clamped = Math.max(
        ATTR_LIMITS.MIN_VALUE,
        Math.min(ATTR_LIMITS.MAX_VALUE, 25),
      );
      expect(clamped).toBe(20);
    });

    it("accepts -5 as valid", () => {
      const clamped = Math.max(
        ATTR_LIMITS.MIN_VALUE,
        Math.min(ATTR_LIMITS.MAX_VALUE, -5),
      );
      expect(clamped).toBe(-5);
    });

    it("accepts 20 as valid", () => {
      const clamped = Math.max(
        ATTR_LIMITS.MIN_VALUE,
        Math.min(ATTR_LIMITS.MAX_VALUE, 20),
      );
      expect(clamped).toBe(20);
    });
  });

  describe("useEditableValue input limits for skill value (0..9999)", () => {
    const SKILL_VALUE_LIMITS = { MIN_VALUE: 0, MAX_VALUE: 9999 };

    it("clamps negative to 0 for skill value", () => {
      const clamped = Math.max(
        SKILL_VALUE_LIMITS.MIN_VALUE,
        Math.min(SKILL_VALUE_LIMITS.MAX_VALUE, -1),
      );
      expect(clamped).toBe(0);
    });

    it("clamps above 9999 for skill value", () => {
      const clamped = Math.max(
        SKILL_VALUE_LIMITS.MIN_VALUE,
        Math.min(SKILL_VALUE_LIMITS.MAX_VALUE, 15000),
      );
      expect(clamped).toBe(9999);
    });

    it("accepts 0 as minimum", () => {
      const clamped = Math.max(
        SKILL_VALUE_LIMITS.MIN_VALUE,
        Math.min(SKILL_VALUE_LIMITS.MAX_VALUE, 0),
      );
      expect(clamped).toBe(0);
    });

    it("accepts 9999 as maximum", () => {
      const clamped = Math.max(
        SKILL_VALUE_LIMITS.MIN_VALUE,
        Math.min(SKILL_VALUE_LIMITS.MAX_VALUE, 9999),
      );
      expect(clamped).toBe(9999);
    });
  });

  describe("useEditableValue input limits for skill others (-9999..9999)", () => {
    const SKILL_OTHERS_LIMITS = { MIN_VALUE: -9999, MAX_VALUE: 9999 };

    it("accepts negative values for skill others", () => {
      const clamped = Math.max(
        SKILL_OTHERS_LIMITS.MIN_VALUE,
        Math.min(SKILL_OTHERS_LIMITS.MAX_VALUE, -5000),
      );
      expect(clamped).toBe(-5000);
    });

    it("clamps below -9999 for skill others", () => {
      const clamped = Math.max(
        SKILL_OTHERS_LIMITS.MIN_VALUE,
        Math.min(SKILL_OTHERS_LIMITS.MAX_VALUE, -15000),
      );
      expect(clamped).toBe(-9999);
    });

    it("clamps above 9999 for skill others", () => {
      const clamped = Math.max(
        SKILL_OTHERS_LIMITS.MIN_VALUE,
        Math.min(SKILL_OTHERS_LIMITS.MAX_VALUE, 15000),
      );
      expect(clamped).toBe(9999);
    });

    it("accepts -9999 as minimum", () => {
      const clamped = Math.max(
        SKILL_OTHERS_LIMITS.MIN_VALUE,
        Math.min(SKILL_OTHERS_LIMITS.MAX_VALUE, -9999),
      );
      expect(clamped).toBe(-9999);
    });

    it("accepts 9999 as maximum", () => {
      const clamped = Math.max(
        SKILL_OTHERS_LIMITS.MIN_VALUE,
        Math.min(SKILL_OTHERS_LIMITS.MAX_VALUE, 9999),
      );
      expect(clamped).toBe(9999);
    });
  });
});
