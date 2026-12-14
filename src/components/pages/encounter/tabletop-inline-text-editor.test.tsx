// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CanvasPositionDockContext } from "./tabletop-canvas-object";
import { TabletopInlineTextEditor } from "./tabletop-inline-text-editor";
import { TabletopTextEditingSurface } from "./tabletop-text-editing-surface";
import { TabletopTextFormatting } from "./tabletop-text-formatting";
import type { TabletopLabelStyle } from "@/lib/tabletop-text-style";

vi.hoisted(() => {
  Object.defineProperty(globalThis, "navigator", {
    value: { ...globalThis.navigator, userAgent: "Tabletop editor test" }, configurable: true,
  });
});
afterEach(cleanup);

describe("shared text editing ownership", () => {
  it("keeps a single draft and native range through portalled commands and layout changes", async () => {
    const dock = document.createElement("div");
    const context = document.createElement("div");
    const outside = document.createElement("button");
    document.body.append(dock, context, outside);
    const commit = vi.fn().mockResolvedValue(undefined);
    const close = vi.fn();
    const setActive = vi.fn();
    const scenario = (mobile: boolean) => <TabletopTextEditingSurface.Provider value={{ mobile, dock, setActive }}>
      <CanvasPositionDockContext.Provider value={context}>
        <TabletopInlineTextEditor<TabletopLabelStyle> active stale={false}
          original="Initial text" contextLabel="Texto · Initial text" label="Editar texto" fieldLabel="Texto" saveLabel="Salvar"
          anchor={{ x: 1, y: 1 }} view={{ originX: 0, originY: 0, cellSize: 40 }}
          initialStyle={{ fontSize: 16 }} maxLength={240} parseText={String}
          sameStyle={(a, b) => JSON.stringify(a) === JSON.stringify(b)}
          fieldSize={() => ({ width: 120, height: 48 })} renderStyle={(style, change, busy, surface) =>
            <TabletopTextFormatting style={style} change={change} busy={busy} {...surface} />}
          close={close} commit={commit} />
      </CanvasPositionDockContext.Provider>
    </TabletopTextEditingSurface.Provider>;
    try {
      const { rerender } = render(scenario(true));
      const field = screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Texto" });
      const toolbar = within(dock);
      const identity = within(context).getByRole("group", { name: "Peça selecionada: Texto · Initial text" });
      expect(setActive).toHaveBeenLastCalledWith(expect.any(String), true);
      fireEvent.change(field, { target: { value: "Edited text" } });
      field.setSelectionRange(1, 5, "backward");
      fireEvent.pointerDown(identity, { button: 0 });
      const color = toolbar.getByRole("button", { name: "Opções: Cor do texto" });
      fireEvent.pointerDown(color, { button: 0 });
      fireEvent.click(color);
      fireEvent.click(toolbar.getByRole("radio", { name: "Violeta" }));
      fireEvent.click(toolbar.getByRole("button", { name: "Opções: Alinhamento do texto" }));
      expect(toolbar.queryByRole("radio", { name: "Violeta" })).toBeNull();
      expect([field.selectionStart, field.selectionEnd, field.selectionDirection]).toEqual([1, 5, "backward"]);
      expect(commit).not.toHaveBeenCalled();
      fireEvent.keyDown(field, { key: "Escape", isComposing: true });
      expect(toolbar.getByRole("button", { name: "Centralizar" })).toBeTruthy();
      fireEvent.keyDown(field, { key: "Escape" });
      expect(toolbar.queryByRole("button", { name: "Centralizar" })).toBeNull();
      expect(close).not.toHaveBeenCalled();
      const size = toolbar.getByRole("button", { name: "Opções: Tamanho da fonte" });
      fireEvent.click(size, { detail: 1 });
      toolbar.getByRole("combobox").focus();
      expect(document.activeElement).toBe(toolbar.getByRole("combobox"));
      fireEvent.click(color, { detail: 1 });
      expect(document.activeElement).toBe(field);
      fireEvent.click(size, { detail: 1 });
      toolbar.getByRole("combobox").focus();
      rerender(scenario(false));
      await waitFor(() => expect(document.activeElement).toBe(field));
      expect(dock.childElementCount).toBe(0);
      expect(screen.getByRole("textbox")).toBe(field);
      expect([field.selectionStart, field.selectionEnd]).toEqual([1, 5]);
      screen.getByRole("combobox").focus();
      rerender(scenario(true));
      await waitFor(() => expect(document.activeElement).toBe(field));
      expect([field.selectionStart, field.selectionEnd, field.selectionDirection]).toEqual([1, 5, "backward"]);
      expect(commit).not.toHaveBeenCalled();
      outside.focus();
      rerender(scenario(false));
      rerender(scenario(true));
      expect(document.activeElement).toBe(outside);
      field.focus();
      fireEvent.click(toolbar.getByRole("button", { name: "Salvar" }));
      expect(commit).toHaveBeenCalledOnce();
      expect(commit).toHaveBeenCalledWith("Edited text", { fontSize: 16, color: "#d8b4fe" }, expect.any(AbortSignal));
      await waitFor(() => expect(close).toHaveBeenCalledWith(true, true));
    } finally {
      cleanup();
      dock.remove();
      context.remove();
      outside.remove();
    }
  });
});
