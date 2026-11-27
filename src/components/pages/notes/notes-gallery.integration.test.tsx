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
