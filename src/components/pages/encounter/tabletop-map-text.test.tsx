// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { TabletopMapText } from "./tabletop-map-text";

vi.hoisted(() => {
  Object.defineProperty(globalThis, "navigator", {
    value: { ...globalThis.navigator, userAgent: "Node.js/26" },
    configurable: true,
  });
});
const request = vi.hoisted(() => vi.fn());
vi.mock("@/lib/tabletop-map-art-client", () => ({ requestMapArt: request }));
beforeEach(() => { request.mockReset(); });
afterEach(cleanup);
function acceptCreate() {
  request.mockImplementation(async (_table, { id, anchor, text, style, presentation }) =>
    Response.json({ textReceipt: { id, anchor, text, style, presentation, revision: 0 } }));
}

const view = { originX: 10, originY: 20, cellSize: 25, viewport: { width: 320, height: 600 } };
const locateSurface = () => screen.getByRole("group", { name: /Texto no mapa. Clique/ });
function mockBounds(surface: HTMLElement) {
  vi.spyOn(surface, "getBoundingClientRect").mockReturnValue({
    x: 10, y: 20, left: 10, top: 20, width: 320, height: 600, right: 330, bottom: 620, toJSON: () => ({}),
  });
}

it("opens with Enter at the viewport center, writes nothing on cancel, and restores the caller's focus", async () => {
  const stopTool = vi.fn(() => screen.getByRole("button", { name: /^Texto$/ }).focus());
  render(<><button>Texto</button><TabletopMapText tableId="board" view={view} texts={[]}
    placing editing={false} canAuthor stopTool={stopTool} select={vi.fn()} /></>);
  const surface = locateSurface();
  mockBounds(surface);
  expect(document.activeElement).toBe(surface);
  fireEvent.keyDown(surface, { key: "Enter" });
  const field = screen.getByRole("textbox", { name: "Texto do mapa" });
  expect(document.activeElement).toBe(field);
  expect(screen.queryByRole("dialog")).toBeNull();
  fireEvent.change(field, { target: { value: "Biblioteca" } });
  fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: /^Texto$/ })));
  expect(request).not.toHaveBeenCalled();
});

it("saves once with Ctrl+Enter at the exact map point and trims only on save", async () => {
  acceptCreate();
  render(<TabletopMapText tableId="board" view={view} texts={[]}
    placing editing={false} canAuthor stopTool={vi.fn()} select={vi.fn()} />);
  const surface = locateSurface();
  mockBounds(surface);
  fireEvent.click(surface, { clientX: 81, clientY: 98 });
  fireEvent.change(screen.getByRole("textbox", { name: "Texto do mapa" }), { target: { value: "  Entrada  " } });
  fireEvent.keyDown(screen.getByRole("textbox", { name: "Texto do mapa" }), { key: "Enter", ctrlKey: true });
  await waitFor(() => expect(screen.queryByRole("textbox")).toBeNull());
  expect(request).toHaveBeenCalledOnce();
  expect(request).toHaveBeenCalledWith("board", {
    type: "create-text", id: expect.any(String), anchor: { x: 2.44, y: 2.32 }, text: "Entrada", presentation: "plain", issuedAt: expect.any(Number),
  }, expect.any(AbortSignal));
});

it("renders received labels literally at the projected anchor without exposing player editing controls", () => {
  const text = "<b>Sala 1</b>";
  const { container, rerender } = render(<TabletopMapText tableId="board" view={view}
    texts={[{ id: "room", anchor: { x: 2, y: 3 }, text }]} placing={false} editing={false} canAuthor={false} stopTool={vi.fn()} select={vi.fn()} />);
  const label = screen.getByText(text);
  expect([label.style.left, label.style.top]).toEqual(["60px", "95px"]);
  expect(container.querySelector("b")).toBeNull();
  expect(screen.queryByRole("button")).toBeNull();
  rerender(<TabletopMapText tableId="board" view={{ ...view, cellSize: 40 }}
    texts={[{ id: "room", anchor: { x: 2, y: 3 }, text: "Revisado", revision: 1 }]}
    placing={false} editing={false} canAuthor={false} stopTool={vi.fn()} select={vi.fn()} />);
  const updated = screen.getByText("Revisado");
  expect([updated.style.left, updated.style.top]).toEqual(["90px", "140px"]);
});

