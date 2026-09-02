# Character Exchange Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a versioned, human- and AI-editable JSON exchange format to the character gallery, with individual/batch export, file/text import, an AI template, and atomic persistence across Firebase and local runtime.

**Architecture:** Keep parsing, validation, migration, serialization, ID remapping, and template generation in pure modules under `src/lib/character-exchange`. Convert validated input into a `CharacterImportPlan` that contains no external user/runtime metadata. Repositories execute that plan atomically, while the gallery only coordinates dialogs, downloads, and user feedback.

**Tech Stack:** TypeScript, React/Next.js App Router, Vitest, Firebase Firestore `writeBatch`, existing `CharacterRepository`/`LazyCharacterRepository`, localStorage repository, native `Blob`/`File` APIs.

**Spec:** `docs/superpowers/specs/2026-09-02-character-exchange-design.md`

## Global Constraints

- The canonical format is UTF-8 JSON with `format: "midnight.character-pack"` and `version: 1`.
- Import always creates new characters and never reuses external `id`, `userId`, timestamps, `version`, or `adminHidden`.
- `characters` must contain at least one item; `folders` may be empty.
- Validation completes before the first persistence call; invalid batches create nothing.
- Images are exported/imported only as `identity.profileImage` URLs and optional `identity.imagePosition`.
- The parser accepts JSON text and one fenced Markdown JSON block, but rejects surrounding prose.
- No new runtime dependency is added; validation is explicit and typed.
- Static attribute/skill metadata is not duplicated in exported files.
- Firebase and local runtime expose the same import result and folder/character relationships.

---

### Task 1: Define the portable format and import-plan contracts

**Files:**
- Create: `src/lib/character-exchange/types.ts`
- Create: `src/lib/character-exchange/constants.ts`
- Create: `src/lib/character-exchange/index.ts`
- Test: `src/lib/character-exchange/types.test.ts`

**Interfaces:**
- Produces `CHARACTER_PACK_FORMAT`, `CURRENT_CHARACTER_PACK_VERSION`, `CharacterPack`, `PortableFolder`, `PortableCharacter`, `PortableSkill`, `CharacterImportPlan`, `CharacterImportFields`, and `CharacterImportResult`.
- Consumes existing `CharacterData`, `CharacterDocument`, `Folder`, `IdentityData`, and `Power` types without importing React, Firebase, or browser globals.

- [ ] **Step 1: Write the failing contract test**

```ts
import { describe, expect, it } from "vitest";
import {
  CHARACTER_PACK_FORMAT,
  CURRENT_CHARACTER_PACK_VERSION,
} from "./constants";

describe("character exchange contract", () => {
  it("keeps the public format identifier and version stable", () => {
    expect(CHARACTER_PACK_FORMAT).toBe("midnight.character-pack");
    expect(CURRENT_CHARACTER_PACK_VERSION).toBe(1);
  });
});
```

- [ ] **Step 2: Run the contract test and verify it fails**

Run: `npm test -- --run src/lib/character-exchange/types.test.ts`

Expected: FAIL because the exchange constants do not exist yet.

- [ ] **Step 3: Implement the minimal typed contract**

Use these stable shapes:

```ts
export type CharacterImportFields = Omit<
  CharacterData,
  "userId" | "createdAt" | "updatedAt" | "version" | "adminHidden" | "folderId"
>;

export interface PortableFolder {
  key: string;
  name: string;
  parentKey: string | null;
}

export interface PortableSkill {
  id: string;
  value: number;
  others: number;
  parentId?: string;
  specialization?: string;
}

export interface PortableCharacter {
  folderKey?: string;
  identity: Omit<IdentityData, "complications"> & {
    complications: Array<{ name: string; description: string }>;
  };
  attributes: Record<string, number>;
  skills: PortableSkill[];
  powers: Power[];
  status: Record<string, unknown>;
  defenses?: Record<string, number>;
  customDescriptors: string[];
}

export interface CharacterPack {
  format: typeof CHARACTER_PACK_FORMAT;
  version: typeof CURRENT_CHARACTER_PACK_VERSION;
  meta?: { title?: string; description?: string; template?: boolean };
  folders: PortableFolder[];
  characters: PortableCharacter[];
  extensions?: Record<string, unknown>;
}

export interface CharacterImportPlan {
  folders: PortableFolder[];
  characters: Array<{
    folderKey?: string;
    data: CharacterImportFields;
  }>;
}

export interface CharacterImportResult {
  characterIds: string[];
  folderIds: Record<string, string>;
}
```

