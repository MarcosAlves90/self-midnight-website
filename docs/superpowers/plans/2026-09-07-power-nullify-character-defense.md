# Plan: Character Defense Projection in Nullify

## Slice boundary

Deliver one deterministic boundary change: let a `PowerNullifyTarget` carry an
optional character projection source and derive Will/Fortitude from the shared
defense projector. Keep legacy raw target defenses and all existing Nullify
outcomes compatible.

## TDD sequence

1. Add focused tests for absent Awareness, absent Stamina, eligible defense,
   ambiguous source rejection, subject targets, and legacy targets.
2. Run the focused suite to capture RED failures.
3. Add the optional typed source and validation.
4. Update `getTargetResistance` to use the projected defense and fall back to
   effect rank when the selected defense is absent.
5. Run focused tests, the public barrel tests, typecheck, lint, Prettier, build,
   and the full suite.
6. Update the Obsidian research/index/map/backlog/task notes with the PDF page,
   exact scope, validation, commit, and remaining limits.

## Files expected

- `src/modules/power-uses/domain/execute-power-nullify.ts`
- `src/modules/power-uses/domain/execute-power-nullify.test.ts`
- `src/modules/power-uses/index.test.ts` if public type coverage needs it
- `src/modules/power-uses/index.ts` only if a new public type is introduced

## Explicit non-expansion

Do not create an automatic Nullify failure, change Damage, add a route, infer
geometry, or alter the existing outcome/retry/ledger semantics.
