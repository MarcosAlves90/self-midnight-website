// @vitest-environment jsdom
import { useRef, useState } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { TabletopApplicationNavigation } from "./tabletop-application-navigation";
import { TabletopInlineTextEditor } from "./tabletop-inline-text-editor";
import { SidebarProvider } from "@/components/ui/sidebar";

vi.hoisted(() => {
  Object.defineProperty(globalThis, "navigator", {
    value: { ...globalThis.navigator, userAgent: "Node.js/26" },
    configurable: true,
  });
});

afterEach(cleanup);

const exit = () => screen.getByRole("button", { name: "Voltar à lista de mesas" });
function Workbench({ leave, commit, active = true, busy = false, closeAfterWrite = false }: {
  leave: () => void; commit: () => Promise<unknown>; active?: boolean; busy?: boolean; closeAfterWrite?: boolean;
}) {
  const [editorOpen, setEditorOpen] = useState(true);
  const workspace = useRef<HTMLElement>(null);
  return <section ref={workspace} data-encounter-workspace>
    <TabletopApplicationNavigation workspace={workspace} onReturn={leave} busy={busy} />
    {editorOpen && <TabletopInlineTextEditor label="Rascunho" fieldLabel="Texto da mesa" saveLabel="Salvar"
      initialStyle={undefined} anchor={{ x: 0, y: 0 }} close={() => { if (closeAfterWrite) setEditorOpen(false); }}
      view={{ originX: 0, originY: 0, cellSize: 24 }} active={active} stale={false}
      maxLength={100} parseText={(s) => s.trim() || null} sameStyle={() => true}
      commit={commit} fieldSize={() => ({ width: 160, height: 80 })} />}
  </section>;
}

it("reuses the real dashboard sidebar and returns on a clean table without a prompt", () => {
  const leave = vi.fn();
  vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({
    matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn(),
  }));
  try {
    render(<SidebarProvider defaultOpen={false}><Workbench leave={leave} commit={vi.fn()} /></SidebarProvider>);
    const menu = screen.getByRole("button", { name: "Mostrar ou ocultar menu" });
    expect(menu.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(menu);
    expect(menu.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(exit());
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(leave).toHaveBeenCalledOnce();
  } finally { vi.unstubAllGlobals(); }
});

it("does not outside-save when declining an exit, refocuses the dirty draft and allows discard only explicitly", async () => {
  const leave = vi.fn(), commit = vi.fn(async () => {});
  render(<Workbench leave={leave} commit={commit} />);
  const field = screen.getByRole("textbox", { name: "Texto da mesa" });
  fireEvent.change(field, { target: { value: "Rascunho não salvo" } });
  fireEvent.pointerDown(exit(), { button: 0 });
  fireEvent.click(exit());
  expect(await screen.findByRole("alertdialog")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Continuar na mesa" }));
  await waitFor(() => expect(document.activeElement).toBe(field));
  expect((field as HTMLTextAreaElement).value).toBe("Rascunho não salvo");
  expect(commit).not.toHaveBeenCalled();
  expect(leave).not.toHaveBeenCalled();
  fireEvent.click(exit());
  fireEvent.click(await screen.findByRole("button", { name: "Voltar sem salvar" }));
  expect(leave).toHaveBeenCalledOnce();
  expect(commit).not.toHaveBeenCalled();
});

it("protects a parked draft and does not let a pending write get abandoned", async () => {
  const leave = vi.fn(), commit = vi.fn(async () => {});
  const { rerender } = render(<Workbench leave={leave} commit={commit} />);
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Rascunho em outra ferramenta" } });
  rerender(<Workbench leave={leave} commit={commit} active={false} />);
  fireEvent.click(exit());
  expect(await screen.findByText("Voltar sem salvar o rascunho?")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Continuar na mesa" }));
  rerender(<Workbench leave={leave} commit={commit} active={false} busy />);
  fireEvent.click(exit());
  expect(await screen.findByText("Ainda há uma ação em andamento")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Voltar sem salvar" })).toBeNull();
  expect(leave).not.toHaveBeenCalled();
});

it("blocks exit while the actual inline write is pending, without aborting it", async () => {
  const leave = vi.fn();
  let finish!: () => void;
  const held = new Promise<void>((resolve) => { finish = resolve; });
  const commit = vi.fn(() => held);
  render(<Workbench leave={leave} commit={commit} closeAfterWrite />);
  const field = screen.getByRole("textbox");
  fireEvent.change(field, { target: { value: "Salvando rascunho" } });
  fireEvent.keyDown(field, { key: "Enter", ctrlKey: true });
  expect(commit).toHaveBeenCalledOnce();
  fireEvent.click(exit());
  expect(await screen.findByText("Ainda há uma ação em andamento")).toBeTruthy();
  expect((commit.mock.calls as unknown[][])[0][2]).toMatchObject({ aborted: false });
  expect(leave).not.toHaveBeenCalled();
  await act(async () => finish());
  expect(screen.queryByRole("textbox")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Continuar na mesa" }));
  await waitFor(() => expect(document.activeElement).toBe(exit()));
});