Exported power IDs are treated as local references by later tasks; their presence does not make them database IDs.

- [ ] **Step 4: Run the contract test and typecheck**

Run: `npm test -- --run src/lib/character-exchange/types.test.ts && npm run type`

Expected: PASS and exit code 0.

- [ ] **Step 5: Commit**

```bash
git add src/lib/character-exchange
git commit -m "feat(exchange): define character pack contract"
```

### Task 2: Implement canonical export and serialization

**Files:**
- Create: `src/lib/character-exchange/export.ts`
- Create: `src/lib/character-exchange/serialize.ts`
- Test: `src/lib/character-exchange/export.test.ts`

**Interfaces:**
- Consumes `CharacterDocument[]` and `Folder[]`.
- Produces `exportCharacterPack(selection)`, `serializeCharacterPack(pack)`, and `selectExportFolders(characters, folders, includeAllFolders)`.

- [ ] **Step 1: Write failing export tests**

Cover these observable behaviors:

```ts
it("exports one character without runtime metadata", () => {
  const pack = exportCharacterPack({ characters: [fixtureCharacter], folders });

  expect(pack.characters).toHaveLength(1);
  expect(pack.characters[0]).not.toHaveProperty("id");
  expect(pack.characters[0]).not.toHaveProperty("userId");
  expect(pack.characters[0]).not.toHaveProperty("createdAt");
  expect(pack.characters[0].attributes).toEqual({ FOR: 4 });
});

it("includes only ancestors for an individual export and all folders for a batch", () => {
  const individual = exportCharacterPack({
    characters: [fixtureCharacterInNestedFolder],
    folders,
  });
  const batch = exportCharacterPack({
    characters: allCharacters,
    folders,
    includeAllFolders: true,
  });

  expect(individual.folders.map((folder) => folder.name)).toEqual([
    "Raiz",
    "Vigilantes",
  ]);
  expect(batch.folders).toHaveLength(folders.length);
});

it("serializes canonical JSON with two-space indentation", () => {
  const source = serializeCharacterPack(exportCharacterPack({
    characters: [fixtureCharacter],
    folders: [],
  }));

  expect(source).toContain('"format": "midnight.character-pack"');
  expect(source).toContain("\n  \"version\": 1");
  expect(() => JSON.parse(source)).not.toThrow();
});
```

- [ ] **Step 2: Run the export tests and verify the expected failures**

Run: `npm test -- --run src/lib/character-exchange/export.test.ts`

Expected: FAIL because the exporter and serializer are not implemented.

- [ ] **Step 3: Implement the minimal exporter**

Build local folder keys from stable traversal order (`folder-1`, `folder-2`, ...), include only selected folders, and map each character's `folderId` to the generated key. Strip runtime metadata and IDs from complications. Emit only non-zero attribute values and skill entries with non-zero `value`/`others` or specialization data. Clone powers and replace IDs inside each power tree with deterministic local IDs while rewriting `effectOptions` and `modifierId` references consistently.

`exportCharacterPack` must preserve image URL/position, status, defenses, custom descriptors, and all user-authored power data. It must not mutate its inputs.

`serializeCharacterPack` returns `JSON.stringify(pack, null, 2) + "\n"`.

- [ ] **Step 4: Run focused tests and typecheck**

Run: `npm test -- --run src/lib/character-exchange/export.test.ts && npm run type`

Expected: PASS and exit code 0.

- [ ] **Step 5: Commit**

```bash
git add src/lib/character-exchange/export.ts src/lib/character-exchange/serialize.ts src/lib/character-exchange/export.test.ts
git commit -m "feat(exchange): export portable character packs"
```

### Task 3: Add parsing, validation, migration, import-plan creation, and AI template

**Files:**
- Create: `src/lib/character-exchange/errors.ts`
- Create: `src/lib/character-exchange/parse.ts`
- Create: `src/lib/character-exchange/validate.ts`
- Create: `src/lib/character-exchange/migrations.ts`
- Create: `src/lib/character-exchange/template.ts`
- Create: `src/lib/character-exchange/download.ts`
- Test: `src/lib/character-exchange/parse.test.ts`
- Test: `src/lib/character-exchange/template.test.ts`