it("discards a draft if permission or the authoring mode is lost", async () => {
  const stopTool = vi.fn();
  const scene = (placing: boolean, editing: boolean) => <TabletopMapText tableId="board" view={view} texts={[]}
    placing={placing} editing={editing} canAuthor={placing || editing} stopTool={stopTool} select={vi.fn()} />;
  const { rerender } = render(scene(true, false));
  mockBounds(locateSurface());
  fireEvent.keyDown(locateSurface(), { key: "Enter" });
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Não compartilhar" } });
  rerender(scene(false, false));
  expect(screen.queryByRole("textbox")).toBeNull();
  rerender(scene(true, false));
  mockBounds(locateSurface());
  fireEvent.keyDown(locateSurface(), { key: "Enter" });
  expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe("");
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("textbox")));
  expect(stopTool).not.toHaveBeenCalled();
  expect(request).not.toHaveBeenCalled();
});

it("keeps composition and plain Enter local; Escape and blank text never write", () => {
  const mapKeys = vi.fn();
  const stopTool = vi.fn();
  render(<div onKeyDown={mapKeys}><TabletopMapText tableId="board" view={view} texts={[]}
    placing editing={false} canAuthor stopTool={stopTool} select={vi.fn()} /></div>);
  const start = () => {
    const surface = locateSurface();
    mockBounds(surface);
    fireEvent.keyDown(surface, { key: "Enter" });
    return screen.getByRole("textbox");
  };
  let field = start();
  fireEvent.change(field, { target: { value: "漢" } });
  fireEvent.compositionStart(field);
  expect(fireEvent.keyDown(field, { key: "Enter" })).toBe(true);
  fireEvent.compositionEnd(field);
  expect(fireEvent.keyDown(field, { key: "Enter" })).toBe(true);
  expect(field).toBe(document.activeElement);
  expect(request).not.toHaveBeenCalled();
  fireEvent.keyDown(field, { key: "Escape" });
  expect(screen.queryByRole("textbox")).toBeNull();
  field = start();
  fireEvent.change(field, { target: { value: "  " } });
  fireEvent.keyDown(field, { key: "Enter", ctrlKey: true });
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(stopTool).toHaveBeenCalledTimes(2);
  expect(mapKeys).not.toHaveBeenCalled();
  expect(request).not.toHaveBeenCalled();
});

it("keeps a recoverable text draft after failure when the GM switches tools and returns", async () => {
  request.mockRejectedValueOnce(new Error("A mesa mudou; tente de novo."));
  const scene = (placing: boolean, editing: boolean, canAuthor: boolean) => <TabletopMapText tableId="board" view={view} texts={[]}
    placing={placing} editing={editing} canAuthor={canAuthor} stopTool={vi.fn()} select={vi.fn()} />;
  const { rerender } = render(scene(true, false, true));
  mockBounds(locateSurface());
  fireEvent.keyDown(locateSurface(), { key: "Enter" });
  const field = screen.getByRole("textbox");
  fireEvent.change(field, { target: { value: "Rascunho recuperável" } });
  fireEvent.keyDown(field, { key: "Enter", ctrlKey: true });
  fireEvent.keyDown(field, { key: "Enter", ctrlKey: true });
  expect((await screen.findByRole("alert")).textContent).toContain("A mesa mudou; tente de novo.");
  expect(request).toHaveBeenCalledOnce();
  rerender(scene(false, false, true));
  expect(screen.queryByRole("textbox")).toBeNull();
  rerender(scene(true, false, true));
  expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe("Rascunho recuperável");
  expect(screen.getByRole("alert").textContent).toContain("A mesa mudou; tente de novo.");
  rerender(scene(false, false, false));
  expect(screen.queryByRole("textbox")).toBeNull();
  rerender(scene(true, false, true));
  expect(screen.queryByRole("textbox")).toBeNull();
});

