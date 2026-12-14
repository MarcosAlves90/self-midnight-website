// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StrictMode } from "react";
import type { Power } from "@/modules/powers/domain/types";
import type { CharacterAsset } from "@/modules/character-assets";

const fixture = vi.hoisted(() => {
  if (typeof navigator.userAgent !== "string") {
    Object.defineProperty(navigator, "userAgent", {
      value: "inventory-test",
      configurable: true,
    });
  }
  const originals = {
    id: "first",
    userId: "owner",
    version: 4,
    assets: [] as CharacterAsset[],
    powers: [] as Power[],
  };
  return {
    originals,
    current: originals,
    actorUid: "owner",
    local: true,
    writeHosted: vi.fn(),
    readHosted: vi.fn(),
    upload: vi.fn(),
    discard: vi.fn(),
    update: vi.fn(),
    select: vi.fn(),
  };
});

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { uid: fixture.actorUid } }),
}));

vi.mock("@/lib/runtime-mode", () => ({
  get isLocalMode() {
    return fixture.local;
  },
}));
vi.mock("@/lib/inventory-item-client", async (original) => ({
  ...(await original<typeof import("@/lib/inventory-item-client")>()),
  readInventoryItemImages: fixture.readHosted,
  requestInventoryItemWrite: fixture.writeHosted,
}));

vi.mock("@/contexts/CharacterContext", () => ({
  useCharacter: () => ({
    selectedCharacter: fixture.current,
    setSelectedCharacter: fixture.select,
  }),
}));

vi.mock("@/contexts/CharacterSheetContext", () => ({
  useCharacterSheet: () => ({ isReady: true, isSyncing: false }),
  useOptionalCharacterSheet: () => undefined,
}));

vi.mock("@/services/repository/lazy-character-repo", () => ({
  LazyCharacterRepository: class {
    updateCharacter = fixture.update;
  },
}));

vi.mock("./inventory-media", async (importOriginal) => {
  const original = await importOriginal<typeof import("./inventory-media")>();
  return {
    ...original,
    resolveInventoryImage: fixture.upload,
    cleanupInventoryMedia: fixture.discard,
  };
});

vi.mock("@/services/power-service", () => ({ PowerService: {
  savePowerToLibrary: vi.fn(), uploadPowerCover: vi.fn(), rollbackImage: vi.fn(),
} }));

import Inventory from "./inventory";
import { InventoryItemRequestError } from "@/lib/inventory-item-client";

beforeEach(() => {
  fixture.current = fixture.originals;
  fixture.actorUid = "owner";
  fixture.local = true;
  vi.resetAllMocks();
  fixture.readHosted.mockResolvedValue({
    newVersion: 4,
    inventoryItemMedia: {},
  });
});
afterEach(cleanup);

function submitNewItem() {
  fireEvent.click(screen.getByRole("button", { name: "Adicionar item" }));
  const dialog = within(screen.getByRole("dialog", { name: "Adicionar item" }));
  fireEvent.change(dialog.getByLabelText("Nome", { exact: true }), {
    target: { value: "Comunicador" },
  });
  fireEvent.click(dialog.getByRole("button", { name: "Adicionar item" }));
}

