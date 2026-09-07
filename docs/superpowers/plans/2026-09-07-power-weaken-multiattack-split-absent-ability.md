# Plan: Absent Ability in Multiattack/Split Weaken

## Slice boundary

Implement per-target, opt-in automatic-failure outcomes for Multiattack and
Split Weaken while preserving the existing legacy executors and result shapes.

## TDD sequence

1. Add RED tests for Multiattack and Split mixed targets, miss isolation,
   allocated-rank preservation, and eligible target modifiers.
2. Run both focused files to capture the missing outcome API.
3. Add a shared after-hit Weaken outcome resolver that reuses the existing
   automatic-failure contract and consumes temporary modifiers once.
4. Add target-character propagation and parallel Multiattack/Split outcome
   executors, following the existing Affliction outcome shape.
5. Export the new public functions/types and run focused, full, static, format,
   diff, and build gates.
6. Update the Obsidian research/index/map/backlog/task notes with the PDF pages,
   exact limits, validation and commit.

## Explicit non-expansion

Do not modify the legacy result shape, Damage, Toughness, Homing retry,
Secondary/Progressive/Concentration maintenance, persistence or UI.
