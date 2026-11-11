/**
 * @vitest-environment jsdom
 */
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

// vi.hoisted runs before @testing-library/react import, so navigator.userAgent
// is set as a plain string before vitest.setup.ts redefines navigator and the
// spread loses the non-enumerable getter. Locks are preserved via the setup.
vi.hoisted(() => {
  const originalNavigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: {
      ...originalNavigator,
      userAgent: "Node.js/26",
      get locks() {
        return originalNavigator.locks;
      },
    },
    configurable: true,
  });
});

import { renderHook, act } from "@testing-library/react";
import { useEditableValue } from "./use-editable-value";

describe("useEditableValue integration tests (REAL hook)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("HANDLE_SIGN_REAL_HOOK: inputValue === '-' immediately after handleChange('-') before blur; blur restores 0 without emitting", async () => {
    const onChange = vi.fn();
    const { result } = renderHook(() =>
      useEditableValue(0, onChange, false, { MIN_VALUE: -5, MAX_VALUE: 20 }),
    );

    act(() => {
      result.current.handleChange("-");
    });
    expect(result.current.inputValue).toBe("-");
    expect(onChange).not.toHaveBeenCalled();

    act(() => {
      result.current.handleBlur();
    });
    expect(onChange).not.toHaveBeenCalled();
    expect(result.current.value).toBe(0);
    expect(result.current.inputValue).toBe("0");
  });

  it("typing '-2' then blur in separate acts emits -2", async () => {
    const onChange = vi.fn();
    const { result } = renderHook(() =>
      useEditableValue(0, onChange, false, { MIN_VALUE: -5, MAX_VALUE: 20 }),
    );

    act(() => {
      result.current.handleChange("-2");
    });
    act(() => {
      result.current.handleBlur();
    });
    expect(onChange).toHaveBeenCalledWith(-2);
    expect(result.current.value).toBe(-2);
    expect(result.current.inputValue).toBe("-2");
  });

  it("limits min=-5: value '-10' then blur in separate acts emits -5", async () => {
    const onChange = vi.fn();
    const { result } = renderHook(() =>
      useEditableValue(0, onChange, false, { MIN_VALUE: -5, MAX_VALUE: 20 }),
    );

    act(() => {
      result.current.handleChange("-10");
    });
    act(() => {
      result.current.handleBlur();
    });
    expect(onChange).toHaveBeenCalledWith(-5);
    expect(result.current.value).toBe(-5);
    expect(result.current.inputValue).toBe("-5");
  });

  it("default limits: negative value '-3' then blur clamps to 0", async () => {
    const onChange = vi.fn();
    const { result } = renderHook(() => useEditableValue(0, onChange));

    act(() => {
      result.current.handleChange("-3");
    });
    act(() => {
      result.current.handleBlur();
    });
    expect(onChange).toHaveBeenCalledWith(0);
    expect(result.current.value).toBe(0);
    expect(result.current.inputValue).toBe("0");
  });

  it("default limits: positive value '5' then blur emits 5", async () => {
    const onChange = vi.fn();
    const { result } = renderHook(() => useEditableValue(0, onChange));

    act(() => {
      result.current.handleChange("5");
    });
    act(() => {
      result.current.handleBlur();
    });
    expect(onChange).toHaveBeenCalledWith(5);
    expect(result.current.value).toBe(5);
    expect(result.current.inputValue).toBe("5");
  });

  it("Enter key: typing '7' then handleKeyDown Enter emits 7 and blurs", async () => {
    const onChange = vi.fn();
    const { result } = renderHook(() =>
      useEditableValue(0, onChange, false, { MIN_VALUE: -5, MAX_VALUE: 20 }),
    );

    act(() => {
      result.current.handleChange("7");
    });
    act(() => {
      result.current.handleKeyDown({
        key: "Enter",
        target: { blur: vi.fn() },
      } as unknown as React.KeyboardEvent<HTMLInputElement>);
    });
    expect(onChange).toHaveBeenCalledWith(7);
    expect(result.current.value).toBe(7);
    expect(result.current.inputValue).toBe("7");
  });

  it("Escape key: typing '9' then handleKeyDown Escape restores initialValue and does not emit", async () => {
    const onChange = vi.fn();
    const { result } = renderHook(() =>
      useEditableValue(0, onChange, false, { MIN_VALUE: -5, MAX_VALUE: 20 }),
    );

    act(() => {
      result.current.handleChange("9");
    });
    act(() => {
      result.current.handleKeyDown({
        key: "Escape",
        target: { blur: vi.fn() },
      } as unknown as React.KeyboardEvent<HTMLInputElement>);
    });
    expect(onChange).not.toHaveBeenCalled();
    expect(result.current.value).toBe(0);
    expect(result.current.inputValue).toBe("0");
  });

  it("invalid draft restores the last local commit when the prop remains stale", async () => {
    const onChange = vi.fn();
    const { result } = renderHook(() => useEditableValue(0, onChange));

    act(() => {
      result.current.handleChange("5");
      vi.advanceTimersByTime(500);
    });
    expect(result.current.value).toBe(5);
    expect(result.current.inputValue).toBe("5");
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(5);

    act(() => {
      result.current.handleChange("-");
    });
    act(() => {
      result.current.handleBlur();
    });
    expect(result.current.value).toBe(5);
    expect(result.current.inputValue).toBe("5");
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(5);
  });

  it("controlled prop changes during active draft: rerender preserves draft, blur commits original draft value", async () => {
    const onChange = vi.fn();
    const { result, rerender } = renderHook(
      ({ initial }) => useEditableValue(initial, onChange),
      { initialProps: { initial: 0 } },
    );

    act(() => {
      result.current.handleChange("5");
    });
    // Do NOT advance timers — draft remains pending

    rerender({ initial: 7 });
    expect(result.current.inputValue).toBe("5");

    act(() => {
      result.current.handleBlur();
    });
    expect(result.current.value).toBe(5);
    expect(result.current.inputValue).toBe("5");
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(5);
  });

  it("disabled: handleChange and handleBlur do nothing", async () => {
    const onChange = vi.fn();
    const { result } = renderHook(() => useEditableValue(0, onChange, true));

    act(() => {
      result.current.handleChange("5");
    });
    expect(result.current.inputValue).toBe("0");
    act(() => {
      result.current.handleBlur();
    });
    expect(onChange).not.toHaveBeenCalled();
    expect(result.current.value).toBe(0);
  });

  it("initialValue: external initialValue 3 is reflected and blur keeps value", async () => {
    const onChange = vi.fn();
    const { result } = renderHook(() => useEditableValue(3, onChange));

    expect(result.current.value).toBe(3);
    expect(result.current.inputValue).toBe("3");
    act(() => {
      result.current.handleBlur();
    });
    expect(onChange).toHaveBeenCalledWith(3);
    expect(result.current.value).toBe(3);
    expect(result.current.inputValue).toBe("3");
  });
});

