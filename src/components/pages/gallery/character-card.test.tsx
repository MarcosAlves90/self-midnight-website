import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";

vi.mock("@/components/ui/dropdown-menu", () => {
  const Root = ({ children }: { children: ReactNode }) => <div>{children}</div>;
  const Item = ({ children }: { children: ReactNode }) => <div>{children}</div>;

  return {
    DropdownMenu: Root,
    DropdownMenuTrigger: Root,
    DropdownMenuContent: ({
      children,
      ...props
    }: {
      children: ReactNode;
      [key: string]: unknown;
    }) => (
      <div data-character-action-menu={props["data-character-action-menu"]}>
        {children}
      </div>
    ),
    DropdownMenuLabel: Item,
    DropdownMenuItem: Item,
    DropdownMenuSeparator: () => <hr />,
    DropdownMenuSub: Root,
    DropdownMenuSubTrigger: Item,
    DropdownMenuSubContent: Root,
  };
});

vi.mock("@/components/ui/context-menu", () => {
  const Root = ({ children }: { children: ReactNode }) => <div>{children}</div>;
  const Item = ({ children }: { children: ReactNode }) => <div>{children}</div>;

  return {
    ContextMenu: Root,
    ContextMenuTrigger: Root,
    ContextMenuContent: Root,
    ContextMenuLabel: Item,
    ContextMenuItem: Item,
    ContextMenuSeparator: () => <hr />,
    ContextMenuSub: Root,
    ContextMenuSubTrigger: Item,
    ContextMenuSubContent: Root,
  };
});

vi.mock("next/dynamic", () => ({ default: () => () => null }));
vi.mock("@/components/ui/custom/character-image", () => ({
  CharacterImage: ({ fallback }: { fallback: ReactNode }) => <>{fallback}</>,
}));

import { CharacterCard } from "./character-card";

const character: CharacterDocument = {
  id: "character-1",
  userId: "user-1",
  createdAt: new Date("2026-09-02T00:00:00.000Z"),
  updatedAt: new Date("2026-09-02T00:00:00.000Z"),
  version: 1,
  identity: {
    name: "Nome civil",
    heroName: "Codinome",
    alternateIdentity: "",
    gender: "",
    age: "",
    height: "",
    weight: "",
    eyes: "",
    hair: "",
    groupAffiliation: "",
    baseOfOperations: "",
    powerOrigin: "",
    motivation: "",
    placeOfBirth: "",
    occupation: "",
    favoriteColor: "",
    history: "",
    complications: [],
  },
  attributes: [],
  skills: [],
  powers: [],
  advantages: [],
  status: { powerLevel: 1, extraPoints: 0 },
  customDescriptors: [],
};

describe("CharacterCard", () => {
  it("groups card actions in a button and context menu", () => {
    const markup = renderToStaticMarkup(
      <CharacterCard
        character={character}
        onSelect={vi.fn()}
        onDelete={vi.fn()}
        onExport={vi.fn()}
        allFolders={[]}
        canMoveToFolder
        onMoveToFolder={vi.fn()}
        isDeleting={false}
        canToggleAdminHidden={false}
      />,
    );

    expect(markup).not.toContain(">Mais ações<");
    expect(markup).toContain('aria-label="Abrir ações da ficha Codinome"');
    expect(markup).toContain("Ações da ficha");
    expect(markup).toContain("Exportar ficha");
    expect(markup).toContain("Eliminar ficha");
    expect(markup).not.toContain("data-character-context-trigger");
    expect(markup).toContain("Acessar ficha de Codinome");
    expect(markup).toContain("Abrir ficha");
    expect(markup).toContain("Nível de poder 1");
    expect(markup).toContain('href="/dashboard/individual/character-1"');
  });

  it.each([
    ["#A31F4E", "#A31F4E"],
    [" #0f0 ", "#0f0"],
    ["#000000", "#000000"],
    ["#ffffff", "#ffffff"],
    ["", null],
    ["Azul", null],
    ["var(--background)", null],
  ])("uses the character's own accent for %j, or falls back to the theme", (favoriteColor, accent) => {
    const markup = renderToStaticMarkup(
      <CharacterCard
        character={{ ...character, identity: { ...character.identity, favoriteColor } }}
        onSelect={vi.fn()}
        onDelete={vi.fn()}
        isDeleting={false}
        canToggleAdminHidden={false}
      />,
    );

    if (accent) {
      expect(markup).toContain(`data-character-card-surface="true" style="--character-card-accent:${accent}"`);
    } else {
      expect(markup).not.toContain("--character-card-accent:");
    }
  });

  it("replaces the inherited visibility message with a visual state and accessible description", () => {
    const markup = renderToStaticMarkup(
      <CharacterCard
        character={character}
        onSelect={vi.fn()}
        onDelete={vi.fn()}
        isDeleting={false}
        canToggleAdminHidden={false}
        hiddenByFolder
      />,
    );
    const descriptionId = markup.match(/id="([^"]+)" class="sr-only">Oculta pela pasta/);
    expect(markup).toContain('data-character-card-hidden="true"');
    expect(markup).toContain("lucide-eye-off");
    expect(descriptionId?.[1]).toBeTruthy();
    expect(markup).toContain(`aria-describedby="${descriptionId?.[1]}"`);
    expect(markup.match(/Oculta pela pasta/g)).toHaveLength(1);
  });

  it("uses the same hidden visual cue for a directly hidden character, with its own accessible description", () => {
    const markup = renderToStaticMarkup(
      <CharacterCard
        character={{ ...character, adminHidden: true }}
        onSelect={vi.fn()}
        onDelete={vi.fn()}
        isDeleting={false}
        canToggleAdminHidden={false}

      />,
    );
    const descriptionId = markup.match(/id="([^"]+)" class="sr-only">Oculta p\/ admins/);
    expect(markup).toContain('data-character-card-hidden="true"');
    expect(markup).toContain("lucide-eye-off");
    expect(descriptionId?.[1]).toBeTruthy();
    expect(markup).toContain(`aria-describedby="${descriptionId?.[1]}"`);
    expect(markup.match(/Oculta p\/ admins/g)).toHaveLength(1);
  });

  it("does not expose complication approval on character cards", () => {
    const approvedCharacter: CharacterDocument = {
      ...character,
      identity: {
        ...character.identity,
        complications: [
          {
            id: "motivation",
            name: "Motivação: Justiça",
            description: "Protege inocentes e pune os culpados.",
          },
          {
            id: "identity",
            name: "Identidade",
            description: "A vida civil precisa permanecer protegida.",
          },
        ],
      },
    };

    const markup = renderToStaticMarkup(
      <CharacterCard
        character={approvedCharacter}
        onSelect={vi.fn()}
        onDelete={vi.fn()}
        isDeleting={false}
        canToggleAdminHidden={false}
      />,
    );

    expect(markup).not.toContain("data-approval-status");
    expect(markup).not.toContain("Complicações");
  });
});
