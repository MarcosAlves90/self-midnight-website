# Precise Weaken Design

**Goal:** Make the `Precise` extra explicit for multi-trait `Weaken`, so a caller can select a subset of an otherwise simultaneous broad set without silently granting that capability to powers that do not pay for it.

## Authority and scope

- Primary source: supplied English *Mutants & Masterminds Deluxe Hero's Handbook*, Chapter 6, printed p. 187, `Weaken` extras.
- `Precise` applies to a Weaken effect capable of reducing more than one trait at once. It allows choosing which traits are affected while leaving the others unaffected; it is a flat `+1 point` extra.
- `Simultaneous` remains the capability that applies a Broad Weaken to all traits in its set at the same time. The existing engine represents the usable set explicitly because it does not infer a complete character/object trait catalog.

## Proposed contract

Extend the simultaneous request with an optional explicit set:

```ts
interface SimultaneousPowerAttackWithWeakenRequest {
  use: PowerAttackUseRequest;
  traitIds: readonly string[];
  availableTraitIds?: readonly string[];
  resistanceModifiers: readonly CheckModifier[];
}
```

- When `preciso-enfraquecer` is present, `availableTraitIds` is required and `traitIds` must be a non-empty subset of it.
- When `preciso-enfraquecer` is absent but `availableTraitIds` is provided, `traitIds` must include the complete set; this prevents a caller from obtaining selective trait targeting without paying for Precise.
- Omitting `availableTraitIds` preserves the legacy explicit-list contract for existing callers; the caller remains responsible for supplying the complete Broad/Simultaneous set.
- The new catalog id is effect-specific, flat `+1`, and applies only to `enfraquecer`; the generic `preciso` entry is not repurposed.

## Invariants and compatibility

- The effect must remain `enfraquecer` with `amplo` and `simultaneo`.
- All ids are non-empty and unique; selected ids must belong to the available set.
- Validation happens before attack rolls, temporary-modifier consumption, action consumption, or session mutation.
- Existing requests without `availableTraitIds` continue to work unchanged.
- Output order follows the selected `traitIds`, preserving deterministic event/replay ordering.

## Non-goals

- No automatic discovery of traits from character sheets, objects, descriptors, or effects.
- No Area/Selective targeting, UI, persistence migration, or combined maintenance semantics for `Precise + Progressive`/`Precise + Concentration`.
