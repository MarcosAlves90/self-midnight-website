/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CardAppearanceEditor } from "./card-appearance-editor";

vi.hoisted(() => {
  if (typeof navigator.userAgent !== "string") Object.defineProperty(navigator, "userAgent", { value: "Vitest jsdom" });
});

const scope = "fixture-owner/fictional-sheet/open-1";
afterEach(cleanup);

describe("appearance editor preview shell", () => {
  it("does not save until requested and preserves a valid draft across a conflict", async () => {
    const commit = vi.fn(async () => { throw Object.assign(new Error("conflict"), { status: 412 }); });
    render(<CardAppearanceEditor scope={scope} initial={null} onCommit={commit} />);
    const save = screen.getByRole("button", { name: "Salvar aparência" });
    expect((save as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Moldura"), { target: { value: "corsair" } });
    expect(commit).not.toHaveBeenCalled();
    fireEvent.click(save);
    expect((await screen.findByRole("alert")).textContent).toContain("rascunho");
    expect((screen.getByLabelText("Moldura") as HTMLSelectElement).value).toBe("corsair");
    expect(commit).toHaveBeenCalledOnce();
  });

  it("rejects malformed pasted JSON without showing it in the preview or saving", async () => {
    const commit = vi.fn();
    render(<CardAppearanceEditor scope={scope} initial={null} onCommit={commit} />);
    fireEvent.change(screen.getByLabelText("Modelo em JSON"), { target: { value: '{"version":9}' } });
    expect((await screen.findByRole("alert")).textContent).toContain("versão");
    expect((screen.getByRole("button", { name: "Salvar aparência" }) as HTMLButtonElement).disabled).toBe(true);
    expect(commit).not.toHaveBeenCalled();
    expect(document.querySelector("[data-character-card-surface]")).toBeNull();
  });

  it("disables submission of valid templates outside the rendered pilot", () => {
    const commit = vi.fn();
    render(<CardAppearanceEditor scope={scope} initial={null} onCommit={commit} />);
    const raw = screen.getByLabelText<HTMLTextAreaElement>("Modelo em JSON");
    fireEvent.change(raw, { target: { value: JSON.stringify({ ...JSON.parse(raw.value), frame: "glacial" }) } });
    expect(screen.getByRole("alert").textContent).toContain("não está disponível");
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Salvar aparência" }).disabled).toBe(true);
    expect(document.querySelector("[data-character-card-surface]")).toBeNull();
    expect(commit).not.toHaveBeenCalled();
  });

  it("does not carry a pending submission or its result into a new opening", async () => {
    let finish = () => {};
    const commit = vi.fn((_value: unknown, _signal: AbortSignal) => new Promise<void>((resolve) => { finish = resolve; }));
    const next = vi.fn(async () => {});
    const { rerender } = render(<CardAppearanceEditor scope={scope} initial={null} onCommit={commit} />);
    fireEvent.change(screen.getByLabelText("Moldura"), { target: { value: "corsair" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar aparência" }));
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Salvando…" }).disabled).toBe(true);
    rerender(<CardAppearanceEditor scope={scope + "next"} initial={null} onCommit={next} />);
    expect(commit.mock.calls[0][1].aborted).toBe(true);
    await act(async () => finish());
    expect(screen.getByLabelText<HTMLSelectElement>("Moldura").value).toBe("modern");
    expect(screen.queryByRole("button", { name: "Restaurar padrão" })).toBeNull();
    expect(next).not.toHaveBeenCalled();
  });

  it("updates the saved baseline only after confirming the first save", async () => {
    const commit = vi.fn(async () => {});
    render(<CardAppearanceEditor scope={scope} initial={null} onCommit={commit} />);
    fireEvent.change(screen.getByLabelText("Moldura"), { target: { value: "corsair" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar aparência" }));
    await screen.findByRole("button", { name: "Restaurar padrão" });
    expect(commit).toHaveBeenCalledWith(expect.objectContaining({ frame: "corsair" }), expect.any(AbortSignal));
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Salvar aparência" }).disabled).toBe(true);
  });

  it("reports the actual UTF-8 budget when multibyte input is under the coarse UI cap", () => {
    const commit = vi.fn();
    render(<CardAppearanceEditor scope={scope} initial={null} onCommit={commit} />);
    const raw = screen.getByLabelText<HTMLTextAreaElement>("Modelo em JSON");
    fireEvent.change(raw, { target: { value: JSON.stringify({ ...JSON.parse(raw.value), name: "á".repeat(9000) }) } });
    expect(screen.getByRole("alert").textContent).toContain("16 KiB em UTF-8");
    expect(commit).not.toHaveBeenCalled();
  });

  it("previews accent changes without submitting the fictional favorite or edited color", () => {
    const commit = vi.fn();
    render(<CardAppearanceEditor scope={scope} initial={null} onCommit={commit} />);
    const accent = () => document.querySelector<HTMLElement>("[data-character-card-surface]")
      ?.style.getPropertyValue("--character-card-accent");
    expect(accent()).toBe("#415cac");
    fireEvent.change(screen.getByLabelText("Moldura"), { target: { value: "corsair" } });
    fireEvent.change(screen.getByLabelText("Cor de destaque"), { target: { value: "preset" } });
    expect(accent()).toBe("#9b7549");
    fireEvent.change(screen.getByLabelText("Cor de destaque"), { target: { value: "custom" } });
    expect(accent()).toBe("#9B7549");
    fireEvent.change(screen.getByLabelText("Escolher cor personalizada"), { target: { value: "#245abe" } });
    expect(accent()).toBe("#245ABE");
    expect(commit).not.toHaveBeenCalled();
  });

  it("previews the trusted position and image fit before an explicit save", () => {
    const commit = vi.fn();
    render(<CardAppearanceEditor scope={scope} initial={null} onCommit={commit} />);
    fireEvent.change(screen.getByLabelText("Posição do título"), { target: { value: "title-bottom" } });
    fireEvent.change(screen.getByLabelText("Encaixe do retrato"), { target: { value: "contain" } });
    expect(screen.getByRole("img", { name: "Sentinela fictícia" }).classList.contains("object-contain")).toBe(true);
    const heading = document.querySelector("[data-character-portrait-heading]");
    expect(heading?.previousElementSibling?.hasAttribute("data-character-portrait")).toBe(true);
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Salvar aparência" }).disabled).toBe(false);
    expect(commit).not.toHaveBeenCalled();
  });

  it("switches to interactive thumbnail sizing without changing or saving the template", () => {
    const commit = vi.fn();
    render(<CardAppearanceEditor scope={scope} initial={null} onCommit={commit} />);
    fireEvent.change(screen.getByLabelText("Tamanho da prévia"), { target: { value: "thumbnail" } });
    expect(document.querySelector('[data-appearance-preview-size="thumbnail"]')?.hasAttribute("data-interactive-card")).toBe(true);
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Salvar aparência" }).disabled).toBe(true);
    expect(screen.queryByRole("button", { name: "Ver ficha" })).toBeNull();
    expect(commit).not.toHaveBeenCalled();
  });

  it("imports a validated file into the draft only and does not use file text as the input path", async () => {
    const commit = vi.fn();
    render(<CardAppearanceEditor scope={scope} initial={null} onCommit={commit} />);
    const raw = screen.getByLabelText<HTMLTextAreaElement>("Modelo em JSON");
    const text = JSON.stringify({ ...JSON.parse(raw.value), frame: "corsair" });
    const file = new File([text], "modelo.json", { type: "application/json" });
    Object.defineProperty(file, "arrayBuffer", {
      value: async () => new TextEncoder().encode(text).buffer,
    });
    fireEvent.change(screen.getByLabelText("Importar modelo JSON"), { target: { files: [file] } });
    await screen.findByText("Modelo carregado no rascunho. A aparência ainda não foi salva.");
    expect(screen.getByLabelText<HTMLSelectElement>("Moldura").value).toBe("corsair");
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Salvar aparência" }).disabled).toBe(false);
    expect(commit).not.toHaveBeenCalled();
  });

  it("does not overwrite more recent typing when a file read finishes later", async () => {
    const commit = vi.fn();
    render(<CardAppearanceEditor scope={scope} initial={null} onCommit={commit} />);
    const raw = screen.getByLabelText<HTMLTextAreaElement>("Modelo em JSON");
    const text = JSON.stringify({ ...JSON.parse(raw.value), frame: "corsair" });
    const file = new File([text], "modelo.json", { type: "application/json" });
    let finish = (_buffer: ArrayBuffer) => {};
    Object.defineProperty(file, "arrayBuffer", {
      value: () => new Promise<ArrayBuffer>((resolve) => { finish = resolve; }),
    });
    fireEvent.change(screen.getByLabelText("Importar modelo JSON"), { target: { files: [file] } });
    expect(screen.getByRole("status").textContent).toBe("Lendo modelo…");
    const local = JSON.stringify({ ...JSON.parse(raw.value), name: "Outro rascunho" });
    fireEvent.change(raw, { target: { value: local } });
    await act(async () => finish(new TextEncoder().encode(text).buffer));
    expect(raw.value).toBe(local);
    expect(screen.getByLabelText<HTMLSelectElement>("Moldura").value).toBe("modern");
    expect(screen.queryByRole("status")).toBeNull();
    expect(commit).not.toHaveBeenCalled();
  });

  it("offers a locally copyable guide even when browser clipboard access fails", async () => {
    const commit = vi.fn();
    const original = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    const writeText = vi.fn(async () => { throw Error("clipboard unavailable"); });
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    try {
      render(<CardAppearanceEditor scope={scope} initial={null} onCommit={commit} />);
      const guide = screen.getByLabelText<HTMLTextAreaElement>("Instruções do formato de aparência");
      expect(guide.readOnly).toBe(true);
      expect(guide.value).toContain("Corsário de exemplo");
      fireEvent.click(screen.getByText("Exemplo e instruções para IA"));
      fireEvent.click(screen.getByText("Copiar instruções"));
      expect(await screen.findByText("Selecione o texto acima para copiar manualmente.")).toBeTruthy();
      expect(writeText).toHaveBeenCalledWith(guide.value);
      expect(commit).not.toHaveBeenCalled();
    } finally {
      if (original) Object.defineProperty(navigator, "clipboard", original);
      else Reflect.deleteProperty(navigator, "clipboard");
    }
  });

  it("waits for the explicit reset result before restoring the saved appearance", async () => {
    const initial = { version: 1, name: "Teste", frame: "corsair", accent: { mode: "favorite" },
      layout: "classic", portrait: { fit: "cover" }, ornaments: [] } as const;
    const commit = vi.fn(async () => undefined);
    render(<CardAppearanceEditor scope={scope} initial={{ ...initial, ornaments: [] }} onCommit={commit} />);
    fireEvent.click(screen.getByRole("button", { name: "Restaurar padrão" }));
    await waitFor(() => expect(commit).toHaveBeenCalledTimes(1));
    expect(commit).toHaveBeenCalledWith(null, expect.any(AbortSignal));
    await waitFor(() => expect((screen.getByLabelText("Moldura") as HTMLSelectElement).value).toBe("modern"));
  });
});
