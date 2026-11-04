# Homing Affliction Composition Design

**Date:** 2026-09-04
**Status:** implemented and verified
**Primary rule source:** Mutants & Masterminds Deluxe Hero's Handbook, English PDF, Chapter 6, printed pp. 149 and 193 (PDF physical pp. 150 and 194)

## Problem

Homing already retries generic attacks, Damage and Weaken, while the initial
Affliction attack is now explicit. The engine still lacks the composition that
retries the attack on the next turn and resolves Affliction resistance only
when a retry hits.

## Rule and evidence boundary

- Homing gives a ranged effect one additional attack opportunity per rank;
  each retry starts on the user's next turn, uses a free action to maintain,
  allows other actions and permits only one check per round.
- The same accurate sense tracks the target; concealment that defeats it loses
  the lock. Countering before the hit or hitting another target also ends the
  remaining chances.
- Affliction's attack/resistance/stage pipeline remains unchanged: only a hit
  permits Fortitude/Will resistance against `10 + rank`.

## Scope

### Included

1. Preserve the complete Affliction request in an explicit Homing retry.
2. Validate active actor, turn key, lock state and configured retry budget.
3. Retry with a free action, resolving resistance only after a hit.
4. Carry the remaining retry budget and next turn key after another miss.

### Explicitly excluded

- Senses, concealment detection, Countering, target identity detection,
  geometry, persisted queues, authorization, UI, replay, Multiattack,
  Progressive and Concentration maintenance.

## Invariants

- A retry never spends a second resistance action; the attack action is the
  only action consumed.
- A retry miss does not roll resistance or apply a condition.
- A retry hit consumes one Homing attempt and applies the normal Affliction
  stage pipeline.
- Existing lock-break reasons remain caller-provided and are rejected before
  rolling or consuming an action.

## Proposed API

```ts
export interface PowerHomingAfflictionRequest {
  use: PowerAttackWithAfflictionRequest;
  attemptsRemaining: number;
  nextTurnKey: string;
}
```

The normal result gains an optional `homing` continuation with the full
Affliction request, remaining attempts and next turn key.

## Verification

- focused tests for initial miss continuation, retry miss, retry hit,
  free-action/turn validation, lock break and no resistance on miss;
- existing generic, Damage, Weaken and Affliction regressions;
- full Vitest suite, type, lint, Prettier, diff check and production build.

## Related notes

- [[_Pesquisa - Affliction Attack]]
- [[_Pesquisa - Homing]]
- [[_Pesquisa - Homing Damage]]
- [[_Pesquisa - Multiattack Affliction]]
- [[05 Gaps - Poderes, Limites e Resolução]]
- [[10 Backlog Priorizado - Plataforma M&M]]

## Implementation result

- `executePowerAttackWithAffliction` now returns a typed Homing continuation
  after a ranged miss, preserving the full Affliction request and remaining
  budget.
- `executeHomingPowerAttackWithAffliction` validates lock, active actor, turn
  key and configured budget, retries with a free action and reuses the normal
  attack/resistance/stage pipeline on a hit.
- A retry miss does not roll resistance and carries the next turn key; existing
  lock-break reasons remain explicit caller input.
- Full gate passed: 155 test files / 1,203 tests, TypeScript, lint with zero
  errors and four pre-existing warnings, Prettier, `git diff --check` and
  production build. The build retains the known non-blocking Edge Runtime
  warning.
