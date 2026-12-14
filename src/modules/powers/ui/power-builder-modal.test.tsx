/** @vitest-environment jsdom */
import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import { useState } from "react";
import { usePowerBuilder } from "./use-power-builder";
import { PowerBuilderModal } from "./power-builder-modal";
import { PowerBuilderContent } from "./power-builder-content";
import type { Power } from "./types";

vi.hoisted(() => {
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
});

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: null }) }));
vi.mock("@/contexts/CustomDescriptorsContext", () => ({
  useCustomDescriptors: () => ({ customDescriptors: ["Solar"] }),
}));
vi.mock("@/contexts/CharacterSheetContext", () => ({
  useOptionalCharacterSheet: () => ({
    state: {
      skills: [
        {
          id: "solar",
          parentId: "COMBATE_DISTANCIA",
          specialization: "Rajadas solares",
        },
        {
          id: "melee",
          parentId: "COMBATE_CORPO_A_CORPO",
          specialization: "Desarmado",
        },
      ],
    },
  }),
}));
vi.mock("@/services/power-service", () => ({ PowerService: {} }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function Setup({ save }: { save: (power: Power) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Abrir editor
      </button>
      {open && (
        <PowerBuilderModal onClose={() => setOpen(false)} onSave={save} />
      )}
    </>
  );
}

function openEditor(save = vi.fn()) {
  render(<Setup save={save} />);
  const opener = screen.getByRole("button", { name: "Abrir editor" });
  opener.focus();
  fireEvent.click(opener);
  return {
    opener,
    save,
    editor: screen.getByRole("dialog", { name: "Novo poder" }),
  };
}

it("lets a host control the builder draft without a builder dialog or save controls", () => {
  function EmbeddedEditor() {
    const builder = usePowerBuilder();
    return (
      <section aria-label="Editor do item">
        <PowerBuilderContent builder={builder} isDraft draftTarget="device" />
        <button type="button" onClick={() => builder.setName("Rascunho externo")}>
          Atualizar rascunho
        </button>
        <output aria-label="Nome no rascunho">{builder.name}</output>
      </section>
    );
  }

  render(<EmbeddedEditor />);
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.queryByRole("button", { name: "Salvar poder" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Usar no rascunho" })).toBeNull();
  const name = screen.getByLabelText<HTMLInputElement>("Nome do poder");
  fireEvent.change(name, { target: { value: "Proteção solar" } });
  expect(screen.getByLabelText("Nome no rascunho").textContent).toBe("Proteção solar");
  fireEvent.click(screen.getByRole("button", { name: "Atualizar rascunho" }));
  expect(name.value).toBe("Rascunho externo");
});

it("supports the create path from labeled base fields through effect search, review and save", async () => {
  const { editor, save } = openEditor();
  const saveButton = within(editor).getByRole<HTMLButtonElement>("button", {
    name: "Salvar poder",
  });
  expect(saveButton.disabled).toBe(true);
  expect(
    within(editor).getByRole("button", { name: "Fechar editor de poder" }),
  ).toBe(document.activeElement);
  fireEvent.change(within(editor).getByLabelText("Nome do poder"), {
    target: { value: "Rajada solar" },
  });
  fireEvent.change(
    within(editor).getByLabelText("Nome do arranjo (opcional)"),
    { target: { value: "Rajada" } },
  );
  fireEvent.click(
    within(editor).getByRole("button", { name: "Descritores e notas" }),
  );
  fireEvent.click(within(editor).getByRole("button", { name: "Solar" }));
  fireEvent.change(within(editor).getByLabelText("Notas de execução"), {
    target: { value: "Mantém a capa e as notas." },
  });
  fireEvent.click(within(editor).getByRole("button", { name: /Efeitos/ }));
  fireEvent.click(
    within(editor).getByRole("button", { name: "Adicionar efeito" }),
  );
  const catalog = screen.getByRole("dialog", { name: "Catálogo de efeitos" });
  fireEvent.change(within(catalog).getByLabelText("Buscar efeitos"), {
    target: { value: "dano" },
  });
  fireEvent.change(within(catalog).getByLabelText("Categoria"), {
    target: { value: "ataque" },
  });
  fireEvent.click(
    await within(catalog).findByRole("button", {
      name: "Adicionar Dano",
    }),
  );
  expect(
    screen.queryByRole("dialog", { name: "Catálogo de efeitos" }),
  ).toBeNull();
  expect(saveButton.disabled).toBe(false);
  fireEvent.click(within(editor).getByRole("button", { name: "Revisão" }));
  expect(within(editor).getByText("Resumo do poder")).toBeTruthy();
  expect(within(editor).getByText("Mantém a capa e as notas.")).toBeTruthy();
  fireEvent.click(saveButton);
  await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
  expect(save.mock.calls[0][0]).toMatchObject({
    name: "Rajada solar",
    primaryArrangementName: "Rajada",
    descriptors: ["Solar"],
    notes: "Mantém a capa e as notas.",
    effects: [expect.objectContaining({ name: "Dano" })],
  });
});

it("closes only the active dialog on Escape and restores focus to its opener", async () => {
  const { editor, opener, save } = openEditor();
  fireEvent.click(within(editor).getByRole("button", { name: "Efeitos" }));
  const trigger = within(editor).getByRole("button", {
    name: "Adicionar efeito",
  });
  trigger.focus();
  fireEvent.click(trigger);
  const catalog = screen.getByRole("dialog", { name: "Catálogo de efeitos" });
  fireEvent.keyDown(
    within(catalog).getByRole("button", { name: "Fechar catálogo" }),
    { key: "Escape" },
  );
  await waitFor(() => expect(document.activeElement).toBe(trigger));
  expect(screen.getByRole("dialog", { name: "Novo poder" })).toBe(editor);
  fireEvent.keyDown(trigger, { key: "Escape" });
  await waitFor(() => expect(document.activeElement).toBe(opener));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(save).not.toHaveBeenCalled();
});

it.each([false, true])(
  "previews the chosen cover and crop in mobile Review before saving (replacement: %s)",
  async (replacement) => {
    const mockUrl = "blob:http://localhost/pending-power-cover";
    const actual = globalThis.URL;
    vi.stubGlobal(
      "URL",
      class extends actual {
        static createObjectURL = vi.fn(() => mockUrl);
        static revokeObjectURL = vi.fn();
      },
    );
    const original: Power | undefined = replacement
      ? {
          id: "existing",
          name: "Rajada",
          rank: 1,
          descriptors: [],
          modifiers: [],
          effects: [],
          image: {
            publicId: "old",
            url: "/previous-cover.png",
            position: "center",
          },
        }
      : undefined;
    const save = vi.fn();
    const close = vi.fn();
    render(
      <PowerBuilderModal
        onSave={save}
        onClose={close}
        editingPower={original}
      />,
    );
    const editor = screen.getByRole("dialog");
    const fileInput = editor.querySelector("input[type=file]");
    expect(fileInput).not.toBeNull();
    fireEvent.change(fileInput!, {
      target: {
        files: [new File(["fixture"], "next.png", { type: "image/png" })],
      },
    });
    fireEvent.change(within(editor).getByLabelText("Foco da imagem"), {
      target: { value: "bottom" },
    });
    fireEvent.click(within(editor).getByRole("button", { name: "Revisão" }));
    const mobile = within(editor).getByRole("region", { name: "Revisão" });
    await waitFor(() =>
      expect(mobile.querySelector("img")?.getAttribute("src")).toBe(mockUrl),
    );
    expect(mobile.querySelector("img")?.className).toContain("object-bottom");
    expect(save).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
  },
);

it("links a ranged specialty through the real editor and preserves it on save", async () => {
  const power: Power = {
    id: "beam",
    name: "Raio do Farol",
    rank: 12,
    descriptors: [],
    modifiers: [],
    effects: [
      {
        id: "dano",
        name: "Dano",
        description: "",
        baseCost: 1,
        category: "ataque",
        action: "padrao",
        range: "distancia",
        duration: "instantaneo",
      },
    ],
  };
  const save = vi.fn();
  render(
    <PowerBuilderModal editingPower={power} onClose={() => {}} onSave={save} />,
  );
  const editor = screen.getByRole("dialog", { name: "Editar poder" });
  fireEvent.click(within(editor).getByRole("button", { name: /Efeitos/ }));
  if (!within(editor).queryByLabelText("Perfil de ataque para o NP")) {
    fireEvent.click(within(editor).getByRole("button", { name: "Dano" }));
  }
  const picker = within(editor).getByLabelText("Perfil de ataque para o NP");
  expect(
    within(picker).queryByRole("option", { name: "Desarmado" }),
  ).toBeNull();
  fireEvent.change(picker, { target: { value: "skill:solar" } });
  fireEvent.click(within(editor).getByRole("button", { name: "Salvar poder" }));
  await waitFor(() => expect(save).toHaveBeenCalledOnce());
  expect(save.mock.calls[0][0].effectOptions.dano.attackProfileSkillId).toBe(
    "solar",
  );
});

it("requires explicit removal before promoting a variation with an imported Removable flaw", async () => {
  const base: Power = {
    id: "device",
    name: "Cinto",
    rank: 6,
    descriptors: [],
    modifiers: [],
    effects: [
      {
        id: "dano",
        name: "Dano",
        description: "",
        baseCost: 1,
        category: "ataque",
        action: "padrao",
        range: "perto",
        duration: "instantaneo",
      },
    ],
  };
  const removable = {
    id: "imported-flaw",
    modifierId: "removivel",
    modifier: {
      id: "removivel",
      name: "Removível",
      description: "",
      type: "falha" as const,
      costPerRank: -1,
      isFlat: true,
    },
  };
  const alternate = {
    ...base,
    id: "alt",
    name: "Variação",
    rank: 8,
    modifiers: [removable],
  };
  const save = vi.fn();
  render(
    <PowerBuilderModal
      editingPower={{ ...base, alternatives: [alternate] }}
      onClose={() => {}}
      onSave={save}
    />,
  );
  const editor = within(screen.getByRole("dialog", { name: "Editar poder" }));
  fireEvent.click(editor.getByRole("button", { name: "Variações" }));
  const promote = editor.getByRole<HTMLButtonElement>("button", {
    name: "Tornar Principal",
  });
  expect(promote.disabled).toBe(true);
  fireEvent.click(
    editor.getByRole("button", { name: "Remover falha da variação" }),
  );
  expect(promote.disabled).toBe(false);
  fireEvent.click(promote);
  fireEvent.click(editor.getByRole("button", { name: /Efeitos/ }));
  fireEvent.change(editor.getByLabelText("Removibilidade do conjunto"), {
    target: { value: "normal" },
  });
  expect(
    editor.getByText("Taxas do arranjo").closest("div")?.textContent,
  ).toContain("+1 PP");
  expect(
    editor.getByText("Desconto por removibilidade").closest("div")?.textContent,
  ).toContain("−2 PP");
  fireEvent.click(editor.getByRole("button", { name: "Salvar poder" }));
  await waitFor(() => expect(save).toHaveBeenCalledOnce());
  expect(save.mock.calls[0][0]).toMatchObject({
    rank: 8,
    modifiers: [
      { modifierId: "removivel", options: { removableMode: "normal" } },
    ],
    alternatives: [{ rank: 6, modifiers: [] }],
  });
});

it("edits shared and effect descriptor scopes separately, saves and reopens without sibling inheritance", async () => {
  const spell: Power = {
    id: "elemental", name: "Magia elemental", rank: 5, descriptors: ["Magia"], modifiers: [],
    effects: [EFFECTS.find(({ id }) => id === "dano")!],
    effectOptions: { dano: { rank: 5, customName: "Rajada ígnea" } },
    effectDescriptors: { dano: ["Fogo"] },
    alternatives: [{ id: "ice", name: "Barreira de gelo", rank: 2, descriptors: [], modifiers: [],
      effects: [EFFECTS.find(({ id }) => id === "protecao")!],
      effectOptions: { protecao: { rank: 2 } }, effectDescriptors: { protecao: ["Gelo"] } }],
  };
  const save = vi.fn();
  const root = render(<PowerBuilderModal editingPower={spell} onClose={() => {}} onSave={save} />);
  let editor = within(screen.getByRole("dialog"));
  fireEvent.click(editor.getByRole("button", { name: /Descritores e notas/ }));
  const shared = within(editor.getByRole("group", { name: "Descritores do arranjo" }));
  fireEvent.click(shared.getByRole("button", { name: "Editar Magia" }));
  fireEvent.change(shared.getByRole("textbox"), { target: { value: "Elemental" } });
  fireEvent.click(shared.getByRole("button", { name: "Salvar alteração" }));
  fireEvent.click(editor.getByRole("button", { name: /^Efeitos/ }));
  fireEvent.click(editor.getByRole("button", { name: /^Rajada ígnea/, expanded: false }));
  let scope = within(editor.getByRole("region", { name: "Escopo dos descritores" }));
  expect(scope.getByText("Elemental")).toBeTruthy();
  expect(scope.queryByText("Gelo")).toBeNull();
  fireEvent.change(scope.getByRole("textbox"), { target: { value: "Chamas" } });
  fireEvent.keyDown(scope.getByRole("textbox"), { key: "Enter" });
  fireEvent.click(scope.getByRole("button", { name: "Remover Fogo" }));
  fireEvent.click(editor.getByRole("button", { name: /^Variações/ }));
  fireEvent.click(editor.getByRole("button", { name: /^Proteção/, expanded: false }));
  scope = within(editor.getByRole("region", { name: "Escopo dos descritores" }));
  expect(scope.getByText("Gelo")).toBeTruthy();
  expect(scope.queryByText("Chamas")).toBeNull();
  fireEvent.click(editor.getByRole("button", { name: "Salvar poder" }));
  await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
  const saved: Power = JSON.parse(JSON.stringify(save.mock.calls[0][0]));
  expect(saved.descriptors).toEqual(["Elemental"]);
  expect(saved.effectDescriptors?.dano).toEqual(["Chamas"]);
  expect(saved.alternatives?.[0].effectDescriptors?.protecao).toEqual(["Gelo"]);
  root.unmount();
  render(<PowerBuilderModal editingPower={saved} onClose={() => {}} onSave={() => {}} />);
  editor = within(screen.getByRole("dialog"));
  fireEvent.click(editor.getByRole("button", { name: /^Efeitos/ }));
  fireEvent.click(editor.getByRole("button", { name: /^Rajada ígnea/, expanded: false }));
  scope = within(editor.getByRole("region", { name: "Escopo dos descritores" }));
  expect(scope.getByText("Elemental")).toBeTruthy();
  expect(scope.getByText("Chamas")).toBeTruthy();
});

it("shows the shared fractional ratio and cost before and after reopening a saved power", async () => {
  const effect = EFFECTS.find(({ id }) => id === "protecao")!;
  const save = vi.fn();
  const power: Power = {
    id: "limited-protection",
    name: "Proteção limitada",
    rank: 6,
    descriptors: [],
    effects: [effect],
    effectOptions: { [effect.id]: { rank: 6 } },
    modifiers: [{
      id: "limited-1",
      modifierId: "limitado",
      modifier: { id: "limitado", name: "Limitado", description: "", type: "falha", costPerRank: -1 },
      options: { rank: 6 },
    }],
  };
  const first = render(<PowerBuilderModal editingPower={power} onClose={() => {}} onSave={save} />);
  const verifyPreview = () => {
    const editor = within(screen.getByRole("dialog"));
    fireEvent.click(editor.getByRole("button", { name: "Revisão" }));
    const ratios = editor.getAllByText(/\(PP:graduações\)/);
    expect(ratios.map((label) => label.textContent)).toEqual(ratios.map(() => "1:2 (PP:graduações)"));
    const totals = editor.getAllByText("Total final");
    expect(totals.map((label) => label.parentElement?.textContent)).toEqual(totals.map(() => "Total final3 PP"));
    return editor;
  };
  fireEvent.click(verifyPreview().getByRole("button", { name: "Salvar poder" }));
  await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
  const reopened: Power = JSON.parse(JSON.stringify(save.mock.calls[0][0]));
  first.unmount();
  render(<PowerBuilderModal editingPower={reopened} onClose={() => {}} onSave={() => {}} />);
  verifyPreview();
});

it("stages the primary and alternate after configured effects are removed without hidden options or extras", async () => {
  const protection = EFFECTS.find(({ id }) => id === "protecao")!;
  const leap = EFFECTS.find(({ id }) => id === "salto")!;
  const scoped: Power["modifiers"] = [{
    id: "effect-only",
    modifierId: "alcance",
    modifier: { id: "alcance", name: "Alcance", description: "", type: "extra", costPerRank: 1, isFlat: true },
    appliesTo: [leap.id],
  }];
  const base: Power = {
    id: "device-power", name: "Draft with removed effect", rank: 2,
    effects: [protection, leap], modifiers: scoped, descriptors: [],
    effectOptions: { protecao: { rank: 2 }, salto: { rank: 6 } },
    effectDescriptors: { salto: ["Não manter"], protecao: ["Barreira"] },
  };
  const save = vi.fn();
  render(<PowerBuilderModal mode="inventory-draft" editingPower={{
    ...base, alternatives: [{ ...base, id: "alternate-mode", name: "Variação", rank: 1,
      effectOptions: { protecao: { rank: 1 }, salto: { rank: 5 } } }],
  }} onClose={() => {}} onSave={save} />);
  const editor = within(screen.getByRole("dialog", { name: "Editar poder do dispositivo" }));
  fireEvent.click(editor.getByRole("button", { name: /^Efeitos/ }));
  fireEvent.click(editor.getByRole("button", { name: "Remover Salto" }));
  fireEvent.click(editor.getByRole("button", { name: /^Variações/ }));
  fireEvent.click(editor.getByRole("button", { name: "Remover Salto" }));
  fireEvent.click(editor.getByRole("button", { name: "Usar no rascunho" }));
  expect(save).toHaveBeenCalledOnce();
  const recorded = save.mock.calls[0][0] as Power;
  expect(recorded).toMatchObject({
    rank: 2, effects: [protection], modifiers: [], effectOptions: { protecao: { rank: 2 } },
    effectDescriptors: { protecao: ["Barreira"] },
    alternatives: [{ rank: 1, effects: [protection], modifiers: [], effectOptions: { protecao: { rank: 1 } } }],
  });
  expect(recorded.effectOptions?.salto).toBeUndefined();
  expect(recorded.alternatives?.[0]?.effectOptions?.salto).toBeUndefined();
});

it("labels equipment prices in PE and stops unsupported compositions before staging", () => {
  const protection = EFFECTS.find(({ id }) => id === "protecao")!;
  const leap = EFFECTS.find(({ id }) => id === "salto")!;
  const power: Power = { id: "equipment-preview", name: "Proteção", rank: 2,
    effects: [protection], modifiers: [], descriptors: [] };
  const save = vi.fn();
  const tree = render(<PowerBuilderModal mode="inventory-draft" draftTarget="equipment"
    editingPower={power} onClose={() => {}} onSave={save} />);
  let editor = within(screen.getByRole("dialog", { name: "Compor componente de proteção" }));
  expect(editor.getByText("Custo do equipamento").parentElement?.textContent).toContain("2 PE");
  tree.unmount();
  render(<PowerBuilderModal mode="inventory-draft" draftTarget="equipment"
    editingPower={{ ...power, effects: [protection, leap] }} onClose={() => {}} onSave={save} />);
  editor = within(screen.getByRole("dialog", { name: "Compor componente de proteção" }));
  expect(editor.getByText("Custo do equipamento").parentElement?.textContent).toContain("Não confirmado");
  expect(editor.getByRole<HTMLButtonElement>("button", { name: "Usar no rascunho" }).disabled).toBe(true);
  expect(save).not.toHaveBeenCalled();
});

it("releases ordinary power cover preview URLs when a file changes or the modal closes", () => {
  const NativeURL = globalThis.URL;
  const create = vi.fn()
    .mockReturnValueOnce("blob:fixture-one")
    .mockReturnValueOnce("blob:fixture-two");
  const revoke = vi.fn();
  class FixtureURL extends NativeURL {
    static createObjectURL = create;
    static revokeObjectURL = revoke;
  }
  vi.stubGlobal("URL", FixtureURL);
  const { result, unmount } = renderHook(() => usePowerBuilder());
  act(() => result.current.setPendingImageFile(new File(["a"], "one.png")));
  expect(result.current.previewPower.image?.url).toBe("blob:fixture-one");
  act(() => result.current.setPendingImageFile(new File(["b"], "two.png")));
  expect(result.current.previewPower.image?.url).toBe("blob:fixture-two");
  expect(revoke.mock.calls).toEqual([["blob:fixture-one"]]);
  unmount();
  expect(revoke.mock.calls).toEqual([["blob:fixture-one"], ["blob:fixture-two"]]);
});
