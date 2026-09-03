# SDD Progress — power affliction

## Scope

- Spec: `docs/superpowers/specs/2026-09-03-power-affliction-design.md`
- Plan: `docs/superpowers/plans/2026-09-03-power-affliction.md`
- Goal: derive Aflição stages from persisted effect options and apply the selected condition after the saving throw.

## Tasks

- [x] Define the option-driven contract and invariants.
- [x] Add red tests for configured/default stages, resistance, invalid options, and immutability.
- [x] Compose `executePowerSavingThrow` with `applyAfflictionStage`.
- [x] Add public barrel regression.
- [x] Run focused tests, full suite, typecheck, lint, changed-file Prettier, build, and diff check.
- [x] Update Obsidian and publish documentation ledger.

## Evidence

- Focused: 2 files, 14 tests passed.
- Full suite: 102 files, 648 tests passed.
- `npm run type`: passed.
- `npm run lint`: passed with 0 errors and existing warnings.
- Changed-file Prettier check: passed.
- `npm run build`: passed; Next.js compiled and generated the application routes.
- `git diff --check`: passed.
- The broad Prettier check was not used as a gate because it reports pre-existing formatting differences in unrelated `power-uses` files outside this slice.

## Implementation

- `executePowerSavingThrowWithAffliction` accepts a use request without a duplicated save kind.
- The effect `aflicao` options provide resistance and the three catalog-backed conditions, with defaults matching the UI.
- Invalid resistance/condition options fail before the d20 roller is called.
- `applyAfflictionStage` chooses the greatest configured stage within the failure degree and applies a typed condition with a caller-owned instance prefix.

## Commits

- `06973a0 feat(power-uses): derive affliction consequences`

## Closure

- Implementation and documentation are ready to publish on `origin/release/general`.
- `origin/main` must remain unchanged at `3a1390c992f8b44f0ef260e345c28302bc596123`.