**Interfaces:**
- Consumes text and untrusted JSON-shaped values.
- Produces `parseCharacterPack(source)`, `migrateCharacterPack(value)`, `validateCharacterPack(value)`, `toCharacterImportPlan(pack)`, `formatCharacterPackErrors(errors)`, and `createCharacterPackTemplate()`.

- [ ] **Step 1: Write failing parser and validator tests**

Cover valid JSON, fenced JSON, malformed input, future version, required-field paths, unknown references, folder cycles, non-HTTP image URLs, and the no-write boundary:

```ts
it("accepts raw JSON and one fenced JSON block", () => {
  const source = serializeCharacterPack(validPack);

  expect(parseCharacterPack(source)).toMatchObject({ ok: true });
  expect(parseCharacterPack(`\`\`\`json\n${source}\`\`\``)).toMatchObject({
    ok: true,
  });
});

it("reports precise paths and rejects the complete batch", () => {
  const result = parseCharacterPack(
    JSON.stringify({
      ...validPack,
      characters: [{ ...validPack.characters[0], identity: { ...validPack.characters[0].identity, heroName: "" } }],
    }),
  );

  expect(result).toEqual({
    ok: false,
    errors: [{ path: "characters[0].identity.heroName", message: expect.any(String) }],
  });
});

it("rejects a future format version without attempting migration", () => {
  const result = parseCharacterPack(
    JSON.stringify({ ...validPack, version: 99 }),
  );

  expect(result.ok).toBe(false);
  if (result.ok) throw new Error("expected the future version to be rejected");
  expect(formatCharacterPackErrors(result.errors)).toContain("versão");
});

it("generates an AI-editable example with the stable envelope", () => {
  const template = createCharacterPackTemplate();

  expect(template.format).toBe("midnight.character-pack");
  expect(template.version).toBe(1);
  expect(template.characters).toHaveLength(1);
  expect(template.meta?.template).toBe(true);
});
```

- [ ] **Step 2: Run focused tests and verify they fail for missing behavior**

Run: `npm test -- --run src/lib/character-exchange/parse.test.ts src/lib/character-exchange/template.test.ts`

Expected: FAIL because parser, validation, migration, and template modules do not exist.

- [ ] **Step 3: Implement parsing and explicit version migration**

Normalize a UTF-8 BOM and outer whitespace. Accept either a complete JSON document or exactly one fenced block matching `````json``/``````, then call `JSON.parse`. Reject any surrounding text. `migrateCharacterPack` must accept version 1, return a cloned normalized value, and throw a typed `CharacterPackVersionError` for versions above `CURRENT_CHARACTER_PACK_VERSION`; its switch structure must make a future v1-to-v2 migration a single explicit addition.

- [ ] **Step 4: Implement structural/domain validation and plan conversion**

Return discriminated results:

```ts
export interface CharacterPackError {
  path: string;
  message: string;
}

export type CharacterPackParseResult =
  | { ok: true; pack: CharacterPack; plan: CharacterImportPlan }
  | { ok: false; errors: CharacterPackError[] };
```

Validate all fields before creating the plan. Require at least one character, non-empty civil name/codename, finite bounded numbers, known attribute/skill IDs, unique folder keys, existing parent/folder references, acyclic folders, reconstructible power references, and `http`/`https` image URLs. Complete missing static attributes/skills/defenses with current platform defaults while leaving static definitions out of the public format. Strip all external runtime metadata while building `CharacterImportFields`.

- [ ] **Step 5: Implement the AI template**

Return a valid, deterministic v1 pack with `meta.template: true`, clear Portuguese instructions in `meta.description`, placeholder non-empty `identity.name`/`identity.heroName`, all editable identity keys, default status/defenses, empty powers/descriptors, and no internal IDs. The template must be downloadable and understandable without reading source code.

- [ ] **Step 6: Run focused tests, full tests, and typecheck**

Run: `npm test -- --run src/lib/character-exchange/parse.test.ts src/lib/character-exchange/template.test.ts && npm run type`

Expected: PASS and exit code 0.

- [ ] **Step 7: Commit**

```bash
git add src/lib/character-exchange
git commit -m "feat(exchange): validate and migrate character packs"
```

### Task 4: Add atomic import to Firebase, local, and lazy repositories