describe("explicit rules price checkout", () => {
  it("does not present standalone balance or reprice an alternate equipment member", () => {
    fixture.local = false;
    fixture.current = { ...fixture.originals,
      assets: [{
        id: "base-gear", name: "Proteção principal", kind: "equipment", pointCost: 4,
        profile: { kind: "armor", category: "archaic", protectionRank: 4 },
        alternateEquipment: { groupId: "practice", label: "Cinto sintético", baseAssetId: "base-gear" },
      }, {
        id: "alternate-gear", name: "Proteção alternativa", kind: "equipment", pointCost: 2,
        profile: { kind: "armor", category: "archaic", protectionRank: 2 },
        alternateEquipment: { groupId: "practice", label: "Cinto sintético", baseAssetId: "base-gear" },
      }],
    };
    render(<Inventory />);
    fireEvent.click(screen.getByRole("button", { name: "Editar Proteção alternativa" }));
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByText("Retire o item do grupo antes de mudar seu perfil ou custo.")).toBeTruthy();
    expect(dialog.queryByText(/Saldo de PE ao aplicar/)).toBeNull();
    expect(dialog.queryByRole("checkbox", { name: "Aplicar custo calculado" })).toBeNull();
    expect(dialog.getByRole("button", { name: "Salvar item" })).toHaveProperty("disabled", false);
    expect(fixture.writeHosted).not.toHaveBeenCalled();
  });

  it("leaves legacy Device price unchanged until opt-in and sends the displayed quote once", async () => {
    fixture.local = false;
    fixture.current = { ...fixture.originals,
      assets: [{ id: "certified-device", name: "Dispositivo sintético", kind: "device",
        pointCost: 7, linkedPowerIds: ["synthetic-protection"] }],
      powers: [{ id: "synthetic-protection", name: "Proteção sintética", rank: 4, modifiers: [],
        descriptors: [], effects: [{ id: "protecao", name: "Proteção", description: "",
          category: "defesa", range: "pessoal", action: "nenhuma", duration: "permanente", baseCost: 1 }],
      }],
    };
    fixture.upload.mockResolvedValue({ image: {} });
    fixture.writeHosted.mockResolvedValue({ newVersion: 5, inventoryItemMedia: {}, committedVersion: 5 });
    render(<Inventory />);
    fireEvent.click(screen.getByRole("button", { name: "Editar Dispositivo sintético" }));
    const dialog = within(screen.getByRole("dialog"));
    const cost = dialog.getByLabelText("Custo informativo (PP)") as HTMLInputElement;
    expect(cost.value).toBe("7");
    expect(dialog.getByText(/4 PP calculados/)).toBeTruthy();
    expect(fixture.writeHosted).not.toHaveBeenCalled();
    fireEvent.click(dialog.getByRole("checkbox", { name: "Aplicar custo calculado" }));
    expect(cost.value).toBe("4");
    expect(cost.disabled).toBe(true);
    fireEvent.click(dialog.getByRole("button", { name: "Salvar item" }));
    await waitFor(() => expect(fixture.writeHosted).toHaveBeenCalledTimes(1));
    expect(fixture.writeHosted).toHaveBeenCalledWith(
      "owner", "first", 4, expect.objectContaining({
        item: expect.objectContaining({ id: "certified-device", pointCost: 4 }),
        canonical: { operationId: expect.any(String), quote: { unit: "PP", points: 4 } },
      }), "owner");
  });
});

