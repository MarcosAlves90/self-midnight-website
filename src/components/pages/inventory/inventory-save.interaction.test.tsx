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