**Files:**
- Modify: `src/services/repository/character-repo.ts`
- Modify: `src/services/repository/local-character-repo.ts`
- Modify: `src/services/repository/lazy-character-repo.ts`
- Modify: `src/hooks/use-character-persistence.ts`
- Test: `src/services/repository/local-character-repo.test.ts`
- Test: `src/hooks/character-import-persistence.test.ts`

**Interfaces:**
- Consumes `CharacterImportPlan` from `@/lib/character-exchange`.
- Produces `importCharacterPack(plan: CharacterImportPlan): Promise<CharacterImportResult>` from each repository and the persistence hook.

- [ ] **Step 1: Write failing repository tests**

Add a local repository test that imports nested folders and two characters, then asserts new IDs, correct parent/character folder links, and one listener update after the complete operation:

```ts
it("imports a plan atomically with new IDs and mapped folders", async () => {
  const repository = new LocalCharacterRepository("import-user");
  const events: CharacterDocument[][] = [];
  repository.onCharactersChange((characters) => events.push(characters));

  const result = await repository.importCharacterPack(plan);
  const characters = await repository.listCharacters();
  const folders = await repository.listFolders();

  expect(result.characterIds).toHaveLength(2);
  expect(new Set(result.characterIds).size).toBe(2);
  expect(folders).toHaveLength(2);
  expect(folders.find((folder) => folder.name === "Filhos")?.parentId).toBe(
    result.folderIds.root,
  );
  expect(characters.every((character) => character.userId === "import-user")).toBe(true);
  expect(characters.find((character) => character.identity.heroName === "A")?.folderId).toBe(
    result.folderIds.child,
  );
  expect(events.at(-1)).toHaveLength(2);
});
```

- [ ] **Step 2: Run the repository test and verify it fails**

Run: `npm test -- --run src/services/repository/local-character-repo.test.ts src/hooks/character-import-persistence.test.ts`

Expected: FAIL because the repository interface and import method do not exist.

- [ ] **Step 3: Add the repository import contract and Firebase batch implementation**

Extend `CharacterRepository` with `importCharacterPack`. In `FirebaseCharacterRepository`, generate Firestore references for every folder and character before writing, map local folder keys to new document IDs, build normalized character payloads with the current repository user ID and fresh dates, and commit all folder/character writes through one `writeBatch`. Return generated IDs only after `commit()` succeeds. Reuse the existing character payload normalization instead of duplicating field rules.

- [ ] **Step 4: Implement the local atomic state transition**

In `LocalCharacterRepository`, generate all folder and character objects in temporary arrays/maps first. Resolve parent and character folder IDs from local keys, set `userId`, fresh dates, `version: 1`, and `adminHidden: false`, then replace the in-memory maps and write both storage keys once. Emit folder and character listeners only after preparation completes. Do not expose external IDs or mutate the input plan.

- [ ] **Step 5: Delegate through lazy repository and persistence hook**

Add the method to `LazyCharacterRepository` and expose a `useCharacterPersistence` callback that rejects missing `userId` before resolving the repository. Keep the method independent from autosave and selected-character state.

- [ ] **Step 6: Run focused tests and typecheck**

Run: `npm test -- --run src/services/repository/local-character-repo.test.ts src/hooks/character-import-persistence.test.ts && npm run type`

Expected: PASS and exit code 0.

- [ ] **Step 7: Commit**

```bash
git add src/services/repository src/hooks/use-character-persistence.ts src/hooks/character-import-persistence.test.ts
git commit -m "feat(exchange): persist character pack imports atomically"
```

### Task 5: Add gallery export/import/template controls

**Files:**
- Create: `src/components/pages/gallery/character-exchange-dialog.tsx`
- Create: `src/components/pages/gallery/character-exchange-dialog.test.tsx`
- Modify: `src/components/pages/gallery/gallery-actions.tsx`
- Modify: `src/components/pages/gallery/character-card.tsx`
- Modify: `src/components/pages/gallery/gallery-grid.tsx`
- Modify: `src/components/pages/gallery/character-gallery.tsx`
- Modify: `src/components/pages/gallery/use-gallery.ts`

**Interfaces:**
- Consumes pure exchange functions and `useCharacterPersistence.importCharacterPack`.
- Produces accessible actions named `Importar fichas`, `Exportar galeria`, `Exportar ficha`, and `Baixar modelo para IA`.

- [ ] **Step 1: Write failing UI contract tests**