describe("inventory editor save lifecycle", () => {
  it("does not offer a managed upload while an administrator edits another user's sheet", async () => {
    fixture.local = false;
    fixture.actorUid = "administrator";
    fixture.upload.mockResolvedValue({ image: {} });
    fixture.writeHosted.mockResolvedValue({
      newVersion: 5,
      inventoryItemMedia: {},
    });
    render(<Inventory />);
    fireEvent.click(screen.getByRole("button", { name: "Adicionar item" }));
    const dialog = within(screen.getByRole("dialog"));
    const mode = dialog.getByRole("combobox", { name: /Imagem/ });
    const upload = dialog.getByRole("option", {
      name: "Enviar arquivo",
    }) as HTMLOptionElement;
    expect(upload.disabled).toBe(true);
    expect(dialog.getByText(/somente o dono da ficha/i)).toBeTruthy();
    fireEvent.change(mode, { target: { value: "upload" } });
    expect(dialog.queryByLabelText("Arquivo de imagem")).toBeNull();
    expect(fixture.upload).not.toHaveBeenCalled();
    fireEvent.change(mode, { target: { value: "link" } });
    expect(dialog.getByLabelText("Link da imagem")).toBeTruthy();
  });

  it("keeps the managed upload option available to the owner", () => {
    fixture.local = false;
    render(<Inventory />);
    fireEvent.click(screen.getByRole("button", { name: "Adicionar item" }));
    const dialog = within(screen.getByRole("dialog"));
    const upload = dialog.getByRole("option", {
      name: "Enviar arquivo",
    }) as HTMLOptionElement;
    expect(upload.disabled).toBe(false);
  });

  it("keeps the draft and existing cover on attachment failure and permits a fresh retry", async () => {
    fixture.local = false;
    const old: CharacterAsset = {
      id: "old",
      name: "Kit",
      kind: "equipment",
      pointCost: 1,
    };
    fixture.current = { ...fixture.originals, assets: [old] };
    const mediaId =
      "midnight-blue/account-media/12345678-1234-4567-8abc-123456789012";
    const url = "https://assets.example.invalid/" + mediaId + ".jpg";
    fixture.readHosted.mockResolvedValue({
      newVersion: 4,
      inventoryItemMedia: { old: { publicId: mediaId, imageUrl: url } },
    });
    fixture.upload.mockResolvedValue({
      image: { managedUploadId: mediaId },
      uploadedMediaId: mediaId,
    });
    fixture.writeHosted
      .mockRejectedValueOnce(
        new InventoryItemRequestError(
          "Selecione o arquivo novamente.",
          "cover-conflict",
        ),
      )
      .mockResolvedValueOnce({
        newVersion: 5,
        inventoryItemMedia: { old: { publicId: mediaId, imageUrl: url } },
      });
    render(<Inventory />);
    fireEvent.click(screen.getByRole("button", { name: "Editar Kit" }));
    const dialog = within(screen.getByRole("dialog", { name: "Editar item" }));
    const name = dialog.getByRole("textbox", {
      name: "Nome",
    }) as HTMLInputElement;
    fireEvent.change(name, { target: { value: "Kit de primeiros socorros" } });
    fireEvent.change(dialog.getByRole("combobox", { name: /Imagem/ }), {
      target: { value: "upload" },
    });
    fireEvent.click(dialog.getByRole("button", { name: /Salvar/ }));
    expect((await dialog.findByRole("alert")).textContent).toBe(
      "Selecione o arquivo novamente.",
    );
    expect(name.value).toBe("Kit de primeiros socorros");
    expect(
      dialog.getByRole("button", { name: "Manter imagem atual" }),
    ).toBeTruthy();
    expect(fixture.select).not.toHaveBeenCalled();
    expect(fixture.discard).toHaveBeenCalledWith(mediaId, true);
    fireEvent.click(dialog.getByRole("button", { name: /Salvar/ }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(fixture.upload).toHaveBeenCalledTimes(2);
    expect(fixture.writeHosted).toHaveBeenLastCalledWith(
      "owner",
      "first",
      4,
      expect.objectContaining({
        item: expect.objectContaining({ name: "Kit de primeiros socorros" }),
      }),
      "owner",
    );
  });

  it("does not write to a different sheet when a deferred hosted upload completes", async () => {
    let complete!: (image: unknown) => void;
    fixture.upload.mockImplementation(
      () =>
        new Promise((resolve) => {
          complete = resolve;
        }),
    );
    const ui = render(<Inventory />);
    submitNewItem();
    await waitFor(() => expect(fixture.upload).toHaveBeenCalledOnce());
    fixture.current = { ...fixture.originals, id: "second" };
    ui.rerender(<Inventory />);
    expect(screen.queryByRole("dialog")).toBeNull();
    await act(async () => {
      complete({
        image: {
          imageUrl: "https://example.com/item.png",
          managedUploadId: "trusted-id",
        },
        uploadedMediaId: "trusted-id",
      });
    });
    expect(fixture.update).not.toHaveBeenCalled();
    expect(fixture.select).not.toHaveBeenCalled();
    expect(fixture.discard).toHaveBeenCalledWith("trusted-id", false);
  });

  it("writes through the original character's revision rather than rebasing stale item data", async () => {
    fixture.upload.mockResolvedValue({ image: {} });
    fixture.update.mockResolvedValue({ success: false });
    render(<Inventory />);
    submitNewItem();
    await waitFor(() =>
      expect(fixture.update).toHaveBeenCalledWith(
        "first",
        { assets: [expect.objectContaining({ name: "Comunicador" })] },
        { baseVersion: 4 },
      ),
    );
    expect((await screen.findByRole("alert")).textContent).toContain(
      "ficha foi atualizada",
    );
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(fixture.select).not.toHaveBeenCalled();
  });
});


async function addBuilderEffect(
  dialog: ReturnType<typeof within>, search: string, label: string,
  beforeSelect?: (picker: HTMLElement) => void,
) {
  fireEvent.click(dialog.getByRole("button", { name: "Adicionar efeito" }));
  const picker = screen.getByRole("dialog", { name: "Catálogo de efeitos" });
  const catalog = within(picker);
  fireEvent.change(catalog.getByLabelText("Buscar efeitos"), { target: { value: search } });
  const result = await catalog.findByRole("button", { name: "Adicionar " + label });
  beforeSelect?.(picker);
  fireEvent.click(result);
}

describe("shared builder from Inventory", () => {
  it("returns from Cancel and Escape in one dialog, stages two effects and commits them only with the Device", async () => {
    fixture.local = false;
    fixture.upload.mockResolvedValue({ image: {} });
    fixture.writeHosted.mockResolvedValue({ newVersion: 5, inventoryItemMedia: {}, committedVersion: 5 });
    render(<StrictMode><Inventory /></StrictMode>);
    fireEvent.click(screen.getByRole("button", { name: "Adicionar item" }));
    const itemDialog = screen.getByRole("dialog", { name: "Adicionar item" });
    let inventory = within(itemDialog);
    fireEvent.change(inventory.getByLabelText("Nome", { exact: true }), { target: { value: "Traje sintético" } });
    fireEvent.change(inventory.getByLabelText("Tipo"), { target: { value: "device" } });
    const trigger = inventory.getByRole("button", { name: "Compor poder do dispositivo" });
    trigger.focus();
    fireEvent.click(trigger);
    expect(screen.getAllByRole("dialog", { hidden: true })).toEqual([itemDialog]);
    expect(screen.getByRole("dialog", { name: "Compor poder do dispositivo" })).toBe(itemDialog);
    let builder = within(itemDialog);
    const close = builder.getByRole("button", { name: "Fechar editor de poder" });
    expect(document.activeElement).toBe(close);
    fireEvent.change(builder.getByLabelText("Nome do poder"), { target: { value: "Não guardar" } });
    fireEvent.submit(itemDialog.querySelector("form")!);
    expect(fixture.writeHosted).not.toHaveBeenCalled();
    fireEvent.keyDown(close, { key: "Escape" });
    await waitFor(() => expect(document.activeElement).toBe(trigger));
    fireEvent.click(trigger);
    expect(builder.getByLabelText("Nome do poder")).toHaveProperty("value", "");
    fireEvent.click(builder.getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(document.activeElement).toBe(trigger));
    expect(inventory.getByLabelText("Nome", { exact: true })).toHaveProperty("value", "Traje sintético");
    expect(fixture.writeHosted).not.toHaveBeenCalled();

    fireEvent.click(trigger);
    builder = within(screen.getByRole("dialog", { name: "Compor poder do dispositivo" }));
    fireEvent.change(builder.getByLabelText("Nome do poder"), { target: { value: "Núcleo sintético" } });
    fireEvent.click(builder.getByRole("button", { name: "Efeitos" }));
    await addBuilderEffect(builder, "protecao", "Proteção");
    const focusOrder: string[] = [];
    await addBuilderEffect(builder, "salto", "Salto", (picker) => {
      // Stage while the removed picker still has its deferred focus cleanup.
      picker.addEventListener("focusScope.autoFocusOnUnmount",
        () => focusOrder.push("picker close autofocus"), { once: true });
    });
    expect(focusOrder).toEqual([]);
    itemDialog.addEventListener("focusin", (event) => {
      if ((event.target as HTMLElement).textContent?.trim() === "Editar poder do rascunho")
        focusOrder.push("item trigger focused");
    });
    fireEvent.click(builder.getByRole("button", { name: "Usar no rascunho" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Compor poder do dispositivo" })).toBeNull());
    inventory = within(screen.getByRole("dialog", { name: "Adicionar item" }));
    expect(inventory.getByText(/Proteção, Salto/)).toBeTruthy();
    expect(fixture.writeHosted).not.toHaveBeenCalled();
    const editDraft = inventory.getByRole("button", { name: "Editar poder do rascunho" });
    await waitFor(() => expect(document.activeElement).toBe(editDraft));
    expect(focusOrder).toEqual(["picker close autofocus", "item trigger focused"]);
    fireEvent.click(editDraft);
    expect(screen.getByRole("dialog", { name: "Editar poder do dispositivo" })).toBe(itemDialog);
    fireEvent.change(builder.getByLabelText("Nome do poder"), { target: { value: "Não usar esta alteração" } });
    fireEvent.click(builder.getByRole("button", { name: "Cancelar" }));
    expect(inventory.getByText("Núcleo sintético")).toBeTruthy();
    expect(inventory.queryByText("Não usar esta alteração")).toBeNull();
    expect(fixture.writeHosted).not.toHaveBeenCalled();
    fireEvent.click(inventory.getByRole("button", { name: "Adicionar item" }));
    await waitFor(() => expect(fixture.writeHosted).toHaveBeenCalledTimes(1));
    const submitted = fixture.writeHosted.mock.calls[0][3];
    expect(submitted.canonical.powerChange).toMatchObject({
      type: "add", power: { name: "Núcleo sintético", effectIds: ["protecao", "salto"] },
    });
    expect(submitted.item.linkedPowerIds).toEqual([submitted.canonical.powerChange.power.id]);
  });

  it("preserves a staged Device on cancel and requires confirmation to switch types", async () => {
    fixture.local = false;
    render(<StrictMode><Inventory /></StrictMode>);
    fireEvent.click(screen.getByRole("button", { name: "Adicionar item" }));
    const dialog = screen.getByRole("dialog");
    const editor = within(dialog);
    const type = editor.getByLabelText("Tipo");
    fireEvent.change(editor.getByLabelText("Nome", { exact: true }), { target: { value: "Traje fictício" } });
    fireEvent.change(type, { target: { value: "device" } });
    fireEvent.click(editor.getByRole("button", { name: "Compor poder do dispositivo" }));
    fireEvent.change(editor.getByLabelText("Nome do poder"), { target: { value: "Proteção fictícia" } });
    fireEvent.click(editor.getByRole("button", { name: "Efeitos" }));
    await addBuilderEffect(editor, "protecao", "Proteção");
    fireEvent.click(editor.getByRole("button", { name: "Usar no rascunho" }));
    await waitFor(() => expect(editor.getByText("Proteção fictícia")).toBeTruthy());
    fireEvent.change(type, { target: { value: "narrative" } });
    expect(type).toHaveProperty("value", "device");
    expect(editor.getByRole("alert").textContent).toContain("descarta o poder do rascunho");
    const compose = editor.getByRole("button", { name: "Editar poder do rascunho" });
    expect(compose).toHaveProperty("disabled", true);
    fireEvent.click(compose);
    expect(screen.getByRole("dialog", { name: "Adicionar item" })).toBe(dialog);
    expect(editor.getByRole("alert").textContent).toContain("descarta o poder do rascunho");
    expect(editor.getByRole("button", { name: "Adicionar item" })).toHaveProperty("disabled", true);
    fireEvent.submit(dialog.querySelector("form")!);
    expect(fixture.writeHosted).not.toHaveBeenCalled();
    fireEvent.click(editor.getByRole("button", { name: "Manter tipo atual" }));
    expect(document.activeElement).toBe(type);
    expect(editor.getByText("Proteção fictícia")).toBeTruthy();
    fireEvent.change(type, { target: { value: "narrative" } });
    fireEvent.keyDown(type, { key: "Escape" });
    expect(screen.getByRole("dialog")).toBe(dialog);
    expect(editor.getByText("Proteção fictícia")).toBeTruthy();
    expect(editor.queryByRole("alert")).toBeNull();
    fireEvent.change(type, { target: { value: "narrative" } });
    fireEvent.click(editor.getByRole("button", { name: "Confirmar troca de tipo" }));
    expect(type).toHaveProperty("value", "narrative");
    expect(editor.getByLabelText("Nome", { exact: true })).toHaveProperty("value", "Traje fictício");
    expect(editor.queryByText("Proteção fictícia")).toBeNull();
    expect(fixture.writeHosted).not.toHaveBeenCalled();
    expect(fixture.upload).not.toHaveBeenCalled();
  });

  it("rejects staging against a changed sheet revision without discarding the builder draft", async () => {
    fixture.local = false;
    const ui = render(<Inventory />);
    fireEvent.click(screen.getByRole("button", { name: "Adicionar item" }));
    const itemDialog = screen.getByRole("dialog", { name: "Adicionar item" });
    const inventory = within(itemDialog);
    fireEvent.change(inventory.getByLabelText("Nome", { exact: true }), { target: { value: "Traje sintético" } });
    fireEvent.change(inventory.getByLabelText("Tipo"), { target: { value: "device" } });
    fireEvent.click(inventory.getByRole("button", { name: "Compor poder do dispositivo" }));
    fireEvent.change(inventory.getByLabelText("Nome do poder"), { target: { value: "Núcleo sintético" } });
    fireEvent.click(inventory.getByRole("button", { name: "Efeitos" }));
    await addBuilderEffect(inventory, "protecao", "Proteção");

    fixture.current = { ...fixture.originals, version: 5 };
    ui.rerender(<Inventory />);
    fireEvent.click(inventory.getByRole("button", { name: "Usar no rascunho" }));
    expect(inventory.getByRole("alert").textContent).toContain("A ficha ou o item mudou");
    expect(screen.getByRole("dialog", { name: "Compor poder do dispositivo" })).toBe(itemDialog);
    fireEvent.click(inventory.getByRole("button", { name: /^Base/ }));
    expect(inventory.getByLabelText("Nome do poder")).toHaveProperty("value", "Núcleo sintético");
    fireEvent.click(inventory.getByRole("button", { name: "Cancelar" }));
    expect(inventory.queryByText("Núcleo sintético")).toBeNull();
    fireEvent.click(inventory.getByRole("button", { name: "Adicionar item" }));
    expect(inventory.getByText(/A ficha mudou/)).toBeTruthy();
    expect(fixture.writeHosted).not.toHaveBeenCalled();
    expect(fixture.update).not.toHaveBeenCalled();
    expect(fixture.upload).not.toHaveBeenCalled();
  });

  it("creates narrative assets as zero-cost items without a linked or operational effect", async () => {
    fixture.local = false;
    fixture.upload.mockResolvedValue({ image: {} });
    fixture.writeHosted.mockResolvedValue({ newVersion: 5, inventoryItemMedia: {} });
    render(<Inventory />);
    fireEvent.click(screen.getByRole("button", { name: "Adicionar item" }));
    const inventory = within(screen.getByRole("dialog", { name: "Adicionar item" }));
    fireEvent.change(inventory.getByLabelText("Nome", { exact: true }), { target: { value: "Lembrança fictícia" } });
    fireEvent.change(inventory.getByLabelText("Tipo"), { target: { value: "narrative" } });
    expect(inventory.getByText(/sem custo em PE/)).toBeTruthy();
    expect(inventory.queryByText("Opções de equipamento")).toBeNull();
    fireEvent.click(inventory.getByRole("button", { name: "Adicionar item" }));
    await waitFor(() => expect(fixture.writeHosted).toHaveBeenCalledTimes(1));
    const submitted = fixture.writeHosted.mock.calls[0][3];
    expect(submitted.item).toMatchObject({ kind: "equipment", pointCost: 0 });
    expect(submitted.item.profile).toBeUndefined();
    expect(submitted.item.linkedPowerIds).toBeUndefined();
    expect(submitted.canonical).toBeUndefined();
  });
  it("stages Protection in the same item dialog and only saves equipment on outer confirmation", async () => {
    fixture.local = false;
    fixture.upload.mockResolvedValue({ image: {} });
    fixture.writeHosted.mockResolvedValue({ newVersion: 5, inventoryItemMedia: {}, committedVersion: 5 });
    render(<StrictMode><Inventory /></StrictMode>);
    fireEvent.click(screen.getByRole("button", { name: "Adicionar item" }));
    const itemDialog = screen.getByRole("dialog", { name: "Adicionar item" });
    const inventory = within(itemDialog);
    fireEvent.change(inventory.getByLabelText("Nome", { exact: true }), { target: { value: "Proteção sintética" } });
    fireEvent.change(inventory.getByLabelText("Notas", { exact: true }), { target: { value: "Notas do item original." } });
    fireEvent.click(inventory.getByText("Opções de equipamento"));
    const trigger = inventory.getByRole("button", { name: "Compor componente de proteção" });
    itemDialog.scrollTop = 53;
    fireEvent.click(trigger);
    expect(screen.getAllByRole("dialog", { hidden: true })).toEqual([itemDialog]);
    expect(screen.getByRole("dialog", { name: "Compor componente de proteção" })).toBe(itemDialog);
    const close = inventory.getByRole("button", { name: "Fechar editor de poder" });
    expect(document.activeElement).toBe(close);
    fireEvent.keyDown(close, { key: "Escape" });
    await waitFor(() => expect(document.activeElement).toBe(trigger));
    expect(itemDialog.scrollTop).toBe(53);
    expect(inventory.getByLabelText("Nome", { exact: true })).toHaveProperty("value", "Proteção sintética");

    fireEvent.click(trigger);
    fireEvent.change(inventory.getByLabelText("Nome do poder"), { target: { value: "Proteção leve" } });
    fireEvent.click(inventory.getByRole("button", { name: "Efeitos" }));
    const focusOrder: string[] = [];
    await addBuilderEffect(inventory, "protecao", "Proteção", (picker) => {
      picker.addEventListener("focusScope.autoFocusOnUnmount",
        () => focusOrder.push("picker close autofocus"), { once: true });
    });
    expect(focusOrder).toEqual([]);
    trigger.addEventListener("focus", () => focusOrder.push("gear trigger focused"), { once: true });
    expect(inventory.getByText("Preço do componente: 1 PE.")).toBeTruthy();
    fireEvent.click(inventory.getByRole("button", { name: "Usar no rascunho" }));
    await waitFor(() => expect(document.activeElement).toBe(trigger));
    expect(focusOrder).toEqual(["picker close autofocus", "gear trigger focused"]);
    expect(fixture.writeHosted).not.toHaveBeenCalled();
    expect(fixture.upload).not.toHaveBeenCalled();
    expect(inventory.getByText("Proteção · 1")).toBeTruthy();

    fireEvent.click(trigger);
    fireEvent.change(inventory.getByLabelText("Nome do poder"), { target: { value: "Projeto descartado" } });
    fireEvent.click(inventory.getByRole("button", { name: "Efeitos" }));
    await addBuilderEffect(inventory, "salto", "Salto");
    expect(inventory.getByText("Componente sem preço confirmado.")).toBeTruthy();
    expect(inventory.getByRole("button", { name: "Usar no rascunho" })).toHaveProperty("disabled", true);
    fireEvent.click(inventory.getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(document.activeElement).toBe(trigger));
    expect(inventory.getByLabelText("Nome", { exact: true })).toHaveProperty("value", "Proteção sintética");
    expect(inventory.getByLabelText("Notas", { exact: true })).toHaveProperty("value", "Notas do item original.");
    expect(inventory.getByText("Proteção · 1")).toBeTruthy();
    const categorySelect = inventory.getByLabelText("Tipo");
    fireEvent.change(categorySelect, { target: { value: "device" } });
    expect(categorySelect).toHaveProperty("value", "equipment");
    expect(inventory.getByRole("alert").textContent).toContain("configuração de equipamento");
    fireEvent.click(inventory.getByRole("button", { name: "Manter tipo atual" }));
    expect(inventory.queryByRole("alert")).toBeNull();
    expect(inventory.getByText("Proteção · 1")).toBeTruthy();
    expect(fixture.writeHosted).not.toHaveBeenCalled();
    fireEvent.click(inventory.getByRole("button", { name: "Adicionar item" }));
    await waitFor(() => expect(fixture.writeHosted).toHaveBeenCalledTimes(1));
    const submitted = fixture.writeHosted.mock.calls[0][3];
    expect(submitted.item).toMatchObject({ kind: "equipment", pointCost: 1,
      profile: { kind: "armor", protectionRank: 1 } });
    expect(submitted.item.profile.sessionPreset).toBeUndefined();
    expect(submitted.canonical.quote).toEqual({ unit: "EP", points: 1 });
    expect(submitted.canonical.powerChange).toBeUndefined();
  });

  it("keeps a valid Protection composition open but unstaged when the sheet revision changes", async () => {
    fixture.local = false;
    const ui = render(<Inventory />);
    fireEvent.click(screen.getByRole("button", { name: "Adicionar item" }));
    const itemDialog = screen.getByRole("dialog", { name: "Adicionar item" });
    const inventory = within(itemDialog);
    fireEvent.change(inventory.getByLabelText("Nome", { exact: true }), { target: { value: "Proteção sintética" } });
    fireEvent.click(inventory.getByText("Opções de equipamento"));
    fireEvent.click(inventory.getByRole("button", { name: "Compor componente de proteção" }));
    fireEvent.change(inventory.getByLabelText("Nome do poder"), { target: { value: "Proteção leve" } });
    fireEvent.click(inventory.getByRole("button", { name: "Efeitos" }));
    await addBuilderEffect(inventory, "protecao", "Proteção");

    fixture.current = { ...fixture.originals, version: 5 };
    ui.rerender(<Inventory />);
    fireEvent.click(inventory.getByRole("button", { name: "Usar no rascunho" }));
    expect(inventory.getByRole("alert").textContent).toContain("A ficha ou o item mudou");
    expect(inventory.getByText("Preço do componente: 1 PE.")).toBeTruthy();
    expect(screen.getByRole("dialog", { name: "Compor componente de proteção" })).toBe(itemDialog);
    fireEvent.click(inventory.getByRole("button", { name: /^Base/ }));
    expect(inventory.getByLabelText("Nome do poder")).toHaveProperty("value", "Proteção leve");
    fireEvent.click(inventory.getByRole("button", { name: "Cancelar" }));
    expect(inventory.queryByText("Proteção · 1")).toBeNull();
    fireEvent.click(inventory.getByRole("button", { name: "Adicionar item" }));
    expect(inventory.getByText(/A ficha mudou/)).toBeTruthy();
    expect(fixture.writeHosted).not.toHaveBeenCalled();
    expect(fixture.update).not.toHaveBeenCalled();
    expect(fixture.upload).not.toHaveBeenCalled();
  });

});

describe("Inventory browsing across resource areas", () => {
  it("keeps the same item, category, search and preference across views and the editor without writing", () => {
    fixture.current = { ...fixture.originals, assets: [
      { id: "kit-test", name: "Kit médico", kind: "equipment", pointCost: 2 },
      { id: "dev-test", name: "Dispositivo legado", kind: "device", pointCost: 7, linkedPowerIds: ["inexistente"] },
    ] };
    const view = render(<Inventory />);
    const category = screen.getByRole("combobox", { name: "Categoria" });
    const search = screen.getByRole("searchbox", { name: "Buscar itens" });
    fireEvent.change(category, { target: { value: "device" } });
    fireEvent.change(search, { target: { value: "legado" } });
    expect(screen.getByRole("heading", { name: "Dispositivo legado" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Kit médico" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Cards" }));
    expect(screen.getByRole("button", { name: "Cards" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Projetos" }));
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(screen.getByRole("button", { name: "Abrir oficina" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Itens" }));
    expect((category as HTMLSelectElement).value).toBe("device");
    expect((search as HTMLInputElement).value).toBe("legado");
    expect(screen.getByText(/Configuração sem cálculo confirmado/)).toBeTruthy();
    const edit = screen.getByRole("button", { name: "Editar Dispositivo legado" });
    fireEvent.click(edit);
    const editor = within(screen.getByRole("dialog", { name: "Editar item" }));
    fireEvent.change(editor.getByLabelText("Nome", { exact: true }), { target: { value: "Rascunho sem salvar" } });
    fireEvent.click(editor.getByRole("button", { name: "Cancelar" }));
    expect(screen.getByRole("heading", { name: "Dispositivo legado" })).toBeTruthy();
    expect((search as HTMLInputElement).value).toBe("legado");
    view.unmount();
    render(<Inventory />);
    expect(screen.getByRole("button", { name: "Cards" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Tabela" }));
    expect(fixture.writeHosted).not.toHaveBeenCalled();
    expect(fixture.update).not.toHaveBeenCalled();
  });
});