it("projects an existing note after zoom and preserves the draft when a newer revision arrives", async () => {
  const note = { id: "old-text", anchor: { x: 2, y: 3 }, text: "Original", revision: 2 };
  const scene = (revision: number, cellSize: number) => <TabletopMapText tableId="board"
    view={{ ...view, cellSize }} texts={[{ ...note, revision }]} placing={false} editing canAuthor
    stopTool={vi.fn()} select={vi.fn()} />;
  const { rerender } = render(scene(2, 25));
  fireEvent.contextMenu(screen.getByText("Original"));
  fireEvent.click(await screen.findByRole("menuitem", { name: "Editar texto" }));
  const editor = screen.getByRole("form", { name: "Editar texto no mapa" });
  const field = screen.getByRole("textbox");
  expect(document.activeElement).toBe(field);
  expect([editor.style.left, editor.style.top]).toEqual(["60px", "95px"]);
  fireEvent.change(field, { target: { value: "Minha alteração" } });
  rerender(scene(3, 40));
  expect([editor.style.left, editor.style.top]).toEqual(["90px", "140px"]); // toolbar clamps without moving the text frame
  expect(screen.getByRole("status").textContent).toContain("O texto mudou");
  expect((field as HTMLTextAreaElement).value).toBe("Minha alteração");
  fireEvent.keyDown(field, { key: "Enter", ctrlKey: true });
  expect(request).not.toHaveBeenCalled();
  fireEvent.keyDown(field, { key: "Escape" });
  expect(screen.queryByRole("textbox")).toBeNull();
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Selecionar e mover texto" })));
});

it("cancels rather than parking on Escape from the placement surface", () => {
  const stopTool = vi.fn();
  const scene = (placing: boolean) => <TabletopMapText tableId="board" view={view} texts={[]} placing={placing}
    editing={!placing} canAuthor stopTool={stopTool} select={vi.fn()} />;
  const { rerender } = render(scene(true));
  const start = () => {
    const surface = locateSurface();
    mockBounds(surface);
    fireEvent.keyDown(surface, { key: "Enter" });
    return screen.getByRole("textbox");
  };
  const field = start();
  fireEvent.change(field, { target: { value: "Não deve reaparecer" } });
  const surface = locateSurface();
  surface.focus();
  expect(document.activeElement).toBe(surface);
  fireEvent.keyDown(surface, { key: "Escape" });
  expect(stopTool).toHaveBeenCalledOnce();
  rerender(scene(false));
  rerender(scene(true));
  expect((start() as HTMLTextAreaElement).value).toBe("");
  expect(request).not.toHaveBeenCalled();
});

it("keeps acknowledged text at its map anchor until the manifest catches up, then never resurrects it", async () => {
  acceptCreate();
  const defaults = { tableId: "board", view, placing: true, editing: false, canAuthor: true,
    stopTool: vi.fn(), select: vi.fn() };
  const { container, rerender } = render(<TabletopMapText {...defaults} texts={[]} />);
  const surface = locateSurface();
  mockBounds(surface);
  fireEvent.click(surface, { clientX: 81, clientY: 98 });
  const field = screen.getByRole("textbox");
  fireEvent.change(field, { target: { value: "Entrada visível" } });
  fireEvent.keyDown(field, { key: "Enter", ctrlKey: true });
  const pending = await waitFor(() => {
    expect(screen.queryByRole("textbox")).toBeNull();
    const pending = container.querySelector<HTMLElement>("[data-map-pending-text]");
    expect(pending?.textContent).toBe("Entrada visível");
    return pending!;
  });
  expect([pending.style.left, pending.style.top]).toEqual(["71px", "78px"]);
  expect(pending.dataset.mapTextLabel).toBeUndefined();
  const [, create] = request.mock.calls[0];
  rerender(<TabletopMapText {...defaults} texts={[{ id: create.id, anchor: create.anchor, text: create.text, revision: 0 }]} />);
  expect(container.querySelector("[data-map-pending-text]")).toBeNull();
  expect(container.querySelectorAll("[data-map-text-label]")).toHaveLength(1);
  rerender(<TabletopMapText {...defaults} texts={[]} />);
  expect(screen.queryByText("Entrada visível")).toBeNull();
});