Test server-rendered markup/source contracts for the user-visible controls and the no-write boundary:

```tsx
it("offers file upload, code paste, validation summary, and AI template download", () => {
  const markup = renderToStaticMarkup(
    <CharacterExchangeDialog
      open
      folders={[]}
      onOpenChange={vi.fn()}
      onImport={vi.fn()}
    />,
  );

  expect(markup).toContain('type="file"');
  expect(markup).toContain('accept=".json,application/json"');
  expect(markup).toContain("Colar código");
  expect(markup).toContain("Baixar modelo para IA");
  expect(markup).toContain("Importar fichas");
});

it("does not expose import confirmation before the source is valid", () => {
  const markup = renderToStaticMarkup(
    <CharacterExchangeDialog
      open
      folders={[]}
      onOpenChange={vi.fn()}
      onImport={vi.fn()}
    />,
  );

  expect(markup).not.toContain('data-import-ready="true"');
});
```

Add `onExport` to `CharacterCard` and `GalleryGrid`, and test that the card exposes the individual export action without changing its select/delete behavior.

- [ ] **Step 2: Run the focused UI tests and verify the expected failures**

Run: `npm test -- --run src/components/pages/gallery/character-exchange-dialog.test.tsx`

Expected: FAIL because the dialog and actions do not exist.

- [ ] **Step 3: Implement the exchange dialog**

Keep dialog state local: source text, selected file name, parse result, validation errors, importing state, and result summary. Both file selection (`File.text()`) and textarea changes call the same `parseCharacterPack`. Render errors with their paths, render valid counts, and call `onImport(result.plan)` only from the confirm button. Disable confirmation until `ok: true`; reset source and plan on close or source replacement. Use the pure `serializeCharacterPack(createCharacterPackTemplate())` output for the template download.

- [ ] **Step 4: Add download helpers and gallery actions**

Create `src/lib/character-exchange/download.ts` as a browser-only helper that creates a JSON `Blob`, an object URL, a temporary anchor, and revokes the URL after the click. Add a gallery actions menu with import, batch export, and AI template download. Disable import/export while the admin gallery is showing the account list (`isAdminMode && !targetUserId`).

- [ ] **Step 5: Add individual card export and wire the gallery**

Add an `onExport` callback to `CharacterCard`, render a touch-friendly export button next to existing character actions, and stop propagation so export never opens the character. Pass the callback through `GalleryGrid`. In `CharacterGallery`, export one character with its ancestor folders, export all current-context characters with all folders, open/close the dialog, call the gallery hook import method, and show the existing toast/error surface with the imported counts. Do not navigate after batch import.

- [ ] **Step 6: Run focused UI tests, full tests, lint, and typecheck**

Run: `npm test -- --run src/components/pages/gallery/character-exchange-dialog.test.tsx src/components/pages/gallery/gallery-dialog-skeleton.test.tsx && npm run type && npm run lint`

Expected: PASS, TypeScript exit 0, and lint with zero errors. Existing lint warnings remain documented by the repository configuration.

- [ ] **Step 7: Commit**

```bash
git add src/components/pages/gallery src/lib/character-exchange/download.ts
git commit -m "feat(gallery): add character import and export flows"
```

### Task 6: End-to-end verification and integration review

**Files:**
- Modify: any exchange files only if verification exposes a defect
- Test: existing suite plus all `src/lib/character-exchange/*.test.ts` and gallery exchange tests

- [ ] **Step 1: Run the complete test suite**

Run: `npm test -- --run`

Expected: all test files and tests pass with zero failures.

- [ ] **Step 2: Run production checks**

Run: `npm run type && npm run lint && npm run build && git diff --check`

Expected: TypeScript, lint, production build, and whitespace checks exit successfully. Report any pre-existing warnings separately from errors.

- [ ] **Step 3: Review the final behavior against the specification**

Confirm the following manually from code/tests: individual and batch exports; upload and paste use the same parser; template download; no runtime metadata in output; new IDs on import; folder ancestry mapping; validation before persistence; future-version rejection; local/Firebase repository parity; image URLs preserved without binary embedding.

- [ ] **Step 4: Review the final diff and commit history**

Run: `git status --short --branch && git diff --stat && git log --oneline -6`

Expected: only exchange implementation/spec files are present, commits use Conventional Commit messages, and no generated artifacts or secrets are staged.
