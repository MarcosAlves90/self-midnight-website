import type { ReactElement, ReactNode } from "react";
import { Children, isValidElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  createCharacterPackTemplate,
  serializeCharacterPack,
} from "@/lib/character-exchange";

type TestProps = { children?: ReactNode; [key: string]: any };
type TestElement = ReactElement<TestProps>;

const hookRuntime = vi.hoisted(() => ({
  values: [] as unknown[],
  index: 0,
}));

vi.mock("react", async (importOriginal) => {
  const react = await importOriginal<typeof import("react")>();

  return {
    ...react,
    useState: <T,>(initial: T) => {
      const index = hookRuntime.index++;
      if (!(index in hookRuntime.values)) hookRuntime.values[index] = initial;
      const setValue = (next: T | ((previous: T) => T)) => {
        const previous = hookRuntime.values[index] as T;
        hookRuntime.values[index] =
          typeof next === "function"
            ? (next as (previous: T) => T)(previous)
            : next;
      };
      return [hookRuntime.values[index] as T, setValue] as const;
    },
    useRef: <T,>(initial: T) => {
      const index = hookRuntime.index++;
      if (!(index in hookRuntime.values)) {
        hookRuntime.values[index] = { current: initial };
      }
      return hookRuntime.values[index] as { current: T };
    },
    useMemo: <T,>(factory: () => T) => {
      hookRuntime.index++;
      return factory();
    },
    useCallback: <T extends (...args: never[]) => unknown>(callback: T) => {
      hookRuntime.index++;
      return callback;
    },
  };
});

vi.mock("@/components/ui/dialog", () => ({
  Dialog: ({ children }: { children: ReactNode }) => <>{children}</>,
  DialogContent: ({ children }: { children: ReactNode }) => (
    <div>{children}</div>
  ),
  DialogDescription: ({ children }: { children: ReactNode }) => (
    <p>{children}</p>
  ),
  DialogFooter: ({ children }: { children: ReactNode }) => (
    <div>{children}</div>
  ),
  DialogHeader: ({ children }: { children: ReactNode }) => (
    <div>{children}</div>
  ),
  DialogTitle: ({ children }: { children: ReactNode }) => <h2>{children}</h2>,
}));

import { CharacterExchangeDialog } from "./character-exchange-dialog";

function renderDialog(onImport = vi.fn()): TestElement {
  hookRuntime.index = 0;
  return CharacterExchangeDialog({
    open: true,
    folders: [],
    onOpenChange: vi.fn(),
    onImport,
  }) as TestElement;
}

function resetHooks() {
  hookRuntime.values = [];
  hookRuntime.index = 0;
}

function findElement(
  node: ReactNode,
  predicate: (element: TestElement) => boolean,
): TestElement | undefined {
  if (!isValidElement(node)) return undefined;
  const element = node as TestElement;
  if (predicate(element)) return element;

  for (const child of Children.toArray(element.props.children)) {
    const match = findElement(child, predicate);
    if (match) return match;
  }

  return undefined;
}

function findFileInput(tree: ReactNode): TestElement | undefined {
  return findElement(
    tree,
    (element) => element.type === Input && element.props.type === "file",
  );
}

function findTextarea(tree: ReactNode): TestElement | undefined {
  return findElement(
    tree,
    (element) =>
      element.type === Textarea && element.props.id === "character-pack-source",
  );
}

function findImportButton(tree: ReactNode): TestElement | undefined {
  return findElement(
    tree,
    (element) =>
      element.type === Button &&
      Children.toArray(element.props.children).some(
        (child) => child === "Importar fichas",
      ),
  );
}

function textContent(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (!isValidElement(node)) return "";
  return Children.toArray((node as TestElement).props.children)
    .map(textContent)
    .join("");
}

