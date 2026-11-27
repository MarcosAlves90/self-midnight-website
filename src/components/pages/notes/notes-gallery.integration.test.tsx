/**
 * @vitest-environment jsdom
 */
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
import type { Note, NoteFolder } from "@/lib/note-service";

const service = vi.hoisted(() => {
  const navigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: {
      ...navigator,
      userAgent: "Node.js/26",
      get locks() {
        return navigator.locks;
      },
    },
    configurable: true,
  });
  return {
    listenToNotes: vi.fn<
      (
        userId: string,
        characterId: string,
        onValue: (notes: Note[]) => void,
        onError: (error: unknown) => void,
      ) => () => void
    >(() => () => {}),
    listenToFolders: vi.fn<
      (
        userId: string,
        characterId: string,
        onValue: (folders: NoteFolder[]) => void,
        onError: (error: unknown) => void,
      ) => () => void
    >(() => () => {}),
    createNote: vi.fn(),
    updateNote: vi.fn(),
    updateFolder: vi.fn(),
    deleteFolder: vi.fn(),
  };
});
vi.mock("@/lib/runtime-mode", () => ({ isLocalMode: true }));
vi.mock("@/lib/local-note-service", () => ({ noteService: service }));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { uid: "user-qa" } }),
}));
vi.mock("@/hooks/use-selected-character", () => ({
  useSelectedCharacter: () => ({
    character: {
      id: "hero-qa",
      userId: "user-qa",
      identity: { name: "Ana Costa" },
    },
    isLoading: false,
  }),
}));

import NotesGallery from "./notes-gallery";
const date = new Date("2026-11-27T15:00:00Z");
const created: Note = {
  id: "note-1",
  userId: "user-qa",
  characterId: "hero-qa",
  title: "Rotas do cais",
  content: "Plano de resgate.",
  folderId: null,
  createdAt: date,
  updatedAt: date,
};

async function openGallery() {
  render(<NotesGallery />);
  await waitFor(() => {
    expect(service.listenToNotes).toHaveBeenCalledOnce();
    expect(service.listenToFolders).toHaveBeenCalledOnce();
  });
  return {
    notes: service.listenToNotes.mock.calls[0][2],
    folders: service.listenToFolders.mock.calls[0][2],
    fail: service.listenToNotes.mock.calls[0][3],
  };
}

const secondNote: Note = { ...created, id: "note-2", title: "Arquivo lunar" };
const firstFolder: NoteFolder = {
  id: "folder-1",
  name: "Porto",
  userId: "user-qa",
  characterId: "hero-qa",
  createdAt: date,
  updatedAt: date,
};
const secondFolder: NoteFolder = {
  ...firstFolder,
  id: "folder-2",
  name: "Forte",
};

