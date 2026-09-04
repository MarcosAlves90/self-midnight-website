# Simultaneous Weaken Design

**Goal:** Implement the Mutants & Masterminds `Simultaneous` extra for `Weaken` while preserving the existing single-trait executor.

## Authority and scope

- Primary source: supplied English *Mutants & Masterminds Deluxe Hero's Handbook*, Chapter 6, printed p. 187, `Weaken` extras.
- `Simultaneous` applies only to a `Broad Weaken`; one attack and one resistance check can affect every selected trait in the broad set.
- On a failed resistance check, each selected trait loses the difference between the resistance DC and the check result, capped independently at the power rank.
- The caller supplies explicit `traitIds`. The engine does not infer a trait catalog or silently select traits.
- This slice covers the pure domain executor and public barrel. UI, automatic trait selection, and a new persisted event type are out of scope.

## Proposed contract

Add `executePowerAttackWithSimultaneousWeaken(encounter, session, request, rollD20?)` in a focused domain module.

```ts
interface SimultaneousPowerAttackWithWeakenRequest {
  use: PowerAttackUseRequest;
  traitIds: readonly string[];
  resistanceModifiers: readonly CheckModifier[];
}

interface SimultaneousPowerAttackWithWeakenResult {
  request: SimultaneousPowerAttackWithWeakenRequest;
  attack: PowerAttackUseResult;
  resistance: SavingThrowResolution | null;
  weakenedTraits: readonly WeakenedTrait[];
  lostPoints: number;
  status: "miss" | "resisted" | "weakened" | "capped";
  session: SessionState;
  events: readonly SessionEvent[];
}
```

The result contains one `WeakenedTrait` per selected trait that changes. If all selected traits are already capped, it returns `capped` with no state event. If the attack misses or the target resists, it returns no weakened traits and does not apply a ledger event. Temporary resistance modifiers are consumed exactly once, as in the existing Weaken executor.

## Invariants and errors

- `traitIds` must be a non-empty array of non-empty strings with no duplicates.
- The power effect must be `enfraquecer`.
- The power must contain both `amplo` and `simultaneo` modifiers for `enfraquecer`; otherwise the request is rejected before rolling.
- Object-target and object-only restrictions use the shared target guard.
- Every changed trait is capped at `power.rank`; the common loss margin is calculated once and applied independently.
- State remains immutable and events are applied in the same order as `traitIds`.
- A successful resistance check produces no weaker ledger and does not consume an action beyond the attack executor's existing behavior.

## Test strategy

Tests will prove validation before rolling, one attack plus one save, common loss across multiple traits, independent caps, resisted/miss/capped outcomes, modifier requirements, object restrictions, event ordering, immutability, and the public barrel export. Existing single-trait tests remain unchanged.

## Deliberate non-goals

- No automatic discovery of all traits in a broad set.
- No change to object resistance semantics or UI selection in this slice.
- No changes to `WeakenedTrait` shape; each trait remains an independent ledger entry.