it("does not replay an ambiguously acknowledged create that appeared before being deleted", async () => {
  let fail!: (reason: Error) => void;
  request.mockReturnValueOnce(new Promise((_, reject) => { fail = reject; }));
  const defaults = { tableId: "board", view, placing: true, editing: false, canAuthor: true,
    stopTool: vi.fn(), select: vi.fn() };
  const { container, rerender } = render(<TabletopMapText {...defaults} texts={[]} />);
  mockBounds(locateSurface());
  fireEvent.keyDown(locateSurface(), { key: "Enter" });
  const field = screen.getByRole("textbox");
  fireEvent.change(field, { target: { value: "Confirmado antes da resposta" } });
  fireEvent.keyDown(field, { key: "Enter", ctrlKey: true });
  const [, create] = request.mock.calls[0];
  const canonical = { id: create.id, anchor: create.anchor, text: create.text, revision: 0 };
  rerender(<TabletopMapText {...defaults} texts={[canonical]} />);
  expect(container.querySelector("[data-map-text-label]")?.className).toContain("invisible");
  rerender(<TabletopMapText {...defaults} texts={[]} />);
  fail(new TypeError("Dropped response"));
  await waitFor(() => expect(screen.queryByRole("textbox")).toBeNull());
  expect(container.querySelector("[data-map-pending-text]")).toBeNull();
  expect(request).toHaveBeenCalledOnce();
});

it("does not carry acknowledged pending text to another board or a revoked author", async () => {
  acceptCreate();
  const defaults = { tableId: "board", view, placing: true, editing: false, canAuthor: true,
    stopTool: vi.fn(), select: vi.fn(), texts: [] };
  const { container, rerender } = render(<TabletopMapText {...defaults} />);
  mockBounds(locateSurface());
  fireEvent.keyDown(locateSurface(), { key: "Enter" });
  const field = screen.getByRole("textbox");
  fireEvent.change(field, { target: { value: "Privado ao escopo" } });
  fireEvent.keyDown(field, { key: "Enter", ctrlKey: true });
  await waitFor(() => expect(container.querySelector("[data-map-pending-text]")).toBeTruthy());
  rerender(<TabletopMapText {...defaults} canAuthor={false} />);
  expect(container.querySelector("[data-map-pending-text]")).toBeNull();
  rerender(<TabletopMapText {...defaults} tableId="new-board" />);
  expect(container.querySelector("[data-map-pending-text]")).toBeNull();
});


it("preserves newer draft content when its creation was already observed with different content", async () => {
  request.mockRejectedValueOnce(new TypeError("Lost ack"));
  const defaults = { tableId: "board", view, placing: true, editing: false, canAuthor: true,
    stopTool: vi.fn(), select: vi.fn() };
  const { rerender } = render(<TabletopMapText {...defaults} texts={[]} />);
  mockBounds(locateSurface());
  fireEvent.keyDown(locateSurface(), { key: "Enter" });
  const field = screen.getByRole("textbox");
  fireEvent.change(field, { target: { value: "A confirmado" } });
  fireEvent.keyDown(field, { key: "Enter", ctrlKey: true });
  await screen.findByRole("alert");
  const [, create] = request.mock.calls[0];
  rerender(<TabletopMapText {...defaults} texts={[{ id: create.id, anchor: create.anchor, text: create.text, revision: 0 }]} />);
  fireEvent.change(field, { target: { value: "B não salvo" } });
  fireEvent.keyDown(field, { key: "Enter", ctrlKey: true });
  await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("outro conteúdo"));
  expect(request).toHaveBeenCalledOnce();
  expect((field as HTMLTextAreaElement).value).toBe("B não salvo");
});

it.each([{ ok: true }, { textReceipt: { id: "invalid", revision: 1 } }])("does not represent an unverified response as acknowledged", async (body) => {
  request.mockResolvedValue(Response.json(body));
  const { container } = render(<TabletopMapText tableId="board" view={view} texts={[]}
    placing editing={false} canAuthor stopTool={vi.fn()} select={vi.fn()} />);
  mockBounds(locateSurface());
  fireEvent.keyDown(locateSurface(), { key: "Enter" });
  const field = screen.getByRole("textbox");
  fireEvent.change(field, { target: { value: "Sem confirmação" } });
  fireEvent.keyDown(field, { key: "Enter", ctrlKey: true });
  await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("não confirmou"));
  expect((field as HTMLTextAreaElement).value).toBe("Sem confirmação");
  expect(container.querySelector("[data-map-pending-text]")).toBeNull();
});
