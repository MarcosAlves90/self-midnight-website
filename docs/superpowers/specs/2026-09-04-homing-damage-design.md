# Homing + Damage Design

**Date:** 2026-09-04  
**Status:** implemented and verified  
**Primary rule source:** Mutants & Masterminds Deluxe Hero's Handbook, English PDF, Chapter 6, printed p. 193 (physical PDF p. 194)

## Problem

The generic attack executor already returns a bounded Homing retry after a ranged attack misses, but the specialized Damage executor currently discards that retry. A caller therefore cannot schedule a Homing Damage attack without manually rebuilding the complete Damage Resistance request, and a retry cannot automatically run the resistance and consequence pipeline.

## Rule and evidence boundary

- Homing applies only to a ranged attack effect.
- Each application grants one additional attack attempt on the next turn as a free action.
- A retry must use the specialized Damage executor so a hit resolves Damage Resistance, damage consequences, reaction occurrence, secondary effect, and optional immediate Fortitude through the same pipeline as the first attack.
- The book rule does not authorize a retry for the current Affliction operation: this codebase models `executePowerSavingThrowWithAffliction` as a direct saving throw, not an attack. Adding Homing there would change the operation's semantics.

## Scope

### Included

1. Preserve the full `PowerAttackWithDamageResistanceRequest` inside a typed Homing retry.
2. Expose `executeHomingPowerAttackWithDamageResistance` with the same bounded turn-key and configured-application guards as the generic attack executor.
3. Force retry action type to `free` while keeping Damage Resistance and all downstream consequences intact.
4. Allow `advanceEncounterTurn` to execute scheduled specialized Homing Damage retries and propagate both encounter and session state.
5. Cover initial miss, retry hit, retry continuation, invalid retry state, and scheduled execution with tests.

### Explicitly excluded

- Homing + Affliction, because the existing Affliction operation has no attack check.
- Homing + Weaken, which remains a separate slice because its resistance and trait ledger are a distinct specialized pipeline.
- Persistent storage, UI, replay, or automatic queue persistence.

## Invariants

- No resistance save occurs when the attack misses.
- A retry never consumes a standard or move action.
- A retry cannot execute before its exact `nextTurnKey`.
- `attemptsRemaining` is positive and never exceeds the configured `teleguiado` applications.
- A retry hit may emit the same Damage outputs as an initial hit, including secondary scheduling.
- Inputs and source encounter/session remain immutable.

## Proposed API

```ts
export interface PowerHomingDamageResistanceRequest {
  use: PowerAttackWithDamageResistanceRequest;
  attemptsRemaining: number;
  nextTurnKey: string;
}

export interface PowerAttackWithDamageResistanceResult {
  // existing fields...
  homing?: PowerHomingDamageResistanceRequest;
}

export function executeHomingPowerAttackWithDamageResistance(
  encounter: EncounterState,
  session: SessionState,
  request: PowerHomingDamageResistanceRequest,
  rollD20?: D20Roller,
  rollMoribundFortitude?: D20Roller,
): PowerAttackWithDamageResistanceResult;
```

`AdvanceEncounterTurnOptions` gains a separate specialized schedule and roller. The result exposes specialized retry results separately from generic attack-only retries so callers cannot confuse the two contracts.

## Failure behavior

- malformed specialized retry: throw before any roll;
- actor not active: throw;
- turn key mismatch: throw;
- missing or insufficient `teleguiado`: throw;
- initial/retry miss: return a bounded `homing` request and no resistance/consequence;
- hit: resolve the complete specialized pipeline and omit `homing` unless another attempt remains after a miss.

## Verification

- focused tests for Damage executor and encounter turn scheduler;
- full Vitest suite;
- TypeScript check, lint, Prettier check, diff check, and production build.

## Result

- Focused executor and scheduler tests: 51 passed.
- Full suite: 149 files and 1,127 tests passed.
- `npm run type`, lint, Prettier, and `git -c core.whitespace=cr-at-eol diff --check` passed.
- `npm run build` passed; the existing Edge Runtime static-generation warning remains non-blocking.
- Implementation commits: `1ccfdac` and `caf133f`, published to `origin/release/general`.

## Related notes

- [[_Pesquisa - Homing]]
- [[_Pesquisa - Damage Secondary Effect]]
- [[05 Gaps - Poderes, Limites e Resolução]]
- [[10 Backlog Priorizado - Plataforma M&M]]
