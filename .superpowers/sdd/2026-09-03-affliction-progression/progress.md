# SDD Progress — affliction progression

## Scope

- Spec: `docs/superpowers/specs/2026-09-03-affliction-progression-design.md`
- Plan: `docs/superpowers/plans/2026-09-03-affliction-progression.md`
- Goal: enforce non-cumulative progression for conditions from the same Affliction.

## Tasks

- [x] Define replacement, no-downgrade, compatibility, and event-order contracts.
- [x] Add red tests for higher-stage replacement and lower-stage no-op.
- [x] Implement source/target correlation and ordered session events.
- [x] Preserve the legacy `event` field and source-less table behavior.
- [x] Run focused tests, full suite, typecheck, lint, Prettier on touched files, build, and diff check.
- [x] Update Obsidian and publish documentation ledger.

## Evidence

- Focused: 2 files, 16 tests passed.
- Full suite: 102 files, 650 tests passed.
- `npm run type`: passed.
- `npm run lint`: passed with 0 errors and existing warnings.
- Prettier check for the touched implementation/spec files: passed before restoring unrelated legacy formatting.
- `npm run build`: passed; Next.js compiled and generated the application routes.
- `git diff --check`: passed.

## Implementation

- `applyAfflictionStage` finds related conditions only when the selected stage has a `source` matching the target.
- Higher stages remove previous related conditions and apply the new one.
- Same/lower stages preserve the highest existing condition and return an empty event list.
- The existing `event` field remains the final apply event; `events` provides the complete ordered transition.

## Commits

- `d1e909c fix(combat): prevent affliction downgrades`

## Closure

- Implementation and documentation are ready to publish on `origin/release/general`.
- `origin/main` must remain unchanged at `3a1390c992f8b44f0ef260e345c28302bc596123`.