async function openFolderAction(name: string, action: string) {
  fireEvent.keyDown(
    screen.getByRole("button", { name: "Abrir ações da pasta " + name }),
    { key: "ArrowDown" },
  );
  fireEvent.click(await screen.findByRole("menuitem", { name: action }));
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("carregamento e operações de Anotações", () => {
  it.each(["notes", "folders"] as const)(
    "mantém um skeleton até a segunda resposta quando %s chega primeiro",
    async (first) => {
      const updates = await openGallery();
      act(() => updates[first]([]));
      expect(
        screen.getAllByRole("status", { name: "Carregando anotações" }),
      ).toHaveLength(1);
      expect(screen.queryByText("Nenhuma anotação ainda")).toBeNull();
      act(() => updates[first === "notes" ? "folders" : "notes"]([]));
      expect(
        screen.queryByRole("status", { name: "Carregando anotações" }),
      ).toBeNull();
      expect(screen.getByText("Nenhuma anotação ainda")).toBeTruthy();
    },
  );

  it("retém o rascunho após falhar e limpa o alerta quando a mesma criação consegue", async () => {
    const { notes, folders } = await openGallery();
    act(() => {
      notes([]);
      folders([]);
    });
    service.createNote
      .mockRejectedValueOnce(new Error("sem rede"))
      .mockResolvedValueOnce(created);
    fireEvent.click(screen.getByRole("button", { name: "Nova nota" }));
    const dialog = await screen.findByRole("dialog");
    const title = within(dialog).getByLabelText(
      "Título da Nota",
    ) as HTMLInputElement;
    const submit = within(dialog).getByRole("button", {
      name: "Gerar Registro",
    });
    fireEvent.change(title, { target: { value: created.title } });
    fireEvent.click(submit);
    expect((await within(dialog).findByRole("alert")).textContent).toContain(
      "Erro ao criar nota",
    );
    expect(title.value).toBe(created.title);
    fireEvent.click(submit);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.queryByText("Erro ao criar nota")).toBeNull();
    act(() => notes([created]));
    expect(screen.getByRole("heading", { name: created.title })).toBeTruthy();
  });

  it("sai do skeleton no erro terminal e uma criação bem-sucedida não o apaga", async () => {
    const { fail, folders } = await openGallery();
    act(() => fail(new Error("listener suspenso")));
    expect(
      screen.queryByRole("status", { name: "Carregando anotações" }),
    ).toBeNull();
    act(() => folders([]));
    expect(screen.getByRole("alert").textContent).toContain(
      "Não foi possível carregar",
    );
    service.createNote.mockResolvedValueOnce(created);
    fireEvent.click(screen.getByRole("button", { name: "Nova nota" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Título da Nota"), {
      target: { value: created.title },
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Gerar Registro" }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("alert").textContent).toContain(
      "Não foi possível carregar",
    );
  });
});

describe("falhas por registro e exclusão pendente", () => {
  it("não mostra na nota B o erro da nota A nem o apaga ao salvar B", async () => {
    const { notes, folders } = await openGallery();
    act(() => {
      notes([created, secondNote]);
      folders([]);
    });
    service.updateNote
      .mockRejectedValueOnce(new Error("erro da nota A"))
      .mockResolvedValue(undefined);

    const open = async (note: Note) => {
      fireEvent.click(screen.getByRole("heading", { name: note.title }));
      return screen.findByRole("dialog");
    };
    const submit = (dialog: HTMLElement) =>
      fireEvent.click(within(dialog).getByRole("button", { name: "Salvar" }));

    const noteA = await open(created);
    submit(noteA);
    expect((await within(noteA).findByRole("alert")).textContent).toContain(
      "Erro ao atualizar nota",
    );
    fireEvent.keyDown(noteA, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    const noteB = await open(secondNote);
    expect(within(noteB).queryByRole("alert")).toBeNull();
    submit(noteB);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(service.updateNote.mock.calls.map((args) => args[1])).toEqual([
      created.id,
      secondNote.id,
    ]);

    const retry = await open(created);
    expect(within(retry).getByRole("alert").textContent).toContain(
      "Erro ao atualizar nota",
    );
    submit(retry);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("isola erros de renomeação de duas pastas e limpa só a que foi salva", async () => {
    const { notes, folders } = await openGallery();
    act(() => {
      notes([]);
      folders([firstFolder, secondFolder]);
    });
    service.updateFolder
      .mockRejectedValueOnce(new Error("erro da pasta A"))
      .mockRejectedValueOnce(new Error("erro da pasta B"))
      .mockResolvedValue(undefined);

    const open = async (folder: NoteFolder) => {
      await openFolderAction(folder.name, "Editar nome");
      return screen.findByRole("dialog");
    };
    const submit = (dialog: HTMLElement) =>
      fireEvent.click(within(dialog).getByRole("button", { name: "Salvar Alterações" }));
    const cancel = async (dialog: HTMLElement) => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    };

    const folderA = await open(firstFolder);
    submit(folderA);
    expect(await within(folderA).findByRole("alert")).toBeTruthy();
    await cancel(folderA);
    const folderB = await open(secondFolder);
    expect(within(folderB).queryByRole("alert")).toBeNull();
    submit(folderB);
    expect(await within(folderB).findByRole("alert")).toBeTruthy();
    submit(folderB);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    const retryA = await open(firstFolder);
    expect(within(retryA).getByRole("alert").textContent).toContain(
      "Erro ao atualizar pasta",
    );
    expect(service.updateFolder.mock.calls.map((args) => args[1])).toEqual([
      firstFolder.id,
      secondFolder.id,
      secondFolder.id,
    ]);
  });

  it.each([true, false])(
    "bloqueia cancelamento e Escape até a exclusão da pasta responder (sucesso: %s)",
    async (succeeds) => {
      const { notes, folders } = await openGallery();
      act(() => {
        notes([]);
        folders([firstFolder, secondFolder]);
      });
      let complete!: () => void;
      service.deleteFolder.mockImplementationOnce(
        () =>
          new Promise<void>((resolve, reject) => {
            complete = () =>
              succeeds ? resolve() : reject(new Error("sem rede"));
          }),
      );

      await openFolderAction(firstFolder.name, "Excluir pasta");
      const dialog = await screen.findByRole("alertdialog");
      fireEvent.click(within(dialog).getByRole("button", { name: "Excluir Pasta" }));
      await waitFor(() => expect(service.deleteFolder).toHaveBeenCalledOnce());
      const cancel = within(dialog).getByRole("button", { name: "Cancelar" }) as HTMLButtonElement;
      expect(cancel.disabled).toBe(true);
      fireEvent.click(cancel);
      fireEvent.keyDown(dialog, { key: "Escape" });
      expect(screen.getByRole("alertdialog").textContent).toContain(firstFolder.name);
      expect(dialog.getAttribute("aria-busy")).toBe("true");
      expect(service.deleteFolder).toHaveBeenCalledWith("user-qa", firstFolder.id);

      await act(async () => complete());
      if (!succeeds) {
        expect(within(dialog).getByRole("alert").textContent).toContain(
          "Erro ao deletar pasta",
        );
        expect(cancel.disabled).toBe(false);
        fireEvent.keyDown(dialog, { key: "Escape" });
      }
      await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
      await openFolderAction(secondFolder.name, "Excluir pasta");
      const next = await screen.findByRole("alertdialog");
      expect(next.textContent).toContain(secondFolder.name);
      expect(within(next).queryByRole("alert")).toBeNull();
      expect(service.deleteFolder).toHaveBeenCalledOnce();
    },
  );
});