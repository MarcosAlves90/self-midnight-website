import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const galleryGridSource = readFileSync(
  fileURLToPath(new URL("./gallery-grid.tsx", import.meta.url)),
  "utf8",
);
const characterCardSource = readFileSync(
  fileURLToPath(new URL("./character-card.tsx", import.meta.url)),
  "utf8",
);
const folderCardSource = readFileSync(
  fileURLToPath(new URL("../../ui/custom/folder-card.tsx", import.meta.url)),
  "utf8",
);
const cardActionsSource = readFileSync(
  fileURLToPath(
    new URL("../../ui/custom/card-actions-menu.tsx", import.meta.url),
  ),
  "utf8",
);
const dropdownMenuSource = readFileSync(
  fileURLToPath(new URL("../../ui/dropdown-menu.tsx", import.meta.url)),
  "utf8",
);
const dropdownSubTriggerSource = dropdownMenuSource.slice(
  dropdownMenuSource.indexOf("function DropdownMenuSubTrigger"),
  dropdownMenuSource.indexOf("function DropdownMenuSubContent"),
);

describe("gallery mobile character actions", () => {
  it("keeps the shared actions menu available on touch layouts", () => {
    expect(cardActionsSource).toContain('size="icon"');
    expect(cardActionsSource).toContain("rounded-full");
    expect(characterCardSource).toContain("CardActionsButton");
    expect(cardActionsSource).toContain("ContextMenuTrigger");
  });

  it("passes folder actions to the shared menu", () => {
    expect(galleryGridSource).toContain("allFolders={allFolders}");
    expect(galleryGridSource).toContain("canMoveToFolder={");
    expect(characterCardSource).toContain("Mover para...");
  });

  it("enables the same context-menu interaction for folders", () => {
    expect(folderCardSource).toContain("CardActionsMenu");
    expect(cardActionsSource).toContain("ContextMenuTrigger");
    expect(folderCardSource).toContain("CardActionsButton");
  });

  it("does not depend on a hidden fixed trigger for pointer positioning", () => {
    expect(characterCardSource).not.toContain("contextMenuPosition");
    expect(characterCardSource).not.toContain(
      'data-character-context-trigger="true"',
    );
  });

  it("stops menu clicks from bubbling into card navigation", () => {
    expect(cardActionsSource).toContain("onClick={stopPropagation}");
  });

  it("keeps the move submenu icon separated from its label", () => {
    expect(dropdownSubTriggerSource).toContain("items-center gap-2 rounded-sm");
  });
});
