# Incapacitated condition runtime — Implementation Plan

## Scope

Close the missing read-time implications of the already persisted
`incapacitado` and `moribundo` conditions. Keep the domain pure and preserve
legacy serialized IDs.

## Steps

1. Add failing contracts for the shared predicate, action restriction,
   awareness, active-defense projection, Defensive Roll, public exports, and
   action consumers.
2. Run the focused contracts and record the expected RED failures before
   production changes.
3. Add the compatibility-aware incapacitating-condition predicate.
4. Reuse it in session action, awareness, active-defense, and toughness
   projections.
5. Run focused GREEN tests, then the full regression and repository gates.
6. Update the Obsidian research note, index, coverage map, gaps, backlog,
   task ledger, and diary with source pages, code evidence, limits, and
   commit hashes.

## Verification

- Focused Vitest files for session projections, character defense, combat
  action consumption, defense targets, and public barrels.
- Full `npm test` regression.
- `npm run type`, `npm run lint`, `npm run build`.
- Directed Prettier and `git diff --check`.

## Rollback

The implementation is isolated to a new predicate and read-time consumers.
Reverting the implementation commit restores the previous projection behavior
without a data migration.
