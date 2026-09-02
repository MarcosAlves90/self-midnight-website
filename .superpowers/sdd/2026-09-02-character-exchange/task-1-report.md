# Task 1 report: portable format and import-plan contracts

## Status

Implemented Task 1 on branch `beast/character-exchange`.

## Red-green evidence

### Red

Command:

```text
npm test -- --run src/lib/character-exchange/types.test.ts
```

Result: expected failure. Vitest reported:

```text
Error: Failed to load url ./constants ... Does the file exist?
Failed Suites 1
Tests no tests
```

### Green

Command:

```text
npm test -- --run src/lib/character-exchange/types.test.ts && npm run type
```

Result: success, exit code 0.

```text
✓ src/lib/character-exchange/types.test.ts (1 test)
Test Files 1 passed (1)
Tests 1 passed (1)
> tsc --noEmit
```

## Changed files

- `src/lib/character-exchange/types.test.ts` — stable format/version contract test.
- `src/lib/character-exchange/constants.ts` — JSON v1 format identifier and version constants.
- `src/lib/character-exchange/types.ts` — portable pack, folder, character, skill, import plan, and import result types.
- `src/lib/character-exchange/index.ts` — public exports for the exchange contract.
- `.superpowers/sdd/2026-09-02-character-exchange/task-1-report.md` — this report.

## Implementation notes

- The public format remains `midnight.character-pack` with version `1`.
- Domain types are imported with `import type`; the contract has no React, Firebase, browser, runtime, or persistence dependencies.
- `CharacterImportFields` omits `userId`, timestamps, `version`, `adminHidden`, and `folderId` exactly as specified.
- Exported power IDs remain local references for later tasks; no database-ID behavior was added.