describe("UNSAFE_INTEGER_INPUT", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function makeLimits() {
    return {
      MIN_VALUE: Number.MIN_SAFE_INTEGER,
      MAX_VALUE: Number.MAX_SAFE_INTEGER,
    };
  }

  it("typing 9007199254740992 then blur does NOT emit; value/input restored", async () => {
    const onChange = vi.fn();
    const INITIAL = 0;
    const { result } = renderHook(() =>
      useEditableValue(INITIAL, onChange, false, makeLimits()),
    );

    act(() => {
      result.current.handleChange("9007199254740992");
    });
    expect(result.current.inputValue).toBe("9007199254740992");
    expect(onChange).not.toHaveBeenCalled();

    act(() => {
      result.current.handleBlur();
    });

    expect(onChange).not.toHaveBeenCalled();
    expect(result.current.value).toBe(INITIAL);
    expect(result.current.inputValue).toBe(INITIAL.toString());
  });

  it("typing 9007199254740993 then blur does NOT emit; value/input restored", async () => {
    const onChange = vi.fn();
    const INITIAL = 5;
    const { result } = renderHook(() =>
      useEditableValue(INITIAL, onChange, false, makeLimits()),
    );

    act(() => {
      result.current.handleChange("9007199254740993");
    });
    expect(result.current.inputValue).toBe("9007199254740993");
    expect(onChange).not.toHaveBeenCalled();

    act(() => {
      result.current.handleBlur();
    });

    expect(onChange).not.toHaveBeenCalled();
    expect(result.current.value).toBe(INITIAL);
    expect(result.current.inputValue).toBe(INITIAL.toString());
  });

  it("typing MAX_SAFE_INTEGER (9007199254740991) then blur emits exact value", async () => {
    const onChange = vi.fn();
    const INITIAL = -1;
    const { result } = renderHook(() =>
      useEditableValue(INITIAL, onChange, false, makeLimits()),
    );

    act(() => {
      result.current.handleChange("9007199254740991");
    });
    act(() => {
      result.current.handleBlur();
    });

    expect(onChange).toHaveBeenCalledWith(Number.MAX_SAFE_INTEGER);
    expect(result.current.value).toBe(Number.MAX_SAFE_INTEGER);
    expect(result.current.inputValue).toBe(Number.MAX_SAFE_INTEGER.toString());
  });

  it("with default/legitimate limits -10 clamps to -5", async () => {
    const onChange = vi.fn();
    const { result } = renderHook(() =>
      useEditableValue(0, onChange, false, {
        MIN_VALUE: -5,
        MAX_VALUE: 20,
      }),
    );

    act(() => {
      result.current.handleChange("-10");
    });
    act(() => {
      result.current.handleBlur();
    });

    expect(onChange).toHaveBeenCalledWith(-5);
    expect(result.current.value).toBe(-5);
    expect(result.current.inputValue).toBe("-5");
  });
});