describe("CharacterExchangeDialog interactions", () => {
  it("keeps the latest pasted source when an older file read resolves later", async () => {
    resetHooks();
    const onImport = vi.fn().mockResolvedValue({
      characterIds: ["created-1"],
      folderIds: {},
    });
    let resolveOldFile!: (source: string) => void;
    const oldFile = {
      name: "old.json",
      text: () =>
        new Promise<string>((resolve) => {
          resolveOldFile = resolve;
        }),
    };

    let tree = renderDialog(onImport);
    const fileInput = findFileInput(tree);
    expect(fileInput).toBeDefined();
    const pendingFileChange = fileInput!.props.onChange({
      target: { files: [oldFile] },
    });

    const textarea = findTextarea(tree);
    expect(textarea).toBeDefined();
    textarea!.props.onChange({
      target: { value: serializeCharacterPack(createCharacterPackTemplate()) },
    });

    tree = renderDialog(onImport);
    expect(
      findElement(
        tree,
        (element) => element.props["data-import-ready"] === "true",
      ),
    ).toBeDefined();

    resolveOldFile("{ invalid json");
    await pendingFileChange;

    tree = renderDialog(onImport);
    expect(
      findElement(
        tree,
        (element) => element.props["data-import-ready"] === "true",
      ),
    ).toBeDefined();

    const importButton = findImportButton(tree);
    expect(importButton?.props.disabled).toBe(false);
    await importButton!.props.onClick();
    expect(onImport).toHaveBeenCalledWith(
      expect.objectContaining({
        characters: [expect.objectContaining({ data: expect.any(Object) })],
      }),
    );
  });

  it("ignores an older file read rejection after a newer source is valid", async () => {
    resetHooks();
    let rejectOldFile!: (error: Error) => void;
    const oldFile = {
      name: "old.json",
      text: () =>
        new Promise<string>((_resolve, reject) => {
          rejectOldFile = reject;
        }),
    };

    let tree = renderDialog();
    const pendingFileChange = findFileInput(tree)!.props.onChange({
      target: { files: [oldFile] },
    });
    findTextarea(tree)!.props.onChange({
      target: { value: serializeCharacterPack(createCharacterPackTemplate()) },
    });

    rejectOldFile(new Error("read failed"));
    await pendingFileChange;

    tree = renderDialog();
    expect(
      findElement(
        tree,
        (element) => element.props["data-import-ready"] === "true",
      ),
    ).toBeDefined();
    expect(textContent(tree)).not.toContain("Não foi possível ler o arquivo");
  });

  it("blocks invalid imports and clears a validated plan when the dialog closes", async () => {
    resetHooks();
    const onImport = vi.fn();
    let tree = renderDialog(onImport);
    const textarea = findTextarea(tree);
    textarea!.props.onChange({ target: { value: "{ invalid json" } });

    tree = renderDialog(onImport);
    const invalidImportButton = findImportButton(tree);
    expect(invalidImportButton?.props.disabled).toBe(true);
    await invalidImportButton!.props.onClick();
    expect(onImport).not.toHaveBeenCalled();

    findTextarea(tree)!.props.onChange({
      target: { value: serializeCharacterPack(createCharacterPackTemplate()) },
    });
    tree = renderDialog(onImport);
    expect(
      findElement(
        tree,
        (element) => element.props["data-import-ready"] === "true",
      ),
    ).toBeDefined();

    tree.props.onOpenChange(false);
    tree = renderDialog(onImport);
    expect(
      findElement(
        tree,
        (element) => element.props["data-import-ready"] === "true",
      ),
    ).toBeUndefined();
  });

  it("shows the asynchronous import result after persistence resolves", async () => {
    resetHooks();
    let resolveImport!: (result: {
      characterIds: string[];
      folderIds: Record<string, string>;
    }) => void;
    const onImport = vi.fn(
      () =>
        new Promise<{
          characterIds: string[];
          folderIds: Record<string, string>;
        }>((resolve) => {
          resolveImport = resolve;
        }),
    );
    let tree = renderDialog(onImport);
    findTextarea(tree)!.props.onChange({
      target: { value: serializeCharacterPack(createCharacterPackTemplate()) },
    });

    tree = renderDialog(onImport);
    const pendingImport = findImportButton(tree)!.props.onClick();
    tree = renderDialog(onImport);
    expect(findImportButton(tree)?.props.disabled).toBe(true);

    resolveImport({
      characterIds: ["created-1"],
      folderIds: { root: "folder-1" },
    });
    await pendingImport;
    tree = renderDialog(onImport);
    expect(textContent(tree)).toContain("Importação concluída: 1 ficha(s)");
  });
});
