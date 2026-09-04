# Weaken Affects Insubstantial Design

Goal: Apply the source-backed Affects Insubstantial rank reduction when Weaken targets an explicitly identified insubstantial subject.

## Authority and scope

- Primary source: supplied English Mutants & Masterminds Deluxe Hero's Handbook, Chapter 6, printed p. 188.
- Affects Insubstantial works against insubstantial targets at half the effect's normal rank at rank 1, rounded down, or at full rank at rank 2.
- The catalog already contains afeta-intangivel, but no Weaken executor consumes it and no session state currently infers whether a target is insubstantial.

## Proposed contract

Weaken requests gain an optional targetIsInsubstantial boolean:

- absent or false preserves current behavior;
- true requires one or two applicable afeta-intangivel applications;
- one application uses floor(effectRank / 2);
- two applications use the full effect rank;
- zero or more than two applications are invalid for an insubstantial target.

Initial and simultaneous Weaken use the effective rank for the resistance CD and ledger maximum. Progressive and Concentration maintenance use the stored ledger maximum, preserving the effective rank across later saves.

## Invariants and compatibility

- Corporeal targets and legacy callers remain unchanged.
- The check keeps the same resistance and the same target; only the effective rank changes.
- Missing afeta-intangivel fails before attack, action, roller, temporary-modifier consumption, or session mutation.
- The target-state assertion remains caller-owned; the engine does not infer insubstantiality from descriptors or an Intangibility power.

## Non-goals

- No automatic character-state derivation, geometry, UI, generic effect integration, or cost recalculation.
